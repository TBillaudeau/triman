import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Dices,
  Globe,
  Loader2,
  Plus,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { Player, createPlayer } from '../game/trimanEngine';
import { isValidRoomCode, normalizeRoomCode } from '../game/roomProtocol';
import { OnlineConnectionStatus } from '../hooks/useOnlineRoom';
import { triggerTapHaptic } from '../utils/sound';
import { AppHeader } from './AppNavbar';
import { useI18n } from '../i18n';

const ONLINE_NAME_STORAGE_KEY = 'triman_online_name_v1';

function getInitialRoomCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = new URLSearchParams(window.location.search).get('room') ?? '';
    const clean = normalizeRoomCode(raw);
    return isValidRoomCode(clean) ? clean : '';
  } catch {
    return '';
  }
}

function getInitialOnlineName(fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  try {
    const saved = window.localStorage.getItem(ONLINE_NAME_STORAGE_KEY);
    if (saved && saved.trim().length > 0) return saved.trim().slice(0, 22);
  } catch {
    // ignore
  }
  return fallback;
}

interface SetupScreenProps {
  players: Player[];
  onChangePlayers: (players: Player[]) => void;
  onStartPickTriman: () => void;
  onlineStatus: OnlineConnectionStatus;
  onlineError: string | null;
  onClearOnlineError: () => void;
  onCreateOnlineRoom: (playerName: string) => void;
  onJoinOnlineRoom: (roomCode: string, playerName: string) => void;
  soundEnabled: boolean;
}

export const SetupScreen: React.FC<SetupScreenProps> = ({
  players,
  onChangePlayers,
  onStartPickTriman,
  onlineStatus,
  onlineError,
  onClearOnlineError,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  soundEnabled,
}) => {
  const { t } = useI18n();
  const initialInviteCode = getInitialRoomCodeFromUrl();
  const [mode, setMode] = useState<'local' | 'online'>(
    initialInviteCode ? 'online' : 'local'
  );
  const [newName, setNewName] = useState('');
  const [onlineName, setOnlineName] = useState(() =>
    getInitialOnlineName(players[0]?.name ?? '')
  );
  const [joinCode, setJoinCode] = useState(initialInviteCode);

  useEffect(() => {
    if (onlineError) {
      setMode('online');
    }
  }, [onlineError]);

  const persistOnlineName = (val: string) => {
    setOnlineName(val);
    if (onlineError) onClearOnlineError();
    try {
      window.localStorage.setItem(ONLINE_NAME_STORAGE_KEY, val.trim().slice(0, 22));
    } catch {
      // ignore
    }
  };

  const handleAddPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned || players.length >= 12) return;
    onChangePlayers([...players, createPlayer(cleaned)]);
    setNewName('');
  };

  const handleRemovePlayer = (id: string) => {
    if (players.length <= 2) return;
    onChangePlayers(players.filter((p) => p.id !== id));
  };

  const handleRenamePlayer = (id: string, name: string) => {
    onChangePlayers(players.map((p) => (p.id === id ? { ...p, name } : p)));
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= players.length) return;
    const next = [...players];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChangePlayers(next);
  };

  const handleCreateSubmit = () => {
    triggerTapHaptic(soundEnabled);
    onCreateOnlineRoom(onlineName);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    triggerTapHaptic(soundEnabled);
    onJoinOnlineRoom(joinCode, onlineName);
  };

  const canStartLocal = players.filter((p) => p.name.trim().length > 0).length >= 2;
  const isBusy = onlineStatus === 'connecting' || onlineStatus === 'reconnecting';
  const cleanOnlineName = onlineName.trim();
  const cleanJoinCode = normalizeRoomCode(joinCode);

  return (
    <div className="min-h-dvh text-[#F3EFE4] flex flex-col">
      <AppHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))] sm:py-10 flex items-start sm:items-center justify-center">
        <div className="w-full grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Main Setup Card */}
          <section className="rounded-2xl glass-surface ring-1 ring-[#B5882C]/16 p-5 sm:p-6 lg:col-span-7">
            {/* Local vs Online Mode Switch */}
            <div
              role="tablist"
              aria-label={t.modeLabelAria}
              className="grid grid-cols-2 gap-1 rounded-xl bg-[#040D09]/75 ring-1 ring-white/[0.07] p-1 mb-5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'local'}
                onClick={() => {
                  triggerTapHaptic(soundEnabled);
                  setMode('local');
                }}
                className={`flex min-h-[38px] items-center justify-center gap-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                  mode === 'local'
                    ? 'bg-[#B5882C]/18 text-[#B5882C] ring-1 ring-[#B5882C]/30'
                    : 'text-[#9AB5A6] hover:text-[#F3EFE4]'
                }`}
              >
                <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.modeLocal}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'online'}
                onClick={() => {
                  triggerTapHaptic(soundEnabled);
                  setMode('online');
                }}
                className={`flex min-h-[38px] items-center justify-center gap-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                  mode === 'online'
                    ? 'bg-[#B5882C]/18 text-[#B5882C] ring-1 ring-[#B5882C]/30'
                    : 'text-[#9AB5A6] hover:text-[#F3EFE4]'
                }`}
              >
                <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.modeOnline}</span>
              </button>
            </div>

            {mode === 'local' ? (
              <>
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#F3EFE4]">
                      {t.aroundTableTitle}
                    </h1>
                    <p className="mt-0.5 text-xs text-[#9AB5A6]">
                      {t.aroundTableSubtitle}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[#B5882C] tabular-nums shrink-0">
                    {players.length}/12
                  </span>
                </div>

                <form onSubmit={handleAddPlayer} className="mt-4 flex gap-2">
                  <label htmlFor="new-player-input" className="sr-only">
                    {t.addPlayerLabel}
                  </label>
                  <input
                    id="new-player-input"
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    maxLength={22}
                    placeholder={t.addPlayerPlaceholder}
                    className="min-h-[44px] flex-1 min-w-0 rounded-xl bg-[#040D09]/75 px-3.5 text-base sm:text-sm text-[#F3EFE4] placeholder:text-[#6E8F7F] ring-1 ring-white/[0.09] focus:outline-none focus:ring-[#B5882C]/60"
                  />
                  <button
                    type="submit"
                    disabled={!newName.trim() || players.length >= 12}
                    aria-label={t.addAria}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/[0.06] text-[#B5882C] ring-1 ring-[#B5882C]/28 hover:bg-[#B5882C]/15 active:scale-[0.96] disabled:opacity-30 transition-all shrink-0"
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                </form>

                <ul className="mt-4 rounded-xl bg-[#040D09]/60 ring-1 ring-white/[0.06] divide-y divide-white/[0.06] max-h-[42dvh] sm:max-h-[340px] overflow-y-auto">
                  {players.map((player, index) => (
                    <li
                      key={player.id}
                      className="flex items-center gap-2 px-3 py-1.5"
                    >
                      <span className="w-5 text-center font-mono text-xs text-[#6E8F7F] tabular-nums shrink-0">
                        {index + 1}
                      </span>
                      <input
                        type="text"
                        value={player.name}
                        onChange={(e) => handleRenamePlayer(player.id, e.target.value)}
                        aria-label={t.playerNumberAria(index + 1)}
                        maxLength={22}
                        className="min-h-[40px] flex-1 min-w-0 rounded-lg bg-transparent px-1.5 text-base font-medium text-[#F3EFE4] focus:bg-white/[0.06] focus:outline-none"
                      />
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMove(index, -1)}
                          disabled={index === 0}
                          aria-label={t.moveUpAria(player.name)}
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-white/[0.07] hover:text-[#F3EFE4] disabled:opacity-20 transition-colors"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMove(index, 1)}
                          disabled={index === players.length - 1}
                          aria-label={t.moveDownAria(player.name)}
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-white/[0.07] hover:text-[#F3EFE4] disabled:opacity-20 transition-colors"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        {players.length > 2 && (
                          <button
                            type="button"
                            onClick={() => handleRemovePlayer(player.id)}
                            aria-label={t.removePlayerAria(player.name)}
                            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-[#F87171]/15 hover:text-[#F87171] transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  disabled={!canStartLocal}
                  onClick={onStartPickTriman}
                  className="mt-5 flex w-full min-h-[50px] items-center justify-center gap-2.5 rounded-xl bg-[#B5882C] px-5 text-base font-extrabold text-[#040F0A] hover:bg-[#C69838] active:scale-[0.985] disabled:opacity-35 transition-all"
                >
                  <Dices className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{t.startLocal}</span>
                </button>
              </>
            ) : (
              <div>
                <div>
                  <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#F3EFE4]">
                    {t.onlineTitle}
                  </h1>
                  <p className="mt-0.5 text-xs text-[#9AB5A6]">
                    {t.onlineSubtitle}
                  </p>
                </div>

                {onlineError && (
                  <p
                    role="alert"
                    className="mt-4 rounded-xl bg-[#F87171]/12 px-3.5 py-2.5 text-xs font-medium text-[#FCA5A5] ring-1 ring-[#F87171]/30"
                  >
                    {onlineError}
                  </p>
                )}

                <div className="mt-4 space-y-1.5">
                  <label
                    htmlFor="online-player-name"
                    className="block text-xs font-semibold text-[#9AB5A6]"
                  >
                    {t.yourNameLabel}
                  </label>
                  <input
                    id="online-player-name"
                    type="text"
                    value={onlineName}
                    onChange={(e) => persistOnlineName(e.target.value)}
                    maxLength={22}
                    placeholder={t.yourNamePlaceholder}
                    autoComplete="nickname"
                    className="min-h-[46px] w-full rounded-xl bg-[#040D09]/75 px-3.5 text-base sm:text-sm font-medium text-[#F3EFE4] placeholder:text-[#6E8F7F] ring-1 ring-white/[0.09] focus:outline-none focus:ring-[#B5882C]/60"
                  />
                </div>

                <button
                  type="button"
                  disabled={!cleanOnlineName || isBusy}
                  onClick={handleCreateSubmit}
                  className="mt-4 flex w-full min-h-[50px] items-center justify-center gap-2.5 rounded-xl bg-[#B5882C] px-5 text-base font-extrabold text-[#040F0A] hover:bg-[#C69838] active:scale-[0.985] disabled:opacity-35 transition-all"
                >
                  {isBusy ? (
                    <Loader2 className="h-5 w-5 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Dices className="h-5 w-5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{isBusy ? t.connecting : t.createRoom}</span>
                </button>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-white/[0.08]" />
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[#6E8F7F]">
                    {t.orJoin}
                  </span>
                  <div className="h-px flex-1 bg-white/[0.08]" />
                </div>

                <form onSubmit={handleJoinSubmit} className="flex gap-2">
                  <label htmlFor="online-room-code" className="sr-only">
                    {t.roomCodeLabel}
                  </label>
                  <input
                    id="online-room-code"
                    type="text"
                    value={joinCode}
                    onChange={(e) => {
                      setJoinCode(normalizeRoomCode(e.target.value));
                      if (onlineError) onClearOnlineError();
                    }}
                    maxLength={8}
                    placeholder={t.roomCodePlaceholder}
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    className="min-h-[46px] flex-1 min-w-0 rounded-xl bg-[#040D09]/75 px-3.5 font-mono text-base sm:text-sm font-bold tracking-[0.16em] uppercase text-[#F3EFE4] placeholder:font-sans placeholder:tracking-normal placeholder:font-normal placeholder:text-[#6E8F7F] ring-1 ring-white/[0.09] focus:outline-none focus:ring-[#B5882C]/60"
                  />
                  <button
                    type="submit"
                    disabled={!cleanOnlineName || !isValidRoomCode(cleanJoinCode) || isBusy}
                    className="min-h-[46px] rounded-xl bg-white/[0.07] px-4 sm:px-5 text-sm font-bold text-[#F3EFE4] ring-1 ring-[#B5882C]/30 hover:bg-[#B5882C]/16 hover:text-[#B5882C] active:scale-[0.97] disabled:opacity-35 transition-all whitespace-nowrap shrink-0"
                  >
                    {t.joinRoom}
                  </button>
                </form>
              </div>
            )}
          </section>

          {/* Compact Rules Reference */}
          <aside className="rounded-2xl glass-surface ring-1 ring-[#B5882C]/16 p-5 sm:p-6 lg:col-span-5">
            <h2 className="font-display text-base font-bold text-[#F3EFE4]">
              {t.rulesTitle}
            </h2>
            <p className="mt-1 text-xs text-[#9AB5A6]">
              {t.rulesSubtitle}
            </p>
            <dl className="mt-4 divide-y divide-white/[0.06] border-t border-white/[0.06] text-sm">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="font-mono text-xs font-semibold text-[#B5882C]">{t.rule3Key}</dt>
                <dd className="text-[#D6E5DD] text-right">{t.rule3Desc}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="font-mono text-xs font-semibold text-[#F87171]">{t.ruleDouble3Key}</dt>
                <dd className="text-[#D6E5DD] text-right">{t.ruleDouble3Desc}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="font-mono text-xs font-semibold text-[#F87171]">{t.ruleDouble1Key}</dt>
                <dd className="text-[#D6E5DD] text-right">{t.ruleDouble1Desc}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="font-mono text-xs font-semibold text-[#4EC592]">{t.ruleFingersKey}</dt>
                <dd className="text-[#D6E5DD] text-right">{t.ruleFingersDesc}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="font-mono text-xs font-semibold text-[#F3EFE4]">{t.ruleOtherDoublesKey}</dt>
                <dd className="text-[#D6E5DD] text-right">{t.ruleOtherDoublesDesc}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="font-mono text-xs font-semibold text-[#F3EFE4]">{t.ruleSumsKey}</dt>
                <dd className="text-[#D6E5DD] text-right">{t.ruleSumsDesc}</dd>
              </div>
            </dl>
          </aside>
        </div>
      </main>
    </div>
  );
};
