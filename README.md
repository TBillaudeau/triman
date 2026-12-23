# Triman

Application web (PWA) du jeu de dés Triman, jouable en local hors-ligne ou en ligne à plusieurs.

Stack : React 19, Vite 8, TypeScript, Three.js, Tailwind CSS v4, Cloudflare Workers & Durable Objects (SQLite).

## Aperçu

| Desktop (dés 3D) | Mobile (PWA) |
| --- | --- |
| ![Table de jeu 3D sur ordinateur](docs/screenshots/desktop-table.jpg) | ![Interface mobile PWA](docs/screenshots/mobile-game.jpg) |

## Features

- **Dés 3D** rendus avec Three.js, tirages via `crypto.getRandomValues` et mise en pause du rendu quand l'onglet passe en arrière-plan.
- **Mode local** (2 à 12 joueurs sur un seul téléphone), avec un mode **Face à face** (vue de dessus et bandeaux retournés à 180° pour poser le tel au milieu de la table).
- **Multijoueur en ligne** via WebSockets sur Cloudflare Durable Objects : création d'un salon avec code à 5 caractères, lien direct (`?room=CODE`) ou QR Code. Chaque joueur lance depuis son appareil, avec un bouton pour relancer quelqu'un (son + vibration) quand c'est son tour.
- **PWA hors-ligne** : installable sur iOS et Android, fonctionne sans réseau en local, sons Web Audio, vibrations, Wake Lock pour éviter la mise en veille et polices embarquées localement.
- **Stats & bilan de soirée** : suivi des gorgées bues/données, nombre de fois Triman, historique des 50 derniers lancers et export du bilan en texte ou en image PNG.
- **FR / EN** : switch de langue directement dans la barre du haut.

## Règles

Le premier joueur qui sort un **3** (ou **1 + 2**) devient Triman. Tant qu'au moins une règle s'applique, le lanceur garde la main ; sinon il passe les dés au suivant.

| Tirage | Effet |
| --- | --- |
| **3** ou **1 + 2** | Le Triman boit 1 gorgée (ou se libère s'il sort lui-même un 3 simple) |
| **Double 3** | Cul sec du Triman |
| **Double 1** | Cul sec du lanceur |
| **6 + 1 / 6 + 2 / 6 + 3** | Tout le monde montre 1, 2 ou 3 doigts, le dernier boit 1 gorgée |
| **Autres doubles** (2, 4, 5, 6) | Le lanceur distribue X gorgées (2, 4, 5 ou 6) |
| **Somme = 7** | Le joueur à gauche boit 1 gorgée |
| **Somme = 9** | Le joueur à droite boit 1 gorgée |
| **Somme = 10** | Tout le monde boit 1 gorgée |
| **Somme = 11** | Le lanceur boit 1 gorgée (variante configurable : toucher le nez) |
| **Rien** | Passe les dés au joueur suivant |

## Structure

- `src/components/` - UI, scène 3D (`DiceTray3D.tsx`), table de jeu, lobby en ligne, modales QR Code et bilan PNG, contrôles PWA.
- `src/game/` - moteur de règles (`trimanEngine.ts`) et logique multijoueur partagée entre le dev local et le Worker (`roomProtocol.ts`).
- `src/hooks/` - client WebSocket avec reconnexion, prompt d'install PWA et Wake Lock.
- `src/i18n/` - traductions FR / EN.
- `src/utils/` - effets sonores Web Audio, haptique et gestion des mises à jour du Service Worker.
- `worker/index.ts` - Worker Cloudflare + Durable Object `TrimanRoom` (stockage SQLite et hibernation WebSocket).
- `server.ts` - serveur local Express + `ws` + Vite pour développer le multijoueur en local.
- `public/` - icônes PWA et fichier `_headers` Cloudflare.

## Lancer en local

Nécessite Node.js 22+ (ou Bun).

```bash
npm install
npm run dev
```

L'app et le serveur WebSocket tournent sur `http://localhost:3000`. Pour tester le multijoueur en local, ouvre simplement deux onglets : crée un salon dans le premier et rejoins avec le code dans le second.

Commandes :
- `npm run dev` : serveur de dev (front + WebSockets) sur le port 3000
- `npm run build` : build de prod + génération du Service Worker dans `dist/`
- `npm run deploy` : build puis déploiement Cloudflare (`vite build && wrangler deploy`)
- `npm run lint` : vérification TypeScript (`tsc --noEmit`)
- `npm start` : lance le serveur Node en prod sur `dist/`

## Déploiement Cloudflare

Tout tourne sur un seul Cloudflare Worker (compatible plan gratuit avec les Durable Objects SQLite définis dans `wrangler.jsonc`). Le Worker sert à la fois les fichiers statiques de `dist/` et les WebSockets sur `/api/rooms/:code/ws`.

En ligne de commande :

```bash
npm run deploy
```

Ou via GitHub dans **Cloudflare Dashboard > Workers & Pages > Create Worker** :
- Build command : `npm run build`
- Deploy command : `npx wrangler deploy`

## Licence

Apache-2.0. L'abus d'alcool est dangereux pour la santé, à consommer avec modération.
