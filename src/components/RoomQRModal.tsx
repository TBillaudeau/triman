import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Check, Copy, X } from 'lucide-react';
import { useI18n } from '../i18n';

interface RoomQRModalProps {
  roomCode: string;
  inviteUrl: string;
  copied: boolean;
  onCopyCode: () => void;
  onClose: () => void;
}

export const RoomQRModal: React.FC<RoomQRModalProps> = ({
  roomCode,
  inviteUrl,
  copied,
  onCopyCode,
  onClose,
}) => {
  const { t } = useI18n();

  const qrMatrix = useMemo(() => {
    try {
      const qr = QRCode.create(inviteUrl, { errorCorrectionLevel: 'M' });
      const size = qr.modules.size;
      const paths: string[] = [];
      for (let row = 0; row < size; row++) {
        for (let col = 0; col < size; col++) {
          if (qr.modules.get(row, col)) {
            paths.push(`M${col},${row}h1v1h-1z`);
          }
        }
      }
      return { size, pathData: paths.join('') };
    } catch {
      return null;
    }
  }, [inviteUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  const quietZone = 3;
  const viewBoxSize = qrMatrix ? qrMatrix.size + quietZone * 2 : 33;

  return createPortal(
    <div
      className="fixed inset-0 z-[9995] isolate flex items-end sm:items-center justify-center pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] [transform:translate3d(0,0,0)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={onClose}
    >
      <div aria-hidden="true" className="fixed inset-0 bg-black/75 backdrop-blur-sm" />
      <div
        className="relative z-10 w-full max-w-xs sm:max-w-sm rounded-2xl bg-[#071811] p-5 text-[#F3EFE4] ring-1 ring-[#B5882C]/35 shadow-[0_24px_60px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.1)] animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1 w-9 rounded-full bg-white/20 sm:hidden"
        />
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 id="qr-modal-title" className="font-display text-base font-bold text-[#F3EFE4]">
              {t.qrModalTitle}
            </h3>
            <p className="text-xs text-[#9AB5A6]">{t.qrModalSubtitle}</p>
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

        <div className="mt-4 flex flex-col items-center">
          <div className="w-full max-w-[236px] aspect-square rounded-2xl bg-[#F5EFE0] p-3 shadow-[0_12px_30px_rgba(0,0,0,0.45)] ring-1 ring-[#B5882C]/40 flex items-center justify-center">
            {qrMatrix ? (
              <svg
                viewBox={`${-quietZone} ${-quietZone} ${viewBoxSize} ${viewBoxSize}`}
                className="w-full h-full block"
                role="img"
                aria-label={t.qrImageAria(roomCode)}
                shapeRendering="crispEdges"
              >
                <rect
                  x={-quietZone}
                  y={-quietZone}
                  width={viewBoxSize}
                  height={viewBoxSize}
                  fill="#F5EFE0"
                />
                <path d={qrMatrix.pathData} fill="#040F0A" />
              </svg>
            ) : (
              <p className="font-mono text-2xl font-extrabold text-[#040F0A] tracking-[0.2em]">
                {roomCode}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onCopyCode}
            aria-label={t.copyCodeAria(roomCode)}
            className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-white/[0.06] px-4 font-mono text-lg font-extrabold tracking-[0.22em] text-[#B5882C] ring-1 ring-[#B5882C]/28 hover:bg-white/[0.1] active:scale-[0.97] transition-all"
          >
            <span>{roomCode}</span>
            {copied ? (
              <Check className="h-4 w-4 text-[#4EC592] shrink-0" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4 text-[#9AB5A6] shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
