import React, { useEffect, useState } from 'react';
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
import { DiceTray3D } from './DiceTray3D';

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

  useEffect(() => {
    setAllocations({});
  }, [pendingDistributeSips, round]);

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

  const renderPendingResolvers = () => {
    if (!hasPendingChoice) return null;

    return (
      <div className="shrink-0 rounded-3xl bg-[#0F2C1F] ring-1 ring-[#E6B84C]/22 p-4 sm:p-5 shadow-[0_12px_32px_rgba(0,0,0,0.45)] space-y-3">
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
                className="text-xs text-[#9AB5A6] hover:text-[#F8F4E8]"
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
                    className="flex items-center justify-between gap-2 rounded-2xl bg-[#081912] px-3.5 py-2"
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
                        className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl bg-[#133626] text-[#F8F4E8] disabled:opacity-25"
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
                        className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl bg-[#16803C] text-white disabled:opacity-25"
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
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#E6B84C] px-4 text-sm font-bold text-[#071610] hover:bg-[#F0C968] disabled:opacity-35 transition-colors"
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
                className="text-xs text-[#9AB5A6] hover:text-[#F8F4E8]"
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
                  className="min-h-[44px] rounded-2xl bg-[#081912] px-3 text-sm font-semibold text-[#F8F4E8] ring-1 ring-[#E6B84C]/15 hover:bg-[#E6B84C] hover:text-[#071610] transition-colors truncate"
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

  if (faceToFace) {
    const renderSideCard = (rotated: boolean) => (
      <div
        className={`shrink-0 rounded-3xl bg-[#0C2319] ring-1 ring-[#E6B84C]/16 p-3 sm:p-3.5 shadow-[0_10px_28px_rgba(0,0,0,0.4)] flex flex-col gap-2 ${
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

        <div className="rounded-2xl bg-[#081912] px-3 py-2">
          {renderVerdictContent(true)}
        </div>
      </div>
    );

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-2.5 sm:gap-3">
        {renderSideCard(true)}

        <DiceTray3D
          dice={dice}
          rollTrigger={rollTrigger}
          isRolling={isRolling}
          canRoll={true}
          compact
          faceToFace
          onTapTray={onRollVirtual}
        />

        {renderPendingResolvers()}

        {renderSideCard(false)}
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 sm:gap-3">
      {/* Turn & Triman Info Bar */}
      <div className="shrink-0 rounded-3xl bg-[#0C2319] ring-1 ring-[#E6B84C]/16 px-4 py-3 shadow-[0_10px_28px_rgba(0,0,0,0.4)] flex items-center justify-between gap-3">
        <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#F8F4E8] truncate">
          Tour de {currentPlayer.name}
        </h1>

        <div className="text-right shrink-0">
          <p className="text-[11px] text-[#9AB5A6]">Triman</p>
          <p className="flex items-center justify-end gap-1.5 text-sm font-bold text-[#E6B84C] tabular-nums">
            <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {triman ? `${triman.name} · ${triman.sipsTaken}g` : 'À désigner'}
            </span>
          </p>
        </div>
      </div>

      {/* Full-Height 3D WebGL Dice Stage */}
      <DiceTray3D
        dice={dice}
        rollTrigger={rollTrigger}
        isRolling={isRolling}
        canRoll={true}
        onTapTray={onRollVirtual}
      />

      {/* Verdict Card */}
      <section className="shrink-0 rounded-3xl bg-[#0C2319] ring-1 ring-[#E6B84C]/16 px-4 py-3.5 sm:px-5 shadow-[0_10px_28px_rgba(0,0,0,0.4)]">
        {renderVerdictContent(false)}
      </section>

      {/* Interactive Resolvers */}
      {renderPendingResolvers()}

      {/* Quiet inline quick-reference strip */}
      <p className="shrink-0 text-center text-[11px] sm:text-xs text-[#7D9C8A] leading-relaxed px-2">
        <span className="font-mono text-[#E6B84C]">3</span> Triman
        <span aria-hidden="true"> · </span>
        <span className="font-mono text-[#F87171]">3+3</span> Cul sec Triman
        <span aria-hidden="true"> · </span>
        <span className="font-mono text-[#F87171]">1+1</span> Cul sec lanceur
        <span aria-hidden="true"> · </span>
        <span className="font-mono text-[#6EE7B7]">6+1/2/3</span> Doigts
        <span aria-hidden="true"> · </span>
        <span className="font-mono text-[#DCE8E0]">7/9/10/11</span>
      </p>

      {/* Active Custom Party Rules */}
      {customRules.length > 0 && (
        <div className="shrink-0 rounded-3xl bg-[#0C2319] ring-1 ring-[#E6B84C]/16 px-4 py-3 shadow-[0_8px_24px_rgba(0,0,0,0.34)]">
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
