import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, MoreVertical, Share, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { AppLogo } from './AppLogo';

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
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl casino-card p-5 text-[#F8F4E8] ring-1 ring-[#E6B84C]/30 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E6B84C]/30 sm:hidden"
        />
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AppLogo size="sm" />
            <h3 id="pwa-guide-title" className="font-display text-base font-bold text-[#F8F4E8]">
              Installer Triman
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-[#9AB5A6] hover:bg-white/6 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isIOS ? (
          <p className="mt-3 text-sm text-[#D3E2D9] leading-relaxed">
            1. Appuie sur{' '}
            <strong className="text-white inline-flex items-center gap-1">
              Partager <Share className="h-3.5 w-3.5 inline text-[#E6B84C]" />
            </strong>{' '}
            en bas de Safari.
            <br />
            2. Touche <strong className="text-white">Sur l’écran d’accueil</strong> puis{' '}
            <strong className="text-white">Ajouter</strong>.
          </p>
        ) : (
          <p className="mt-3 text-sm text-[#D3E2D9] leading-relaxed">
            1. Ouvre le menu{' '}
            <strong className="text-white inline-flex items-center gap-0.5">
              <MoreVertical className="h-3.5 w-3.5 inline text-[#E6B84C]" /> du navigateur
            </strong>
            .
            <br />
            2. Touche <strong className="text-white">Installer l’application</strong> ou{' '}
            <strong className="text-white">Ajouter à l’écran d’accueil</strong>.
          </p>
        )}

        <button
          type="button"
          onClick={onConfirm}
          className="mt-4 w-full min-h-[46px] rounded-2xl bg-[#E6B84C] text-sm font-extrabold text-[#071610] hover:bg-[#F1C965] active:scale-[0.98] transition-all"
        >
          Compris
        </button>
      </div>
    </div>,
    document.body
  );
};

export const PWAInstallButton: React.FC = () => {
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
        className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl bg-[#E6B84C]/14 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#E6B84C] ring-1 ring-[#E6B84C]/25 transition-colors hover:bg-[#E6B84C]/22 whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Installer</span>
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
      {createPortal(
        <div
          role="region"
          aria-label="Installer l’application"
          className={`fixed inset-x-0 z-50 lg:hidden pointer-events-none pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] ${
            hasBottomNav
              ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))]'
              : 'bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))]'
          }`}
        >
          <div className="pointer-events-auto mx-auto w-full max-w-md rounded-3xl bg-[#0B2218]/94 p-3 sm:p-3.5 text-[#F8F4E8] ring-1 ring-[#E6B84C]/35 shadow-[0_20px_50px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(230,184,76,0.18)] backdrop-blur-xl animate-sheet-up">
            <div className="flex items-center gap-2 sm:gap-3">
              <AppLogo size="sm" />

              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-bold leading-tight text-[#F8F4E8] truncate">
                  Installer Triman
                </p>
                <p className="mt-0.5 text-[11px] sm:text-xs text-[#9AB5A6] truncate">
                  Plein écran &amp; hors-ligne
                </p>
              </div>

              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#E6B84C] px-2.5 sm:px-3 text-xs font-extrabold text-[#071610] transition-all hover:bg-[#F1C965] active:scale-[0.97] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Installer</span>
              </button>

              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Fermer la proposition d’installation"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#89A896] transition-colors hover:bg-white/8 hover:text-[#F8F4E8]"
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
  const isOnline = useOnlineStatus();

  if (isOnline || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="status"
      className="fixed top-[calc(3.5rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl bg-[#0F2C1F] px-3 py-1.5 text-xs font-medium text-[#E6B84C] ring-1 ring-[#E6B84C]/25 shadow-xl whitespace-nowrap"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Hors-ligne</span>
    </div>,
    document.body
  );
};
