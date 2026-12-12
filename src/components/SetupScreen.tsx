import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Dices, Plus, Trash2 } from 'lucide-react';
import { Player, createPlayer } from '../game/trimanEngine';
import { AppLogo } from './AppLogo';
import { PWAInstallButton } from './PWAControls';

interface SetupScreenProps {
  players: Player[];
  onChangePlayers: (players: Player[]) => void;
  onStartPickTriman: () => void;
}

export const SetupScreen: React.FC<SetupScreenProps> = ({
  players,
  onChangePlayers,
  onStartPickTriman,
}) => {
  const [newName, setNewName] = useState('');

  const handleAddPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned || players.length >= 12) return;
    onChangePlayers([...players, createPlayer(cleaned)]);
    setNewName('');
  };

  const handleRemovePlayer = (id: string) => {
    if (players.length <= 2) return;
    onChangePlayers(players.filter((p) => p.id !== id));
  };

  const handleRenamePlayer = (id: string, name: string) => {
    onChangePlayers(players.map((p) => (p.id === id ? { ...p, name } : p)));
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= players.length) return;
    const next = [...players];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChangePlayers(next);
  };

  const canStart = players.filter((p) => p.name.trim().length > 0).length >= 2;

  return (
    <div className="min-h-dvh text-[#F3EFE4] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#040F0A]/74 pt-safe px-safe backdrop-blur-2xl backdrop-saturate-150 border-b border-white/[0.08] shadow-[inset_0_-1px_0_rgba(181,136,44,0.08)]">
        <div className="mx-auto flex h-12 sm:h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <AppLogo size="md" />
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#F3EFE4]">
              Triman
            </span>
          </div>
          <PWAInstallButton />
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))] sm:py-10 flex items-start sm:items-center justify-center">
        <div className="w-full grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Player Roster */}
          <section className="rounded-2xl glass-surface ring-1 ring-[#B5882C]/16 p-5 sm:p-6 lg:col-span-7">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#F3EFE4]">
                  Autour de la table
                </h1>
                <p className="mt-0.5 text-xs text-[#9AB5A6]">
                  Dans l’ordre des places pour le 7 (gauche) et le 9 (droite)
                </p>
              </div>
              <span className="font-mono text-xs text-[#B5882C] tabular-nums shrink-0">
                {players.length}/12
              </span>
            </div>

            <form onSubmit={handleAddPlayer} className="mt-4 flex gap-2">
              <label htmlFor="new-player-input" className="sr-only">
                Ajouter un joueur
              </label>
              <input
                id="new-player-input"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={22}
                placeholder="Ajouter un pote..."
                className="min-h-[44px] flex-1 min-w-0 rounded-xl bg-[#040D09]/75 px-3.5 text-base sm:text-sm text-[#F3EFE4] placeholder:text-[#6E8F7F] ring-1 ring-white/[0.09] focus:outline-none focus:ring-[#B5882C]/60"
              />
              <button
                type="submit"
                disabled={!newName.trim() || players.length >= 12}
                aria-label="Ajouter"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/[0.06] text-[#B5882C] ring-1 ring-[#B5882C]/28 hover:bg-[#B5882C]/15 active:scale-[0.96] disabled:opacity-30 transition-all shrink-0"
              >
                <Plus className="h-5 w-5" />
              </button>
            </form>

            <ul className="mt-4 rounded-xl bg-[#040D09]/60 ring-1 ring-white/[0.06] divide-y divide-white/[0.06] max-h-[42dvh] sm:max-h-[340px] overflow-y-auto">
              {players.map((player, index) => (
                <li
                  key={player.id}
                  className="flex items-center gap-2 px-3 py-1.5"
                >
                  <span className="w-5 text-center font-mono text-xs text-[#6E8F7F] tabular-nums shrink-0">
                    {index + 1}
                  </span>
                  <input
                    type="text"
                    value={player.name}
                    onChange={(e) => handleRenamePlayer(player.id, e.target.value)}
                    aria-label={`Joueur ${index + 1}`}
                    maxLength={22}
                    className="min-h-[40px] flex-1 min-w-0 rounded-lg bg-transparent px-1.5 text-base font-medium text-[#F3EFE4] focus:bg-white/[0.06] focus:outline-none"
                  />
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMove(index, -1)}
                      disabled={index === 0}
                      aria-label={`Monter ${player.name}`}
                      className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-white/[0.07] hover:text-[#F3EFE4] disabled:opacity-20 transition-colors"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(index, 1)}
                      disabled={index === players.length - 1}
                      aria-label={`Descendre ${player.name}`}
                      className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-white/[0.07] hover:text-[#F3EFE4] disabled:opacity-20 transition-colors"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    {players.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePlayer(player.id)}
                        aria-label={`Retirer ${player.name}`}
                        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#9AB5A6] hover:bg-[#F87171]/15 hover:text-[#F87171] transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <button
              type="button"
              disabled={!canStart}
              onClick={onStartPickTriman}
              className="mt-5 flex w-full min-h-[50px] items-center justify-center gap-2.5 rounded-xl bg-[#B5882C] px-5 text-base font-extrabold text-[#040F0A] hover:bg-[#C69838] active:scale-[0.985] disabled:opacity-35 transition-all"
            >
              <Dices className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Lancer</span>
            </button>
          </section>

          {/* Compact Rules Reference */}
          <aside className="rounded-2xl glass-surface ring-1 ring-[#B5882C]/16 p-5 sm:p-6 lg:col-span-5">
            <h2 className="font-display text-base font-bold text-[#F3EFE4]">
              Règles du Triman
            </h2>
            <p className="mt-1 text-xs text-[#9AB5A6]">
              Premier 3 aux dés = Triman. Tant qu’une règle tombe, tu rejoues.
            </p>
            <dl className="mt-4 divide-y divide-white/[0.06] border-t border-white/[0.06] text-sm">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="font-mono text-xs font-semibold text-[#B5882C]">3 ou 1+2</dt>
                <dd className="text-[#D6E5DD] text-right">Triman boit (ou se libère)</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="font-mono text-xs font-semibold text-[#F87171]">Double 3</dt>
                <dd className="text-[#D6E5DD] text-right">Cul sec Triman</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="font-mono text-xs font-semibold text-[#F87171]">Double 1</dt>
                <dd className="text-[#D6E5DD] text-right">Cul sec du lanceur</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="font-mono text-xs font-semibold text-[#4EC592]">6+1 / 6+2 / 6+3</dt>
                <dd className="text-[#D6E5DD] text-right">Montrer 1, 2 ou 3 doigts</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="font-mono text-xs font-semibold text-[#F3EFE4]">Autres doubles</dt>
                <dd className="text-[#D6E5DD] text-right">Distribue X gorgées</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="font-mono text-xs font-semibold text-[#F3EFE4]">7 / 9 / 10 / 11</dt>
                <dd className="text-[#D6E5DD] text-right">Gauche / Droite / Tous / Toi</dd>
              </div>
            </dl>
          </aside>
        </div>
      </main>
    </div>
  );
};
