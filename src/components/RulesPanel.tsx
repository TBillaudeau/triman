import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { CustomPartyRule, HouseRules } from '../game/trimanEngine';

interface RulesPanelProps {
  houseRules: HouseRules;
  customRules: CustomPartyRule[];
  currentRollerName: string;
  onUpdateHouseRules: (patch: Partial<HouseRules>) => void;
  onAddCustomRule: (text: string, authorName: string) => void;
  onRemoveCustomRule: (id: string) => void;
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
  customRules,
  currentRollerName,
  onUpdateHouseRules,
  onAddCustomRule,
  onRemoveCustomRule,
}) => {
  const [newRuleText, setNewRuleText] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleText.trim()) return;
    onAddCustomRule(newRuleText.trim(), currentRollerName);
    setNewRuleText('');
  };

  return (
    <div className="space-y-5">
      <section>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-[#F8F4E8]">
            Mémo rapide
          </h2>
          <span aria-hidden="true" className="text-[11px] tracking-[0.2em] text-[#E6B84C]/60">
            ♠ ♥ ♦ ♣
          </span>
        </div>
        <dl className="mt-2.5 space-y-1.5 text-sm">
          {CORE_RULES.map((item) => (
            <div
              key={item.dice}
              className="flex items-baseline justify-between gap-3 rounded-xl bg-[#081912] px-3.5 py-2"
            >
              <dt
                className={`font-mono text-xs font-semibold shrink-0 ${
                  item.tone === 'gold'
                    ? 'text-[#E6B84C]'
                    : item.tone === 'crimson'
                    ? 'text-[#F87171]'
                    : item.tone === 'emerald'
                    ? 'text-[#6EE7B7]'
                    : item.tone === 'muted'
                    ? 'text-[#89A896]'
                    : 'text-[#F8F4E8]'
                }`}
              >
                {item.dice}
              </dt>
              <dd className="text-[#DCE8E0] text-right">{item.label}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h3 className="font-display text-sm font-bold text-[#F8F4E8]">Variantes</h3>
        <div className="mt-2.5 space-y-1.5">
          <ToggleRow
            label="Triman libéré sur un 3 simple"
            checked={houseRules.trimanFreesOnThree}
            onChange={(v) => onUpdateHouseRules({ trimanFreesOnThree: v })}
          />
          <ToggleRow
            label="1 + 2 compte comme 3"
            checked={houseRules.sumThreeCounts}
            onChange={(v) => onUpdateHouseRules({ sumThreeCounts: v })}
          />
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#081912] px-3.5 py-2">
            <span className="text-sm text-[#F8F4E8]">Règle du 11</span>
            <div className="flex items-center gap-1 rounded-xl bg-[#0E281C] p-1 shrink-0">
              <button
                type="button"
                onClick={() => onUpdateHouseRules({ elevenRule: 'roller' })}
                className={`min-h-[30px] rounded-lg px-2.5 text-xs font-medium whitespace-nowrap ${
                  houseRules.elevenRule === 'roller'
                    ? 'bg-[#E6B84C] text-[#071610] font-semibold'
                    : 'text-[#89A896]'
                }`}
              >
                Lanceur
              </button>
              <button
                type="button"
                onClick={() => onUpdateHouseRules({ elevenRule: 'nose' })}
                className={`min-h-[30px] rounded-lg px-2.5 text-xs font-medium whitespace-nowrap ${
                  houseRules.elevenRule === 'nose'
                    ? 'bg-[#E6B84C] text-[#071610] font-semibold'
                    : 'text-[#89A896]'
                }`}
              >
                Nez
              </button>
            </div>
          </div>
          <ToggleRow
            label="Sons & vibrations"
            checked={houseRules.soundEnabled}
            onChange={(v) => onUpdateHouseRules({ soundEnabled: v })}
          />
          <ToggleRow
            label="Secouer pour lancer"
            checked={houseRules.shakeToRoll}
            onChange={(v) => onUpdateHouseRules({ shakeToRoll: v })}
          />
        </div>
      </section>

      <section>
        <h3 className="font-display text-sm font-bold text-[#F8F4E8]">
          Règles de la soirée ({customRules.length})
        </h3>

        {customRules.length > 0 && (
          <ul className="mt-2 space-y-1.5">
            {customRules.map((rule) => (
              <li
                key={rule.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#081912] px-3.5 py-2"
              >
                <span className="text-sm text-[#F8F4E8] min-w-0 break-words">
                  {rule.text}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveCustomRule(rule.id)}
                  aria-label="Supprimer"
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-[#89A896] hover:text-red-300 shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleSubmit} className="mt-2.5 flex gap-2">
          <input
            type="text"
            value={newRuleText}
            onChange={(e) => setNewRuleText(e.target.value)}
            maxLength={120}
            placeholder="Ajouter une règle..."
            className="min-h-[44px] flex-1 min-w-0 rounded-2xl bg-[#081912] px-3.5 text-base sm:text-sm text-[#F8F4E8] placeholder:text-[#658473] ring-1 ring-[#E6B84C]/12 focus:outline-none focus:ring-[#E6B84C]/60"
          />
          <button
            type="submit"
            disabled={!newRuleText.trim()}
            aria-label="Ajouter la règle"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl bg-[#133626] text-[#E6B84C] ring-1 ring-[#E6B84C]/20 hover:bg-[#194531] disabled:opacity-30 shrink-0"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>
      </section>
    </div>
  );
};

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-[#081912] px-3.5 py-2.5">
      <span className="text-sm text-[#F8F4E8]">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-[#16803C]' : 'bg-[#163325]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-[#F8F4E8] transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}
