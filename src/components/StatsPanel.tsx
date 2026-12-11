import React from 'react';
import { Crown, RotateCcw } from 'lucide-react';
import { Player, RollHistoryEntry } from '../game/trimanEngine';

interface StatsPanelProps {
  players: Player[];
  trimanId: string | null;
  round: number;
  history: RollHistoryEntry[];
  onResetScores: () => void;
}

export const StatsPanel: React.FC<StatsPanelProps> = ({
  players,
  trimanId,
  round,
  history,
  onResetScores,
}) => {
  const sortedBySips = [...players].sort((a, b) => b.sipsTaken - a.sipsTaken);
  const totalSips = players.reduce((acc, p) => acc + p.sipsTaken, 0);
  const totalDoubles = players.reduce((acc, p) => acc + p.doublesCount, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-[#071811]/90 p-3 ring-1 ring-white/[0.05]">
          <p className="text-[11px] text-[#9AB5A6]">Lancers</p>
          <p className="mt-0.5 font-mono text-xl font-semibold text-[#F8F4E8] tabular-nums">
            {round}
          </p>
        </div>
        <div className="rounded-2xl bg-[#071811]/90 p-3 ring-1 ring-white/[0.05]">
          <p className="text-[11px] text-[#9AB5A6]">Gorgées</p>
          <p className="mt-0.5 font-mono text-xl font-semibold text-[#E6B84C] tabular-nums">
            {totalSips}
          </p>
        </div>
        <div className="rounded-2xl bg-[#071811]/90 p-3 ring-1 ring-white/[0.05]">
          <p className="text-[11px] text-[#9AB5A6]">Doubles</p>
          <p className="mt-0.5 font-mono text-xl font-semibold text-[#6EE7B7] tabular-nums">
            {totalDoubles}
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-[#071811]/90 px-3.5 py-2 ring-1 ring-white/[0.05]">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-xs text-[#7D9C8A]">
              <th className="py-2 font-medium">Joueur</th>
              <th className="py-2 text-right font-medium">Bues</th>
              <th className="py-2 text-right font-medium">Données</th>
              <th className="py-2 text-right font-medium">Triman</th>
            </tr>
          </thead>
          <tbody>
            {sortedBySips.map((player) => (
              <tr key={player.id}>
                <td className="py-2 pr-2 font-medium text-[#F8F4E8]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="truncate max-w-[120px]">{player.name}</span>
                    {player.id === trimanId && (
                      <Crown className="h-3.5 w-3.5 text-[#E6B84C] shrink-0" />
                    )}
                  </span>
                </td>
                <td className="py-2 text-right font-mono font-semibold text-[#E6B84C] tabular-nums">
                  {player.sipsTaken}
                </td>
                <td className="py-2 text-right font-mono text-[#DCE8E0] tabular-nums">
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
        <div className="space-y-1.5">
          <h3 className="font-display text-sm font-bold text-[#F8F4E8]">
            Derniers lancers
          </h3>
          <ul className="space-y-1 max-h-[190px] overflow-y-auto">
            {history.slice(0, 15).map((entry) => (
              <li
                key={entry.id}
                className="flex items-baseline justify-between gap-2 rounded-xl bg-[#081912] px-3 py-2 text-xs"
              >
                <span className="text-[#C7DBD0] truncate">
                  <strong className="text-[#F8F4E8]">{entry.rollerName}</strong> · {entry.summary}
                </span>
                <span className="font-mono text-[#E6B84C] tabular-nums shrink-0">
                  {entry.dice[0]}+{entry.dice[1]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {round > 0 && (
        <button
          type="button"
          onClick={onResetScores}
          className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-[#9AB5A6] hover:text-[#F8F4E8]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Réinitialiser les scores</span>
        </button>
      )}
    </div>
  );
};
