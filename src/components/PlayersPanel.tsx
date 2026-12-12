import React, { useState } from 'react';
import { Crown, Plus, Trash2 } from 'lucide-react';
import { Player } from '../game/trimanEngine';

interface PlayersPanelProps {
  players: Player[];
  currentPlayerIndex: number;
  trimanId: string | null;
  onAddPlayer: (name: string) => void;
  onRemovePlayer: (id: string) => void;
  onSetTriman: (id: string) => void;
  onSelectTurn: (index: number) => void;
}

export const PlayersPanel: React.FC<PlayersPanelProps> = ({
  players,
  currentPlayerIndex,
  trimanId,
  onAddPlayer,
  onRemovePlayer,
  onSetTriman,
  onSelectTurn,
}) => {
  const [name, setName] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || players.length >= 12) return;
    onAddPlayer(name.trim());
    setName('');
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-base font-bold text-[#F8F4E8]">
          Tour de table
        </h2>
        <span className="text-xs text-[#9AB5A6] tabular-nums">
          {players.length} joueurs
        </span>
      </div>

      <ul className="space-y-1.5">
        {players.map((player, index) => {
          const isTurn = index === currentPlayerIndex;
          const isTriman = player.id === trimanId;

          return (
            <li
              key={player.id}
              className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2 transition-all ${
                isTurn
                  ? 'bg-[#143B29]/90 ring-1 ring-[#E6B84C]/38'
                  : 'bg-[#071811]/90 ring-1 ring-white/[0.04]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectTurn(index)}
                className="flex min-h-[44px] flex-1 min-w-0 items-center gap-2.5 text-left"
              >
                <span className="font-mono text-xs text-[#E6B84C]/70 tabular-nums w-4 shrink-0">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-sm text-[#F8F4E8]">
                      {player.name}
                    </span>
                    {isTriman && (
                      <Crown className="h-3.5 w-3.5 text-[#E6B84C] shrink-0" aria-label="Triman" />
                    )}
                  </div>
                  <p className="text-xs text-[#9AB5A6] tabular-nums">
                    {player.sipsTaken} gorgée{player.sipsTaken > 1 ? 's' : ''}
                    {isTurn ? ' · Aux dés' : ''}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onSetTriman(player.id)}
                  aria-label={`Triman : ${player.name}`}
                  className={`flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl transition-colors ${
                    isTriman
                      ? 'bg-[#E6B84C]/18 text-[#E6B84C]'
                      : 'text-[#89A896] hover:bg-white/6 hover:text-[#E6B84C]'
                  }`}
                >
                  <Crown className="h-4 w-4" />
                </button>
                {players.length > 2 && (
                  <button
                    type="button"
                    onClick={() => onRemovePlayer(player.id)}
                    aria-label={`Retirer ${player.name}`}
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-[#89A896] hover:bg-red-500/15 hover:text-red-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {players.length < 12 && (
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={22}
            placeholder="Ajouter un joueur..."
            className="min-h-[44px] flex-1 min-w-0 rounded-2xl bg-[#081912] px-3.5 text-base sm:text-sm text-[#F8F4E8] placeholder:text-[#658473] ring-1 ring-[#E6B84C]/12 focus:outline-none focus:ring-[#E6B84C]/60"
          />
          <button
            type="submit"
            disabled={!name.trim()}
            aria-label="Ajouter"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl bg-[#133626] text-[#E6B84C] ring-1 ring-[#E6B84C]/20 hover:bg-[#194531] disabled:opacity-30 shrink-0"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>
      )}
    </div>
  );
};
