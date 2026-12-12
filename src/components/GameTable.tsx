import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  Check,
  Crown,
  Hand,
  Minus,
  Plus,
  ScrollText,
} from 'lucide-react';
import {
  CustomPartyRule,
  GamePhase,
  Player,
  RollEffect,
  RollEvaluation,
} from '../game/trimanEngine';
import type { ImpactTone } from './DiceTray3D';

const loadDiceTray = () => import('./DiceTray3D');
const DiceTray3D = lazy(loadDiceTray);

export const preloadDiceTray = () => {
  void loadDiceTray();
};

const DiceTrayFallback: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div
    className={`w-full flex-1 shrink-0 rounded-3xl bg-[#082015] ring-1 ring-[#E6B84C]/22 shadow-[0_16px_44px_rgba(0,0,0,0.52)] ${
      compact ? 'min-h-[180px] sm:min-h-[240px]' : 'min-h-[220px] sm:min-h-[340px]'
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
  customRules: CustomPartyRule[];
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
  customRules,
  onRollVirtual,
  onConfirmDistribution,
  onPickSlowest,
  onSkipSlowest,
}) => {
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
    if (isRolling || round === 0) return;

    let tone: ImpactTone = null;
    if (phase === 'PICK_TRIMAN') {
      if (lastPickEffect?.type === 'triman_free') {
        tone = 'gold';
      }
    } else if (lastEvaluation) {
      if (
        lastEvaluation.effects.some(
          (e) => e.type === 'triman_chug' || e.type === 'roller_chug'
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

  const currentPlayer = players[currentPlayerIndex];
  const triman = players.find((p) => p.id === trimanId) ?? null;

  const hasPendingChoice =
    pendingDistributeSips > 0 || Boolean(pendingSlowestPrompt);

  const assignedSips = Object.values(allocations).reduce((sum, n) => sum + n, 0);
  const remainingSips = Math.max(0, pendingDistributeSips - assignedSips);

  const adjustAllocation = (playerId: string, delta: number) => {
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
        return (
          <div className="space-y-0.5">
            <p className={`font-display font-bold text-[#F8F4E8] ${compact ? 'text-sm' : 'text-base sm:text-lg'}`}>
              {lastPickEffect.title}
            </p>
            <p className="text-xs text-[#9AB5A6]">
              {lastPickEffect.detail
                ? `${lastPickEffect.detail} · À ${currentPlayer.name}`
                : `À ${currentPlayer.name} de lancer`}
            </p>
          </div>
        );
      }
      return (
        <div className="space-y-0.5">
          <p className={`font-display font-bold text-[#F8F4E8] ${compact ? 'text-sm' : 'text-base sm:text-lg'}`}>
            Désignation du Triman
          </p>
          <p className="text-xs text-[#9AB5A6]">
            Premier qui sort un 3 (ou 1+2) prend la couronne.
          </p>
        </div>
      );
    }

    if (lastEvaluation) {
      return (
        <div className="space-y-1">
          <ul className="space-y-1">
            {lastEvaluation.effects.map((effect) => (
              <li key={effect.id}>
                <p
                  className={`font-display font-bold leading-snug ${
                    compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
                  } ${
                    effect.type === 'triman_chug' || effect.type === 'roller_chug'
                      ? 'text-[#F87171]'
                      : effect.type === 'triman_drink' || effect.type === 'triman_free'
                      ? 'text-[#E6B84C]'
                      : effect.type === 'fingers' || effect.type === 'double'
                      ? 'text-[#6EE7B7]'
                      : effect.type === 'nothing'
                      ? 'text-[#9AB5A6]'
                      : 'text-[#F8F4E8]'
                  }`}
                >
                  {effect.title}
                </p>
              </li>
            ))}
          </ul>
          <p className="text-xs text-[#9AB5A6]">
            {lastEvaluation.keepsDice
              ? `${currentPlayer.name} rejoue`
              : `Au tour de ${currentPlayer.name}`}
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-0.5">
        <p className={`font-display font-bold text-[#E6B84C] ${compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'}`}>
          {triman ? `${triman.name} porte la couronne` : 'C’est parti'}
        </p>
        <p className="text-xs text-[#9AB5A6]">
          À toi {currentPlayer.name} de lancer.
        </p>
      </div>
    );
  };

  const verdictKey = `${phase}-${round}-${lastEvaluation?.dice.join('') ?? lastPickEffect?.id ?? 'init'}`;

  const renderPendingResolvers = () => {
    if (!hasPendingChoice) return null;

    return (
      <div className="shrink-0 rounded-3xl casino-card ring-1 ring-[#E6B84C]/30 p-4 sm:p-5 space-y-3 animate-sheet-up">
        <div
          aria-hidden="true"
          className="mx-auto -mt-1 mb-1 h-1 w-10 rounded-full bg-[#E6B84C]/30"
        />
        {pendingDistributeSips > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#E6B84C] tabular-nums">
                Distribue {pendingDistributeSips} gorgées{' '}
                <span className="font-mono font-normal text-xs text-[#9AB5A6]">
                  ({remainingSips} restante{remainingSips > 1 ? 's' : ''})
                </span>
              </p>
              <button
                type="button"
                onClick={() => onConfirmDistribution({})}
                className="text-xs font-medium text-[#9AB5A6] hover:text-[#F8F4E8] transition-colors"
              >
                Passer
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {players.map((p) => {
                const count = allocations[p.id] ?? 0;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-[#071811]/90 px-3.5 py-2 ring-1 ring-white/[0.05]"
                  >
                    <span className="truncate text-sm font-medium text-[#F8F4E8]">
                      {p.name}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => adjustAllocation(p.id, -1)}
                        disabled={count === 0}
                        aria-label={`Retirer à ${p.name}`}
                        className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl bg-[#133626] text-[#F8F4E8] active:scale-[0.95] disabled:opacity-25 transition-all"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center font-mono text-sm font-bold text-[#E6B84C] tabular-nums">
                        {count}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustAllocation(p.id, 1)}
                        disabled={remainingSips === 0}
                        aria-label={`Donner à ${p.name}`}
                        className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl bg-[#16803C] text-white active:scale-[0.95] disabled:opacity-25 transition-all"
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
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#E6B84C] px-4 text-sm font-extrabold text-[#071610] hover:bg-[#F0C968] active:scale-[0.98] disabled:opacity-35 transition-all"
            >
              <Check className="h-4 w-4" />
              <span>Valider la distribution</span>
            </button>
          </div>
        )}

        {pendingSlowestPrompt && pendingDistributeSips === 0 && (
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#E6B84C] flex items-center gap-1.5">
                <Hand className="h-4 w-4 shrink-0" />
                <span>{pendingSlowestPrompt} (boit 1)</span>
              </p>
              <button
                type="button"
                onClick={onSkipSlowest}
                className="text-xs font-medium text-[#9AB5A6] hover:text-[#F8F4E8] transition-colors"
              >
                Passer
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
              {players.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onPickSlowest(p.id)}
                  className="min-h-[44px] rounded-2xl bg-[#071811]/90 px-3 text-sm font-semibold text-[#F8F4E8] ring-1 ring-[#E6B84C]/18 hover:bg-[#E6B84C] hover:text-[#071610] active:scale-[0.97] transition-all truncate"
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const verdictImpactRing =
    impact.tone === 'chug'
      ? 'ring-[#F87171]/65'
      : impact.tone === 'gold'
      ? 'ring-[#E6B84C]/65'
      : impact.tone === 'emerald'
      ? 'ring-[#6EE7B7]/55'
      : 'ring-[#E6B84C]/16';

  if (faceToFace) {
    const renderSideCard = (rotated: boolean) => (
      <div
        className={`shrink-0 rounded-3xl casino-card ring-1 transition-colors duration-300 ${verdictImpactRing} p-3 sm:p-3.5 flex flex-col gap-2 ${
          rotated ? 'rotate-180' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="font-display text-base sm:text-lg font-extrabold text-[#F8F4E8] truncate">
            Tour de {currentPlayer.name}
          </p>
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#E6B84C] shrink-0">
            <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[110px]">
              {triman ? triman.name : 'Aucun'}
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-[#071811]/90 px-3 py-2 ring-1 ring-white/[0.04]">
          <div key={verdictKey} className="animate-verdict-enter">
            {renderVerdictContent(true)}
          </div>
        </div>
      </div>
    );

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-2.5 sm:gap-3">
        {renderSideCard(true)}

        <Suspense fallback={<DiceTrayFallback compact />}>
          <DiceTray3D
            dice={dice}
            rollTrigger={rollTrigger}
            turnKey={`${phase}-${round}-${currentPlayerIndex}`}
            isRolling={isRolling}
            canRoll={true}
            compact
            faceToFace
            impactTone={impact.tone}
            impactKey={impact.key}
            onTapTray={onRollVirtual}
          />
        </Suspense>

        {renderPendingResolvers()}

        {renderSideCard(false)}
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 sm:gap-3">
      {/* Turn & Triman Info Bar */}
      <div className="shrink-0 rounded-3xl casino-card ring-1 ring-[#E6B84C]/20 px-4 py-3 flex items-center justify-between gap-3">
        <h1 className="font-display text-lg sm:text-2xl font-extrabold text-[#F8F4E8] min-w-0 truncate">
          Tour de {currentPlayer.name}
        </h1>

        <div className="text-right shrink-0 max-w-[46%]">
          <p className="text-[11px] text-[#9AB5A6]">Triman</p>
          <p className="flex items-center justify-end gap-1.5 text-sm font-bold text-[#E6B84C] tabular-nums">
            <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {triman ? `${triman.name} · ${triman.sipsTaken}g` : 'À désigner'}
            </span>
          </p>
        </div>
      </div>

      {/* Full-Height 3D WebGL Dice Stage */}
      <Suspense fallback={<DiceTrayFallback />}>
        <DiceTray3D
          dice={dice}
          rollTrigger={rollTrigger}
          turnKey={`${phase}-${round}-${currentPlayerIndex}`}
          isRolling={isRolling}
          canRoll={true}
          impactTone={impact.tone}
          impactKey={impact.key}
          onTapTray={onRollVirtual}
        />
      </Suspense>

      {/* Verdict Card */}
      <section
        className={`shrink-0 rounded-3xl casino-card ring-1 transition-colors duration-300 ${verdictImpactRing} px-4 py-3.5 sm:px-5`}
      >
        <div key={verdictKey} className="animate-verdict-enter">
          {renderVerdictContent(false)}
        </div>
      </section>

      {/* Interactive Resolvers */}
      {renderPendingResolvers()}

      {/* Active Custom Party Rules */}
      {customRules.length > 0 && (
        <div className="shrink-0 rounded-3xl casino-card ring-1 ring-[#E6B84C]/18 px-4 py-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#E6B84C]">
            <ScrollText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Règles de la soirée ({customRules.length})</span>
          </p>
          <ul className="mt-1.5 space-y-1">
            {customRules.map((rule) => (
              <li key={rule.id} className="text-xs sm:text-sm text-[#DCE8E0]">
                • {rule.text}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
