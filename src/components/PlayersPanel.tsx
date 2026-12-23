import React, { useState } from 'react';
import { Crown, LogOut, Plus, Trash2 } from 'lucide-react';
import { Player } from '../game/trimanEngine';
import { useI18n } from '../i18n';

interface PlayersPanelProps {
  players: Player[];
  currentPlayerIndex: number;
  trimanId: string | null;
  onAddPlayer: (name: string) => void;
  onRemovePlayer: (id: string) => void;
  onSetTriman: (id: string) => void;
  onSelectTurn: (index: number) => void;
  onlineMode?: boolean;
  isHost?: boolean;
  hostId?: string | null;
  youId?: string | null;
  connectedMap?: Record<string, boolean>;
  onBackToLobby?: () => void;
}

export const PlayersPanel: React.FC<PlayersPanelProps> = ({
  players,
  currentPlayerIndex,
  trimanId,
  onAddPlayer,
  onRemovePlayer,
  onSetTriman,
  onSelectTurn,
  onlineMode = false,
  isHost = true,
  hostId = null,
  youId = null,
  connectedMap,
  onBackToLobby,
}) => {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const canManage = !onlineMode || isHost;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || players.length >= 12) return;
    onAddPlayer(name.trim());
    setName('');
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-base font-bold text-[#F3EFE4]">
          {t.aroundTablePanelTitle}
        </h2>
        <span className="text-xs text-[#9AB5A6] tabular-nums">
          {t.playersCount(players.length)}
        </span>
      </div>

      <ul className="rounded-xl bg-[#040D09]/60 ring-1 ring-white/[0.06] divide-y divide-white/[0.06] overflow-hidden">
        {players.map((player, index) => {
          const isTurn = index === currentPlayerIndex;
          const isTriman = player.id === trimanId;
          const isYou = onlineMode && player.id === youId;
          const isPlayerHost = onlineMode && player.id === hostId;
          const isConnected = connectedMap ? connectedMap[player.id] !== false : true;

          return (
            <li
              key={player.id}
              className={`flex items-center justify-between gap-2 px-3 py-1.5 transition-colors ${
                isTurn ? 'bg-[#B5882C]/[0.08]' : ''
              }`}
            >
              <button
                type="button"
                disabled={!canManage}
                onClick={() => canManage && onSelectTurn(index)}
                className={`flex min-h-[42px] flex-1 min-w-0 items-center gap-2.5 text-left ${
                  canManage ? '' : 'cursor-default'
                }`}
              >
                <span
                  className={`font-mono text-xs tabular-nums w-4 shrink-0 ${
                    isTurn ? 'text-[#B5882C] font-bold' : 'text-[#6E8F7F]'
                  }`}
                >
                  {index + 1}
                </span>
                {onlineMode && (
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      isConnected ? 'bg-[#4EC592]' : 'bg-white/25'
                    }`}
                    aria-label={isConnected ? t.statusOnline : t.statusOffline}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-sm text-[#F3EFE4]">
                      {player.name}
                    </span>
                    {isTriman && (
                      <Crown className="h-3.5 w-3.5 text-[#B5882C] shrink-0" aria-label={t.trimanLabel} />
                    )}
                    {onlineMode && (isYou || isPlayerHost) && (
                      <span className="text-[11px] font-normal text-[#9AB5A6] shrink-0">
                        {isPlayerHost && isYou
                          ? t.badgeHostYou
                          : isPlayerHost
                          ? t.badgeHost
                          : t.badgeYou}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#9AB5A6] tabular-nums">
                    {t.sipsTakenCount(player.sipsTaken)}
                    {isTurn ? t.atDiceSuffix : ''}
                  </p>
                </div>
              </button>

              {canManage && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSetTriman(player.id)}
                    aria-label={t.setTrimanAria(player.name)}
                    className={`flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg transition-colors ${
                      isTriman
                        ? 'bg-[#B5882C]/18 text-[#B5882C]'
                        : 'text-[#9AB5A6] hover:bg-white/[0.07] hover:text-[#B5882C]'
                    }`}
                  >
                    <Crown className="h-4 w-4" />
                  </button>
                  {players.length > 2 && (!onlineMode || !isYou) && (
                    <button
                      type="button"
                      onClick={() => onRemovePlayer(player.id)}
                      aria-label={t.removePlayerAria(player.name)}
                      className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-[#F87171]/15 hover:text-[#F87171] transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {!onlineMode && players.length < 12 && (
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={22}
            placeholder={t.addPlayerInputPlaceholder}
            className="min-h-[42px] flex-1 min-w-0 rounded-xl bg-[#040D09]/75 px-3.5 text-base sm:text-sm text-[#F3EFE4] placeholder:text-[#6E8F7F] ring-1 ring-white/[0.09] focus:outline-none focus:ring-[#B5882C]/60"
          />
          <button
            type="submit"
            disabled={!name.trim()}
            aria-label={t.addAria}
            className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl bg-white/[0.06] text-[#B5882C] ring-1 ring-[#B5882C]/28 hover:bg-[#B5882C]/15 active:scale-[0.96] disabled:opacity-30 transition-all shrink-0"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>
      )}

      {onlineMode && isHost && onBackToLobby && (
        <button
          type="button"
          onClick={onBackToLobby}
          className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-[#9AB5A6] hover:text-[#F3EFE4] transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{t.backToLobby}</span>
        </button>
      )}
    </div>
  );
};
