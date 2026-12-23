import React, { useState } from 'react';
import { Crown, RotateCcw, Trophy } from 'lucide-react';
import { Player, RollHistoryEntry } from '../game/trimanEngine';
import { formatHistorySummary, useI18n } from '../i18n';
import { PartyRecapModal } from './PartyRecapModal';

interface StatsPanelProps {
  players: Player[];
  trimanId: string | null;
  round: number;
  history: RollHistoryEntry[];
  onResetScores: () => void;
  canReset?: boolean;
}

export const StatsPanel: React.FC<StatsPanelProps> = ({
  players,
  trimanId,
  round,
  history,
  onResetScores,
  canReset = true,
}) => {
  const { locale, t } = useI18n();
  const [showRecap, setShowRecap] = useState(false);
  const sortedBySips = [...players].sort((a, b) => b.sipsTaken - a.sipsTaken);
  const totalSips = players.reduce((acc, p) => acc + p.sipsTaken, 0);
  const totalDoubles = players.reduce((acc, p) => acc + p.doublesCount, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 divide-x divide-white/[0.07] rounded-xl bg-[#040D09]/60 ring-1 ring-white/[0.06]">
        <div className="p-3">
          <p className="text-[11px] text-[#9AB5A6]">{t.rollsLabel}</p>
          <p className="mt-0.5 font-mono text-xl font-semibold text-[#F3EFE4] tabular-nums">
            {round}
          </p>
        </div>
        <div className="p-3">
          <p className="text-[11px] text-[#9AB5A6]">{t.sipsLabel}</p>
          <p className="mt-0.5 font-mono text-xl font-semibold text-[#B5882C] tabular-nums">
            {totalSips}
          </p>
        </div>
        <div className="p-3">
          <p className="text-[11px] text-[#9AB5A6]">{t.doublesLabel}</p>
          <p className="mt-0.5 font-mono text-xl font-semibold text-[#4EC592] tabular-nums">
            {totalDoubles}
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-[#040D09]/60 px-3.5 py-2 ring-1 ring-white/[0.06]">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-xs text-[#6E8F7F] border-b border-white/[0.06]">
              <th className="py-2 font-medium">{t.colPlayer}</th>
              <th className="py-2 text-right font-medium">{t.colTaken}</th>
              <th className="py-2 text-right font-medium">{t.colGiven}</th>
              <th className="py-2 text-right font-medium">{t.colTriman}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {sortedBySips.map((player) => (
              <tr key={player.id}>
                <td className="py-2 pr-2 font-medium text-[#F3EFE4]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="truncate max-w-[120px]">{player.name}</span>
                    {player.id === trimanId && (
                      <Crown className="h-3.5 w-3.5 text-[#B5882C] shrink-0" />
                    )}
                  </span>
                </td>
                <td className="py-2 text-right font-mono font-semibold text-[#B5882C] tabular-nums">
                  {player.sipsTaken}
                </td>
                <td className="py-2 text-right font-mono text-[#D6E5DD] tabular-nums">
                  {player.sipsGiven}
                </td>
                <td className="py-2 text-right font-mono text-[#9AB5A6] tabular-nums">
                  {player.trimanCount}×
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {history.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-display text-sm font-bold text-[#F3EFE4]">
            {t.recentRolls}
          </h3>
          <ul className="rounded-xl bg-[#040D09]/60 ring-1 ring-white/[0.06] divide-y divide-white/[0.06] max-h-[190px] overflow-y-auto">
            {history.slice(0, 15).map((entry) => (
              <li
                key={entry.id}
                className="flex items-baseline justify-between gap-2 px-3 py-2 text-xs"
              >
                <span className="text-[#9AB5A6] truncate">
                  <strong className="text-[#F3EFE4]">{entry.rollerName}</strong> ·{' '}
                  {formatHistorySummary(entry, locale)}
                </span>
                <span className="font-mono text-[#B5882C] tabular-nums shrink-0">
                  {entry.dice[0]}+{entry.dice[1]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {round > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => setShowRecap(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#B5882C]/15 px-3.5 text-xs font-bold text-[#B5882C] ring-1 ring-[#B5882C]/30 hover:bg-[#B5882C]/22 active:scale-[0.97] transition-all whitespace-nowrap"
          >
            <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t.recapBtn}</span>
          </button>

          {canReset && (
            <button
              type="button"
              onClick={onResetScores}
              className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-[#9AB5A6] hover:text-[#F3EFE4] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.resetScores}</span>
            </button>
          )}
        </div>
      )}

      {showRecap && (
        <PartyRecapModal
          players={players}
          trimanId={trimanId}
          round={round}
          onClose={() => setShowRecap(false)}
        />
      )}
    </div>
  );
};
