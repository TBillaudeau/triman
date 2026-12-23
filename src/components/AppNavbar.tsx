import React from 'react';
import { BarChart3, BookOpen, Dices, Users } from 'lucide-react';
import { AppLogo } from './AppLogo';
import { PWAInstallButton } from './PWAControls';
import { triggerTapHaptic } from '../utils/sound';
import { useI18n } from '../i18n';

export type MobileNavTab = 'table' | 'players' | 'rules' | 'stats';

interface AppHeaderProps {
  /** Optional click handler on the brand mark (e.g. jump back to dice table) */
  onBrandClick?: () => void;
  /** Contextual right-side actions (single-line, compact) */
  actions?: React.ReactNode;
  /** Whether to show the PWA install CTA when available (desktop/non-installed) */
  showInstallButton?: boolean;
  /** Hide install button below sm breakpoint when other actions occupy the mobile header */
  hideInstallOnMobile?: boolean;
}

/**
 * Unified top navigation bar engineered for:
 * - iPhone PWA standalone (Dynamic Island / Notch shield + exact safe-area clearance)
 * - Mobile Safari / Chrome web (zero dead space, crisp 52px bar)
 * - Desktop web (aligned to max-w-6xl, hairline separator, single-line controls)
 */
export const AppHeader: React.FC<AppHeaderProps> = ({
  onBrandClick,
  actions,
  showInstallButton = true,
  hideInstallOnMobile = false,
}) => {
  const { locale, toggleLocale, t } = useI18n();

  const brandInner = (
    <>
      <AppLogo size="md" />
      <span className="font-display text-[17px] sm:text-lg font-extrabold tracking-tight text-[#F3EFE4] leading-none">
        Triman
      </span>
    </>
  );

  return (
    <>
      {/* Solid top safe-area shield prevents iOS Dynamic Island / status bar edge bleed */}
      <div
        aria-hidden="true"
        className="fixed top-0 inset-x-0 z-40 h-[env(safe-area-inset-top,0px)] bg-[#040F0A] pointer-events-none"
      />

      <header className="sticky top-0 z-30 shrink-0 bg-[#040F0A] lg:bg-[#040F0A]/95 lg:backdrop-blur-xl pt-safe px-safe border-b border-white/[0.08]">
        <div className="mx-auto flex h-[52px] sm:h-14 max-w-6xl items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6">
          {onBrandClick ? (
            <button
              type="button"
              onClick={onBrandClick}
              aria-label={t.brandAria}
              className="inline-flex min-h-[40px] items-center gap-2.5 whitespace-nowrap shrink-0 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B5882C]/60 active:opacity-80 transition-opacity"
            >
              {brandInner}
            </button>
          ) : (
            <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
              {brandInner}
            </div>
          )}

          <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 min-w-0">
            <button
              type="button"
              onClick={toggleLocale}
              aria-label={t.langSwitchAria}
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-white/[0.06] px-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#9AB5A6] ring-1 ring-white/[0.1] hover:bg-white/[0.11] hover:text-[#F3EFE4] active:scale-[0.96] transition-all whitespace-nowrap shrink-0"
            >
              {locale === 'fr' ? 'EN' : 'FR'}
            </button>
            {showInstallButton && (
              <div className={hideInstallOnMobile ? 'hidden sm:flex' : 'flex'}>
                <PWAInstallButton />
              </div>
            )}
            {actions}
          </div>
        </div>
      </header>
    </>
  );
};

interface MobileBottomBarProps {
  activeTab: MobileNavTab;
  onSelectTab: (tab: MobileNavTab) => void;
  soundEnabled: boolean;
}

const MOBILE_TABS: ReadonlyArray<{
  id: MobileNavTab;
  labelKey: 'navTable' | 'navPlayers' | 'navRules' | 'navStats';
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'table', labelKey: 'navTable', icon: Dices },
  { id: 'players', labelKey: 'navPlayers', icon: Users },
  { id: 'rules', labelKey: 'navRules', icon: BookOpen },
  { id: 'stats', labelKey: 'navStats', icon: BarChart3 },
];

/**
 * Edge-to-edge native-style bottom tab bar for iPhone PWA & mobile web:
 * - Flush to bottom edge, seamlessly fills the iPhone Home Indicator safe-area
 * - Crisp top gold hairline indicator on the active tab (zero boxy pills)
 * - 54px touch target height per tab for effortless one-handed thumb use
 */
export const MobileBottomBar: React.FC<MobileBottomBarProps> = ({
  activeTab,
  onSelectTab,
  soundEnabled,
}) => {
  const { t } = useI18n();

  return (
    <nav
      aria-label={t.navMainAria}
      className="relative shrink-0 w-full z-40 lg:hidden nav-bottom-bar border-t border-white/[0.09] pb-safe px-safe"
    >
      <div className="mx-auto grid h-[54px] max-w-lg grid-cols-4 items-stretch">
        {MOBILE_TABS.map(({ id, labelKey, icon: Icon }) => {
          const active = activeTab === id;
          const label = t[labelKey];
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                triggerTapHaptic(soundEnabled);
                onSelectTab(id);
              }}
              className={`relative flex flex-col items-center justify-center gap-1 select-none transition-colors duration-150 active:scale-[0.94] focus-visible:outline-none ${
                active ? 'text-[#B5882C]' : 'text-[#89A596] hover:text-[#D6E5DD]'
              }`}
            >
              {/* Crisp top active hairline indicator */}
              <span
                aria-hidden="true"
                className={`absolute top-0 h-[2px] w-8 rounded-b-full bg-[#B5882C] transition-all duration-200 ${
                  active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
                }`}
              />
              <Icon
                className="h-[20px] w-[20px] shrink-0"
                strokeWidth={active ? 2.25 : 1.75}
                aria-hidden={true}
              />
              <span
                className={`text-[10.5px] leading-none tracking-[-0.01em] whitespace-nowrap ${
                  active ? 'font-bold' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
