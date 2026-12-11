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
  /** Secouer le téléphone pour lancer les dés */
  shakeToRoll: boolean;
  /** Effets sonores et vibrations */
  soundEnabled: boolean;
}

export interface CustomPartyRule {
  id: string;
  text: string;
  authorName: string;
  createdAt: number;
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
  | 'nothing';

export interface RollEffect {
  id: string;
  type: EffectType;
  title: string;
  detail: string;
  sips: number;
  targetPlayerIds: string[];
  /** Action interactive optionnelle (distribution ou joueur le plus lent) */
  pendingAction?: 'distribute' | 'pick_slowest';
  /** Libellé personnalisé pour le sélecteur du joueur le plus lent (6+1/2/3 ou 11 nez) */
  slowestPrompt?: string;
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
}

export interface PersistedGameState {
  phase: GamePhase;
  players: Player[];
  currentPlayerIndex: number;
  trimanId: string | null;
  round: number;
  lastDice: [number, number];
  history: RollHistoryEntry[];
  customRules: CustomPartyRule[];
  houseRules: HouseRules;
}

export const DEFAULT_HOUSE_RULES: HouseRules = {
  trimanFreesOnThree: true,
  sumThreeCounts: true,
  elevenRule: 'roller',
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

export function getLeftPlayer(players: Player[], currentIndex: number): Player {
  const idx = (currentIndex - 1 + players.length) % players.length;
  return players[idx];
}

export function getRightPlayer(players: Player[], currentIndex: number): Player {
  const idx = (currentIndex + 1) % players.length;
  return players[idx];
}

export function rollRandomDice(): [number, number] {
  const d1 = Math.floor(Math.random() * 6) + 1;
  const d2 = Math.floor(Math.random() * 6) + 1;
  return [d1, d2];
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
        detail: '',
        sips: 1,
        targetPlayerIds: [roller.id],
      },
    };
  }

  return {
    isTriman: false,
    effect: {
      id: 'pick_miss',
      type: 'nothing',
      title: 'Pas de 3',
      detail: '',
      sips: 0,
      targetPlayerIds: [],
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
      detail: '',
      sips: 5,
      targetPlayerIds: [triman.id],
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
          detail: '',
          sips: 0,
          targetPlayerIds: [triman.id],
        });
      } else {
        addSips(triman.id, 1);
        effects.push({
          id: 'triman_drink',
          type: 'triman_drink',
          title: `Triman (${triman.name}) boit 1`,
          detail: '',
          sips: 1,
          targetPlayerIds: [triman.id],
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
      detail: '',
      sips: 5,
      targetPlayerIds: [roller.id],
    });
  }

  // 3. Combinaisons 6 + 1 / 6 + 2 / 6 + 3 -> Jeu des doigts (vitesse)
  if (high === 6 && (low === 1 || low === 2 || low === 3)) {
    const plural = low > 1 ? 's' : '';
    effects.push({
      id: `fingers_6_${low}`,
      type: 'fingers',
      title: `Montre ${low} doigt${plural}`,
      detail: '',
      sips: 1,
      targetPlayerIds: [],
      pendingAction: 'pick_slowest',
      slowestPrompt: `Dernier à montrer ${low} doigt${plural}`,
    });
  }

  // 4. Somme = 7 -> Le joueur à gauche boit
  if (sum === 7) {
    addSips(leftPlayer.id, 1);
    effects.push({
      id: 'sum_7',
      type: 'left',
      title: `${leftPlayer.name} (gauche) boit 1`,
      detail: '',
      sips: 1,
      targetPlayerIds: [leftPlayer.id],
    });
  }

  // 5. Somme = 9 -> Le joueur à droite boit
  if (sum === 9) {
    addSips(rightPlayer.id, 1);
    effects.push({
      id: 'sum_9',
      type: 'right',
      title: `${rightPlayer.name} (droite) boit 1`,
      detail: '',
      sips: 1,
      targetPlayerIds: [rightPlayer.id],
    });
  }

  // 6. Somme = 10 -> Tournée générale
  if (sum === 10) {
    players.forEach((p) => addSips(p.id, 1));
    effects.push({
      id: 'sum_10',
      type: 'everyone',
      title: 'Tout le monde boit 1',
      detail: '',
      sips: 1,
      targetPlayerIds: players.map((p) => p.id),
    });
  }

  // 7. Somme = 11 -> Le lanceur boit (ou Doigt sur le nez)
  if (sum === 11) {
    if (rules.elevenRule === 'nose') {
      effects.push({
        id: 'sum_11_nose',
        type: 'nose',
        title: 'Doigt sur le nez',
        detail: '',
        sips: 1,
        targetPlayerIds: [],
        pendingAction: 'pick_slowest',
        slowestPrompt: 'Dernier au doigt sur le nez',
      });
    } else {
      addSips(roller.id, 1);
      effects.push({
        id: 'sum_11_roller',
        type: 'roller',
        title: `${roller.name} boit 1`,
        detail: '',
        sips: 1,
        targetPlayerIds: [roller.id],
      });
    }
  }

  // 8. Autres Doubles (2-2, 4-4, 5-5, 6-6) -> Distribution de gorgées
  if (isDouble && d1 !== 1 && d1 !== 3) {
    effects.push({
      id: `double_${d1}`,
      type: 'double',
      title: `Distribue ${d1} gorgées`,
      detail: '',
      sips: d1,
      targetPlayerIds: [],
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
      detail: '',
      sips: 0,
      targetPlayerIds: [],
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

export function loadPersistedState(): PersistedGameState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedGameState;
    if (!parsed || !Array.isArray(parsed.players) || parsed.players.length < 2) {
      return null;
    }
    const isUntouchedLegacyDefaults =
      parsed.phase === 'SETUP' &&
      (parsed.round ?? 0) === 0 &&
      parsed.players.length === LEGACY_DEFAULT_PLAYER_NAMES.length &&
      parsed.players.every((p, idx) => p.name === LEGACY_DEFAULT_PLAYER_NAMES[idx]);

    return {
      ...parsed,
      players: isUntouchedLegacyDefaults
        ? DEFAULT_PLAYER_NAMES.map((n) => createPlayer(n))
        : parsed.players,
      houseRules: {
        ...DEFAULT_HOUSE_RULES,
        ...(parsed.houseRules ?? {}),
      },
      customRules: Array.isArray(parsed.customRules) ? parsed.customRules : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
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
