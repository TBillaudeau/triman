import React, { Suspense, lazy, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BellRing,
  Check,
  Crown,
  Hand,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import {
  GamePhase,
  Player,
  RollEffect,
  RollEvaluation,
} from '../game/trimanEngine';
import type { OnlinePokeEvent } from '../game/roomProtocol';
import type { ImpactTone } from './DiceTray3D';
import { triggerTapHaptic } from '../utils/sound';
import {
  formatEffectDetail,
  formatEffectTitle,
  formatSlowestPrompt,
  useI18n,
} from '../i18n';

const loadDiceTray = () => import('./DiceTray3D');
const DiceTray3D = lazy(loadDiceTray);

export const preloadDiceTray = () => {
  void loadDiceTray();
};

const DiceTrayFallback: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div
    className={`w-full flex-1 min-h-0 rounded-2xl bg-[#06130E] ring-1 ring-[#B5882C]/22 shadow-[0_18px_46px_rgba(0,0,0,0.48)] ${
      compact ? 'min-h-[140px] sm:min-h-[220px]' : 'min-h-[160px] sm:min-h-[260px]'
    }`}
  />
);

interface GameTableProps {
  phase: GamePhase;
  players: Player[];
  currentPlayerIndex: number;
  trimanId: string | null;
  round: number;
  dice: [number, number];
  rollTrigger: number;
  isRolling: boolean;
  faceToFace: boolean;
  lastPickEffect: RollEffect | null;
  lastEvaluation: RollEvaluation | null;
  pendingDistributeSips: number;
  pendingSlowestPrompt: string | null;
  hiddenOnMobile?: boolean;
  soundEnabled?: boolean;
  canRoll?: boolean;
  canShowTapHint?: boolean;
  canResolvePending?: boolean;
  pendingResolverOwnerName?: string | null;
  isYouTurn?: boolean;
  canPoke?: boolean;
  pokeOnCooldown?: boolean;
  pokeTargetName?: string | null;
  incomingPoke?: OnlinePokeEvent | null;
  isPokeForYou?: boolean;
  onPoke?: () => void;
  onDismissPoke?: () => void;
  onRollVirtual: () => void;
  onConfirmDistribution: (allocations: Record<string, number>) => void;
  onPickSlowest: (playerId: string) => void;
  onSkipSlowest: () => void;
}

export const GameTable: React.FC<GameTableProps> = ({
  phase,
  players,
  currentPlayerIndex,
  trimanId,
  round,
  dice,
  rollTrigger,
  isRolling,
  faceToFace,
  lastPickEffect,
  lastEvaluation,
  pendingDistributeSips,
  pendingSlowestPrompt,
  hiddenOnMobile = false,
  soundEnabled = true,
  canRoll = true,
  canShowTapHint = true,
  canResolvePending = true,
  pendingResolverOwnerName = null,
  isYouTurn = false,
  canPoke = false,
  pokeOnCooldown = false,
  pokeTargetName = null,
  incomingPoke = null,
  isPokeForYou = false,
  onPoke,
  onDismissPoke,
  onRollVirtual,
  onConfirmDistribution,
  onPickSlowest,
  onSkipSlowest,
}) => {
  const { locale, t } = useI18n();
  const [allocations, setAllocations] = useState<Record<string, number>>({});
  const [impact, setImpact] = useState<{ tone: ImpactTone; key: number }>({
    tone: null,
    key: 0,
  });

  useEffect(() => {
    setAllocations({});
  }, [pendingDistributeSips, round]);

  // Trigger a short casino visual burst when a big roll lands
  useEffect(() => {
    if (isRolling) return;
    if (round === 0 && !lastPickEffect && !lastEvaluation) return;

    let tone: ImpactTone = null;
    if (phase === 'PICK_TRIMAN') {
      if (lastPickEffect?.type === 'out_of_turn') {
        tone = 'chug';
      } else if (lastPickEffect?.type === 'triman_free') {
        tone = 'gold';
      }
    } else if (lastEvaluation) {
      if (
        lastEvaluation.effects.some(
          (e) =>
            e.type === 'triman_chug' ||
            e.type === 'roller_chug' ||
            e.type === 'out_of_turn'
        )
      ) {
        tone = 'chug';
      } else if (
        lastEvaluation.effects.some(
          (e) => e.type === 'triman_free' || e.type === 'triman_drink'
        )
      ) {
        tone = 'gold';
      } else if (
        lastEvaluation.effects.some(
          (e) => e.type === 'fingers' || e.type === 'double' || e.type === 'everyone'
        )
      ) {
        tone = 'emerald';
      }
    } else if (lastPickEffect?.type === 'triman_crowned') {
      tone = 'gold';
    }

    if (!tone) {
      setImpact((prev) => (prev.tone ? { tone: null, key: prev.key } : prev));
      return;
    }

    setImpact((prev) => ({ tone, key: prev.key + 1 }));
    const timer = window.setTimeout(() => {
      setImpact((prev) => ({ tone: null, key: prev.key }));
    }, 850);

    return () => window.clearTimeout(timer);
  }, [isRolling, round, phase, lastEvaluation, lastPickEffect]);

  // Briefly pulse the 3D tray gold when someone nudges you on your turn
  useEffect(() => {
    if (!incomingPoke || !isPokeForYou) return;
    setImpact((prev) => ({ tone: 'gold', key: prev.key + 1 }));
    const timer = window.setTimeout(() => {
      setImpact((prev) => (prev.tone === 'gold' ? { tone: null, key: prev.key } : prev));
    }, 900);
    return () => window.clearTimeout(timer);
  }, [incomingPoke, isPokeForYou]);

  const currentPlayer = players[currentPlayerIndex];
  const triman = players.find((p) => p.id === trimanId) ?? null;

  const hasPendingChoice =
    pendingDistributeSips > 0 || Boolean(pendingSlowestPrompt);

  const assignedSips = Object.values(allocations).reduce((sum, n) => sum + n, 0);
  const remainingSips = Math.max(0, pendingDistributeSips - assignedSips);

  const adjustAllocation = (playerId: string, delta: number) => {
    triggerTapHaptic(soundEnabled);
    setAllocations((prev) => {
      const current = prev[playerId] ?? 0;
      const nextVal = current + delta;
      if (nextVal < 0) return prev;
      if (delta > 0 && remainingSips <= 0) return prev;
      return { ...prev, [playerId]: nextVal };
    });
  };

  const renderVerdictContent = (compact = false) => {
    if (phase === 'PICK_TRIMAN') {
      if (lastPickEffect) {
        const isPenalty = lastPickEffect.type === 'out_of_turn';
        const pickDetail = formatEffectDetail(lastPickEffect, locale);
        return (
          <div className="space-y-0.5">
            <p
              className={`font-display font-bold ${
                isPenalty ? 'text-[#F87171]' : 'text-[#F3EFE4]'
              } ${compact ? 'text-sm' : 'text-base sm:text-lg'}`}
            >
              {formatEffectTitle(lastPickEffect, locale)}
            </p>
            <p className="text-xs text-[#9AB5A6]">
              {pickDetail
                ? `${pickDetail} · ${t.nextToRollShort(currentPlayer.name)}`
                : t.nextToRoll(currentPlayer.name)}
            </p>
          </div>
        );
      }
      return (
        <div className="space-y-0.5">
          <p className={`font-display font-bold text-[#F3EFE4] ${compact ? 'text-sm' : 'text-base sm:text-lg'}`}>
            {t.pickTrimanTitle}
          </p>
          <p className="text-xs text-[#9AB5A6]">
            {t.pickTrimanSubtitle}
          </p>
        </div>
      );
    }

    if (lastEvaluation) {
      const isOutOfTurn = lastEvaluation.effects.some((e) => e.type === 'out_of_turn');
      return (
        <div className="space-y-1">
          <ul className="space-y-0.5">
            {lastEvaluation.effects.map((effect) => (
              <li key={effect.id}>
                <p
                  className={`font-display font-bold leading-snug ${
                    compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
                  } ${
                    effect.type === 'triman_chug' ||
                    effect.type === 'roller_chug' ||
                    effect.type === 'out_of_turn'
                      ? 'text-[#F87171]'
                      : effect.type === 'triman_drink' || effect.type === 'triman_free'
                      ? 'text-[#B5882C]'
                      : effect.type === 'fingers' || effect.type === 'double'
                      ? 'text-[#4EC592]'
                      : effect.type === 'nothing'
                      ? 'text-[#9AB5A6]'
                      : 'text-[#F3EFE4]'
                  }`}
                >
                  {formatEffectTitle(effect, locale)}
                </p>
              </li>
            ))}
          </ul>
          <p className="text-xs text-[#9AB5A6]">
            {isOutOfTurn
              ? t.stillTurnOf(currentPlayer.name)
              : lastEvaluation.keepsDice
              ? t.keepsDiceTurn(currentPlayer.name)
              : t.passTurnTo(currentPlayer.name)}
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-0.5">
        <p className={`font-display font-bold text-[#B5882C] ${compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'}`}>
          {triman ? t.wearsCrown(triman.name) : t.letsGo}
        </p>
        <p className="text-xs text-[#9AB5A6]">
          {t.yourRollToStart(currentPlayer.name)}
        </p>
      </div>
    );
  };

  const verdictKey = `${phase}-${round}-${lastEvaluation?.effects[0]?.id ?? lastPickEffect?.id ?? 'init'}`;

  const renderPendingResolvers = () => {
    if (!hasPendingChoice || typeof document === 'undefined') return null;

    const localizedSlowestPrompt = formatSlowestPrompt(pendingSlowestPrompt, locale);

    if (!canResolvePending) {
      const owner = pendingResolverOwnerName ?? currentPlayer?.name ?? t.somePlayer;
      return createPortal(
        <div
          role="status"
          className={`fixed inset-x-0 bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 z-[55] pointer-events-none pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] ${
            hiddenOnMobile ? 'hidden lg:block' : ''
          }`}
        >
          <div className="pointer-events-auto mx-auto w-full max-w-md rounded-2xl bg-[#06140E]/92 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_14px_34px_rgba(0,0,0,0.62)] ring-1 ring-[#B5882C]/30 px-4 py-2.5 flex items-center justify-between gap-3 animate-sheet-up">
            <p className="text-xs font-semibold text-[#D6E5DD] truncate">
              {pendingDistributeSips > 0
                ? t.ownerDistributing(owner, pendingDistributeSips)
                : t.ownerPickingSlowest(owner)}
            </p>
            {canPoke && onPoke && (
              <button
                type="button"
                disabled={pokeOnCooldown}
                onClick={() => {
                  triggerTapHaptic(soundEnabled);
                  onPoke();
                }}
                aria-label={t.pokeAria(owner)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#B5882C]/16 px-2.5 text-xs font-semibold text-[#B5882C] ring-1 ring-[#B5882C]/30 hover:bg-[#B5882C]/24 active:scale-[0.96] disabled:opacity-45 transition-all whitespace-nowrap shrink-0"
              >
                <BellRing className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{pokeOnCooldown ? t.pokeSent : t.pokeBtn}</span>
              </button>
            )}
          </div>
        </div>,
        document.body
      );
    }

    return createPortal(
      <div
        role="region"
        aria-label={
          pendingDistributeSips > 0
            ? t.distributeRegionAria
            : localizedSlowestPrompt ?? t.pickSlowestRegionAria
        }
        className={`fixed inset-x-0 bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 z-[55] pointer-events-none pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] ${
          hiddenOnMobile ? 'hidden lg:block' : ''
        }`}
      >
        <div className="pointer-events-auto mx-auto w-full max-w-md rounded-2xl bg-[#06140E]/92 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_16px_40px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(181,136,44,0.22)] ring-1 ring-[#B5882C]/35 p-3.5 sm:p-4 space-y-2.5 animate-sheet-up">
          {pendingDistributeSips > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#B5882C] tabular-nums">
                  {t.distributeTitle(pendingDistributeSips)}{' '}
                  <span className="font-mono font-normal text-xs text-[#9AB5A6]">
                    {t.remainingSips(remainingSips)}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => onConfirmDistribution({})}
                  className="text-xs font-medium text-[#9AB5A6] hover:text-[#F3EFE4] transition-colors"
                >
                  {t.skip}
                </button>
              </div>

              <div className="max-h-[30dvh] overflow-y-auto rounded-xl bg-[#040D09]/70 ring-1 ring-white/[0.06] divide-y divide-white/[0.06]">
                {players.map((p) => {
                  const count = allocations[p.id] ?? 0;
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 px-3 py-1.5"
                    >
                      <span className="truncate text-sm font-medium text-[#F3EFE4]">
                        {p.name}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => adjustAllocation(p.id, -1)}
                          disabled={count === 0}
                          aria-label={t.removeSipAria(p.name)}
                          className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg bg-white/[0.07] text-[#F3EFE4] active:scale-[0.95] disabled:opacity-25 transition-all"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center font-mono text-sm font-bold text-[#B5882C] tabular-nums">
                          {count}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustAllocation(p.id, 1)}
                          disabled={remainingSips === 0}
                          aria-label={t.giveSipAria(p.name)}
                          className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg bg-[#B5882C] text-[#040F0A] active:scale-[0.95] disabled:opacity-25 transition-all"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={remainingSips > 0}
                onClick={() => onConfirmDistribution(allocations)}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#B5882C] px-4 text-sm font-extrabold text-[#040F0A] hover:bg-[#C69838] active:scale-[0.98] disabled:opacity-35 transition-all"
              >
                <Check className="h-4 w-4" />
                <span>{t.confirmDistribution}</span>
              </button>
            </div>
          )}

          {localizedSlowestPrompt && pendingDistributeSips === 0 && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#B5882C] flex items-center gap-1.5">
                  <Hand className="h-4 w-4 shrink-0" />
                  <span>
                    {localizedSlowestPrompt} {t.drinksOneSuffix}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={onSkipSlowest}
                  className="text-xs font-medium text-[#9AB5A6] hover:text-[#F3EFE4] transition-colors"
                >
                  {t.skip}
                </button>
              </div>
              <div className="mt-2.5 max-h-[28dvh] overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {players.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onPickSlowest(p.id)}
                    className="min-h-[40px] rounded-xl bg-white/[0.06] px-3 text-sm font-semibold text-[#F3EFE4] ring-1 ring-white/[0.09] hover:bg-[#B5882C] hover:text-[#040F0A] active:scale-[0.97] transition-all truncate"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>,
      document.body
    );
  };

  const verdictImpactRing =
    impact.tone === 'chug'
      ? 'ring-[#F87171]/65'
      : impact.tone === 'gold'
      ? 'ring-[#B5882C]/65'
      : impact.tone === 'emerald'
      ? 'ring-[#4EC592]/60'
      : 'ring-[#B5882C]/16';

  if (faceToFace) {
    const renderSideStrip = (rotated: boolean) => (
      <div
        className={`shrink-0 rounded-2xl glass-surface ring-1 transition-colors duration-300 ${verdictImpactRing} px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-2 ${
          rotated ? 'rotate-180' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="font-display text-base sm:text-lg font-extrabold text-[#F3EFE4] truncate">
            {t.turnOf(currentPlayer.name)}
          </p>
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#B5882C] shrink-0">
            <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[110px]">
              {triman ? triman.name : t.noneLabel}
            </span>
          </div>
        </div>

        <div className="border-t border-white/[0.08] pt-2">
          <div key={verdictKey} className="animate-verdict-enter">
            {renderVerdictContent(true)}
          </div>
        </div>
      </div>
    );

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-2.5 sm:gap-3">
        {renderSideStrip(true)}

        <Suspense fallback={<DiceTrayFallback compact />}>
          <DiceTray3D
            dice={dice}
            rollTrigger={rollTrigger}
            turnKey={`${phase}-${round}-${currentPlayerIndex}`}
            isRolling={isRolling}
            canRoll={canRoll}
            allowTapHint={canShowTapHint}
            compact
            faceToFace
            paused={hiddenOnMobile}
            impactTone={impact.tone}
            impactKey={impact.key}
            onTapTray={onRollVirtual}
          />
        </Suspense>

        {renderPendingResolvers()}

        {renderSideStrip(false)}
      </div>
    );
  }

  const renderIncomingPokeBanner = () => {
    if (!incomingPoke || !isPokeForYou || typeof document === 'undefined') return null;

    const message =
      incomingPoke.reason === 'distribute'
        ? t.pokeIncomingDistribute(incomingPoke.fromName)
        : incomingPoke.reason === 'pick_slowest'
        ? t.pokeIncomingPick(incomingPoke.fromName)
        : t.pokeIncomingRoll(incomingPoke.fromName);

    return createPortal(
      <div
        role="alert"
        className="fixed top-[calc(3.85rem+env(safe-area-inset-top,0px))] inset-x-0 z-[9985] pointer-events-none flex justify-center pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))]"
      >
        <div className="pointer-events-auto inline-flex max-w-md items-center gap-2.5 rounded-xl bg-[#071811]/95 backdrop-blur-xl px-3.5 py-2.5 text-xs font-semibold text-[#F3EFE4] ring-1 ring-[#B5882C]/55 shadow-[0_14px_34px_rgba(0,0,0,0.62)] animate-verdict-enter">
          <BellRing className="h-4 w-4 text-[#B5882C] shrink-0" aria-hidden="true" />
          <span className="leading-snug">{message}</span>
          {onDismissPoke && (
            <button
              type="button"
              onClick={onDismissPoke}
              aria-label={t.closeAria}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-white/[0.08] hover:text-[#F3EFE4] transition-colors"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>,
      document.body
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 sm:gap-3">
      {/* Unboxed Turn & Triman Header */}
      <div className="shrink-0 flex items-end justify-between gap-3 px-1 pt-0.5">
        <div className="min-w-0 flex items-end gap-2">
          <div className="min-w-0">
            <p
              className={`text-[11px] font-medium leading-none mb-1 ${
                isYouTurn ? 'text-[#B5882C]' : 'text-[#9AB5A6]'
              }`}
            >
              {isYouTurn ? t.yourTurnLabel : t.atDiceLabel}
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#F3EFE4] leading-none truncate">
              {currentPlayer.name}
            </h1>
          </div>

          {canPoke && !hasPendingChoice && onPoke && (
            <button
              type="button"
              disabled={pokeOnCooldown}
              onClick={() => {
                triggerTapHaptic(soundEnabled);
                onPoke();
              }}
              aria-label={t.pokeAria(pokeTargetName ?? currentPlayer.name)}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#B5882C]/14 px-2 sm:px-2.5 text-[11px] font-semibold text-[#B5882C] ring-1 ring-[#B5882C]/28 hover:bg-[#B5882C]/22 active:scale-[0.95] disabled:opacity-45 transition-all whitespace-nowrap shrink-0"
            >
              <BellRing className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{pokeOnCooldown ? t.pokeSent : t.pokeBtn}</span>
            </button>
          )}
        </div>

        <div className="text-right shrink-0 max-w-[44%]">
          <p className="text-[11px] font-medium text-[#9AB5A6] leading-none mb-1">
            {t.trimanLabel}
          </p>
          <p className="flex items-center justify-end gap-1.5 text-sm font-bold text-[#B5882C] leading-none tabular-nums">
            <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {triman ? `${triman.name} · ${t.sipsShort(triman.sipsTaken)}` : t.toBePicked}
            </span>
          </p>
        </div>
      </div>

      {/* Full-Height 3D WebGL Emerald Dice Stage */}
      <Suspense fallback={<DiceTrayFallback />}>
        <DiceTray3D
          dice={dice}
          rollTrigger={rollTrigger}
          turnKey={`${phase}-${round}-${currentPlayerIndex}`}
          isRolling={isRolling}
          canRoll={canRoll}
          allowTapHint={canShowTapHint}
          paused={hiddenOnMobile}
          impactTone={impact.tone}
          impactKey={impact.key}
          onTapTray={onRollVirtual}
        />
      </Suspense>

      {/* Low-Profile Architectural Verdict Bar */}
      <section
        className={`shrink-0 rounded-2xl glass-surface ring-1 transition-colors duration-300 ${verdictImpactRing} px-4 py-3 sm:px-5`}
      >
        <div key={verdictKey} className="animate-verdict-enter">
          {renderVerdictContent(false)}
        </div>
      </section>

      {/* Interactive Resolvers & Incoming Turn Nudge */}
      {renderPendingResolvers()}
      {renderIncomingPokeBanner()}
    </div>
  );
};
