/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, BookOpen, Dices, FlipVertical2, RotateCcw, Users } from 'lucide-react';
import {
  CustomPartyRule,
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
  playDiceRollSound,
  playDoubleChime,
  playPassTurnSound,
  playTrimanChime,
} from './utils/sound';
import { AppLogo } from './components/AppLogo';
import { SetupScreen } from './components/SetupScreen';
import { GameTable, preloadDiceTray } from './components/GameTable';
import { PlayersPanel } from './components/PlayersPanel';
import { RulesPanel } from './components/RulesPanel';
import { StatsPanel } from './components/StatsPanel';
import { MobilePWAInstallPopup, OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { useWakeLock } from './hooks/useWakeLock';

type MobileTab = 'table' | 'players' | 'rules' | 'stats';
type DesktopSideTab = 'players' | 'rules' | 'stats';

export default function App() {
  const initial = useRef(loadPersistedState());

  const [phase, setPhase] = useState<GamePhase>(initial.current?.phase ?? 'SETUP');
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
  const [customRules, setCustomRules] = useState<CustomPartyRule[]>(
    initial.current?.customRules ?? []
  );
  const [houseRules, setHouseRules] = useState<HouseRules>(
    initial.current?.houseRules ?? DEFAULT_HOUSE_RULES
  );

  // Live 3D animation & turn resolution state
  const [isRolling, setIsRolling] = useState(false);
  const [rollTrigger, setRollTrigger] = useState(0);
  const [lastPickEffect, setLastPickEffect] = useState<RollEffect | null>(null);
  const [lastEvaluation, setLastEvaluation] = useState<RollEvaluation | null>(null);
  const [pendingDistributeSips, setPendingDistributeSips] = useState(0);
  const [pendingSlowestPrompt, setPendingSlowestPrompt] = useState<string | null>(null);

  const [mobileTab, setMobileTab] = useState<MobileTab>('table');
  const [desktopSideTab, setDesktopSideTab] = useState<DesktopSideTab>('players');
  const [faceToFace, setFaceToFace] = useState(false);

  // Keep mobile screen awake while a game is active
  useWakeLock(phase !== 'SETUP');

  const rollTimerRef = useRef<number | null>(null);
  const lastShakeRef = useRef<number>(0);

  // Persist game state locally for offline resilience
  useEffect(() => {
    savePersistedState({
      phase,
      players,
      currentPlayerIndex: Math.min(currentPlayerIndex, Math.max(0, players.length - 1)),
      trimanId,
      round,
      lastDice: dice,
      history: history.slice(0, 50),
      customRules,
      houseRules,
    });
  }, [phase, players, currentPlayerIndex, trimanId, round, dice, history, customRules, houseRules]);

  // Clean up pending roll timers on unmount
  useEffect(() => {
    return () => {
      if (rollTimerRef.current !== null) {
        window.clearTimeout(rollTimerRef.current);
      }
    };
  }, []);

  // Preload 3D dice chunk off the critical path while user sets up players
  useEffect(() => {
    if (phase !== 'SETUP') return;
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
  }, [phase]);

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

      // Play contextual sound feedback
      const hasTriman = evaluation.effects.some(
        (e) =>
          e.type === 'triman_drink' ||
          e.type === 'triman_free' ||
          e.type === 'triman_chug'
      );
      const hasCelebration = evaluation.effects.some(
        (e) =>
          e.type === 'double' ||
          e.type === 'everyone' ||
          e.type === 'triman_chug' ||
          e.type === 'roller_chug' ||
          e.type === 'fingers'
      );
      if (hasCelebration) {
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

      setPendingDistributeSips(doubleEffect ? doubleEffect.sips : 0);
      setPendingSlowestPrompt(
        slowestEffect ? slowestEffect.slowestPrompt ?? 'Dernier joueur' : null
      );

      if (freeTrimanEffect) {
        const extraEffects = evaluation.effects
          .filter((e) => e.type !== 'triman_free')
          .map((e) => e.title);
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
        });
        setCurrentPlayerIndex((safeIndex + 1) % players.length);
      } else if (!evaluation.keepsDice) {
        // Advance turn if nothing happened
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
        },
        ...prev.slice(0, 49),
      ]);
    },
    [phase, players, safeIndex, trimanId, houseRules, round]
  );

  const handleRollVirtual = useCallback(() => {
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

  // Desktop Spacebar shortcut for fast table play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase === 'SETUP') return;
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      e.preventDefault();
      handleRollVirtual();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, handleRollVirtual]);

  // Mobile Shake-to-Roll via DeviceMotionEvent
  useEffect(() => {
    if (!houseRules.shakeToRoll || phase === 'SETUP') return;

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc) return;
      const total = Math.abs(acc.x ?? 0) + Math.abs(acc.y ?? 0) + Math.abs(acc.z ?? 0);
      const now = Date.now();
      if (total > 32 && now - lastShakeRef.current > 1200) {
        lastShakeRef.current = now;
        handleRollVirtual();
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => window.removeEventListener('devicemotion', handleMotion);
  }, [houseRules.shakeToRoll, phase, handleRollVirtual]);

  // Launch handlers from Setup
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

  const handleConfirmDistribution = (allocations: Record<string, number>) => {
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

  const handlePickSlowest = (loserId: string) => {
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === loserId ? { ...p, sipsTaken: p.sipsTaken + 1 } : p
      )
    );
    setPendingSlowestPrompt(null);
  };

  const handleAddCustomRule = (text: string, authorName: string) => {
    setCustomRules((prev) => [
      {
        id: `r_${Date.now().toString(36)}`,
        text,
        authorName,
        createdAt: Date.now(),
      },
      ...prev,
    ]);
  };

  const handleResetScores = () => {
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

  if (phase === 'SETUP') {
    return (
      <>
        <OfflineIndicator />
        <SetupScreen
          players={players}
          onChangePlayers={setPlayers}
          onStartPickTriman={handleStartPickTriman}
        />
        <MobilePWAInstallPopup hasBottomNav={false} />
      </>
    );
  }

  return (
    <div className="min-h-dvh lg:h-dvh text-[#F8F4E8] flex flex-col">
      <OfflineIndicator />
      <MobilePWAInstallPopup hasBottomNav />

      {/* Casino Lounge Header with Face-to-Face toggle & Dynamic Island safe area */}
      <header className="sticky top-0 z-30 shrink-0 bg-[#071610]/95 pt-safe px-safe backdrop-blur-md">
        <div className="mx-auto flex h-12 sm:h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          <button
            type="button"
            onClick={() => setMobileTab('table')}
            aria-label="Triman — Table de jeu"
            className="flex items-center gap-2 whitespace-nowrap shrink-0 text-left"
          >
            <AppLogo size="sm" />
            <span className="hidden min-[375px]:inline font-display text-base sm:text-lg font-extrabold tracking-tight text-[#F8F4E8]">
              Triman
            </span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => {
                setFaceToFace((v) => !v);
                setMobileTab('table');
              }}
              aria-pressed={faceToFace}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 sm:px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                faceToFace
                  ? 'bg-[#E6B84C] text-[#071610]'
                  : 'bg-[#0E291D] text-[#D3E2D9] ring-1 ring-[#E6B84C]/15 hover:bg-[#143928]'
              }`}
            >
              <FlipVertical2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Face à face</span>
            </button>

            <button
              type="button"
              onClick={handleBackToSetup}
              aria-label="Nouvelle partie"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#0E291D] px-2.5 sm:px-3 text-xs font-semibold text-[#D3E2D9] ring-1 ring-[#E6B84C]/15 hover:bg-[#143928] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Nouvelle</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 min-h-0 flex flex-col pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-2 pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))] sm:pt-3 lg:py-4 lg:pb-5">
        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 lg:gap-6">
          {/* Dominant Game Table Column */}
          <div
            className={`lg:col-span-7 flex-1 min-h-0 flex-col ${
              mobileTab === 'table' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <GameTable
              phase={phase}
              players={players}
              currentPlayerIndex={safeIndex}
              trimanId={trimanId}
              round={round}
              dice={dice}
              rollTrigger={rollTrigger}
              isRolling={isRolling}
              faceToFace={faceToFace}
              lastPickEffect={lastPickEffect}
              lastEvaluation={lastEvaluation}
              pendingDistributeSips={pendingDistributeSips}
              pendingSlowestPrompt={pendingSlowestPrompt}
              customRules={customRules}
              onRollVirtual={handleRollVirtual}
              onConfirmDistribution={handleConfirmDistribution}
              onPickSlowest={handlePickSlowest}
              onSkipSlowest={() => setPendingSlowestPrompt(null)}
            />
          </div>

          {/* Right Panel (Desktop) / Tab Views (Mobile) — frosted velvet emerald */}
          <aside
            className={`lg:col-span-5 lg:max-h-full lg:overflow-y-auto rounded-3xl casino-card ring-1 ring-[#E6B84C]/20 p-4 sm:p-5 ${
              mobileTab === 'table' ? 'hidden lg:block' : 'block animate-verdict-enter'
            }`}
          >
            {/* Single desktop tab switcher */}
            <div className="hidden lg:grid grid-cols-3 gap-1 rounded-2xl bg-[#081912] p-1 mb-4">
              {(
                [
                  { id: 'players', label: 'Joueurs' },
                  { id: 'rules', label: 'Règles' },
                  { id: 'stats', label: 'Stats' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDesktopSideTab(tab.id)}
                  className={`min-h-[36px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    desktopSideTab === tab.id
                      ? 'bg-[#16803C] text-white'
                      : 'text-[#89A896] hover:text-[#F8F4E8]'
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
                players={players}
                currentPlayerIndex={safeIndex}
                trimanId={trimanId}
                onAddPlayer={(name) => setPlayers((prev) => [...prev, createPlayer(name)])}
                onRemovePlayer={(id) => {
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
                  setTrimanId(id);
                  if (phase === 'PICK_TRIMAN') setPhase('PLAYING');
                  setPlayers((prev) =>
                    prev.map((p) =>
                      p.id === id ? { ...p, trimanCount: p.trimanCount + 1 } : p
                    )
                  );
                }}
                onSelectTurn={(index) => {
                  setCurrentPlayerIndex(index);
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
                houseRules={houseRules}
                customRules={customRules}
                currentRollerName={currentPlayer?.name ?? 'Table'}
                onUpdateHouseRules={(patch) =>
                  setHouseRules((prev) => ({ ...prev, ...patch }))
                }
                onAddCustomRule={handleAddCustomRule}
                onRemoveCustomRule={(id) =>
                  setCustomRules((prev) => prev.filter((r) => r.id !== id))
                }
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
                players={players}
                trimanId={trimanId}
                round={round}
                history={history}
                onResetScores={handleResetScores}
              />
            </div>
          </aside>
        </div>
      </main>

      {/* Floating Frosted-Glass Mobile Casino Dock */}
      <div className="fixed inset-x-0 bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))] z-40 lg:hidden pointer-events-none pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))]">
        <nav
          aria-label="Navigation"
          className="pointer-events-auto mx-auto w-full max-w-md rounded-[22px] bg-[#0A2016]/90 backdrop-blur-xl ring-1 ring-[#E6B84C]/24 shadow-[0_16px_40px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(230,184,76,0.16)] p-1.5"
        >
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'table', label: 'Jeu', icon: Dices },
                { id: 'players', label: 'Joueurs', icon: Users },
                { id: 'rules', label: 'Règles', icon: BookOpen },
                { id: 'stats', label: 'Stats', icon: BarChart3 },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = mobileTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMobileTab(id)}
                  className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-2xl transition-all active:scale-[0.96] ${
                    active
                      ? 'bg-[#E6B84C]/16 text-[#E6B84C] ring-1 ring-[#E6B84C]/30'
                      : 'text-[#84A492] hover:text-[#F8F4E8]'
                  }`}
                >
                  <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
                  <span className="text-[10px] font-semibold leading-none tracking-tight">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
