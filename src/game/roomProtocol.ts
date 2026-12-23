import {
  DEFAULT_HOUSE_RULES,
  HouseRules,
  Player,
  RollEffect,
  RollEvaluation,
  RollHistoryEntry,
  evaluateGameRoll,
  evaluateTrimanPickRoll,
  rollRandomDice,
} from './trimanEngine';

export type OnlinePhase = 'LOBBY' | 'PICK_TRIMAN' | 'PLAYING';

export interface OnlinePlayer extends Player {
  connected: boolean;
}

export interface OnlineRoomState {
  roomCode: string;
  hostId: string | null;
  phase: OnlinePhase;
  players: OnlinePlayer[];
  currentPlayerIndex: number;
  trimanId: string | null;
  round: number;
  dice: [number, number];
  rollSeq: number;
  lastRollerId: string | null;
  lastPickEffect: RollEffect | null;
  lastEvaluation: RollEvaluation | null;
  pendingDistributeSips: number;
  pendingDistributeByPlayerId: string | null;
  pendingSlowestPrompt: string | null;
  pendingSlowestByPlayerId: string | null;
  history: RollHistoryEntry[];
  houseRules: HouseRules;
}

export type PokeReason = 'roll' | 'distribute' | 'pick_slowest';

export interface OnlinePokeEvent {
  fromId: string;
  fromName: string;
  targetId: string;
  targetName: string;
  reason: PokeReason;
  timestamp: number;
}

export type ClientMessage =
  | { type: 'join'; name: string; token: string }
  | { type: 'start_game' }
  | { type: 'roll' }
  | { type: 'poke' }
  | { type: 'distribute'; allocations: Record<string, number> }
  | { type: 'pick_slowest'; playerId: string | null }
  | { type: 'move_player'; playerId: string; direction: -1 | 1 }
  | { type: 'kick_player'; playerId: string }
  | { type: 'set_triman'; playerId: string }
  | { type: 'select_turn'; index: number }
  | { type: 'update_rules'; patch: Partial<HouseRules> }
  | { type: 'reset_scores' }
  | { type: 'back_to_lobby' }
  | { type: 'leave' }
  | { type: 'ping' };

export type ServerMessage =
  | { type: 'state'; state: OnlineRoomState; youId: string }
  | ({ type: 'poke' } & OnlinePokeEvent)
  | { type: 'error'; message: string }
  | { type: 'kicked'; message: string }
  | { type: 'pong' };

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_REGEX = /^[A-Z0-9]{4,8}$/;
const TOKEN_REGEX = /^[a-zA-Z0-9_-]{8,80}$/;
export const MAX_PLAYERS_PER_ROOM = 12;
export const MAX_WS_PAYLOAD_BYTES = 4096;
const MIN_ROLL_INTERVAL_MS = 920;
export const POKE_COOLDOWN_MS = 8000;

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export function isValidRoomCode(code: string): boolean {
  return ROOM_CODE_REGEX.test(code);
}

export function generateRoomCode(): string {
  const bytes = new Uint8Array(5);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return code;
}

export function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 22);
}

export function isValidClientToken(raw: unknown): raw is string {
  return typeof raw === 'string' && TOKEN_REGEX.test(raw);
}

function createOnlinePlayerId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return (
    'p_' +
    Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  );
}

/**
 * Server-authoritative Triman room engine.
 * Shared identically between the Cloudflare Durable Object (production)
 * and the local Node WebSocket server (development preview).
 */
export class TrimanRoomController {
  state: OnlineRoomState;
  /** Private mapping from client secret token -> public playerId (never broadcast!) */
  private tokenToPlayerId = new Map<string, string>();
  private lastRollAt = 0;
  private lastPokeAt = 0;

  constructor(roomCode: string) {
    this.state = {
      roomCode,
      hostId: null,
      phase: 'LOBBY',
      players: [],
      currentPlayerIndex: 0,
      trimanId: null,
      round: 0,
      dice: [3, 4],
      rollSeq: 0,
      lastRollerId: null,
      lastPickEffect: null,
      lastEvaluation: null,
      pendingDistributeSips: 0,
      pendingDistributeByPlayerId: null,
      pendingSlowestPrompt: null,
      pendingSlowestByPlayerId: null,
      history: [],
      houseRules: { ...DEFAULT_HOUSE_RULES },
    };
  }

  /** Serialize internal state + private token map for Durable Object hibernation storage */
  serialize(): { state: OnlineRoomState; tokens: Array<[string, string]> } {
    return {
      state: this.state,
      tokens: Array.from(this.tokenToPlayerId.entries()),
    };
  }

  /** Hydrate from Durable Object storage */
  hydrate(data: { state?: OnlineRoomState; tokens?: Array<[string, string]> }) {
    if (data.state && typeof data.state === 'object') {
      this.state = {
        ...data.state,
        houseRules: {
          ...DEFAULT_HOUSE_RULES,
          ...(data.state.houseRules ?? {}),
        },
      };
    }
    if (Array.isArray(data.tokens)) {
      this.tokenToPlayerId = new Map(data.tokens);
    }
  }

  /** Mark players' connection statuses from active socket IDs (useful after DO hibernation) */
  syncConnectedPlayerIds(connectedIds: Set<string>) {
    this.state.players = this.state.players.map((p) => ({
      ...p,
      connected: connectedIds.has(p.id),
    }));
    this.ensureValidHost();
  }

  handleJoin(
    token: string,
    rawName: string
  ): { ok: true; playerId: string } | { ok: false; error: string } {
    if (!isValidClientToken(token)) {
      return { ok: false, error: 'Session invalide.' };
    }
    const name = sanitizePlayerName(rawName);
    if (!name) {
      return { ok: false, error: 'Entre un prénom valide.' };
    }

    const existingId = this.tokenToPlayerId.get(token);
    if (existingId) {
      const existing = this.state.players.find((p) => p.id === existingId);
      if (existing) {
        existing.name = name;
        existing.connected = true;
        this.ensureValidHost();
        return { ok: true, playerId: existing.id };
      }
      this.tokenToPlayerId.delete(token);
    }

    if (this.state.players.length >= MAX_PLAYERS_PER_ROOM) {
      return { ok: false, error: 'Ce salon est plein (12 joueurs max).' };
    }

    const playerId = createOnlinePlayerId();
    const player: OnlinePlayer = {
      id: playerId,
      name,
      sipsTaken: 0,
      sipsGiven: 0,
      rollsCount: 0,
      trimanCount: 0,
      doublesCount: 0,
      connected: true,
    };

    this.tokenToPlayerId.set(token, playerId);
    this.state.players = [...this.state.players, player];
    this.ensureValidHost();
    return { ok: true, playerId };
  }

  handleDisconnect(playerId: string) {
    const player = this.state.players.find((p) => p.id === playerId);
    if (!player) return;
    player.connected = false;
    this.ensureValidHost();
  }

  handleAction(
    playerId: string,
    msg: ClientMessage
  ): {
    changed: boolean;
    error?: string;
    kickedPlayerId?: string;
    pokeEvent?: OnlinePokeEvent;
  } {
    const isHost = this.state.hostId === playerId;

    switch (msg.type) {
      case 'start_game': {
        if (!isHost) return { changed: false, error: 'Seul l’hôte peut lancer la partie.' };
        if (this.state.players.length < 2) {
          return { changed: false, error: 'Il faut au moins 2 joueurs.' };
        }
        this.state.players = this.state.players.map((p) => ({
          ...p,
          sipsTaken: 0,
          sipsGiven: 0,
          rollsCount: 0,
          trimanCount: 0,
          doublesCount: 0,
        }));
        this.state.phase = 'PICK_TRIMAN';
        this.state.currentPlayerIndex = 0;
        this.state.trimanId = null;
        this.state.round = 0;
        this.state.history = [];
        this.state.lastPickEffect = null;
        this.state.lastEvaluation = null;
        this.clearPendingResolvers();
        return { changed: true };
      }

      case 'back_to_lobby': {
        if (!isHost) return { changed: false, error: 'Seul l’hôte peut revenir au salon.' };
        this.state.phase = 'LOBBY';
        this.clearPendingResolvers();
        return { changed: true };
      }

      case 'roll': {
        if (this.state.phase === 'LOBBY') {
          return { changed: false, error: 'La partie n’a pas encore commencé.' };
        }
        const safeIdx = this.getSafeCurrentIndex();
        const activePlayer = this.state.players[safeIdx];
        const roller = this.state.players.find((p) => p.id === playerId);
        if (!activePlayer || !roller) {
          return { changed: false };
        }
        const now = Date.now();
        if (now - this.lastRollAt < MIN_ROLL_INTERVAL_MS) {
          return { changed: false };
        }
        this.lastRollAt = now;
        if (activePlayer.id !== playerId) {
          this.applyOutOfTurnPenalty(roller, activePlayer);
        } else {
          this.applyAuthoritativeRoll(safeIdx);
        }
        return { changed: true };
      }

      case 'poke': {
        if (this.state.phase === 'LOBBY') {
          return { changed: false };
        }
        const sender = this.state.players.find((p) => p.id === playerId);
        if (!sender) return { changed: false };

        let targetId: string | null = null;
        let reason: PokeReason = 'roll';
        if (
          this.state.pendingDistributeSips > 0 &&
          this.state.pendingDistributeByPlayerId
        ) {
          targetId = this.state.pendingDistributeByPlayerId;
          reason = 'distribute';
        } else if (
          this.state.pendingSlowestPrompt &&
          this.state.pendingSlowestByPlayerId
        ) {
          targetId = this.state.pendingSlowestByPlayerId;
          reason = 'pick_slowest';
        } else {
          const safeIdx = this.getSafeCurrentIndex();
          targetId = this.state.players[safeIdx]?.id ?? null;
          reason = 'roll';
        }

        if (!targetId || targetId === playerId) {
          return { changed: false };
        }

        const target = this.state.players.find((p) => p.id === targetId);
        if (!target) return { changed: false };

        const now = Date.now();
        if (now - this.lastPokeAt < POKE_COOLDOWN_MS) {
          return { changed: false };
        }
        this.lastPokeAt = now;

        return {
          changed: false,
          pokeEvent: {
            fromId: sender.id,
            fromName: sender.name,
            targetId: target.id,
            targetName: target.name,
            reason,
            timestamp: now,
          },
        };
      }

      case 'distribute': {
        if (this.state.pendingDistributeSips <= 0) return { changed: false };
        if (playerId !== this.state.pendingDistributeByPlayerId && !isHost) {
          return { changed: false, error: 'Ce n’est pas à toi de distribuer.' };
        }
        const rawAlloc =
          msg.allocations && typeof msg.allocations === 'object' ? msg.allocations : {};
        const validIds = new Set(this.state.players.map((p) => p.id));
        const cleanAlloc: Record<string, number> = {};
        let total = 0;
        for (const [targetId, count] of Object.entries(rawAlloc)) {
          if (!validIds.has(targetId)) continue;
          if (typeof count !== 'number' || !Number.isInteger(count) || count <= 0) continue;
          cleanAlloc[targetId] = count;
          total += count;
        }
        if (total > this.state.pendingDistributeSips) {
          return { changed: false, error: 'Trop de gorgées attribuées.' };
        }
        const giverId = this.state.pendingDistributeByPlayerId;
        if (total > 0) {
          this.state.players = this.state.players.map((p) => ({
            ...p,
            sipsTaken: p.sipsTaken + (cleanAlloc[p.id] ?? 0),
            sipsGiven: p.sipsGiven + (p.id === giverId ? total : 0),
          }));
        }
        this.state.pendingDistributeSips = 0;
        this.state.pendingDistributeByPlayerId = null;
        return { changed: true };
      }

      case 'pick_slowest': {
        if (!this.state.pendingSlowestPrompt) return { changed: false };
        if (playerId !== this.state.pendingSlowestByPlayerId && !isHost) {
          return { changed: false, error: 'Ce n’est pas à toi de choisir.' };
        }
        if (typeof msg.playerId === 'string') {
          this.state.players = this.state.players.map((p) =>
            p.id === msg.playerId ? { ...p, sipsTaken: p.sipsTaken + 1 } : p
          );
        }
        this.state.pendingSlowestPrompt = null;
        this.state.pendingSlowestByPlayerId = null;
        return { changed: true };
      }

      case 'move_player': {
        if (!isHost) return { changed: false, error: 'Seul l’hôte peut réorganiser.' };
        const dir = msg.direction === -1 ? -1 : msg.direction === 1 ? 1 : 0;
        if (dir === 0) return { changed: false };
        const idx = this.state.players.findIndex((p) => p.id === msg.playerId);
        const target = idx + dir;
        if (idx < 0 || target < 0 || target >= this.state.players.length) {
          return { changed: false };
        }
        const next = [...this.state.players];
        const [moved] = next.splice(idx, 1);
        next.splice(target, 0, moved);
        this.state.players = next;
        this.state.currentPlayerIndex = this.getSafeCurrentIndex();
        return { changed: true };
      }

      case 'kick_player': {
        if (!isHost) return { changed: false, error: 'Seul l’hôte peut retirer un joueur.' };
        if (msg.playerId === playerId) return { changed: false };
        if (this.state.phase !== 'LOBBY' && this.state.players.length <= 2) {
          return { changed: false, error: 'Impossible sous 2 joueurs en partie.' };
        }
        const exists = this.state.players.some((p) => p.id === msg.playerId);
        if (!exists) return { changed: false };
        this.removePlayerInternal(msg.playerId);
        return { changed: true, kickedPlayerId: msg.playerId };
      }

      case 'leave': {
        if (this.state.phase === 'LOBBY') {
          this.removePlayerInternal(playerId);
        } else {
          this.handleDisconnect(playerId);
        }
        return { changed: true };
      }

      case 'set_triman': {
        if (!isHost) return { changed: false, error: 'Seul l’hôte peut changer le Triman.' };
        if (!this.state.players.some((p) => p.id === msg.playerId)) {
          return { changed: false };
        }
        this.state.trimanId = msg.playerId;
        if (this.state.phase === 'PICK_TRIMAN') {
          this.state.phase = 'PLAYING';
        }
        this.state.players = this.state.players.map((p) =>
          p.id === msg.playerId ? { ...p, trimanCount: p.trimanCount + 1 } : p
        );
        return { changed: true };
      }

      case 'select_turn': {
        if (!isHost) return { changed: false, error: 'Seul l’hôte peut passer le tour.' };
        if (
          typeof msg.index !== 'number' ||
          !Number.isInteger(msg.index) ||
          msg.index < 0 ||
          msg.index >= this.state.players.length
        ) {
          return { changed: false };
        }
        this.state.currentPlayerIndex = msg.index;
        return { changed: true };
      }

      case 'update_rules': {
        if (!isHost) return { changed: false, error: 'Seul l’hôte peut modifier les règles.' };
        const patch = msg.patch && typeof msg.patch === 'object' ? msg.patch : {};
        const next: HouseRules = { ...this.state.houseRules };
        if (typeof patch.trimanFreesOnThree === 'boolean') {
          next.trimanFreesOnThree = patch.trimanFreesOnThree;
        }
        if (typeof patch.sumThreeCounts === 'boolean') {
          next.sumThreeCounts = patch.sumThreeCounts;
        }
        if (patch.elevenRule === 'roller' || patch.elevenRule === 'nose') {
          next.elevenRule = patch.elevenRule;
        }
        if (typeof patch.distributionPopupEnabled === 'boolean') {
          next.distributionPopupEnabled = patch.distributionPopupEnabled;
          if (!patch.distributionPopupEnabled) {
            this.clearPendingResolvers();
          }
        }
        this.state.houseRules = next;
        return { changed: true };
      }

      case 'reset_scores': {
        if (!isHost) return { changed: false, error: 'Seul l’hôte peut réinitialiser.' };
        this.state.players = this.state.players.map((p) => ({
          ...p,
          sipsTaken: 0,
          sipsGiven: 0,
          rollsCount: 0,
          doublesCount: 0,
          trimanCount: p.id === this.state.trimanId ? 1 : 0,
        }));
        this.state.round = 0;
        this.state.history = [];
        this.state.lastEvaluation = null;
        this.clearPendingResolvers();
        return { changed: true };
      }

      default:
        return { changed: false };
    }
  }

  private getSafeCurrentIndex(): number {
    if (this.state.players.length === 0) return 0;
    return Math.min(this.state.currentPlayerIndex, this.state.players.length - 1);
  }

  private clearPendingResolvers() {
    this.state.pendingDistributeSips = 0;
    this.state.pendingDistributeByPlayerId = null;
    this.state.pendingSlowestPrompt = null;
    this.state.pendingSlowestByPlayerId = null;
  }

  private ensureValidHost() {
    const currentHost = this.state.players.find((p) => p.id === this.state.hostId);
    if (currentHost && currentHost.connected) return;
    const firstConnected = this.state.players.find((p) => p.connected);
    if (firstConnected) {
      this.state.hostId = firstConnected.id;
    } else if (this.state.players.length > 0) {
      this.state.hostId = this.state.players[0].id;
    } else {
      this.state.hostId = null;
    }
  }

  private removePlayerInternal(targetId: string) {
    this.state.players = this.state.players.filter((p) => p.id !== targetId);
    for (const [tok, pid] of this.tokenToPlayerId.entries()) {
      if (pid === targetId) this.tokenToPlayerId.delete(tok);
    }
    if (this.state.trimanId === targetId) {
      this.state.trimanId = this.state.players[0]?.id ?? null;
    }
    this.state.currentPlayerIndex = this.getSafeCurrentIndex();
    if (this.state.pendingDistributeByPlayerId === targetId) {
      this.state.pendingDistributeSips = 0;
      this.state.pendingDistributeByPlayerId = null;
    }
    if (this.state.pendingSlowestByPlayerId === targetId) {
      this.state.pendingSlowestPrompt = null;
      this.state.pendingSlowestByPlayerId = null;
    }
    this.ensureValidHost();
  }

  private applyOutOfTurnPenalty(offender: OnlinePlayer, activePlayer: OnlinePlayer) {
    const PENALTY_SIPS = 2;
    const [d1, d2] = rollRandomDice();
    this.state.dice = [d1, d2];
    this.state.rollSeq += 1;
    this.state.lastRollerId = offender.id;

    this.state.players = this.state.players.map((p) =>
      p.id === offender.id
        ? {
            ...p,
            sipsTaken: p.sipsTaken + PENALTY_SIPS,
            rollsCount: p.rollsCount + 1,
          }
        : p
    );

    if (this.state.phase === 'PICK_TRIMAN') {
      this.state.lastPickEffect = {
        id: `foul_${this.state.rollSeq}`,
        type: 'out_of_turn',
        title: `Pénalité ! ${offender.name} boit ${PENALTY_SIPS} gorgées`,
        detail: `Ce n’était pas son tour`,
        sips: PENALTY_SIPS,
        targetName: offender.name,
      };
    } else {
      this.state.lastEvaluation = {
        dice: [d1, d2],
        sum: d1 + d2,
        isDouble: d1 === d2,
        keepsDice: true,
        effects: [
          {
            id: `foul_${this.state.rollSeq}`,
            type: 'out_of_turn',
            title: `Pénalité hors tour ! ${offender.name} boit ${PENALTY_SIPS} gorgées`,
            detail: `C’était à ${activePlayer.name} de lancer.`,
            sips: PENALTY_SIPS,
            targetName: offender.name,
            activePlayerName: activePlayer.name,
          },
        ],
        immediateSipsByPlayer: { [offender.id]: PENALTY_SIPS },
      };
    }

    this.state.history = [
      {
        id: `h_${Date.now()}_${this.state.rollSeq}`,
        round: this.state.round,
        rollerId: offender.id,
        rollerName: offender.name,
        dice: [d1, d2],
        summary: `Pénalité hors tour : ${offender.name} boit ${PENALTY_SIPS} gorgées`,
        keepsDice: false,
        timestamp: Date.now(),
        eventKind: 'out_of_turn',
      },
      ...this.state.history.slice(0, 49),
    ];
  }

  private applyAuthoritativeRoll(safeIdx: number) {
    this.clearPendingResolvers();

    const [d1, d2] = rollRandomDice();
    const roller = this.state.players[safeIdx];
    this.state.dice = [d1, d2];
    this.state.rollSeq += 1;
    this.state.lastRollerId = roller.id;

    if (this.state.phase === 'PICK_TRIMAN') {
      const res = evaluateTrimanPickRoll(d1, d2, roller, this.state.houseRules);
      this.state.lastPickEffect = res.effect;

      if (res.isTriman) {
        this.state.trimanId = roller.id;
        this.state.players = this.state.players.map((p) =>
          p.id === roller.id
            ? {
                ...p,
                sipsTaken: p.sipsTaken + 1,
                trimanCount: p.trimanCount + 1,
                rollsCount: p.rollsCount + 1,
              }
            : p
        );
        this.state.phase = 'PLAYING';
        this.state.lastEvaluation = null;
        this.state.currentPlayerIndex = (safeIdx + 1) % this.state.players.length;
        this.state.round += 1;
        this.state.history = [
          {
            id: `h_${Date.now()}_${this.state.rollSeq}`,
            round: this.state.round,
            rollerId: roller.id,
            rollerName: roller.name,
            dice: [d1, d2],
            summary: `${roller.name} devient Triman !`,
            keepsDice: false,
            timestamp: Date.now(),
            eventKind: 'triman_crowned',
          },
          ...this.state.history.slice(0, 49),
        ];
      } else {
        this.state.players = this.state.players.map((p) =>
          p.id === roller.id ? { ...p, rollsCount: p.rollsCount + 1 } : p
        );
        this.state.currentPlayerIndex = (safeIdx + 1) % this.state.players.length;
      }
      return;
    }

    // Main PLAYING phase
    const evaluation = evaluateGameRoll(
      d1,
      d2,
      this.state.players,
      safeIdx,
      this.state.trimanId,
      this.state.houseRules
    );

    this.state.lastEvaluation = evaluation;
    const nextRound = this.state.round + 1;
    this.state.round = nextRound;

    this.state.players = this.state.players.map((p) => {
      const addedSips = evaluation.immediateSipsByPlayer[p.id] ?? 0;
      const isRoller = p.id === roller.id;
      return {
        ...p,
        sipsTaken: p.sipsTaken + addedSips,
        rollsCount: p.rollsCount + (isRoller ? 1 : 0),
        doublesCount: p.doublesCount + (isRoller && evaluation.isDouble ? 1 : 0),
      };
    });

    const doubleEffect = evaluation.effects.find((e) => e.pendingAction === 'distribute');
    const freeTrimanEffect = evaluation.effects.find((e) => e.type === 'triman_free');
    const slowestEffect = evaluation.effects.find((e) => e.pendingAction === 'pick_slowest');

    if (this.state.houseRules.distributionPopupEnabled !== false) {
      if (doubleEffect) {
        this.state.pendingDistributeSips = doubleEffect.sips;
        this.state.pendingDistributeByPlayerId = roller.id;
      }
      if (slowestEffect) {
        this.state.pendingSlowestPrompt = slowestEffect.slowestPrompt ?? 'Dernier joueur';
        this.state.pendingSlowestByPlayerId = roller.id;
      }
    }

    if (freeTrimanEffect) {
      const extraList = evaluation.effects.filter((e) => e.type !== 'triman_free');
      const extraEffects = extraList.map((e) => e.title);
      this.state.trimanId = null;
      this.state.phase = 'PICK_TRIMAN';
      this.state.lastPickEffect = {
        id: `triman_freed_${this.state.rollSeq}`,
        type: 'triman_free',
        title: `${roller.name} se libère`,
        detail:
          extraEffects.length > 0
            ? `${extraEffects.join(' · ')} · Prochain 3 = Triman`
            : 'Prochain 3 = Triman',
        sips: 0,
        targetName: roller.name,
        extraEffects: extraList,
      };
      this.state.currentPlayerIndex = (safeIdx + 1) % this.state.players.length;
    } else if (!evaluation.keepsDice) {
      this.state.currentPlayerIndex = (safeIdx + 1) % this.state.players.length;
    }

    const summary = evaluation.effects.map((e) => e.title).join(' · ');
    this.state.history = [
      {
        id: `h_${Date.now()}_${this.state.rollSeq}`,
        round: nextRound,
        rollerId: roller.id,
        rollerName: roller.name,
        dice: [d1, d2],
        summary,
        keepsDice: evaluation.keepsDice,
        timestamp: Date.now(),
        eventKind: 'roll',
        effects: evaluation.effects,
      },
      ...this.state.history.slice(0, 49),
    ];
  }
}

export function parseClientMessage(raw: string): ClientMessage | null {
  if (raw.length > MAX_WS_PAYLOAD_BYTES) return null;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || typeof data !== 'object' || typeof data.type !== 'string') return null;

    switch (data.type) {
      case 'join':
        if (typeof data.name === 'string' && typeof data.token === 'string') {
          return { type: 'join', name: data.name, token: data.token };
        }
        return null;
      case 'start_game':
      case 'roll':
      case 'poke':
      case 'reset_scores':
      case 'back_to_lobby':
      case 'leave':
      case 'ping':
        return { type: data.type };
      case 'distribute':
        if (data.allocations && typeof data.allocations === 'object') {
          return {
            type: 'distribute',
            allocations: data.allocations as Record<string, number>,
          };
        }
        return { type: 'distribute', allocations: {} };
      case 'pick_slowest':
        if (data.playerId === null || typeof data.playerId === 'string') {
          return { type: 'pick_slowest', playerId: data.playerId };
        }
        return null;
      case 'move_player':
        if (
          typeof data.playerId === 'string' &&
          (data.direction === -1 || data.direction === 1)
        ) {
          return {
            type: 'move_player',
            playerId: data.playerId,
            direction: data.direction,
          };
        }
        return null;
      case 'kick_player':
        if (typeof data.playerId === 'string') {
          return { type: 'kick_player', playerId: data.playerId };
        }
        return null;
      case 'set_triman':
        if (typeof data.playerId === 'string') {
          return { type: 'set_triman', playerId: data.playerId };
        }
        return null;
      case 'select_turn':
        if (typeof data.index === 'number') {
          return { type: 'select_turn', index: data.index };
        }
        return null;
      case 'update_rules':
        if (data.patch && typeof data.patch === 'object') {
          return { type: 'update_rules', patch: data.patch as Partial<HouseRules> };
        }
        return null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}
