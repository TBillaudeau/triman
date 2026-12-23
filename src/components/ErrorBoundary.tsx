import React from 'react';
import { RotateCcw } from 'lucide-react';
import { AppLogo } from './AppLogo';
import { getStoredLocale, translations } from '../i18n';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetAndReload = () => {
    try {
      window.localStorage.removeItem('triman_pwa_state_v1');
    } catch {
      // Ignore storage errors
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const t = translations[getStoredLocale()];

    return (
      <div className="min-h-dvh bg-[#040F0A] text-[#F3EFE4] flex items-center justify-center p-6">
        <div className="w-full max-w-sm rounded-2xl glass-surface ring-1 ring-[#B5882C]/25 p-6 text-center space-y-4">
          <div className="flex justify-center">
            <AppLogo size="md" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-lg font-extrabold text-[#F3EFE4]">
              {t.errorTitle}
            </h1>
            <p className="text-xs text-[#9AB5A6]">
              {t.errorSubtitle}
            </p>
          </div>
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#B5882C] px-4 text-sm font-extrabold text-[#040F0A] hover:bg-[#C69838] active:scale-[0.98] transition-all"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{t.reloadBtn}</span>
            </button>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="w-full min-h-[40px] rounded-xl bg-white/[0.06] px-4 text-xs font-semibold text-[#9AB5A6] hover:text-[#F3EFE4] transition-colors"
            >
              {t.resetGameBtn}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
