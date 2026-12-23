import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, MoreVertical, RefreshCw, Share, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { applyPWAUpdate, dismissPWAUpdate, subscribePWAUpdate } from '../utils/pwaUpdate';
import { AppLogo } from './AppLogo';
import { useI18n } from '../i18n';

const POPUP_DISMISSED_KEY = 'triman_pwa_popup_dismissed_v1';

interface InstallGuideModalProps {
  isIOS: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  isIOS,
  onClose,
  onConfirm,
}) => {
  const { t } = useI18n();
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] isolate flex items-end sm:items-center justify-center pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] [transform:translate3d(0,0,0)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
      onClick={onClose}
    >
      {/* Separate backdrop layer prevents iOS Safari nested backdrop-filter compositing inversion */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-black/75 backdrop-blur-sm"
      />
      <div
        className="relative z-10 w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-[#071811] p-5 text-[#F3EFE4] ring-1 ring-[#B5882C]/35 shadow-[0_24px_60px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.1)] animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1 w-9 rounded-full bg-white/20 sm:hidden"
        />
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AppLogo size="sm" />
            <h3 id="pwa-guide-title" className="font-display text-base font-bold text-[#F3EFE4]">
              {t.installTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeAria}
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-white/[0.08] hover:text-[#F3EFE4] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isIOS ? (
          <p className="mt-3 text-sm text-[#D6E5DD] leading-relaxed">
            {t.iosStep1Prefix}{' '}
            <strong className="text-[#F3EFE4] inline-flex items-center gap-1">
              {t.iosShareLabel} <Share className="h-3.5 w-3.5 inline text-[#B5882C]" />
            </strong>{' '}
            {t.iosStep1Suffix}
            <br />
            {t.iosStep2Prefix} <strong className="text-[#F3EFE4]">{t.iosAddHomeLabel}</strong>{' '}
            {t.iosStep2Middle} <strong className="text-[#F3EFE4]">{t.iosAddConfirmLabel}</strong>.
          </p>
        ) : (
          <p className="mt-3 text-sm text-[#D6E5DD] leading-relaxed">
            {t.otherStep1Prefix}{' '}
            <strong className="text-[#F3EFE4] inline-flex items-center gap-0.5">
              <MoreVertical className="h-3.5 w-3.5 inline text-[#B5882C]" /> {t.otherBrowserMenu}
            </strong>
            .
            <br />
            {t.otherStep2Prefix} <strong className="text-[#F3EFE4]">{t.otherInstallApp}</strong>{' '}
            {t.otherStep2Or} <strong className="text-[#F3EFE4]">{t.otherAddHome}</strong>.
          </p>
        )}

        <button
          type="button"
          onClick={onConfirm}
          className="mt-4 w-full min-h-[44px] rounded-xl bg-[#B5882C] text-sm font-extrabold text-[#040F0A] hover:bg-[#C69838] active:scale-[0.98] transition-all"
        >
          {t.gotIt}
        </button>
      </div>
    </div>,
    document.body
  );
};

export const PWAInstallButton: React.FC = () => {
  const { t } = useI18n();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else if (isIOS) {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#B5882C]/14 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#B5882C] ring-1 ring-[#B5882C]/30 transition-all hover:bg-[#B5882C]/22 active:scale-[0.97] whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{t.installBtn}</span>
      </button>

      {showGuide && (
        <InstallGuideModal
          isIOS={isIOS}
          onClose={() => setShowGuide(false)}
          onConfirm={() => setShowGuide(false)}
        />
      )}
    </>
  );
};

interface MobilePWAInstallPopupProps {
  hasBottomNav?: boolean;
}

export const MobilePWAInstallPopup: React.FC<MobilePWAInstallPopupProps> = ({
  hasBottomNav = false,
}) => {
  const { t } = useI18n();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [visible, setVisible] = useState(false);
  const [showManualSteps, setShowManualSteps] = useState(false);

  useEffect(() => {
    if (isInstalled) {
      setVisible(false);
      return;
    }

    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(POPUP_DISMISSED_KEY) === '1';
    } catch {
      dismissed = false;
    }
    if (dismissed) return;

    const timer = window.setTimeout(() => {
      setVisible(true);
    }, 650);

    return () => window.clearTimeout(timer);
  }, [isInstalled]);

  if (!visible || isInstalled || typeof document === 'undefined') return null;

  const handleDismiss = () => {
    setVisible(false);
    setShowManualSteps(false);
    try {
      window.localStorage.setItem(POPUP_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage errors in restricted contexts
    }
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        setVisible(false);
      }
    } else {
      setShowManualSteps(true);
    }
  };

  return (
    <>
      {!showManualSteps &&
        createPortal(
          <div
            role="region"
            aria-label={t.installRegionAria}
            className={`fixed inset-x-0 z-[9990] isolate lg:hidden pointer-events-none pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] [transform:translate3d(0,0,0)] ${
              hasBottomNav
                ? 'bottom-[calc(4rem+env(safe-area-inset-bottom,0px))]'
                : 'bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))]'
            }`}
          >
            <div className="pointer-events-auto mx-auto w-full max-w-md rounded-2xl bg-[#071811]/95 backdrop-blur-xl p-3 text-[#F3EFE4] ring-1 ring-[#B5882C]/30 shadow-[0_18px_44px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(181,136,44,0.22)] animate-sheet-up">
              <div className="flex items-center gap-2.5">
                <AppLogo size="sm" />

                <div className="min-w-0 flex-1">
                  <p className="font-display text-sm font-bold leading-tight text-[#F3EFE4] truncate">
                    {t.installTitle}
                  </p>
                  <p className="mt-0.5 text-[11px] sm:text-xs text-[#9AB5A6] truncate">
                    {t.fullscreenOffline}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#B5882C] px-2.5 sm:px-3 text-xs font-extrabold text-[#040F0A] transition-all hover:bg-[#C69838] active:scale-[0.97] whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.installBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label={t.dismissInstallAria}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#9AB5A6] transition-colors hover:bg-white/[0.08] hover:text-[#F3EFE4]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {showManualSteps && (
        <InstallGuideModal
          isIOS={isIOS}
          onClose={() => setShowManualSteps(false)}
          onConfirm={handleDismiss}
        />
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const { t } = useI18n();
  const isOnline = useOnlineStatus();

  if (isOnline || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="status"
      className="fixed top-[calc(3.85rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[9980] flex items-center gap-2 rounded-lg glass-dock px-3 py-1.5 text-xs font-medium text-[#B5882C] ring-1 ring-[#B5882C]/30 whitespace-nowrap"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{t.offlineBadge}</span>
    </div>,
    document.body
  );
};

export const PWAUpdateToast: React.FC = () => {
  const { t } = useI18n();
  const [updateReady, setUpdateReady] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => subscribePWAUpdate(setUpdateReady), []);

  if (!updateReady || typeof document === 'undefined') return null;

  const handleUpdate = () => {
    setUpdating(true);
    void applyPWAUpdate();
  };

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="fixed top-[calc(3.85rem+env(safe-area-inset-top,0px))] inset-x-0 z-[9995] pointer-events-none flex justify-center pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))]"
    >
      <div className="pointer-events-auto inline-flex items-center gap-2.5 rounded-xl glass-dock px-3 py-2 text-xs text-[#F3EFE4] ring-1 ring-[#B5882C]/35 animate-verdict-enter">
        <span className="font-medium whitespace-nowrap">
          {updating ? t.updatingLabel : t.updateReadyLabel}
        </span>
        <button
          type="button"
          disabled={updating}
          onClick={handleUpdate}
          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-[#B5882C] px-2.5 text-xs font-extrabold text-[#040F0A] hover:bg-[#C69838] active:scale-[0.97] disabled:opacity-60 transition-all whitespace-nowrap"
        >
          <RefreshCw
            className={`h-3 w-3 shrink-0 ${updating ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{t.refreshBtn}</span>
        </button>
        {!updating && (
          <button
            type="button"
            onClick={dismissPWAUpdate}
            aria-label={t.closeAria}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-white/[0.08] hover:text-[#F3EFE4] transition-colors"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>,
    document.body
  );
};
