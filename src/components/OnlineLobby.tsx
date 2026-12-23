import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Dices,
  LogOut,
  QrCode,
  Share2,
  Trash2,
} from 'lucide-react';
import { OnlineRoomState } from '../game/roomProtocol';
import { OnlineConnectionStatus } from '../hooks/useOnlineRoom';
import { triggerTapHaptic } from '../utils/sound';
import { AppHeader } from './AppNavbar';
import { RoomQRModal } from './RoomQRModal';
import { useI18n } from '../i18n';

interface OnlineLobbyProps {
  state: OnlineRoomState;
  youId: string;
  status: OnlineConnectionStatus;
  soundEnabled: boolean;
  onStartGame: () => void;
  onMovePlayer: (playerId: string, direction: -1 | 1) => void;
  onKickPlayer: (playerId: string) => void;
  onLeave: () => void;
}

export const OnlineLobby: React.FC<OnlineLobbyProps> = ({
  state,
  youId,
  status,
  soundEnabled,
  onStartGame,
  onMovePlayer,
  onKickPlayer,
  onLeave,
}) => {
  const { t } = useI18n();
  const [copiedMode, setCopiedMode] = useState<'none' | 'code' | 'link'>('none');
  const [showQR, setShowQR] = useState(false);

  const isHost = state.hostId === youId;
  const host = state.players.find((p) => p.id === state.hostId);
  const canStart = state.players.length >= 2 && status === 'connected';

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${state.roomCode}`
      : `?room=${state.roomCode}`;

  const flashCopied = (mode: 'code' | 'link') => {
    setCopiedMode(mode);
    window.setTimeout(() => setCopiedMode('none'), 2200);
  };

  const handleCopyCode = async () => {
    triggerTapHaptic(soundEnabled);
    try {
      await navigator.clipboard.writeText(state.roomCode);
      flashCopied('code');
    } catch {
      // ignore
    }
  };

  const handleShareInvite = async () => {
    triggerTapHaptic(soundEnabled);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t.shareTitle(state.roomCode),
          text: t.shareText(state.roomCode),
          url: inviteUrl,
        });
        return;
      } catch {
        // Fall back to clipboard if share sheet is dismissed or unavailable
      }
    }
    try {
      await navigator.clipboard.writeText(inviteUrl);
      flashCopied('link');
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-dvh text-[#F3EFE4] flex flex-col">
      <AppHeader
        hideInstallOnMobile
        actions={
          <button
            type="button"
            onClick={() => {
              triggerTapHaptic(soundEnabled);
              onLeave();
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 text-xs font-semibold text-[#F3EFE4] ring-1 ring-white/[0.1] hover:bg-white/[0.11] active:scale-[0.96] transition-all whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t.leaveRoom}</span>
          </button>
        }
      />

      <main className="mx-auto w-full max-w-5xl flex-1 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))] sm:py-10 flex items-start sm:items-center justify-center">
        <div className="w-full grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Online Room Card */}
          <section className="rounded-2xl glass-surface ring-1 ring-[#B5882C]/16 p-5 sm:p-6 lg:col-span-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9AB5A6]">
                  {t.onlineRoomLabel}
                </p>
                <div className="mt-1 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    aria-label={t.copyCodeAria(state.roomCode)}
                    className="font-mono text-3xl sm:text-4xl font-extrabold tracking-[0.2em] text-[#B5882C] hover:text-[#C69838] transition-colors"
                  >
                    {state.roomCode}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    aria-label={t.copyCodeShortAria}
                    className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg bg-white/[0.06] text-[#9AB5A6] ring-1 ring-white/[0.09] hover:text-[#F3EFE4] active:scale-[0.95] transition-all"
                  >
                    {copiedMode === 'code' ? (
                      <Check className="h-4 w-4 text-[#4EC592]" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <span className="font-mono text-xs text-[#B5882C] tabular-nums shrink-0 mt-1">
                {state.players.length}/12
              </span>
            </div>

            {status === 'reconnecting' && (
              <p className="mt-3 rounded-xl bg-[#B5882C]/14 px-3 py-2 text-xs font-medium text-[#B5882C] ring-1 ring-[#B5882C]/28">
                {t.reconnectingBanner}
              </p>
            )}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={handleShareInvite}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-white/[0.06] px-4 text-sm font-semibold text-[#F3EFE4] ring-1 ring-white/[0.1] hover:bg-white/[0.1] active:scale-[0.98] transition-all whitespace-nowrap"
              >
                {copiedMode === 'link' ? (
                  <>
                    <Check className="h-4 w-4 text-[#4EC592] shrink-0" />
                    <span className="text-[#4EC592]">{t.linkCopied}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4 text-[#B5882C] shrink-0" />
                    <span>{t.inviteFriends}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerTapHaptic(soundEnabled);
                  setShowQR(true);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#B5882C]/14 px-3.5 sm:px-4 text-sm font-semibold text-[#B5882C] ring-1 ring-[#B5882C]/30 hover:bg-[#B5882C]/22 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
              >
                <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.qrCodeBtn}</span>
              </button>
            </div>

            <div className="mt-5 flex items-baseline justify-between gap-2">
              <h1 className="font-display text-base font-bold text-[#F3EFE4]">
                {t.playersInRoom}
              </h1>
              {isHost && state.players.length > 1 && (
                <span className="text-[11px] text-[#9AB5A6]">
                  {t.seatingOrderHint}
                </span>
              )}
            </div>

            <ul className="mt-2.5 rounded-xl bg-[#040D09]/60 ring-1 ring-white/[0.06] divide-y divide-white/[0.06] max-h-[40dvh] sm:max-h-[320px] overflow-y-auto">
              {state.players.map((player, index) => {
                const isYou = player.id === youId;
                const isPlayerHost = player.id === state.hostId;

                return (
                  <li
                    key={player.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="w-4 text-center font-mono text-xs text-[#6E8F7F] tabular-nums shrink-0">
                        {index + 1}
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          player.connected ? 'bg-[#4EC592]' : 'bg-white/25'
                        }`}
                        aria-label={player.connected ? t.statusOnline : t.statusOffline}
                      />
                      <span className="truncate text-sm font-semibold text-[#F3EFE4]">
                        {player.name}
                      </span>
                      <span className="text-xs text-[#9AB5A6] shrink-0">
                        {isPlayerHost && isYou
                          ? t.badgeHostYou
                          : isPlayerHost
                          ? t.badgeHost
                          : isYou
                          ? t.badgeYou
                          : ''}
                      </span>
                    </div>

                    {isHost && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            triggerTapHaptic(soundEnabled);
                            onMovePlayer(player.id, -1);
                          }}
                          disabled={index === 0}
                          aria-label={t.moveUpAria(player.name)}
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-white/[0.07] hover:text-[#F3EFE4] disabled:opacity-20 transition-colors"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerTapHaptic(soundEnabled);
                            onMovePlayer(player.id, 1);
                          }}
                          disabled={index === state.players.length - 1}
                          aria-label={t.moveDownAria(player.name)}
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-white/[0.07] hover:text-[#F3EFE4] disabled:opacity-20 transition-colors"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        {!isYou && (
                          <button
                            type="button"
                            onClick={() => {
                              triggerTapHaptic(soundEnabled);
                              onKickPlayer(player.id);
                            }}
                            aria-label={t.removePlayerAria(player.name)}
                            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-[#F87171]/15 hover:text-[#F87171] transition-colors"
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

            {isHost ? (
              <div className="mt-5 space-y-2">
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={() => {
                    triggerTapHaptic(soundEnabled);
                    onStartGame();
                  }}
                  className="flex w-full min-h-[50px] items-center justify-center gap-2.5 rounded-xl bg-[#B5882C] px-5 text-base font-extrabold text-[#040F0A] hover:bg-[#C69838] active:scale-[0.985] disabled:opacity-35 transition-all"
                >
                  <Dices className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{t.startOnlineGame}</span>
                </button>
                {state.players.length < 2 && (
                  <p className="text-center text-xs text-[#9AB5A6]">
                    {t.minPlayersHint}
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-5 rounded-xl bg-[#040D09]/70 px-4 py-3.5 text-center ring-1 ring-white/[0.06]">
                <p className="text-sm font-medium text-[#D6E5DD]">
                  {t.waitingForHostBefore}{' '}
                  <span className="font-bold text-[#B5882C]">
                    {host?.name ?? t.waitingForHostFallback}
                  </span>{' '}
                  {t.waitingForHostAfter}
                </p>
              </div>
            )}
          </section>

          {/* Compact Rules Reference */}
          <aside className="rounded-2xl glass-surface ring-1 ring-[#B5882C]/16 p-5 sm:p-6 lg:col-span-5">
            <h2 className="font-display text-base font-bold text-[#F3EFE4]">
              {t.onlineHowTitle}
            </h2>
            <p className="mt-1 text-xs text-[#9AB5A6]">
              {t.onlineHowSubtitle}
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

      {showQR && (
        <RoomQRModal
          roomCode={state.roomCode}
          inviteUrl={inviteUrl}
          copied={copiedMode === 'code'}
          onCopyCode={handleCopyCode}
          onClose={() => setShowQR(false)}
        />
      )}
    </div>
  );
};
