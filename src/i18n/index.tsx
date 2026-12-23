import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { RollEffect, RollHistoryEntry } from '../game/trimanEngine';

export type Locale = 'fr' | 'en';

const LOCALE_STORAGE_KEY = 'triman_locale_v1';

export function getStoredLocale(): Locale {
  if (typeof window === 'undefined') return 'fr';
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'fr' || saved === 'en') return saved;
  } catch {
    // ignore storage errors
  }
  try {
    const navLang = (window.navigator.language || '').toLowerCase();
    if (navLang.startsWith('en')) return 'en';
  } catch {
    // ignore
  }
  return 'fr';
}

export const translations = {
  fr: {
    docTitle: 'Triman — Jeu de Dés',
    // Header & Navbar
    brandAria: 'Triman — Table de jeu',
    langSwitchAria: 'Passer en anglais',
    navMainAria: 'Navigation principale',
    navTable: 'Jeu',
    navPlayers: 'Joueurs',
    navRules: 'Règles',
    navStats: 'Stats',
    faceToFace: 'Face à face',
    newGame: 'Nouvelle',
    newGameAria: 'Nouvelle partie',
    leaveRoom: 'Quitter',
    leaveRoomAria: 'Quitter le salon',
    copied: 'Copié',
    copyRoomInviteAria: (code: string) => `Copier le lien du salon ${code}`,
    reconnectingBanner: 'Reconnexion au salon en cours...',

    // SetupScreen
    modeLabelAria: 'Mode de jeu',
    modeLocal: 'Local',
    modeOnline: 'En ligne',
    aroundTableTitle: 'Autour de la table',
    aroundTableSubtitle: 'Dans l’ordre des places pour le 7 (gauche) et le 9 (droite)',
    addPlayerLabel: 'Ajouter un joueur',
    addPlayerPlaceholder: 'Ajouter un pote...',
    addAria: 'Ajouter',
    playerNumberAria: (n: number) => `Joueur ${n}`,
    moveUpAria: (name: string) => `Monter ${name}`,
    moveDownAria: (name: string) => `Descendre ${name}`,
    removePlayerAria: (name: string) => `Retirer ${name}`,
    startLocal: 'Lancer',
    onlineTitle: 'Partie en ligne',
    onlineSubtitle: 'Chacun joue sur son téléphone — dés 3D et scores synchronisés en direct',
    yourNameLabel: 'Ton prénom',
    yourNamePlaceholder: 'Ex. Lucas',
    connecting: 'Connexion...',
    createRoom: 'Créer un salon',
    orJoin: 'ou rejoindre',
    roomCodeLabel: 'Code du salon',
    roomCodePlaceholder: 'CODE (EX. K7M4P)',
    joinRoom: 'Rejoindre',
    rulesTitle: 'Règles du Triman',
    rulesSubtitle: 'Premier 3 aux dés = Triman. Tant qu’une règle tombe, tu rejoues.',

    // Rules summary (Setup & OnlineLobby & RulesPanel)
    rule3Key: '3 ou 1+2',
    rule3ShortKey: '3 / 1+2',
    rule3Desc: 'Triman boit (ou se libère)',
    rule3MemoDesc: 'Triman boit 1 (ou se libère)',
    ruleDouble3Key: 'Double 3',
    ruleDouble3Desc: 'Cul sec Triman',
    ruleDouble3MemoDesc: 'Cul sec Triman !',
    ruleDouble1Key: 'Double 1',
    ruleDouble1Desc: 'Cul sec du lanceur',
    ruleDouble1MemoDesc: 'Cul sec du lanceur !',
    ruleFingersKey: '6+1 / 6+2 / 6+3',
    ruleFingersDesc: 'Montrer 1, 2 ou 3 doigts',
    rule61Key: '6 + 1',
    rule61Desc: 'Montrer 1 doigt (dernier boit)',
    rule62Key: '6 + 2',
    rule62Desc: 'Montrer 2 doigts (dernier boit)',
    rule63Key: '6 + 3',
    rule63Desc: 'Montrer 3 doigts (dernier boit)',
    ruleOtherDoublesKey: 'Autres doubles',
    ruleOtherDoublesMemoKey: 'Double 2/4/5/6',
    ruleOtherDoublesDesc: 'Distribue X gorgées',
    ruleSumsKey: '7 / 9 / 10 / 11',
    ruleSumsDesc: 'Gauche / Droite / Tous / Toi',
    rule79Key: '7 / 9',
    rule79Desc: 'À gauche / À droite boit 1',
    rule1011Key: '10 / 11',
    rule1011Desc: 'Tous / Lanceur (ou nez)',
    ruleNothingKey: 'Rien',
    ruleNothingDesc: 'Passe les dés au suivant',

    // OnlineLobby
    onlineRoomLabel: 'Salon en ligne',
    copyCodeAria: (code: string) => `Copier le code ${code}`,
    copyCodeShortAria: 'Copier le code',
    linkCopied: 'Lien copié',
    inviteFriends: 'Inviter des potes',
    shareTitle: (code: string) => `Triman — Salon ${code}`,
    shareText: (code: string) => `Rejoins ma partie de Triman (code ${code})`,
    playersInRoom: 'Joueurs dans le salon',
    seatingOrderHint: 'Ordre 7 (gauche) / 9 (droite)',
    statusOnline: 'En ligne',
    statusOffline: 'Hors ligne',
    badgeHostYou: 'Hôte · Toi',
    badgeHost: 'Hôte',
    badgeYou: 'Toi',
    startOnlineGame: 'Lancer la partie',
    minPlayersHint: 'Partage le code ou le lien — 2 joueurs minimum pour lancer.',
    waitingForHostBefore: 'En attente que',
    waitingForHostFallback: 'l’hôte',
    waitingForHostAfter: 'lance la partie...',
    onlineHowTitle: 'En ligne · Comment ça marche',
    onlineHowSubtitle:
      'Chaque joueur lance depuis son téléphone à son tour. Les dés 3D et les gorgées sont synchronisés en direct.',
    qrCodeBtn: 'QR Code',
    qrModalTitle: 'Scanner pour rejoindre',
    qrModalSubtitle: 'Ouvre l’appareil photo d’un autre téléphone.',
    qrImageAria: (code: string) => `QR Code d’invitation pour le salon ${code}`,

    // GameTable
    yourTurnLabel: 'À toi de lancer',
    atDiceLabel: 'Aux dés',
    trimanLabel: 'Triman',
    toBePicked: 'À désigner',
    noneLabel: 'Aucun',
    sipsShort: (n: number) => `${n}g`,
    turnOf: (name: string) => `Tour de ${name}`,
    pickTrimanTitle: 'Désignation du Triman',
    pickTrimanSubtitle: 'Premier qui sort un 3 (ou 1+2) prend la couronne.',
    nextToRoll: (name: string) => `À ${name} de lancer`,
    nextToRollShort: (name: string) => `À ${name}`,
    stillTurnOf: (name: string) => `Toujours au tour de ${name}`,
    keepsDiceTurn: (name: string) => `${name} rejoue`,
    passTurnTo: (name: string) => `Au tour de ${name}`,
    wearsCrown: (name: string) => `${name} porte la couronne`,
    letsGo: 'C’est parti',
    yourRollToStart: (name: string) => `À toi ${name} de lancer.`,
    somePlayer: 'Un joueur',
    ownerDistributing: (owner: string, sips: number) =>
      `${owner} distribue ${sips} gorgées...`,
    ownerPickingSlowest: (owner: string) => `${owner} choisit le dernier...`,
    distributeRegionAria: 'Distribuer les gorgées',
    pickSlowestRegionAria: 'Choix du joueur',
    distributeTitle: (sips: number) => `Distribue ${sips} gorgées`,
    remainingSips: (n: number) => `(${n} restante${n > 1 ? 's' : ''})`,
    skip: 'Passer',
    removeSipAria: (name: string) => `Retirer à ${name}`,
    giveSipAria: (name: string) => `Donner à ${name}`,
    confirmDistribution: 'Valider la distribution',
    drinksOneSuffix: '(boit 1)',
    pokeBtn: 'Relancer',
    pokeSent: 'Envoyé',
    pokeAria: (name: string) => `Relancer ${name}`,
    pokeIncomingRoll: (from: string) => `${from} te relance — à toi de lancer !`,
    pokeIncomingDistribute: (from: string) => `${from} te relance — distribue tes gorgées !`,
    pokeIncomingPick: (from: string) => `${from} te relance — choisis le joueur !`,

    // DiceTray3D
    trayAria: (d1: number, d2: number) =>
      `Plateau de dés 3D affichant ${d1} et ${d2}. Appuie pour lancer les dés.`,
    tapToRoll: 'Toucher pour lancer',

    // PlayersPanel
    aroundTablePanelTitle: 'Tour de table',
    playersCount: (n: number) => `${n} joueurs`,
    sipsTakenCount: (n: number) => `${n} gorgée${n > 1 ? 's' : ''}`,
    atDiceSuffix: ' · Aux dés',
    setTrimanAria: (name: string) => `Triman : ${name}`,
    addPlayerInputPlaceholder: 'Ajouter un joueur...',
    backToLobby: 'Retour au salon d’attente',

    // RulesPanel
    quickMemo: 'Mémo rapide',
    variantsTitle: 'Variantes',
    hostControlled: 'Réglées par l’hôte',
    ruleTrimanFrees: 'Triman libéré sur un 3 simple',
    ruleSumThree: '1 + 2 compte comme 3',
    ruleEleven: 'Règle du 11',
    elevenRoller: 'Lanceur',
    elevenNose: 'Nez',
    ruleDistributionPopup: 'Pop-up distribution de gorgées',
    ruleSound: 'Sons & vibrations',
    ruleShake: 'Secouer pour lancer',
    languageLabel: 'Langue',

    // StatsPanel
    rollsLabel: 'Lancers',
    sipsLabel: 'Gorgées',
    doublesLabel: 'Doubles',
    colPlayer: 'Joueur',
    colTaken: 'Bues',
    colGiven: 'Données',
    colTriman: 'Triman',
    recentRolls: 'Derniers lancers',
    resetScores: 'Réinitialiser les scores',
    recapBtn: 'Bilan de soirée',
    recapTitle: 'Bilan de soirée',
    recapSummaryLine: (rolls: number, sips: number, doubles: number) =>
      `${rolls} lancer${rolls > 1 ? 's' : ''} · ${sips} gorgée${sips > 1 ? 's' : ''} · ${doubles} double${doubles > 1 ? 's' : ''}`,
    awardBiggestDrinker: 'Plus gros buveur',
    awardTrimanKing: 'Roi du Triman',
    awardBestGiver: 'Généreux distributeur',
    awardDoubleKing: 'Roi des doubles',
    awardUntouchable: 'Intouchable',
    awardSipsValue: (n: number) => `${n} gorgée${n > 1 ? 's' : ''}`,
    awardGivenValue: (n: number) => `${n} donnée${n > 1 ? 's' : ''}`,
    awardTrimanValue: (n: number) => `${n}× Triman`,
    awardDoublesValue: (n: number) => `${n} double${n > 1 ? 's' : ''}`,
    recapRankingTitle: 'Classement',
    recapShareBtn: 'Partager',
    recapCopiedBtn: 'Bilan copié',
    recapSaveImageBtn: 'Image',
    recapShareTitle: 'Triman — Bilan de soirée',
    recapImageFilename: 'triman-bilan.png',

    // PWAControls
    installTitle: 'Installer Triman',
    closeAria: 'Fermer',
    iosStep1Prefix: '1. Appuie sur',
    iosShareLabel: 'Partager',
    iosStep1Suffix: 'en bas de Safari.',
    iosStep2Prefix: '2. Touche',
    iosAddHomeLabel: 'Sur l’écran d’accueil',
    iosStep2Middle: 'puis',
    iosAddConfirmLabel: 'Ajouter',
    otherStep1Prefix: '1. Ouvre le menu',
    otherBrowserMenu: 'du navigateur',
    otherStep2Prefix: '2. Touche',
    otherInstallApp: 'Installer l’application',
    otherStep2Or: 'ou',
    otherAddHome: 'Ajouter à l’écran d’accueil',
    gotIt: 'Compris',
    installBtn: 'Installer',
    installRegionAria: 'Installer l’application',
    fullscreenOffline: 'Plein écran & hors-ligne',
    dismissInstallAria: 'Fermer la proposition d’installation',
    offlineBadge: 'Hors-ligne',
    updatingLabel: 'Mise à jour…',
    updateReadyLabel: 'Mise à jour prête',
    refreshBtn: 'Actualiser',

    // ErrorBoundary
    errorTitle: 'Oups, petit souci d’affichage',
    errorSubtitle: 'Recharge l’application pour reprendre la partie proprement.',
    reloadBtn: 'Recharger',
    resetGameBtn: 'Réinitialiser la partie',

    // Client online errors
    errCannotConnect: 'Impossible de se connecter au serveur en ligne.',
    errRoomUnreachable: 'Salon inaccessible. Vérifie ta connexion ou le déploiement Cloudflare.',
    errEnterNameJoin: 'Entre ton prénom pour jouer en ligne.',
    errEnterValidCode: 'Entre un code de salon valide (4 à 8 caractères).',
    errEnterNameCreate: 'Entre ton prénom pour créer un salon.',
  },
  en: {
    docTitle: 'Triman — Dice Game',
    // Header & Navbar
    brandAria: 'Triman — Game Table',
    langSwitchAria: 'Switch to French',
    navMainAria: 'Main navigation',
    navTable: 'Play',
    navPlayers: 'Players',
    navRules: 'Rules',
    navStats: 'Stats',
    faceToFace: 'Face to face',
    newGame: 'New',
    newGameAria: 'New game',
    leaveRoom: 'Leave',
    leaveRoomAria: 'Leave room',
    copied: 'Copied',
    copyRoomInviteAria: (code: string) => `Copy invite link for room ${code}`,
    reconnectingBanner: 'Reconnecting to room...',

    // SetupScreen
    modeLabelAria: 'Game mode',
    modeLocal: 'Local',
    modeOnline: 'Online',
    aroundTableTitle: 'Around the table',
    aroundTableSubtitle: 'In seating order for 7 (left) and 9 (right)',
    addPlayerLabel: 'Add a player',
    addPlayerPlaceholder: 'Add a friend...',
    addAria: 'Add',
    playerNumberAria: (n: number) => `Player ${n}`,
    moveUpAria: (name: string) => `Move ${name} up`,
    moveDownAria: (name: string) => `Move ${name} down`,
    removePlayerAria: (name: string) => `Remove ${name}`,
    startLocal: 'Start',
    onlineTitle: 'Online game',
    onlineSubtitle: 'Everyone plays on their phone — 3D dice & sips synced live',
    yourNameLabel: 'Your name',
    yourNamePlaceholder: 'e.g. Alex',
    connecting: 'Connecting...',
    createRoom: 'Create a room',
    orJoin: 'or join',
    roomCodeLabel: 'Room code',
    roomCodePlaceholder: 'CODE (E.G. K7M4P)',
    joinRoom: 'Join',
    rulesTitle: 'Triman Rules',
    rulesSubtitle: 'First 3 rolled = Triman. Keep rolling as long as a rule hits.',

    // Rules summary
    rule3Key: '3 or 1+2',
    rule3ShortKey: '3 / 1+2',
    rule3Desc: 'Triman drinks (or breaks free)',
    rule3MemoDesc: 'Triman drinks 1 (or breaks free)',
    ruleDouble3Key: 'Double 3',
    ruleDouble3Desc: 'Triman chugs',
    ruleDouble3MemoDesc: 'Triman chugs!',
    ruleDouble1Key: 'Double 1',
    ruleDouble1Desc: 'Roller chugs',
    ruleDouble1MemoDesc: 'Roller chugs!',
    ruleFingersKey: '6+1 / 6+2 / 6+3',
    ruleFingersDesc: 'Hold up 1, 2 or 3 fingers',
    rule61Key: '6 + 1',
    rule61Desc: 'Hold up 1 finger (last drinks)',
    rule62Key: '6 + 2',
    rule62Desc: 'Hold up 2 fingers (last drinks)',
    rule63Key: '6 + 3',
    rule63Desc: 'Hold up 3 fingers (last drinks)',
    ruleOtherDoublesKey: 'Other doubles',
    ruleOtherDoublesMemoKey: 'Double 2/4/5/6',
    ruleOtherDoublesDesc: 'Give out X sips',
    ruleSumsKey: '7 / 9 / 10 / 11',
    ruleSumsDesc: 'Left / Right / All / You',
    rule79Key: '7 / 9',
    rule79Desc: 'Left / Right drinks 1',
    rule1011Key: '10 / 11',
    rule1011Desc: 'Everyone / Roller (or nose)',
    ruleNothingKey: 'Nothing',
    ruleNothingDesc: 'Pass dice to next player',

    // OnlineLobby
    onlineRoomLabel: 'Online room',
    copyCodeAria: (code: string) => `Copy room code ${code}`,
    copyCodeShortAria: 'Copy code',
    linkCopied: 'Link copied',
    inviteFriends: 'Invite friends',
    shareTitle: (code: string) => `Triman — Room ${code}`,
    shareText: (code: string) => `Join my Triman game (code ${code})`,
    playersInRoom: 'Players in room',
    seatingOrderHint: 'Order for 7 (left) / 9 (right)',
    statusOnline: 'Online',
    statusOffline: 'Offline',
    badgeHostYou: 'Host · You',
    badgeHost: 'Host',
    badgeYou: 'You',
    startOnlineGame: 'Start game',
    minPlayersHint: 'Share the code or link — at least 2 players needed to start.',
    waitingForHostBefore: 'Waiting for',
    waitingForHostFallback: 'the host',
    waitingForHostAfter: 'to start the game...',
    onlineHowTitle: 'Online · How it works',
    onlineHowSubtitle:
      'Each player rolls on their own phone on their turn. 3D dice and sips stay synced live.',
    qrCodeBtn: 'QR Code',
    qrModalTitle: 'Scan to join',
    qrModalSubtitle: 'Point any phone camera at this code.',
    qrImageAria: (code: string) => `Invitation QR code for room ${code}`,

    // GameTable
    yourTurnLabel: 'Your turn to roll',
    atDiceLabel: 'Rolling',
    trimanLabel: 'Triman',
    toBePicked: 'TBD',
    noneLabel: 'None',
    sipsShort: (n: number) => `${n}s`,
    turnOf: (name: string) => `${name}’s turn`,
    pickTrimanTitle: 'Pick the Triman',
    pickTrimanSubtitle: 'First player to roll a 3 (or 1+2) wears the crown.',
    nextToRoll: (name: string) => `${name}’s turn to roll`,
    nextToRollShort: (name: string) => `${name}’s turn`,
    stillTurnOf: (name: string) => `Still ${name}’s turn`,
    keepsDiceTurn: (name: string) => `${name} rolls again`,
    passTurnTo: (name: string) => `${name}’s turn`,
    wearsCrown: (name: string) => `${name} wears the crown`,
    letsGo: 'Let’s roll',
    yourRollToStart: (name: string) => `Your turn to roll, ${name}.`,
    somePlayer: 'A player',
    ownerDistributing: (owner: string, sips: number) =>
      `${owner} is giving out ${sips} sips...`,
    ownerPickingSlowest: (owner: string) => `${owner} is picking the last player...`,
    distributeRegionAria: 'Give out sips',
    pickSlowestRegionAria: 'Pick player',
    distributeTitle: (sips: number) => `Give out ${sips} sips`,
    remainingSips: (n: number) => `(${n} left)`,
    skip: 'Skip',
    removeSipAria: (name: string) => `Remove sip from ${name}`,
    giveSipAria: (name: string) => `Give sip to ${name}`,
    confirmDistribution: 'Confirm sips',
    drinksOneSuffix: '(drinks 1)',
    pokeBtn: 'Nudge',
    pokeSent: 'Sent',
    pokeAria: (name: string) => `Nudge ${name}`,
    pokeIncomingRoll: (from: string) => `${from} nudged you — your turn to roll!`,
    pokeIncomingDistribute: (from: string) => `${from} nudged you — give out your sips!`,
    pokeIncomingPick: (from: string) => `${from} nudged you — pick the player!`,

    // DiceTray3D
    trayAria: (d1: number, d2: number) =>
      `3D dice tray showing ${d1} and ${d2}. Tap to roll the dice.`,
    tapToRoll: 'Tap to roll',

    // PlayersPanel
    aroundTablePanelTitle: 'Table order',
    playersCount: (n: number) => `${n} players`,
    sipsTakenCount: (n: number) => `${n} sip${n === 1 ? '' : 's'}`,
    atDiceSuffix: ' · Rolling',
    setTrimanAria: (name: string) => `Set Triman: ${name}`,
    addPlayerInputPlaceholder: 'Add a player...',
    backToLobby: 'Back to lobby',

    // RulesPanel
    quickMemo: 'Quick reference',
    variantsTitle: 'House rules',
    hostControlled: 'Managed by host',
    ruleTrimanFrees: 'Triman breaks free on a single 3',
    ruleSumThree: '1 + 2 counts as a 3',
    ruleEleven: 'Rule of 11',
    elevenRoller: 'Roller',
    elevenNose: 'Nose',
    ruleDistributionPopup: 'Sip distribution pop-up',
    ruleSound: 'Sounds & haptics',
    ruleShake: 'Shake to roll',
    languageLabel: 'Language',

    // StatsPanel
    rollsLabel: 'Rolls',
    sipsLabel: 'Sips',
    doublesLabel: 'Doubles',
    colPlayer: 'Player',
    colTaken: 'Drank',
    colGiven: 'Given',
    colTriman: 'Triman',
    recentRolls: 'Recent rolls',
    resetScores: 'Reset scores',
    recapBtn: 'Party recap',
    recapTitle: 'Party recap',
    recapSummaryLine: (rolls: number, sips: number, doubles: number) =>
      `${rolls} roll${rolls === 1 ? '' : 's'} · ${sips} sip${sips === 1 ? '' : 's'} · ${doubles} double${doubles === 1 ? '' : 's'}`,
    awardBiggestDrinker: 'Biggest drinker',
    awardTrimanKing: 'Triman monarch',
    awardBestGiver: 'Top sip dealer',
    awardDoubleKing: 'King of doubles',
    awardUntouchable: 'Untouchable',
    awardSipsValue: (n: number) => `${n} sip${n === 1 ? '' : 's'}`,
    awardGivenValue: (n: number) => `${n} given`,
    awardTrimanValue: (n: number) => `${n}× Triman`,
    awardDoublesValue: (n: number) => `${n} double${n === 1 ? '' : 's'}`,
    recapRankingTitle: 'Leaderboard',
    recapShareBtn: 'Share',
    recapCopiedBtn: 'Recap copied',
    recapSaveImageBtn: 'Image',
    recapShareTitle: 'Triman — Party recap',
    recapImageFilename: 'triman-recap.png',

    // PWAControls
    installTitle: 'Install Triman',
    closeAria: 'Close',
    iosStep1Prefix: '1. Tap',
    iosShareLabel: 'Share',
    iosStep1Suffix: 'at the bottom of Safari.',
    iosStep2Prefix: '2. Tap',
    iosAddHomeLabel: 'Add to Home Screen',
    iosStep2Middle: 'then',
    iosAddConfirmLabel: 'Add',
    otherStep1Prefix: '1. Open the browser',
    otherBrowserMenu: 'menu',
    otherStep2Prefix: '2. Tap',
    otherInstallApp: 'Install app',
    otherStep2Or: 'or',
    otherAddHome: 'Add to Home Screen',
    gotIt: 'Got it',
    installBtn: 'Install',
    installRegionAria: 'Install app',
    fullscreenOffline: 'Fullscreen & offline',
    dismissInstallAria: 'Dismiss install prompt',
    offlineBadge: 'Offline',
    updatingLabel: 'Updating…',
    updateReadyLabel: 'Update ready',
    refreshBtn: 'Refresh',

    // ErrorBoundary
    errorTitle: 'Oops, display glitch',
    errorSubtitle: 'Reload the app to jump right back into your game.',
    reloadBtn: 'Reload',
    resetGameBtn: 'Reset game',

    // Client online errors
    errCannotConnect: 'Unable to connect to the online server.',
    errRoomUnreachable: 'Room unreachable. Check your connection or deployment.',
    errEnterNameJoin: 'Enter your name to play online.',
    errEnterValidCode: 'Enter a valid room code (4 to 8 characters).',
    errEnterNameCreate: 'Enter your name to create a room.',
  },
} as const;

export type Translations = (typeof translations)[Locale];

const SERVER_ERROR_MAP_EN: Record<string, string> = {
  'Format de message non supporté.': 'Unsupported message format.',
  'Message trop volumineux.': 'Message too large.',
  'Action invalide.': 'Invalid action.',
  'Rejoins d’abord le salon.': 'Join the room first.',
  'L’hôte t’a retiré du salon.': 'The host removed you from the room.',
  'Session invalide.': 'Invalid session.',
  'Entre un prénom valide.': 'Enter a valid name.',
  'Ce salon est plein (12 joueurs max).': 'This room is full (12 players max).',
  'Seul l’hôte peut lancer la partie.': 'Only the host can start the game.',
  'Il faut au moins 2 joueurs.': 'At least 2 players are required.',
  'Seul l’hôte peut revenir au salon.': 'Only the host can return to the lobby.',
  'La partie n’a pas encore commencé.': 'The game hasn’t started yet.',
  'Ce n’est pas à toi de distribuer.': 'It’s not your turn to give out sips.',
  'Trop de gorgées attribuées.': 'Too many sips assigned.',
  'Ce n’est pas à toi de choisir.': 'It’s not your turn to choose.',
  'Seul l’hôte peut réorganiser.': 'Only the host can reorder players.',
  'Seul l’hôte peut retirer un joueur.': 'Only the host can remove a player.',
  'Impossible sous 2 joueurs en partie.': 'Cannot go below 2 players mid-game.',
  'Seul l’hôte peut changer le Triman.': 'Only the host can change the Triman.',
  'Seul l’hôte peut passer le tour.': 'Only the host can change the turn.',
  'Seul l’hôte peut modifier les règles.': 'Only the host can update house rules.',
  'Seul l’hôte peut réinitialiser.': 'Only the host can reset scores.',
  'Impossible de se connecter au serveur en ligne.': 'Unable to connect to the online server.',
  'Salon inaccessible. Vérifie ta connexion ou le déploiement Cloudflare.':
    'Room unreachable. Check your connection or deployment.',
  'Entre ton prénom pour jouer en ligne.': 'Enter your name to play online.',
  'Entre un code de salon valide (4 à 8 caractères).':
    'Enter a valid room code (4 to 8 characters).',
  'Entre ton prénom pour créer un salon.': 'Enter your name to create a room.',
  'Ce joueur est hors-ligne.': 'That player is offline.',
  'Attends quelques secondes avant de relancer.': 'Wait a few seconds before nudging again.',
};

export function translateOnlineError(message: string | null, locale: Locale): string | null {
  if (!message) return null;
  if (locale === 'fr') return message;
  return SERVER_ERROR_MAP_EN[message] ?? message;
}

/** Localizes any RollEffect title using structured metadata (works even cross-language in online rooms) */
export function formatEffectTitle(effect: RollEffect, locale: Locale): string {
  if (locale === 'fr') return effect.title;
  const target = effect.targetName ?? '';
  const n = effect.fingersCount ?? 1;

  switch (effect.type) {
    case 'triman_crowned':
      return target ? `${target} is the Triman` : 'New Triman!';
    case 'triman_chug':
      return target ? `Triman chug (${target})` : 'Triman chug!';
    case 'triman_free':
      return target ? `${target} breaks free` : 'Triman breaks free';
    case 'triman_drink':
      return target ? `Triman (${target}) drinks 1` : 'Triman drinks 1';
    case 'roller_chug':
      return target ? `${target} chugs!` : 'Roller chugs!';
    case 'fingers':
      return `Hold up ${n} finger${n > 1 ? 's' : ''}`;
    case 'left':
      return target ? `${target} (left) drinks 1` : 'Left player drinks 1';
    case 'right':
      return target ? `${target} (right) drinks 1` : 'Right player drinks 1';
    case 'everyone':
      return 'Everyone drinks 1';
    case 'nose':
      return 'Finger on nose';
    case 'roller':
      return target ? `${target} drinks 1` : 'Roller drinks 1';
    case 'double':
      return `Give out ${effect.sips} sips`;
    case 'out_of_turn':
      return effect.activePlayerName
        ? `Out-of-turn penalty! ${target} drinks ${effect.sips} sips`
        : `Penalty! ${target} drinks ${effect.sips} sips`;
    case 'nothing':
      if (effect.id === 'pick_miss') return 'No 3';
      return target ? `Pass to ${target}` : 'Pass the dice';
    default:
      return effect.title;
  }
}

export function formatEffectDetail(effect: RollEffect, locale: Locale): string | undefined {
  if (locale === 'fr') return effect.detail;
  if (effect.type === 'out_of_turn') {
    if (effect.activePlayerName) {
      return `It was ${effect.activePlayerName}’s turn to roll.`;
    }
    return 'It wasn’t their turn';
  }
  if (effect.type === 'triman_free') {
    if (effect.extraEffects && effect.extraEffects.length > 0) {
      const extras = effect.extraEffects.map((e) => formatEffectTitle(e, 'en')).join(' · ');
      return `${extras} · Next 3 = Triman`;
    }
    return 'Next 3 = Triman';
  }
  return effect.detail;
}

export function formatSlowestPrompt(prompt: string | null, locale: Locale): string | null {
  if (!prompt || locale === 'fr') return prompt;
  if (prompt.includes('1 doigt')) return 'Last to hold up 1 finger';
  if (prompt.includes('2 doigts')) return 'Last to hold up 2 fingers';
  if (prompt.includes('3 doigts')) return 'Last to hold up 3 fingers';
  if (prompt.includes('nez')) return 'Last to touch their nose';
  if (prompt === 'Dernier joueur') return 'Last player';
  return prompt;
}

export function formatHistorySummary(entry: RollHistoryEntry, locale: Locale): string {
  if (locale === 'fr') return entry.summary;
  if (entry.effects && entry.effects.length > 0) {
    return entry.effects.map((e) => formatEffectTitle(e, 'en')).join(' · ');
  }
  if (entry.eventKind === 'triman_crowned') {
    return `${entry.rollerName} becomes Triman!`;
  }
  if (entry.eventKind === 'out_of_turn') {
    return `Out-of-turn penalty: ${entry.rollerName} drinks 2 sips`;
  }
  return entry.summary;
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  t: Translations;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'fr',
  setLocale: () => {},
  toggleLocale: () => {},
  t: translations.fr,
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<Locale>(getStoredLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore storage restriction
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: Locale = prev === 'fr' ? 'en' : 'fr';
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
      } catch {
        // ignore storage restriction
      }
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = translations[locale].docTitle;
  }, [locale]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      toggleLocale,
      t: translations[locale],
    }),
    [locale, setLocale, toggleLocale]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n() {
  return useContext(I18nContext);
}
