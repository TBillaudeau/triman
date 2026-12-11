import React, { useEffect, useState } from 'react';
import { Download, MoreVertical, Share, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { AppLogo } from './AppLogo';

const POPUP_DISMISSED_KEY = 'triman_pwa_popup_dismissed_v1';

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
        className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl bg-[#E6B84C]/14 px-3 py-1.5 text-xs font-semibold text-[#E6B84C] ring-1 ring-[#E6B84C]/25 transition-colors hover:bg-[#E6B84C]/22 whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Installer</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#0C2319] p-5 text-[#F8F4E8] ring-1 ring-[#E6B84C]/20 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 id="pwa-guide-title" className="font-display text-base font-bold text-[#F8F4E8]">
                Installer sur iOS
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fermer"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-[#9AB5A6] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-[#D3E2D9] leading-relaxed">
              1. Appuie sur <strong className="text-white inline-flex items-center gap-1">Partager <Share className="h-3.5 w-3.5 inline" /></strong>.<br />
              2. Touche <strong className="text-white">Sur l’écran d’accueil</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full min-h-[44px] rounded-2xl bg-[#16803C] text-sm font-bold text-white hover:bg-[#1C9648]"
            >
              OK
            </button>
          </div>
        </div>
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

  if (!visible || isInstalled) return null;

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
      {/* Mobile floating install popup */}
      <div
        role="region"
        aria-label="Installer l’application"
        className={`fixed inset-x-3 z-50 lg:hidden transition-all duration-300 ${
          hasBottomNav
            ? 'bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))]'
            : 'bottom-[calc(1rem+env(safe-area-inset-bottom,0px))]'
        }`}
      >
        <div className="mx-auto max-w-md rounded-3xl bg-[#0C2319]/96 p-3.5 text-[#F8F4E8] ring-1 ring-[#E6B84C]/35 shadow-[0_18px_44px_rgba(0,0,0,0.68)] backdrop-blur-md">
          <div className="flex items-center gap-3">
            <AppLogo size="md" />

            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-bold leading-tight text-[#F8F4E8] truncate">
                Installer Triman
              </p>
              <p className="mt-0.5 text-xs text-[#9AB5A6] truncate">
                Plein écran &amp; mode hors-ligne
              </p>
            </div>

            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#E6B84C] px-3.5 text-xs font-extrabold text-[#071610] transition-colors hover:bg-[#F1C965] active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Installer</span>
            </button>

            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Fermer la proposition d’installation"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#89A896] transition-colors hover:bg-[#143928] hover:text-[#F8F4E8]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Fallback install instructions modal when native prompt isn't supported (e.g. iOS Safari) */}
      {showManualSteps && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/75 p-4 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-pwa-guide-title"
          onClick={() => setShowManualSteps(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#0C2319] p-5 text-[#F8F4E8] ring-1 ring-[#E6B84C]/30 shadow-2xl mb-[env(safe-area-inset-bottom,0px)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AppLogo size="sm" />
                <h3
                  id="mobile-pwa-guide-title"
                  className="font-display text-base font-bold text-[#F8F4E8]"
                >
                  Installer Triman
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowManualSteps(false)}
                aria-label="Fermer"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-[#9AB5A6] hover:text-white"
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
              onClick={handleDismiss}
              className="mt-4 w-full min-h-[44px] rounded-2xl bg-[#E6B84C] text-sm font-extrabold text-[#071610] hover:bg-[#F1C965] transition-colors"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl bg-[#0F2C1F] px-3 py-1.5 text-xs font-medium text-[#E6B84C] ring-1 ring-[#E6B84C]/25 shadow-xl whitespace-nowrap"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Hors-ligne</span>
    </div>
  );
};
