import React from 'react';
import { HouseRules } from '../game/trimanEngine';
import { triggerTapHaptic } from '../utils/sound';
import { useI18n } from '../i18n';

interface RulesPanelProps {
  houseRules: HouseRules;
  onUpdateHouseRules: (patch: Partial<HouseRules>) => void;
  canEditSharedRules?: boolean;
}

export const RulesPanel: React.FC<RulesPanelProps> = ({
  houseRules,
  onUpdateHouseRules,
  canEditSharedRules = true,
}) => {
  const { locale, setLocale, t } = useI18n();

  const coreRules = [
    { dice: t.rule3ShortKey, label: t.rule3MemoDesc, tone: 'gold' },
    { dice: t.ruleDouble3Key, label: t.ruleDouble3MemoDesc, tone: 'crimson' },
    { dice: t.ruleDouble1Key, label: t.ruleDouble1MemoDesc, tone: 'crimson' },
    { dice: t.rule61Key, label: t.rule61Desc, tone: 'emerald' },
    { dice: t.rule62Key, label: t.rule62Desc, tone: 'emerald' },
    { dice: t.rule63Key, label: t.rule63Desc, tone: 'emerald' },
    { dice: t.ruleOtherDoublesMemoKey, label: t.ruleOtherDoublesDesc, tone: 'ivory' },
    { dice: t.rule79Key, label: t.rule79Desc, tone: 'ivory' },
    { dice: t.rule1011Key, label: t.rule1011Desc, tone: 'ivory' },
    { dice: t.ruleNothingKey, label: t.ruleNothingDesc, tone: 'muted' },
  ] as const;

  const updateWithHaptic = (patch: Partial<HouseRules>) => {
    const nextSound = patch.soundEnabled ?? houseRules.soundEnabled;
    triggerTapHaptic(nextSound);
    onUpdateHouseRules(patch);
  };

  return (
    <div className="space-y-5">
      <section>
        <h2 className="font-display text-base font-bold text-[#F3EFE4]">
          {t.quickMemo}
        </h2>
        <dl className="mt-2.5 divide-y divide-white/[0.06] border-t border-b border-white/[0.06] text-sm">
          {coreRules.map((item) => (
            <div
              key={item.dice}
              className="flex items-baseline justify-between gap-3 py-2"
            >
              <dt
                className={`font-mono text-xs font-semibold shrink-0 ${
                  item.tone === 'gold'
                    ? 'text-[#B5882C]'
                    : item.tone === 'crimson'
                    ? 'text-[#F87171]'
                    : item.tone === 'emerald'
                    ? 'text-[#4EC592]'
                    : item.tone === 'muted'
                    ? 'text-[#6E8F7F]'
                    : 'text-[#F3EFE4]'
                }`}
              >
                {item.dice}
              </dt>
              <dd className="text-[#D6E5DD] text-right">{item.label}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-[#F3EFE4]">{t.variantsTitle}</h3>
          {!canEditSharedRules && (
            <span className="text-[11px] text-[#9AB5A6]">{t.hostControlled}</span>
          )}
        </div>
        <div className="mt-2.5 rounded-xl bg-[#040D09]/60 ring-1 ring-white/[0.06] divide-y divide-white/[0.06]">
          <ToggleRow
            label={t.ruleTrimanFrees}
            checked={houseRules.trimanFreesOnThree}
            disabled={!canEditSharedRules}
            onChange={(v) => updateWithHaptic({ trimanFreesOnThree: v })}
          />
          <ToggleRow
            label={t.ruleSumThree}
            checked={houseRules.sumThreeCounts}
            disabled={!canEditSharedRules}
            onChange={(v) => updateWithHaptic({ sumThreeCounts: v })}
          />
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <span className="text-sm text-[#F3EFE4]">{t.ruleEleven}</span>
            <div
              className={`flex items-center gap-0.5 rounded-lg bg-[#040D09] ring-1 ring-white/[0.08] p-0.5 shrink-0 ${
                !canEditSharedRules ? 'opacity-50' : ''
              }`}
            >
              <button
                type="button"
                disabled={!canEditSharedRules}
                onClick={() => updateWithHaptic({ elevenRule: 'roller' })}
                className={`min-h-[28px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  houseRules.elevenRule === 'roller'
                    ? 'bg-[#B5882C] text-[#040F0A] font-semibold'
                    : 'text-[#9AB5A6] hover:text-[#F3EFE4]'
                }`}
              >
                {t.elevenRoller}
              </button>
              <button
                type="button"
                disabled={!canEditSharedRules}
                onClick={() => updateWithHaptic({ elevenRule: 'nose' })}
                className={`min-h-[28px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  houseRules.elevenRule === 'nose'
                    ? 'bg-[#B5882C] text-[#040F0A] font-semibold'
                    : 'text-[#9AB5A6] hover:text-[#F3EFE4]'
                }`}
              >
                {t.elevenNose}
              </button>
            </div>
          </div>
          <ToggleRow
            label={t.ruleDistributionPopup}
            checked={houseRules.distributionPopupEnabled}
            disabled={!canEditSharedRules}
            onChange={(v) => updateWithHaptic({ distributionPopupEnabled: v })}
          />
          <ToggleRow
            label={t.ruleSound}
            checked={houseRules.soundEnabled}
            onChange={(v) => updateWithHaptic({ soundEnabled: v })}
          />
          <ToggleRow
            label={t.ruleShake}
            checked={houseRules.shakeToRoll}
            onChange={(v) => updateWithHaptic({ shakeToRoll: v })}
          />
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <span className="text-sm text-[#F3EFE4]">{t.languageLabel}</span>
            <div className="flex items-center gap-0.5 rounded-lg bg-[#040D09] ring-1 ring-white/[0.08] p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  triggerTapHaptic(houseRules.soundEnabled);
                  setLocale('fr');
                }}
                className={`min-h-[28px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  locale === 'fr'
                    ? 'bg-[#B5882C] text-[#040F0A] font-semibold'
                    : 'text-[#9AB5A6] hover:text-[#F3EFE4]'
                }`}
              >
                FR
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerTapHaptic(houseRules.soundEnabled);
                  setLocale('en');
                }}
                className={`min-h-[28px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  locale === 'en'
                    ? 'bg-[#B5882C] text-[#040F0A] font-semibold'
                    : 'text-[#9AB5A6] hover:text-[#F3EFE4]'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

function ToggleRow({
  label,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
      <span className="text-sm text-[#F3EFE4]">{label}</span>
      <button
        type="button"
        role="switch"
        disabled={disabled}
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-45 ${
          checked ? 'bg-[#0F5E2B]' : 'bg-white/[0.14]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-[#F3EFE4] transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}
