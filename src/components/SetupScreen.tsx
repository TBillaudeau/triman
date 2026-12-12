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
    <div className="min-h-dvh text-[#F8F4E8] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#071610]/95 pt-safe px-safe backdrop-blur-md">
        <div className="mx-auto flex h-12 sm:h-14 max-w-5xl items-center justify-between gap-3 px-3 sm:px-6">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <AppLogo size="md" />
            <span className="font-display text-lg font-extrabold tracking-tight text-[#F8F4E8]">
              Triman
            </span>
          </div>
          <PWAInstallButton />
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))] sm:py-10 flex items-start sm:items-center justify-center">
        <div className="w-full grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Player Roster */}
          <section className="rounded-3xl casino-card ring-1 ring-[#E6B84C]/20 p-5 sm:p-7 lg:col-span-7">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-extrabold text-[#F8F4E8]">
                  Autour de la table
                </h1>
                <p className="mt-0.5 text-xs text-[#9AB5A6]">
                  Dans l’ordre des places pour le 7 (gauche) et le 9 (droite)
                </p>
              </div>
              <span className="font-mono text-xs text-[#E6B84C] tabular-nums shrink-0">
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
                className="min-h-[46px] flex-1 min-w-0 rounded-2xl bg-[#081912] px-4 text-base sm:text-sm text-[#F8F4E8] placeholder:text-[#658473] ring-1 ring-[#E6B84C]/12 focus:outline-none focus:ring-[#E6B84C]/60"
              />
              <button
                type="submit"
                disabled={!newName.trim() || players.length >= 12}
                aria-label="Ajouter"
                className="flex min-h-[46px] min-w-[46px] items-center justify-center rounded-2xl bg-[#133626] text-[#E6B84C] ring-1 ring-[#E6B84C]/20 hover:bg-[#194531] disabled:opacity-30 transition-colors shrink-0"
              >
                <Plus className="h-5 w-5" />
              </button>
            </form>

            <ul className="mt-4 space-y-1.5 max-h-[42dvh] sm:max-h-[340px] overflow-y-auto pr-0.5">
              {players.map((player, index) => (
                <li
                  key={player.id}
                  className="flex items-center gap-2 rounded-2xl bg-[#071811]/90 px-3 py-1.5 ring-1 ring-white/[0.04]"
                >
                  <span className="w-5 text-center font-mono text-xs text-[#E6B84C]/75 tabular-nums shrink-0">
                    {index + 1}
                  </span>
                  <input
                    type="text"
                    value={player.name}
                    onChange={(e) => handleRenamePlayer(player.id, e.target.value)}
                    aria-label={`Joueur ${index + 1}`}
                    maxLength={22}
                    className="min-h-[40px] flex-1 min-w-0 rounded-xl bg-transparent px-1.5 text-base font-medium text-[#F8F4E8] focus:bg-[#102E21] focus:outline-none"
                  />
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMove(index, -1)}
                      disabled={index === 0}
                      aria-label={`Monter ${player.name}`}
                      className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-[#89A896] hover:bg-white/6 hover:text-[#F8F4E8] disabled:opacity-20"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(index, 1)}
                      disabled={index === players.length - 1}
                      aria-label={`Descendre ${player.name}`}
                      className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-[#89A896] hover:bg-white/6 hover:text-[#F8F4E8] disabled:opacity-20"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    {players.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePlayer(player.id)}
                        aria-label={`Retirer ${player.name}`}
                        className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-[#89A896] hover:bg-red-500/15 hover:text-red-300"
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
              className="mt-5 flex w-full min-h-[54px] items-center justify-center gap-2.5 rounded-2xl bg-[#E6B84C] px-5 text-base font-extrabold text-[#071610] shadow-[0_6px_18px_rgba(0,0,0,0.36)] hover:bg-[#F0C968] active:scale-[0.99] disabled:opacity-35 transition-all"
            >
              <Dices className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Lancer</span>
            </button>
          </section>

          {/* Compact Rules Reference Card */}
          <aside className="rounded-3xl casino-card ring-1 ring-[#E6B84C]/20 p-5 sm:p-6 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#F8F4E8]">
                Règles du Triman
              </h2>
              <span aria-hidden="true" className="text-xs tracking-[0.22em] text-[#E6B84C]/65">
                ♠ ♥ ♦ ♣
              </span>
            </div>
            <p className="mt-1 text-xs text-[#9AB5A6]">
              Premier 3 aux dés = Triman. Tant qu’une règle tombe, tu rejoues.
            </p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4 rounded-xl bg-[#081912] px-3.5 py-2">
                <dt className="font-mono text-xs font-semibold text-[#E6B84C]">3 ou 1+2</dt>
                <dd className="text-[#DCE8E0] text-right">Triman boit (ou se libère)</dd>
              </div>
              <div className="flex justify-between gap-4 rounded-xl bg-[#081912] px-3.5 py-2">
                <dt className="font-mono text-xs font-semibold text-[#F87171]">Double 3</dt>
                <dd className="text-[#DCE8E0] text-right">Cul sec Triman</dd>
              </div>
              <div className="flex justify-between gap-4 rounded-xl bg-[#081912] px-3.5 py-2">
                <dt className="font-mono text-xs font-semibold text-[#F87171]">Double 1</dt>
                <dd className="text-[#DCE8E0] text-right">Cul sec du lanceur</dd>
              </div>
              <div className="flex justify-between gap-4 rounded-xl bg-[#081912] px-3.5 py-2">
                <dt className="font-mono text-xs font-semibold text-[#6EE7B7]">6+1 / 6+2 / 6+3</dt>
                <dd className="text-[#DCE8E0] text-right">Montrer 1, 2 ou 3 doigts</dd>
              </div>
              <div className="flex justify-between gap-4 rounded-xl bg-[#081912] px-3.5 py-2">
                <dt className="font-mono text-xs font-semibold text-[#F8F4E8]">Autres doubles</dt>
                <dd className="text-[#DCE8E0] text-right">Distribue X gorgées</dd>
              </div>
              <div className="flex justify-between gap-4 rounded-xl bg-[#081912] px-3.5 py-2">
                <dt className="font-mono text-xs font-semibold text-[#F8F4E8]">7 / 9 / 10 / 11</dt>
                <dd className="text-[#DCE8E0] text-right">Gauche / Droite / Tous / Toi</dd>
              </div>
            </dl>
          </aside>
        </div>
      </main>
    </div>
  );
};
