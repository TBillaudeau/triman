import React from 'react';
import { HouseRules } from '../game/trimanEngine';
import { triggerTapHaptic } from '../utils/sound';

interface RulesPanelProps {
  houseRules: HouseRules;
  onUpdateHouseRules: (patch: Partial<HouseRules>) => void;
  canEditSharedRules?: boolean;
}

const CORE_RULES = [
  { dice: '3 / 1+2', label: 'Triman boit 1 (ou se libère)', tone: 'gold' },
  { dice: 'Double 3', label: 'Cul sec Triman !', tone: 'crimson' },
  { dice: 'Double 1', label: 'Cul sec du lanceur !', tone: 'crimson' },
  { dice: '6 + 1', label: 'Montrer 1 doigt (dernier boit)', tone: 'emerald' },
  { dice: '6 + 2', label: 'Montrer 2 doigts (dernier boit)', tone: 'emerald' },
  { dice: '6 + 3', label: 'Montrer 3 doigts (dernier boit)', tone: 'emerald' },
  { dice: 'Double 2/4/5/6', label: 'Distribue X gorgées', tone: 'ivory' },
  { dice: '7 / 9', label: 'À gauche / À droite boit 1', tone: 'ivory' },
  { dice: '10 / 11', label: 'Tous / Lanceur (ou nez)', tone: 'ivory' },
  { dice: 'Rien', label: 'Passe les dés au suivant', tone: 'muted' },
] as const;

export const RulesPanel: React.FC<RulesPanelProps> = ({
  houseRules,
  onUpdateHouseRules,
  canEditSharedRules = true,
}) => {
  const updateWithHaptic = (patch: Partial<HouseRules>) => {
    const nextSound = patch.soundEnabled ?? houseRules.soundEnabled;
    triggerTapHaptic(nextSound);
    onUpdateHouseRules(patch);
  };

  return (
    <div className="space-y-5">
      <section>
        <h2 className="font-display text-base font-bold text-[#F3EFE4]">
          Mémo rapide
        </h2>
        <dl className="mt-2.5 divide-y divide-white/[0.06] border-t border-b border-white/[0.06] text-sm">
          {CORE_RULES.map((item) => (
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
          <h3 className="font-display text-sm font-bold text-[#F3EFE4]">Variantes</h3>
          {!canEditSharedRules && (
            <span className="text-[11px] text-[#9AB5A6]">Réglées par l’hôte</span>
          )}
        </div>
        <div className="mt-2.5 rounded-xl bg-[#040D09]/60 ring-1 ring-white/[0.06] divide-y divide-white/[0.06]">
          <ToggleRow
            label="Triman libéré sur un 3 simple"
            checked={houseRules.trimanFreesOnThree}
            disabled={!canEditSharedRules}
            onChange={(v) => updateWithHaptic({ trimanFreesOnThree: v })}
          />
          <ToggleRow
            label="1 + 2 compte comme 3"
            checked={houseRules.sumThreeCounts}
            disabled={!canEditSharedRules}
            onChange={(v) => updateWithHaptic({ sumThreeCounts: v })}
          />
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <span className="text-sm text-[#F3EFE4]">Règle du 11</span>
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
                Lanceur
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
                Nez
              </button>
            </div>
          </div>
          <ToggleRow
            label="Sons & vibrations"
            checked={houseRules.soundEnabled}
            onChange={(v) => updateWithHaptic({ soundEnabled: v })}
          />
          <ToggleRow
            label="Secouer pour lancer"
            checked={houseRules.shakeToRoll}
            onChange={(v) => updateWithHaptic({ shakeToRoll: v })}
          />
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
