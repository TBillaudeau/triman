import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Crown, Download, Share2, Trophy, X } from 'lucide-react';
import { Player } from '../game/trimanEngine';
import { AppLogo } from './AppLogo';
import { useI18n } from '../i18n';

interface PartyRecapModalProps {
  players: Player[];
  trimanId: string | null;
  round: number;
  onClose: () => void;
}

interface RecapAward {
  id: string;
  label: string;
  winnerNames: string;
  metric: string;
  tone: 'gold' | 'emerald' | 'crimson' | 'ivory';
}

function joinWinners(winners: Player[]): string {
  return winners.map((p) => p.name).join(' & ');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderRecapCanvasBlob(params: {
  title: string;
  summaryLine: string;
  awards: RecapAward[];
  rankingTitle: string;
  ranked: Player[];
  sipsLabel: (n: number) => string;
}): Promise<Blob | null> {
  const { title, summaryLine, awards, rankingTitle, ranked, sipsLabel } = params;
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);

  // Deep British emerald salon gradient
  const bg = ctx.createRadialGradient(width * 0.5, 180, 60, width * 0.5, height * 0.5, 980);
  bg.addColorStop(0, '#0E3320');
  bg.addColorStop(0.55, '#071B12');
  bg.addColorStop(1, '#040F0A');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Outer gold casino hairline frame
  drawRoundedRect(ctx, 44, 44, width - 88, height - 88, 36);
  ctx.strokeStyle = 'rgba(181, 136, 44, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Brand kicker & title
  ctx.textAlign = 'center';
  ctx.fillStyle = '#B5882C';
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('TRIMAN', width / 2, 128);

  ctx.fillStyle = '#F3EFE4';
  ctx.font = '800 60px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.fillText(title, width / 2, 200);

  ctx.fillStyle = '#9AB5A6';
  ctx.font = '500 26px "JetBrains Mono", monospace';
  ctx.fillText(summaryLine, width / 2, 250);

  // Hairline divider
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(100, 294);
  ctx.lineTo(width - 100, 294);
  ctx.stroke();

  // Awards section
  let cursorY = 340;
  const cardX = 96;
  const cardW = width - 192;
  const cardH = 112;
  const gap = 18;

  for (const award of awards.slice(0, 4)) {
    drawRoundedRect(ctx, cardX, cursorY, cardW, cardH, 22);
    ctx.fillStyle = 'rgba(4, 13, 9, 0.72)';
    ctx.fill();
    ctx.strokeStyle =
      award.tone === 'gold'
        ? 'rgba(181, 136, 44, 0.4)'
        : award.tone === 'emerald'
        ? 'rgba(78, 197, 146, 0.35)'
        : award.tone === 'crimson'
        ? 'rgba(248, 113, 113, 0.35)'
        : 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#9AB5A6';
    ctx.font = '600 23px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(award.label, cardX + 32, cursorY + 42);

    ctx.fillStyle = '#F3EFE4';
    ctx.font = '800 34px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.fillText(award.winnerNames.slice(0, 26), cardX + 32, cursorY + 86);

    ctx.textAlign = 'right';
    ctx.fillStyle =
      award.tone === 'gold'
        ? '#B5882C'
        : award.tone === 'emerald'
        ? '#4EC592'
        : award.tone === 'crimson'
        ? '#F87171'
        : '#F3EFE4';
    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.fillText(award.metric, cardX + cardW - 32, cursorY + 68);

    cursorY += cardH + gap;
  }

  // Leaderboard section
  cursorY += 26;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9AB5A6';
  ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(rankingTitle, cardX, cursorY);
  cursorY += 22;

  const visiblePlayers = ranked.slice(0, 5);
  const rowH = 62;
  drawRoundedRect(ctx, cardX, cursorY, cardW, visiblePlayers.length * rowH + 16, 22);
  ctx.fillStyle = 'rgba(4, 13, 9, 0.65)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  visiblePlayers.forEach((player, idx) => {
    const rowY = cursorY + 48 + idx * rowH;
    if (idx > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.beginPath();
      ctx.moveTo(cardX + 24, cursorY + 8 + idx * rowH);
      ctx.lineTo(cardX + cardW - 24, cursorY + 8 + idx * rowH);
      ctx.stroke();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = idx === 0 ? '#B5882C' : '#6E8F7F';
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillText(`#${idx + 1}`, cardX + 28, rowY);

    ctx.fillStyle = '#F3EFE4';
    ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(player.name.slice(0, 22), cardX + 94, rowY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#B5882C';
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillText(sipsLabel(player.sipsTaken), cardX + cardW - 28, rowY);
  });

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export const PartyRecapModal: React.FC<PartyRecapModalProps> = ({
  players,
  trimanId,
  round,
  onClose,
}) => {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [savingImage, setSavingImage] = useState(false);

  const ranked = useMemo(
    () => [...players].sort((a, b) => b.sipsTaken - a.sipsTaken || b.trimanCount - a.trimanCount),
    [players]
  );

  const totalSips = useMemo(
    () => players.reduce((acc, p) => acc + p.sipsTaken, 0),
    [players]
  );
  const totalDoubles = useMemo(
    () => players.reduce((acc, p) => acc + p.doublesCount, 0),
    [players]
  );

  const awards = useMemo<RecapAward[]>(() => {
    const list: RecapAward[] = [];
    if (players.length === 0) return list;

    const maxSips = Math.max(...players.map((p) => p.sipsTaken));
    if (maxSips > 0) {
      const winners = players.filter((p) => p.sipsTaken === maxSips);
      list.push({
        id: 'drinker',
        label: t.awardBiggestDrinker,
        winnerNames: joinWinners(winners),
        metric: t.awardSipsValue(maxSips),
        tone: 'crimson',
      });
    }

    const maxTriman = Math.max(...players.map((p) => p.trimanCount));
    if (maxTriman > 0) {
      const winners = players.filter((p) => p.trimanCount === maxTriman);
      list.push({
        id: 'triman',
        label: t.awardTrimanKing,
        winnerNames: joinWinners(winners),
        metric: t.awardTrimanValue(maxTriman),
        tone: 'gold',
      });
    }

    const maxGiven = Math.max(...players.map((p) => p.sipsGiven));
    const maxDoubles = Math.max(...players.map((p) => p.doublesCount));
    if (maxGiven > 0) {
      const winners = players.filter((p) => p.sipsGiven === maxGiven);
      list.push({
        id: 'giver',
        label: t.awardBestGiver,
        winnerNames: joinWinners(winners),
        metric: t.awardGivenValue(maxGiven),
        tone: 'emerald',
      });
    } else if (maxDoubles > 0) {
      const winners = players.filter((p) => p.doublesCount === maxDoubles);
      list.push({
        id: 'doubles',
        label: t.awardDoubleKing,
        winnerNames: joinWinners(winners),
        metric: t.awardDoublesValue(maxDoubles),
        tone: 'emerald',
      });
    }

    if (players.length >= 2) {
      const minSips = Math.min(...players.map((p) => p.sipsTaken));
      if (minSips < maxSips) {
        const winners = players.filter((p) => p.sipsTaken === minSips);
        list.push({
          id: 'untouchable',
          label: t.awardUntouchable,
          winnerNames: joinWinners(winners),
          metric: t.awardSipsValue(minSips),
          tone: 'ivory',
        });
      }
    }

    return list;
  }, [players, t]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const summaryLine = t.recapSummaryLine(round, totalSips, totalDoubles);

  const shareText = useMemo(() => {
    const lines: string[] = [
      `🎲 ${t.recapShareTitle}`,
      summaryLine,
      '',
    ];
    for (const award of awards) {
      lines.push(`• ${award.label} : ${award.winnerNames} (${award.metric})`);
    }
    if (ranked.length > 0) {
      lines.push('', `${t.recapRankingTitle} :`);
      ranked.forEach((p, idx) => {
        const crown = p.id === trimanId ? ' 👑' : '';
        lines.push(`${idx + 1}. ${p.name}${crown} — ${t.awardSipsValue(p.sipsTaken)}`);
      });
    }
    return lines.join('\n');
  }, [t, summaryLine, awards, ranked, trimanId]);

  const handleShareText = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t.recapShareTitle,
          text: shareText,
        });
        return;
      } catch {
        // Fall through to clipboard if dismissed or unavailable
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleSaveOrShareImage = async () => {
    if (savingImage) return;
    setSavingImage(true);
    try {
      const blob = await renderRecapCanvasBlob({
        title: t.recapTitle,
        summaryLine,
        awards,
        rankingTitle: t.recapRankingTitle,
        ranked,
        sipsLabel: t.awardSipsValue,
      });
      if (!blob) return;

      const file = new File([blob], t.recapImageFilename, { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (
        typeof nav.share === 'function' &&
        typeof nav.canShare === 'function' &&
        nav.canShare({ files: [file] })
      ) {
        try {
          await nav.share({
            title: t.recapShareTitle,
            files: [file],
          });
          return;
        } catch {
          // User cancelled or fallback to download
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = t.recapImageFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setSavingImage(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9995] isolate flex items-end sm:items-center justify-center pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] [transform:translate3d(0,0,0)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="party-recap-title"
      onClick={onClose}
    >
      <div aria-hidden="true" className="fixed inset-0 bg-black/75 backdrop-blur-sm" />
      <div
        className="relative z-10 w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-[#071811] p-5 text-[#F3EFE4] ring-1 ring-[#B5882C]/35 shadow-[0_24px_60px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.1)] animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1 w-9 rounded-full bg-white/20 sm:hidden"
        />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AppLogo size="sm" />
            <div className="min-w-0">
              <h3
                id="party-recap-title"
                className="font-display text-lg font-extrabold text-[#F3EFE4] leading-tight truncate"
              >
                {t.recapTitle}
              </h3>
              <p className="mt-0.5 font-mono text-[11px] text-[#9AB5A6] tabular-nums truncate">
                {summaryLine}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeAria}
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-white/[0.08] hover:text-[#F3EFE4] transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {awards.length > 0 && (
          <div className="mt-4 rounded-xl bg-[#040D09]/70 ring-1 ring-white/[0.07] divide-y divide-white/[0.06]">
            {awards.map((award) => (
              <div
                key={award.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#9AB5A6]">{award.label}</p>
                  <p className="font-display text-sm font-bold text-[#F3EFE4] truncate">
                    {award.winnerNames}
                  </p>
                </div>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                    award.tone === 'gold'
                      ? 'text-[#B5882C]'
                      : award.tone === 'emerald'
                      ? 'text-[#4EC592]'
                      : award.tone === 'crimson'
                      ? 'text-[#F87171]'
                      : 'text-[#D6E5DD]'
                  }`}
                >
                  {award.metric}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4">
          <p className="text-xs font-semibold text-[#9AB5A6] flex items-center gap-1.5 mb-2">
            <Trophy className="h-3.5 w-3.5 text-[#B5882C]" aria-hidden="true" />
            <span>{t.recapRankingTitle}</span>
          </p>
          <ol className="rounded-xl bg-[#040D09]/55 ring-1 ring-white/[0.06] divide-y divide-white/[0.05] max-h-[26dvh] overflow-y-auto">
            {ranked.map((player, idx) => (
              <li
                key={player.id}
                className="flex items-center justify-between gap-2 px-3.5 py-2 text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono text-xs font-bold tabular-nums w-5 shrink-0 ${
                      idx === 0 ? 'text-[#B5882C]' : 'text-[#6E8F7F]'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <span className="truncate font-semibold text-[#F3EFE4]">
                    {player.name}
                  </span>
                  {player.id === trimanId && (
                    <Crown className="h-3.5 w-3.5 text-[#B5882C] shrink-0" aria-label={t.trimanLabel} />
                  )}
                </div>
                <span className="font-mono text-xs font-semibold text-[#B5882C] tabular-nums shrink-0">
                  {t.awardSipsValue(player.sipsTaken)}
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={handleShareText}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#B5882C] px-4 text-sm font-extrabold text-[#040F0A] hover:bg-[#C69838] active:scale-[0.98] transition-all whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.recapCopiedBtn}</span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.recapShareBtn}</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={savingImage}
            onClick={handleSaveOrShareImage}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white/[0.06] px-4 text-sm font-semibold text-[#F3EFE4] ring-1 ring-white/[0.1] hover:bg-white/[0.11] active:scale-[0.98] disabled:opacity-45 transition-all whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4 text-[#B5882C] shrink-0" aria-hidden="true" />
            <span>{t.recapSaveImageBtn}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
