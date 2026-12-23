/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FlipVertical2,
  LogOut,
  RotateCcw,
} from 'lucide-react';
import {
  DEFAULT_HOUSE_RULES,
  DEFAULT_PLAYER_NAMES,
  GamePhase,
  HouseRules,
  Player,
  RollEffect,
  RollEvaluation,
  RollHistoryEntry,
  createPlayer,
  evaluateGameRoll,
  evaluateTrimanPickRoll,
  loadPersistedState,
  rollRandomDice,
  savePersistedState,
} from './game/trimanEngine';
import {
  playChugChime,
  playDiceRollSound,
  playDoubleChime,
  playPassTurnSound,
  playTrimanChime,
  triggerTapHaptic,
} from './utils/sound';
import { AppHeader, MobileBottomBar, MobileNavTab } from './components/AppNavbar';
import { SetupScreen } from './components/SetupScreen';
import { OnlineLobby } from './components/OnlineLobby';
import { GameTable, preloadDiceTray } from './components/GameTable';
import { PlayersPanel } from './components/PlayersPanel';
import { RulesPanel } from './components/RulesPanel';
import { StatsPanel } from './components/StatsPanel';
import {
  MobilePWAInstallPopup,
  OfflineIndicator,
  PWAUpdateToast,
} from './components/PWAControls';
import { useWakeLock } from './hooks/useWakeLock';
import { useOnlineRoom } from './hooks/useOnlineRoom';
import { isValidRoomCode, normalizeRoomCode } from './game/roomProtocol';
import { translateOnlineError, useI18n } from './i18n';

type MobileTab = MobileNavTab;
type DesktopSideTab = 'players' | 'rules' | 'stats';

function hasRoomInviteInUrl(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = new URLSearchParams(window.location.search).get('room') ?? '';
    return isValidRoomCode(normalizeRoomCode(raw));
  } catch {
    return false;
  }
}

export default function App() {
  const { locale, t } = useI18n();
  const initial = useRef(loadPersistedState());

  const [phase, setPhase] = useState<GamePhase>(() =>
    hasRoomInviteInUrl() ? 'SETUP' : initial.current?.phase ?? 'SETUP'
  );
  const [players, setPlayers] = useState<Player[]>(
    initial.current?.players ?? DEFAULT_PLAYER_NAMES.map((n) => createPlayer(n))
  );
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState<number>(
    initial.current?.currentPlayerIndex ?? 0
  );
  const [trimanId, setTrimanId] = useState<string | null>(
    initial.current?.trimanId ?? null
  );
  const [round, setRound] = useState<number>(initial.current?.round ?? 0);
  const [dice, setDice] = useState<[number, number]>(
    initial.current?.lastDice ?? [3, 4]
  );
  const [history, setHistory] = useState<RollHistoryEntry[]>(
    initial.current?.history ?? []
  );
  const [houseRules, setHouseRules] = useState<HouseRules>(
    initial.current?.houseRules ?? DEFAULT_HOUSE_RULES
  );

  // Live 3D animation & turn resolution state (Local mode)
  const [isRolling, setIsRolling] = useState(false);
  const [rollTrigger, setRollTrigger] = useState(0);
  const [lastPickEffect, setLastPickEffect] = useState<RollEffect | null>(null);
  const [lastEvaluation, setLastEvaluation] = useState<RollEvaluation | null>(null);
  const [pendingDistributeSips, setPendingDistributeSips] = useState(0);
  const [pendingSlowestPrompt, setPendingSlowestPrompt] = useState<string | null>(null);

  const [mobileTab, setMobileTab] = useState<MobileTab>('table');
  const [desktopSideTab, setDesktopSideTab] = useState<DesktopSideTab>('players');
  const [faceToFace, setFaceToFace] = useState(false);
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);

  // Online multiplayer room state (100% Cloudflare Workers + Durable Objects)
  const online = useOnlineRoom(houseRules.soundEnabled);
  const onlineState = online.displayState;
  const isOnlineActive = Boolean(onlineState && online.youId);
  const isOnlineLobby = Boolean(isOnlineActive && onlineState?.phase === 'LOBBY');
  const isOnlineGame = Boolean(isOnlineActive && onlineState && onlineState.phase !== 'LOBBY');

  // Keep mobile screen awake while a game or lobby is active
  useWakeLock(isOnlineActive || phase !== 'SETUP');

  const rollTimerRef = useRef<number | null>(null);
  const lastShakeRef = useRef<number>(0);

  // Persist local game state for offline resilience
  useEffect(() => {
    savePersistedState({
      phase,
      players,
      currentPlayerIndex: Math.min(currentPlayerIndex, Math.max(0, players.length - 1)),
      trimanId,
      round,
      lastDice: dice,
      history: history.slice(0, 50),
      houseRules,
    });
  }, [phase, players, currentPlayerIndex, trimanId, round, dice, history, houseRules]);

  // Clean up pending roll timers on unmount
  useEffect(() => {
    return () => {
      if (rollTimerRef.current !== null) {
        window.clearTimeout(rollTimerRef.current);
      }
    };
  }, []);

  // Preload 3D dice chunk off the critical path while setting up or waiting in lobby
  useEffect(() => {
    if (phase !== 'SETUP' && !isOnlineLobby) return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(() => preloadDiceTray(), { timeout: 1500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => preloadDiceTray(), 600);
    return () => window.clearTimeout(timer);
  }, [phase, isOnlineLobby]);

  // Reset mobile tab to dice table when transitioning from Online Lobby into game
  const prevOnlinePhaseRef = useRef(onlineState?.phase ?? null);
  useEffect(() => {
    const nextPhase = onlineState?.phase ?? null;
    if (prevOnlinePhaseRef.current === 'LOBBY' && nextPhase && nextPhase !== 'LOBBY') {
      setMobileTab('table');
    }
    prevOnlinePhaseRef.current = nextPhase;
  }, [onlineState?.phase]);

  // Clear residual iOS Safari keyboard scroll offset when entering the full-viewport game shell
  useEffect(() => {
    if (!isOnlineGame && phase === 'SETUP') return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.scrollTo(0, 0);
  }, [phase, isOnlineGame]);

  const safeIndex = Math.min(currentPlayerIndex, Math.max(0, players.length - 1));
  const currentPlayer = players[safeIndex];

  const clearPendingResolvers = () => {
    setPendingDistributeSips(0);
    setPendingSlowestPrompt(null);
  };

  const applyRollResult = useCallback(
    (d1: number, d2: number) => {
      setDice([d1, d2]);

      if (phase === 'PICK_TRIMAN') {
        const roller = players[safeIndex];
        const res = evaluateTrimanPickRoll(d1, d2, roller, houseRules);
        setLastPickEffect(res.effect);

        if (res.isTriman) {
          playTrimanChime(houseRules.soundEnabled);
          setTrimanId(roller.id);
          setPlayers((prev) =>
            prev.map((p) =>
              p.id === roller.id
                ? {
                    ...p,
                    sipsTaken: p.sipsTaken + 1,
                    trimanCount: p.trimanCount + 1,
                    rollsCount: p.rollsCount + 1,
                  }
                : p
            )
          );
          setPhase('PLAYING');
          setLastEvaluation(null);
          setCurrentPlayerIndex((safeIndex + 1) % players.length);
          setRound((r) => r + 1);
          setHistory((prev) => [
            {
              id: `h_${Date.now()}`,
              round: round + 1,
              rollerId: roller.id,
              rollerName: roller.name,
              dice: [d1, d2],
              summary: `${roller.name} devient Triman !`,
              keepsDice: false,
              timestamp: Date.now(),
              eventKind: 'triman_crowned',
            },
            ...prev,
          ]);
        } else {
          playPassTurnSound(houseRules.soundEnabled);
          setPlayers((prev) =>
            prev.map((p) =>
              p.id === roller.id ? { ...p, rollsCount: p.rollsCount + 1 } : p
            )
          );
          setCurrentPlayerIndex((safeIndex + 1) % players.length);
        }
        return;
      }

      // Main PLAYING phase
      const roller = players[safeIndex];
      const evaluation = evaluateGameRoll(
        d1,
        d2,
        players,
        safeIndex,
        trimanId,
        houseRules
      );

      setLastEvaluation(evaluation);
      const nextRound = round + 1;
      setRound(nextRound);

      // Play contextual sound & score haptic feedback
      const hasChug = evaluation.effects.some(
        (e) => e.type === 'triman_chug' || e.type === 'roller_chug'
      );
      const hasTriman = evaluation.effects.some(
        (e) => e.type === 'triman_drink' || e.type === 'triman_free'
      );
      const hasCelebration = evaluation.effects.some(
        (e) => e.type === 'double' || e.type === 'everyone' || e.type === 'fingers'
      );
      if (hasChug) {
        playChugChime(houseRules.soundEnabled);
      } else if (hasCelebration) {
        playDoubleChime(houseRules.soundEnabled);
      } else if (hasTriman) {
        playTrimanChime(houseRules.soundEnabled);
      } else if (!evaluation.keepsDice) {
        playPassTurnSound(houseRules.soundEnabled);
      } else {
        playTrimanChime(houseRules.soundEnabled);
      }

      // Apply immediate sip counts and roller stats
      setPlayers((prev) =>
        prev.map((p) => {
          const addedSips = evaluation.immediateSipsByPlayer[p.id] ?? 0;
          const isRoller = p.id === roller.id;
          return {
            ...p,
            sipsTaken: p.sipsTaken + addedSips,
            rollsCount: p.rollsCount + (isRoller ? 1 : 0),
            doublesCount: p.doublesCount + (isRoller && evaluation.isDouble ? 1 : 0),
          };
        })
      );

      // Set optional pending interactive resolvers if triggered
      const doubleEffect = evaluation.effects.find((e) => e.pendingAction === 'distribute');
      const freeTrimanEffect = evaluation.effects.find((e) => e.type === 'triman_free');
      const slowestEffect = evaluation.effects.find(
        (e) => e.pendingAction === 'pick_slowest'
      );

      if (houseRules.distributionPopupEnabled) {
        setPendingDistributeSips(doubleEffect ? doubleEffect.sips : 0);
        setPendingSlowestPrompt(
          slowestEffect ? slowestEffect.slowestPrompt ?? 'Dernier joueur' : null
        );
      } else {
        setPendingDistributeSips(0);
        setPendingSlowestPrompt(null);
      }

      if (freeTrimanEffect) {
        const extraList = evaluation.effects.filter((e) => e.type !== 'triman_free');
        const extraEffects = extraList.map((e) => e.title);
        setTrimanId(null);
        setPhase('PICK_TRIMAN');
        setLastPickEffect({
          id: 'triman_freed_pick',
          type: 'triman_free',
          title: `${roller.name} se libère`,
          detail:
            extraEffects.length > 0
              ? `${extraEffects.join(' · ')} · Prochain 3 = Triman`
              : 'Prochain 3 = Triman',
          sips: 0,
          targetName: roller.name,
          extraEffects: extraList,
        });
        setCurrentPlayerIndex((safeIndex + 1) % players.length);
      } else if (!evaluation.keepsDice) {
        setCurrentPlayerIndex((safeIndex + 1) % players.length);
      }

      // Record concise history summary
      const summary = evaluation.effects.map((e) => e.title).join(' · ');
      setHistory((prev) => [
        {
          id: `h_${Date.now()}`,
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
        ...prev.slice(0, 49),
      ]);
    },
    [phase, players, safeIndex, trimanId, houseRules, round]
  );

  const handleRollLocal = useCallback(() => {
    if (isRolling || phase === 'SETUP') return;

    // Auto-skip optional tracking prompts when the player rolls again
    if (pendingDistributeSips > 0) setPendingDistributeSips(0);
    if (pendingSlowestPrompt) setPendingSlowestPrompt(null);

    const [d1, d2] = rollRandomDice();
    playDiceRollSound(houseRules.soundEnabled);
    setDice([d1, d2]);
    setRollTrigger((c) => c + 1);
    setIsRolling(true);

    rollTimerRef.current = window.setTimeout(() => {
      setIsRolling(false);
      applyRollResult(d1, d2);
    }, 890);
  }, [
    isRolling,
    pendingDistributeSips,
    pendingSlowestPrompt,
    phase,
    houseRules.soundEnabled,
    applyRollResult,
  ]);

  // Unified game state values across Local & Online modes
  const onlineSafeIndex = onlineState
    ? Math.min(onlineState.currentPlayerIndex, Math.max(0, onlineState.players.length - 1))
    : 0;
  const onlineActivePlayer = onlineState?.players[onlineSafeIndex] ?? null;
  const isOnlineHost = Boolean(isOnlineActive && onlineState?.hostId === online.youId);
  const isOnlineYouTurn = Boolean(
    isOnlineGame && onlineActivePlayer && onlineActivePlayer.id === online.youId
  );
  const canRollNow = isOnlineGame
    ? !online.isRolling && online.status === 'connected'
    : phase !== 'SETUP' && !isRolling;

  const handleActiveRoll = useCallback(() => {
    if (!canRollNow) return;
    if (isOnlineGame) {
      online.rollDice();
    } else {
      handleRollLocal();
    }
  }, [canRollNow, isOnlineGame, online, handleRollLocal]);

  // Desktop Spacebar shortcut for fast table play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!canRollNow) return;
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      e.preventDefault();
      handleActiveRoll();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canRollNow, handleActiveRoll]);

  // Mobile Shake-to-Roll via DeviceMotionEvent
  useEffect(() => {
    if (!houseRules.shakeToRoll || !canRollNow) return;

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc) return;
      const total = Math.abs(acc.x ?? 0) + Math.abs(acc.y ?? 0) + Math.abs(acc.z ?? 0);
      const now = Date.now();
      if (total > 32 && now - lastShakeRef.current > 1200) {
        lastShakeRef.current = now;
        handleActiveRoll();
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => window.removeEventListener('devicemotion', handleMotion);
  }, [houseRules.shakeToRoll, canRollNow, handleActiveRoll]);

  // Connected map for PlayersPanel in Online Mode
  const connectedMap = useMemo(() => {
    if (!onlineState) return undefined;
    const map: Record<string, boolean> = {};
    for (const p of onlineState.players) {
      map[p.id] = p.connected;
    }
    return map;
  }, [onlineState]);

  // Launch handlers from Setup (Local)
  const cleanPlayersForStart = () =>
    players
      .map((p) => ({ ...p, name: p.name.trim() }))
      .filter((p) => p.name.length > 0)
      .map((p) => ({
        ...p,
        sipsTaken: 0,
        sipsGiven: 0,
        rollsCount: 0,
        trimanCount: 0,
        doublesCount: 0,
      }));

  const handleStartPickTriman = () => {
    const cleaned = cleanPlayersForStart();
    if (cleaned.length < 2) return;
    setPlayers(cleaned);
    setCurrentPlayerIndex(0);
    setTrimanId(null);
    setRound(0);
    setHistory([]);
    setLastEvaluation(null);
    setLastPickEffect(null);
    clearPendingResolvers();
    setPhase('PICK_TRIMAN');
    setMobileTab('table');
  };

  const handleBackToSetup = () => {
    clearPendingResolvers();
    setPhase('SETUP');
  };

  const handleConfirmDistributionLocal = (allocations: Record<string, number>) => {
    const totalGiven = Object.values(allocations).reduce((sum, n) => sum + n, 0);
    if (totalGiven > 0) {
      setPlayers((prev) =>
        prev.map((p) => ({
          ...p,
          sipsTaken: p.sipsTaken + (allocations[p.id] ?? 0),
          sipsGiven: p.sipsGiven + (p.id === currentPlayer.id ? totalGiven : 0),
        }))
      );
    }
    setPendingDistributeSips(0);
  };

  const handlePickSlowestLocal = (loserId: string) => {
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === loserId ? { ...p, sipsTaken: p.sipsTaken + 1 } : p
      )
    );
    setPendingSlowestPrompt(null);
  };

  const handleResetScoresLocal = () => {
    setPlayers((prev) =>
      prev.map((p) => ({
        ...p,
        sipsTaken: 0,
        sipsGiven: 0,
        rollsCount: 0,
        doublesCount: 0,
        trimanCount: p.id === trimanId ? 1 : 0,
      }))
    );
    setRound(0);
    setHistory([]);
    setLastEvaluation(null);
  };

  const handleCopyRoomInvite = async () => {
    if (!onlineState) return;
    triggerTapHaptic(houseRules.soundEnabled);
    const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${onlineState.roomCode}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedRoomCode(true);
      window.setTimeout(() => setCopiedRoomCode(false), 2000);
    } catch {
      // ignore
    }
  };

  // Online Waiting Lobby view
  if (isOnlineLobby && onlineState && online.youId) {
    return (
      <>
        <OfflineIndicator />
        <PWAUpdateToast />
        <OnlineLobby
          state={onlineState}
          youId={online.youId}
          status={online.status}
          soundEnabled={houseRules.soundEnabled}
          onStartGame={online.startGame}
          onMovePlayer={online.movePlayer}
          onKickPlayer={online.kickPlayer}
          onLeave={online.leaveRoom}
        />
        <MobilePWAInstallPopup hasBottomNav={false} />
      </>
    );
  }

  // Setup Screen (Local or Online Join/Create)
  if (!isOnlineGame && phase === 'SETUP') {
    return (
      <>
        <OfflineIndicator />
        <PWAUpdateToast />
        <SetupScreen
          players={players}
          onChangePlayers={setPlayers}
          onStartPickTriman={handleStartPickTriman}
          onlineStatus={online.status}
          onlineError={translateOnlineError(online.error, locale)}
          onClearOnlineError={online.clearError}
          onCreateOnlineRoom={online.createRoom}
          onJoinOnlineRoom={online.joinRoom}
          soundEnabled={houseRules.soundEnabled}
        />
        <MobilePWAInstallPopup hasBottomNav={false} />
      </>
    );
  }

  // Active Game State (Unified Local or Online)
  const activePhase: GamePhase =
    isOnlineGame && onlineState
      ? onlineState.phase === 'PICK_TRIMAN'
        ? 'PICK_TRIMAN'
        : 'PLAYING'
      : phase;
  const activePlayers: Player[] =
    isOnlineGame && onlineState ? onlineState.players : players;
  const activeIndex = isOnlineGame ? onlineSafeIndex : safeIndex;
  const activeTrimanId =
    isOnlineGame && onlineState ? onlineState.trimanId : trimanId;
  const activeRound = isOnlineGame && onlineState ? onlineState.round : round;
  const activeDice = isOnlineGame ? online.liveDice : dice;
  const activeRollTrigger = isOnlineGame ? online.rollTrigger : rollTrigger;
  const activeIsRolling = isOnlineGame ? online.isRolling : isRolling;
  const activeLastPickEffect =
    isOnlineGame && onlineState ? onlineState.lastPickEffect : lastPickEffect;
  const activeLastEvaluation =
    isOnlineGame && onlineState ? onlineState.lastEvaluation : lastEvaluation;
  const activePendingDistributeSips =
    isOnlineGame && onlineState
      ? onlineState.pendingDistributeSips
      : pendingDistributeSips;
  const activePendingSlowestPrompt =
    isOnlineGame && onlineState
      ? onlineState.pendingSlowestPrompt
      : pendingSlowestPrompt;
  const activeHistory = isOnlineGame && onlineState ? onlineState.history : history;
  const activeHouseRules: HouseRules =
    isOnlineGame && onlineState
      ? {
          ...DEFAULT_HOUSE_RULES,
          ...onlineState.houseRules,
          soundEnabled: houseRules.soundEnabled,
          shakeToRoll: houseRules.shakeToRoll,
        }
      : houseRules;

  const pendingOwnerId =
    isOnlineGame && onlineState
      ? onlineState.pendingDistributeSips > 0
        ? onlineState.pendingDistributeByPlayerId
        : onlineState.pendingSlowestByPlayerId
      : null;
  const canResolvePending = isOnlineGame
    ? Boolean(pendingOwnerId === online.youId || isOnlineHost)
    : true;
  const pendingResolverOwnerName = pendingOwnerId
    ? activePlayers.find((p) => p.id === pendingOwnerId)?.name ?? null
    : null;
  const pokeTargetId = isOnlineGame
    ? pendingOwnerId ?? onlineActivePlayer?.id ?? null
    : null;
  const pokeTargetName = pokeTargetId
    ? activePlayers.find((p) => p.id === pokeTargetId)?.name ?? null
    : null;
  const canPokeNow = Boolean(
    isOnlineGame &&
      online.status === 'connected' &&
      !online.isRolling &&
      pokeTargetId &&
      pokeTargetId !== online.youId
  );
  const isPokeForYou = Boolean(
    isOnlineGame && online.incomingPoke && online.incomingPoke.targetId === online.youId
  );

  const handleUpdateRules = (patch: Partial<HouseRules>) => {
    const localPatch: Partial<HouseRules> = {};
    if (typeof patch.soundEnabled === 'boolean') {
      localPatch.soundEnabled = patch.soundEnabled;
    }
    if (typeof patch.shakeToRoll === 'boolean') {
      localPatch.shakeToRoll = patch.shakeToRoll;
    }

    if (isOnlineGame) {
      if (Object.keys(localPatch).length > 0) {
        setHouseRules((prev) => ({ ...prev, ...localPatch }));
      }
      const sharedPatch: Partial<HouseRules> = {};
      if (typeof patch.trimanFreesOnThree === 'boolean') {
        sharedPatch.trimanFreesOnThree = patch.trimanFreesOnThree;
      }
      if (typeof patch.sumThreeCounts === 'boolean') {
        sharedPatch.sumThreeCounts = patch.sumThreeCounts;
      }
      if (patch.elevenRule === 'roller' || patch.elevenRule === 'nose') {
        sharedPatch.elevenRule = patch.elevenRule;
      }
      if (typeof patch.distributionPopupEnabled === 'boolean') {
        sharedPatch.distributionPopupEnabled = patch.distributionPopupEnabled;
      }
      if (Object.keys(sharedPatch).length > 0 && isOnlineHost) {
        online.updateRules(sharedPatch);
      }
    } else {
      if (patch.distributionPopupEnabled === false) {
        clearPendingResolvers();
      }
      setHouseRules((prev) => ({ ...prev, ...patch }));
    }
  };

  return (
    <div className="fixed inset-0 bg-[#040F0A] text-[#F3EFE4] flex flex-col overflow-hidden">
      <OfflineIndicator />
      <PWAUpdateToast />
      <MobilePWAInstallPopup hasBottomNav />

      <AppHeader
        onBrandClick={() => {
          triggerTapHaptic(houseRules.soundEnabled);
          setMobileTab('table');
        }}
        hideInstallOnMobile
        actions={
          isOnlineGame && onlineState ? (
            <>
              <button
                type="button"
                onClick={handleCopyRoomInvite}
                aria-label={t.copyRoomInviteAria(onlineState.roomCode)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#B5882C]/15 px-2.5 sm:px-3 font-mono text-xs font-bold tracking-[0.12em] text-[#B5882C] ring-1 ring-[#B5882C]/30 hover:bg-[#B5882C]/22 active:scale-[0.96] transition-all whitespace-nowrap shrink-0"
              >
                {copiedRoomCode ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#4EC592] shrink-0" aria-hidden="true" />
                    <span className="font-sans tracking-normal text-[#4EC592]">{t.copied}</span>
                  </>
                ) : (
                  <>
                    <span>{onlineState.roomCode}</span>
                    <Copy className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerTapHaptic(houseRules.soundEnabled);
                  online.leaveRoom();
                }}
                aria-label={t.leaveRoomAria}
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 sm:px-3 text-xs font-semibold text-[#F3EFE4] ring-1 ring-white/[0.1] hover:bg-white/[0.11] active:scale-[0.96] transition-all whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{t.leaveRoom}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  triggerTapHaptic(houseRules.soundEnabled);
                  setFaceToFace((v) => !v);
                  setMobileTab('table');
                }}
                aria-pressed={faceToFace}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 sm:px-3 text-xs font-semibold transition-all active:scale-[0.96] whitespace-nowrap shrink-0 ${
                  faceToFace
                    ? 'bg-[#B5882C] text-[#040F0A]'
                    : 'bg-white/[0.06] text-[#F3EFE4] ring-1 ring-white/[0.1] hover:bg-white/[0.11]'
                }`}
              >
                <FlipVertical2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t.faceToFace}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerTapHaptic(houseRules.soundEnabled);
                  handleBackToSetup();
                }}
                aria-label={t.newGameAria}
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 sm:px-3 text-xs font-semibold text-[#F3EFE4] ring-1 ring-white/[0.1] hover:bg-white/[0.11] active:scale-[0.96] transition-all whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{t.newGame}</span>
              </button>
            </>
          )
        }
      />

      {/* Main Content */}
      <main
        className={`mx-auto w-full max-w-6xl flex-1 min-h-0 flex flex-col pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-2.5 pb-3 sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))] sm:pt-3.5 sm:pb-4 lg:py-5 lg:pb-6 lg:overflow-hidden ${
          mobileTab === 'table'
            ? 'overflow-hidden'
            : 'overflow-y-auto overscroll-y-contain'
        }`}
      >
        {isOnlineGame && online.status === 'reconnecting' && (
          <div className="mb-2 shrink-0 rounded-xl bg-[#B5882C]/14 px-3.5 py-2 text-center text-xs font-medium text-[#B5882C] ring-1 ring-[#B5882C]/30">
            {t.reconnectingBanner}
          </div>
        )}

        <div
          className={`flex flex-col lg:flex-1 lg:min-h-0 lg:grid lg:grid-cols-12 lg:gap-6 ${
            mobileTab === 'table' ? 'flex-1 min-h-0' : 'shrink-0'
          }`}
        >
          {/* Dominant Game Table Column */}
          <div
            className={`lg:col-span-7 flex-1 min-h-0 flex-col ${
              mobileTab === 'table' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <GameTable
              phase={activePhase}
              players={activePlayers}
              currentPlayerIndex={activeIndex}
              trimanId={activeTrimanId}
              round={activeRound}
              dice={activeDice}
              rollTrigger={activeRollTrigger}
              isRolling={activeIsRolling}
              faceToFace={isOnlineGame ? false : faceToFace}
              lastPickEffect={activeLastPickEffect}
              lastEvaluation={activeLastEvaluation}
              pendingDistributeSips={activePendingDistributeSips}
              pendingSlowestPrompt={activePendingSlowestPrompt}
              hiddenOnMobile={mobileTab !== 'table'}
              soundEnabled={houseRules.soundEnabled}
              canRoll={canRollNow}
              canShowTapHint={!isOnlineGame || isOnlineYouTurn}
              canResolvePending={canResolvePending}
              pendingResolverOwnerName={pendingResolverOwnerName}
              isYouTurn={isOnlineYouTurn}
              canPoke={canPokeNow}
              pokeOnCooldown={online.pokeOnCooldown}
              pokeTargetName={pokeTargetName}
              incomingPoke={isOnlineGame ? online.incomingPoke : null}
              isPokeForYou={isPokeForYou}
              onPoke={isOnlineGame ? online.pokeCurrentPlayer : undefined}
              onDismissPoke={isOnlineGame ? online.dismissPoke : undefined}
              onRollVirtual={handleActiveRoll}
              onConfirmDistribution={
                isOnlineGame ? online.distributeSips : handleConfirmDistributionLocal
              }
              onPickSlowest={
                isOnlineGame
                  ? (id) => online.pickSlowest(id)
                  : handlePickSlowestLocal
              }
              onSkipSlowest={
                isOnlineGame
                  ? () => online.pickSlowest(null)
                  : () => setPendingSlowestPrompt(null)
              }
            />
          </div>

          {/* Right Panel (Desktop) / Tab Views (Mobile) */}
          <aside
            className={`lg:col-span-5 lg:max-h-full lg:overflow-y-auto rounded-2xl glass-surface ring-1 ring-[#B5882C]/16 p-4 sm:p-5 shrink-0 ${
              mobileTab === 'table' ? 'hidden lg:block' : 'block animate-verdict-enter'
            }`}
          >
            {/* Single desktop segmented tab switcher */}
            <div className="hidden lg:grid grid-cols-3 gap-1 rounded-xl bg-[#040D09]/75 ring-1 ring-white/[0.06] p-1 mb-4">
              {(
                [
                  { id: 'players', label: t.navPlayers },
                  { id: 'rules', label: t.navRules },
                  { id: 'stats', label: t.navStats },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    triggerTapHaptic(houseRules.soundEnabled);
                    setDesktopSideTab(tab.id);
                  }}
                  className={`min-h-[34px] rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                    desktopSideTab === tab.id
                      ? 'bg-[#B5882C]/16 text-[#B5882C] ring-1 ring-[#B5882C]/28'
                      : 'text-[#9AB5A6] hover:text-[#F3EFE4]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div
              className={
                mobileTab === 'players'
                  ? 'block'
                  : desktopSideTab === 'players'
                  ? 'hidden lg:block'
                  : 'hidden'
              }
            >
              <PlayersPanel
                players={activePlayers}
                currentPlayerIndex={activeIndex}
                trimanId={activeTrimanId}
                onlineMode={isOnlineGame}
                isHost={isOnlineHost}
                hostId={onlineState?.hostId ?? null}
                youId={online.youId}
                connectedMap={connectedMap}
                onBackToLobby={isOnlineGame ? online.backToLobby : undefined}
                onAddPlayer={(name) =>
                  setPlayers((prev) => [...prev, createPlayer(name)])
                }
                onRemovePlayer={(id) => {
                  if (isOnlineGame) {
                    online.kickPlayer(id);
                    return;
                  }
                  setPlayers((prev) => {
                    if (prev.length <= 2) return prev;
                    const next = prev.filter((p) => p.id !== id);
                    if (trimanId === id) {
                      setTrimanId(next[0].id);
                    }
                    return next;
                  });
                }}
                onSetTriman={(id) => {
                  if (isOnlineGame) {
                    online.setTriman(id);
                    return;
                  }
                  setTrimanId(id);
                  if (phase === 'PICK_TRIMAN') setPhase('PLAYING');
                  setPlayers((prev) =>
                    prev.map((p) =>
                      p.id === id ? { ...p, trimanCount: p.trimanCount + 1 } : p
                    )
                  );
                }}
                onSelectTurn={(index) => {
                  if (isOnlineGame) {
                    online.selectTurn(index);
                  } else {
                    setCurrentPlayerIndex(index);
                  }
                  setMobileTab('table');
                }}
              />
            </div>

            <div
              className={
                mobileTab === 'rules'
                  ? 'block'
                  : desktopSideTab === 'rules'
                  ? 'hidden lg:block'
                  : 'hidden'
              }
            >
              <RulesPanel
                houseRules={activeHouseRules}
                canEditSharedRules={!isOnlineGame || isOnlineHost}
                onUpdateHouseRules={handleUpdateRules}
              />
            </div>

            <div
              className={
                mobileTab === 'stats'
                  ? 'block'
                  : desktopSideTab === 'stats'
                  ? 'hidden lg:block'
                  : 'hidden'
              }
            >
              <StatsPanel
                players={activePlayers}
                trimanId={activeTrimanId}
                round={activeRound}
                history={activeHistory}
                canReset={!isOnlineGame || isOnlineHost}
                onResetScores={
                  isOnlineGame ? online.resetScores : handleResetScoresLocal
                }
              />
            </div>
          </aside>
        </div>
      </main>

      <MobileBottomBar
        activeTab={mobileTab}
        onSelectTab={setMobileTab}
        soundEnabled={houseRules.soundEnabled}
      />
    </div>
  );
}
