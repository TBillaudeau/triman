<div align="center">
  <img src="public/icon.svg" alt="Triman Logo" width="76" height="76" />
  <h1>Triman — Jeu de Dés</h1>
  <p>
    <strong>Le classique jeu de dés Triman entre potes : dés 3D temps réel, mode local hors-ligne, mode Face à face et multijoueur en ligne 100 % Cloudflare.</strong>
  </p>
  <p>
    <code>React 19</code> · <code>Vite 8</code> · <code>Three.js</code> · <code>Tailwind CSS v4</code> · <code>PWA</code> · <code>Cloudflare Workers &amp; Durable Objects</code>
  </p>
</div>

---

## Aperçu

<table>
  <tr>
    <td width="68%" align="center">
      <strong>Table de jeu 3D (Desktop)</strong><br /><br />
      <img src="docs/screenshots/desktop-table.jpg" alt="Table de jeu 3D Triman sur ordinateur" />
    </td>
    <td width="32%" align="center">
      <strong>Application mobile (PWA)</strong><br /><br />
      <img src="docs/screenshots/mobile-game.jpg" alt="Interface mobile PWA de Triman" />
    </td>
  </tr>
</table>

---

## Fonctionnalités

- **Dés 3D physiques (Three.js)** : plateau feutrine émeraude et laiton doré, tirages cryptographiques (`crypto.getRandomValues`), pause automatique du rendu WebGL en arrière-plan pour préserver la batterie.
- **Mode Local & Face à face** : jouez de 2 à 12 joueurs sur un seul téléphone, avec un mode **Face à face** vue de dessus et bandeaux inversés à 180° pour jouer autour d’une table.
- **Multijoueur en ligne 100 % Cloudflare** : créez un salon avec un code à 5 caractères ou un lien d’invitation (`?room=CODE`). Chaque joueur lance depuis son téléphone avec synchronisation temps réel des dés 3D, verdicts, gorgées et règles via **Cloudflare Durable Objects (SQLite)** — sans aucun service externe.
- **Sensation app native (PWA)** : installable sur iPhone et Android, jouable 100 % hors-ligne en mode local, polices 100 % locales (zéro dépendance externe), retour haptique iOS (Taptic Engine) & Android, effets sonores Web Audio, détection des mises à jour automatiques et verrouillage d’écran actif (`Wake Lock`).
- **Suivi complet de la soirée** : compteur de gorgées bues/données, nombre de fois Triman, distribution rapide des doubles en pop-up non bloquant et historique des 50 derniers lancers.

---

## Règles du jeu

Premier joueur qui sort un **3** (ou **1 + 2**) devient **Triman**. Tant qu’au moins une règle s’applique, le lanceur garde les dés ; sinon il passe au joueur suivant.

| Tirage | Effet |
| :--- | :--- |
| **3** ou **1 + 2** | Le Triman boit 1 gorgée *(ou se libère s’il lance lui-même un 3 simple)* |
| **Double 3** | **Cul sec du Triman !** |
| **Double 1** | **Cul sec du lanceur !** |
| **6 + 1 / 6 + 2 / 6 + 3** | Tout le monde montre **1, 2 ou 3 doigts** — le dernier boit 1 gorgée |
| **Autres doubles** (2, 4, 5, 6) | Le lanceur distribue **X gorgées** *(2, 4, 5 ou 6)* |
| **Somme = 7** | Le joueur à **gauche** boit 1 gorgée |
| **Somme = 9** | Le joueur à **droite** boit 1 gorgée |
| **Somme = 10** | **Tout le monde** boit 1 gorgée |
| **Somme = 11** | Le **lanceur** boit 1 gorgée *(variante configurable : toucher le nez)* |
| **Rien** | Passe les dés au joueur suivant |

---

## Architecture du projet

```text
.
├── src/
│   ├── components/
│   │   ├── AppNavbar.tsx       # Top bar unifiée + barre basse mobile native PWA
│   │   ├── DiceTray3D.tsx      # Scène Three.js WebGL des dés 3D
│   │   ├── GameTable.tsx       # Table active, verdict et pop-ups de distribution
│   │   ├── OnlineLobby.tsx     # Salon d'attente multijoueur temps réel
│   │   ├── SetupScreen.tsx     # Écran d'accueil (Local / En ligne)
│   │   ├── PlayersPanel.tsx    # Ordre de table, Triman, présence en ligne
│   │   ├── RulesPanel.tsx      # Mémo des règles et variantes de soirée
│   │   ├── StatsPanel.tsx      # Classement des gorgées et historique
│   │   └── PWAControls.tsx     # Bouton d'installation, mode hors-ligne et toast MAJ
│   ├── game/
│   │   ├── trimanEngine.ts     # Moteur de règles pur & persistance locale
│   │   └── roomProtocol.ts     # Moteur multijoueur serveur-autoritaire partagé
│   ├── hooks/
│   │   ├── useOnlineRoom.ts    # Client WebSocket avec reconnexion & synchro 3D
│   │   ├── usePWAInstall.ts    # Détection iOS/Chromium et prompt d'installation
│   │   └── useWakeLock.ts      # Maintien de l'écran allumé pendant la partie
│   └── utils/
│       ├── sound.ts            # Synthèse Web Audio & haptique iOS / Android
│       └── pwaUpdate.ts        # Cycle de vie Service Worker & mise à jour fiable
├── worker/
│   └── index.ts                # Cloudflare Worker + Durable Object TrimanRoom (SQLite)
├── server.ts                   # Serveur local Express + WebSocket + Vite (dev)
├── wrangler.jsonc              # Configuration Cloudflare Workers + Assets + Durable Objects
├── public/                     # Icônes PWA PNG/SVG & en-têtes HTTP (_headers)
└── docs/screenshots/           # Captures d'écran du README
```

---

## Lancer en local

Prérequis : **Node.js 22+** ou **Bun**.

```bash
# Installer les dépendances
npm install

# Démarrer l'application + le serveur WebSocket multijoueur sur http://localhost:3000
npm run dev
```

> Pour tester le multijoueur en local, ouvrez simplement `http://localhost:3000` dans deux onglets différents : créez un salon dans le premier et rejoignez-le avec le code dans le second.

### Scripts disponibles

| Commande | Description |
| :--- | :--- |
| `npm run dev` | Lance le serveur de développement (front Vite + WebSockets multijoueurs) sur le port `3000` |
| `npm run build` | Compile l’application et le Service Worker PWA dans `dist/` |
| `npm run lint` | Vérifie le typage TypeScript strict (`tsc --noEmit`) |
| `npm start` | Démarre le serveur Node en mode production sur `dist/` |

---

## Déploiement 100 % Cloudflare

Le projet est configuré pour tourner intégralement sur **Cloudflare Workers** (plan gratuit compatible grâce aux Durable Objects SQLite dans `wrangler.jsonc`), sans aucun service externe :

1. Connectez votre dépôt GitHub dans **Cloudflare Dashboard → Workers & Pages → Create Worker (Import a repository)**.
2. Configurez les commandes :
   - **Build command** : `npm run build` *(ou `bun run build`)*
   - **Deploy command** : `npx wrangler deploy`
3. Déployez : le Worker sert à la fois les fichiers statiques PWA (`./dist`) et les salons WebSocket temps réel (`/api/rooms/:code/ws`).

Ou directement depuis votre terminal :

```bash
npm run build
npx wrangler deploy
```

---

## Sécurité

- **Serveur autoritaire** : les tirages de dés, l’ordre des tours et les actions d’hôte sont strictement validés côté serveur.
- **Sessions privées** : authentification par jeton de session envoyé uniquement dans le tunnel WebSocket (jamais dans l’URL, jamais diffusé aux autres joueurs).
- **Protection anti-abus** : plafonnement de la taille des messages (`4 Ko`), limite de joueurs/connexions par salon, limitation de fréquence sur les lancers et nettoyage automatique des salons inactifs.
- **Durcissement HTTP & Zéro fuite** : CSP stricte, HSTS, `X-Content-Type-Options: nosniff`, polices 100 % auto-hébergées et zéro traceur tiers.

---

## Licence

Distribué sous licence **Apache-2.0**. *L’abus d’alcool est dangereux pour la santé, à consommer avec modération.*
