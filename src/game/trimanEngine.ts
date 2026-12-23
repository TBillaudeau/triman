export type GamePhase = 'SETUP' | 'PICK_TRIMAN' | 'PLAYING';

export interface Player {
  id: string;
  name: string;
  sipsTaken: number;
  sipsGiven: number;
  rollsCount: number;
  trimanCount: number;
  doublesCount: number;
}

export interface HouseRules {
  /** Si le Triman obtient un 3 simple (ou 1+2), il se libère et on relance jusqu'au prochain 3 */
  trimanFreesOnThree: boolean;
  /** 1 + 2 = 3 compte aussi pour faire boire (ou libérer) le Triman */
  sumThreeCounts: boolean;
  /** Règle du 11 : le lanceur boit ou jeu du doigt sur le nez */
  elevenRule: 'roller' | 'nose';
  /** Afficher le pop-up de distribution de gorgées (doubles & choix du joueur le plus lent) */
  distributionPopupEnabled: boolean;
  /** Secouer le téléphone pour lancer les dés */
  shakeToRoll: boolean;
  /** Effets sonores et vibrations */
  soundEnabled: boolean;
}

export type EffectType =
  | 'triman_drink'
  | 'triman_free'
  | 'triman_chug'
  | 'triman_crowned'
  | 'roller_chug'
  | 'fingers'
  | 'left'
  | 'right'
  | 'everyone'
  | 'roller'
  | 'nose'
  | 'double'
  | 'out_of_turn'
  | 'nothing';

export interface RollEffect {
  id: string;
  type: EffectType;
  title: string;
  detail?: string;
  sips: number;
  /** Action interactive optionnelle (distribution ou joueur le plus lent) */
  pendingAction?: 'distribute' | 'pick_slowest';
  /** Libellé personnalisé pour le sélecteur du joueur le plus lent (6+1/2/3 ou 11 nez) */
  slowestPrompt?: string;
  /** Métadonnées structurées pour traduire les verdicts côté client (FR/EN) */
  targetName?: string;
  activePlayerName?: string;
  fingersCount?: number;
  extraEffects?: RollEffect[];
}

export interface RollEvaluation {
  dice: [number, number];
  sum: number;
  isDouble: boolean;
  effects: RollEffect[];
  /** Vrai si au moins une règle s'applique (le joueur garde les dés), faux si rien ne se passe */
  keepsDice: boolean;
  /** Gorgées appliquées immédiatement (hors choix interactifs) */
  immediateSipsByPlayer: Record<string, number>;
}

export interface RollHistoryEntry {
  id: string;
  round: number;
  rollerId: string;
  rollerName: string;
  dice: [number, number];
  summary: string;
  keepsDice: boolean;
  timestamp: number;
  eventKind?: 'triman_crowned' | 'out_of_turn' | 'roll';
  effects?: RollEffect[];
}

export interface PersistedGameState {
  phase: GamePhase;
  players: Player[];
  currentPlayerIndex: number;
  trimanId: string | null;
  round: number;
  lastDice: [number, number];
  history: RollHistoryEntry[];
  houseRules: HouseRules;
}

export const DEFAULT_HOUSE_RULES: HouseRules = {
  trimanFreesOnThree: true,
  sumThreeCounts: true,
  elevenRule: 'roller',
  distributionPopupEnabled: true,
  shakeToRoll: true,
  soundEnabled: true,
};

export const DEFAULT_PLAYER_NAMES = ['Thomas', 'Quentin'];
const LEGACY_DEFAULT_PLAYER_NAMES = ['Lucas', 'Camille', 'Théo', 'Inès'];

export function createPlayer(name: string): Player {
  return {
    id: `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim(),
    sipsTaken: 0,
    sipsGiven: 0,
    rollsCount: 0,
    trimanCount: 0,
    doublesCount: 0,
  };
}

function getLeftPlayer(players: Player[], currentIndex: number): Player {
  const idx = (currentIndex - 1 + players.length) % players.length;
  return players[idx];
}

function getRightPlayer(players: Player[], currentIndex: number): Player {
  const idx = (currentIndex + 1) % players.length;
  return players[idx];
}

function secureDieFace(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    const limit = 0x100000000 - (0x100000000 % 6);
    let val = 0;
    do {
      crypto.getRandomValues(buf);
      val = buf[0];
    } while (val >= limit);
    return (val % 6) + 1;
  }
  return Math.floor(Math.random() * 6) + 1;
}

export function rollRandomDice(): [number, number] {
  return [secureDieFace(), secureDieFace()];
}

/**
 * Phase de désignation initiale du Triman :
 * Le premier joueur qui obtient au moins un 3 (ou 1+2 si activé) devient le Triman.
 */
export function evaluateTrimanPickRoll(
  d1: number,
  d2: number,
  roller: Player,
  rules: HouseRules
): { isTriman: boolean; effect: RollEffect } {
  const sum = d1 + d2;
  const hasThreeFace = d1 === 3 || d2 === 3;
  const hasSumThree = rules.sumThreeCounts && sum === 3;

  if (hasThreeFace || hasSumThree) {
    return {
      isTriman: true,
      effect: {
        id: 'triman_crowned',
        type: 'triman_crowned',
        title: `${roller.name} est le Triman`,
        sips: 1,
        targetName: roller.name,
      },
    };
  }

  return {
    isTriman: false,
    effect: {
      id: 'pick_miss',
      type: 'nothing',
      title: 'Pas de 3',
      sips: 0,
    },
  };
}

/**
 * Évalue un lancer en cours de partie selon les règles du Triman :
 * - Double 3 : Cul sec pour le Triman !
 * - Double 1 : Cul sec pour le joueur dont c'est le tour !
 * - Autres Doubles (2, 4, 5, 6) : Distribue X gorgées
 * - 6 & 1 : Montrer 1 avec ses doigts (le dernier boit)
 * - 6 & 2 : Montrer 2 avec ses doigts (le dernier boit)
 * - 6 & 3 : Montrer 3 avec ses doigts (le dernier boit)
 * - 3 simple ou 1+2 : Le Triman boit 1 (ou se libère s'il lance)
 * - Somme 7 : À gauche boit 1
 * - Somme 9 : À droite boit 1
 * - Somme 10 : Tout le monde boit 1
 * - Somme 11 : Le lanceur boit 1 (ou Doigt sur le nez)
 */
export function evaluateGameRoll(
  d1: number,
  d2: number,
  players: Player[],
  currentPlayerIndex: number,
  trimanId: string | null,
  rules: HouseRules
): RollEvaluation {
  const sum = d1 + d2;
  const isDouble = d1 === d2;
  const roller = players[currentPlayerIndex];
  const triman = players.find((p) => p.id === trimanId) ?? null;
  const leftPlayer = getLeftPlayer(players, currentPlayerIndex);
  const rightPlayer = getRightPlayer(players, currentPlayerIndex);

  const effects: RollEffect[] = [];
  const immediateSipsByPlayer: Record<string, number> = {};

  const addSips = (playerId: string, count: number) => {
    if (count <= 0) return;
    immediateSipsByPlayer[playerId] = (immediateSipsByPlayer[playerId] ?? 0) + count;
  };

  const low = Math.min(d1, d2);
  const high = Math.max(d1, d2);

  // 1. Double 3 -> CUL SEC TRIMAN
  if (d1 === 3 && d2 === 3 && triman) {
    addSips(triman.id, 5);
    effects.push({
      id: 'double_3_chug',
      type: 'triman_chug',
      title: `Cul sec Triman (${triman.name})`,
      sips: 5,
      targetName: triman.name,
    });
  } else {
    // 3 simple ou somme 1+2 = 3
    const hasSingleThree = d1 === 3 || d2 === 3;
    const isSumThree = rules.sumThreeCounts && sum === 3;

    if ((hasSingleThree || isSumThree) && triman) {
      if (roller.id === triman.id && rules.trimanFreesOnThree && players.length > 1) {
        effects.push({
          id: 'triman_free',
          type: 'triman_free',
          title: `${triman.name} se libère`,
          sips: 0,
          targetName: triman.name,
        });
      } else {
        addSips(triman.id, 1);
        effects.push({
          id: 'triman_drink',
          type: 'triman_drink',
          title: `Triman (${triman.name}) boit 1`,
          sips: 1,
          targetName: triman.name,
        });
      }
    }
  }

  // 2. Double 1 -> CUL SEC pour celui dont c'est le tour
  if (d1 === 1 && d2 === 1) {
    addSips(roller.id, 5);
    effects.push({
      id: 'double_1_chug',
      type: 'roller_chug',
      title: `Cul sec pour ${roller.name}`,
      sips: 5,
      targetName: roller.name,
    });
  }

  // 3. Combinaisons 6 + 1 / 6 + 2 / 6 + 3 -> Jeu des doigts (vitesse)
  if (high === 6 && (low === 1 || low === 2 || low === 3)) {
    const plural = low > 1 ? 's' : '';
    effects.push({
      id: `fingers_6_${low}`,
      type: 'fingers',
      title: `Montre ${low} doigt${plural}`,
      sips: 1,
      pendingAction: 'pick_slowest',
      slowestPrompt: `Dernier à montrer ${low} doigt${plural}`,
      fingersCount: low,
    });
  }

  // 4. Somme = 7 -> Le joueur à gauche boit
  if (sum === 7) {
    addSips(leftPlayer.id, 1);
    effects.push({
      id: 'sum_7',
      type: 'left',
      title: `${leftPlayer.name} (gauche) boit 1`,
      sips: 1,
      targetName: leftPlayer.name,
    });
  }

  // 5. Somme = 9 -> Le joueur à droite boit
  if (sum === 9) {
    addSips(rightPlayer.id, 1);
    effects.push({
      id: 'sum_9',
      type: 'right',
      title: `${rightPlayer.name} (droite) boit 1`,
      sips: 1,
      targetName: rightPlayer.name,
    });
  }

  // 6. Somme = 10 -> Tournée générale
  if (sum === 10) {
    players.forEach((p) => addSips(p.id, 1));
    effects.push({
      id: 'sum_10',
      type: 'everyone',
      title: 'Tout le monde boit 1',
      sips: 1,
    });
  }

  // 7. Somme = 11 -> Le lanceur boit (ou Doigt sur le nez)
  if (sum === 11) {
    if (rules.elevenRule === 'nose') {
      effects.push({
        id: 'sum_11_nose',
        type: 'nose',
        title: 'Doigt sur le nez',
        sips: 1,
        pendingAction: 'pick_slowest',
        slowestPrompt: 'Dernier au doigt sur le nez',
      });
    } else {
      addSips(roller.id, 1);
      effects.push({
        id: 'sum_11_roller',
        type: 'roller',
        title: `${roller.name} boit 1`,
        sips: 1,
        targetName: roller.name,
      });
    }
  }

  // 8. Autres Doubles (2-2, 4-4, 5-5, 6-6) -> Distribution de gorgées
  if (isDouble && d1 !== 1 && d1 !== 3) {
    effects.push({
      id: `double_${d1}`,
      type: 'double',
      title: `Distribue ${d1} gorgées`,
      sips: d1,
      pendingAction: 'distribute',
    });
  }

  // 9. Aucun effet -> Passage de tour !
  const keepsDice = effects.length > 0;
  if (!keepsDice) {
    effects.push({
      id: 'nothing',
      type: 'nothing',
      title: `Passe à ${rightPlayer.name}`,
      sips: 0,
      targetName: rightPlayer.name,
    });
  }

  return {
    dice: [d1, d2],
    sum,
    isDouble,
    effects,
    keepsDice,
    immediateSipsByPlayer,
  };
}

const STORAGE_KEY = 'triman_pwa_state_v1';

const VALID_PHASES: ReadonlySet<GamePhase> = new Set(['SETUP', 'PICK_TRIMAN', 'PLAYING']);

function toNonNegInt(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0
    ? Math.floor(val)
    : 0;
}

function toDieValue(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isInteger(val) && val >= 1 && val <= 6
    ? val
    : fallback;
}

function sanitizePlayer(raw: unknown, index: number): Player | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 22) : '';
  const id =
    typeof obj.id === 'string' && obj.id.length > 0 && obj.id.length <= 64
      ? obj.id
      : `p_restored_${index}`;
  return {
    id,
    name: name || `Joueur ${index + 1}`,
    sipsTaken: toNonNegInt(obj.sipsTaken),
    sipsGiven: toNonNegInt(obj.sipsGiven),
    rollsCount: toNonNegInt(obj.rollsCount),
    trimanCount: toNonNegInt(obj.trimanCount),
    doublesCount: toNonNegInt(obj.doublesCount),
  };
}

function sanitizeHistoryEntry(raw: unknown): RollHistoryEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const diceRaw = Array.isArray(obj.dice) ? obj.dice : [];
  if (typeof obj.id !== 'string' || typeof obj.rollerName !== 'string') return null;
  return {
    id: obj.id.slice(0, 64),
    round: toNonNegInt(obj.round),
    rollerId: typeof obj.rollerId === 'string' ? obj.rollerId.slice(0, 64) : '',
    rollerName: obj.rollerName.slice(0, 22),
    dice: [toDieValue(diceRaw[0], 3), toDieValue(diceRaw[1], 4)],
    summary: typeof obj.summary === 'string' ? obj.summary.slice(0, 160) : '',
    keepsDice: Boolean(obj.keepsDice),
    timestamp: toNonNegInt(obj.timestamp),
  };
}

export function loadPersistedState(): PersistedGameState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw || raw.length > 200_000) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.players)) {
      return null;
    }

    const sanitizedPlayers = parsed.players
      .slice(0, 12)
      .map((p, idx) => sanitizePlayer(p, idx))
      .filter((p): p is Player => p !== null);

    if (sanitizedPlayers.length < 2) {
      return null;
    }

    const phase: GamePhase =
      typeof parsed.phase === 'string' && VALID_PHASES.has(parsed.phase as GamePhase)
        ? (parsed.phase as GamePhase)
        : 'SETUP';

    const round = toNonNegInt(parsed.round);
    const isUntouchedLegacyDefaults =
      phase === 'SETUP' &&
      round === 0 &&
      sanitizedPlayers.length === LEGACY_DEFAULT_PLAYER_NAMES.length &&
      sanitizedPlayers.every((p, idx) => p.name === LEGACY_DEFAULT_PLAYER_NAMES[idx]);

    const finalPlayers = isUntouchedLegacyDefaults
      ? DEFAULT_PLAYER_NAMES.map((n) => createPlayer(n))
      : sanitizedPlayers;

    const rawIndex = toNonNegInt(parsed.currentPlayerIndex);
    const currentPlayerIndex = Math.min(rawIndex, finalPlayers.length - 1);

    const trimanId =
      typeof parsed.trimanId === 'string' &&
      finalPlayers.some((p) => p.id === parsed.trimanId)
        ? parsed.trimanId
        : null;

    const rawDice = Array.isArray(parsed.lastDice) ? parsed.lastDice : [];
    const lastDice: [number, number] = [
      toDieValue(rawDice[0], 3),
      toDieValue(rawDice[1], 4),
    ];

    const hr =
      parsed.houseRules && typeof parsed.houseRules === 'object'
        ? (parsed.houseRules as Record<string, unknown>)
        : {};

    const houseRules: HouseRules = {
      trimanFreesOnThree:
        typeof hr.trimanFreesOnThree === 'boolean'
          ? hr.trimanFreesOnThree
          : DEFAULT_HOUSE_RULES.trimanFreesOnThree,
      sumThreeCounts:
        typeof hr.sumThreeCounts === 'boolean'
          ? hr.sumThreeCounts
          : DEFAULT_HOUSE_RULES.sumThreeCounts,
      elevenRule: hr.elevenRule === 'nose' ? 'nose' : 'roller',
      distributionPopupEnabled:
        typeof hr.distributionPopupEnabled === 'boolean'
          ? hr.distributionPopupEnabled
          : DEFAULT_HOUSE_RULES.distributionPopupEnabled,
      shakeToRoll:
        typeof hr.shakeToRoll === 'boolean'
          ? hr.shakeToRoll
          : DEFAULT_HOUSE_RULES.shakeToRoll,
      soundEnabled:
        typeof hr.soundEnabled === 'boolean'
          ? hr.soundEnabled
          : DEFAULT_HOUSE_RULES.soundEnabled,
    };

    const history = Array.isArray(parsed.history)
      ? parsed.history
          .slice(0, 50)
          .map(sanitizeHistoryEntry)
          .filter((h): h is RollHistoryEntry => h !== null)
      : [];

    return {
      phase,
      players: finalPlayers,
      currentPlayerIndex,
      trimanId,
      round,
      lastDice,
      houseRules,
      history,
    };
  } catch {
    return null;
  }
}

export function savePersistedState(state: PersistedGameState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues in private browsing
  }
}
