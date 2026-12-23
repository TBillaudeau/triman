import { useCallback, useEffect, useRef, useState } from 'react';
import { HouseRules } from '../game/trimanEngine';
import {
  ClientMessage,
  OnlinePokeEvent,
  OnlineRoomState,
  POKE_COOLDOWN_MS,
  ServerMessage,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  sanitizePlayerName,
} from '../game/roomProtocol';
import {
  playChugChime,
  playDiceRollSound,
  playDoubleChime,
  playPassTurnSound,
  playPokeBell,
  playTrimanChime,
} from '../utils/sound';

const TOKEN_STORAGE_KEY = 'triman_online_token_v1';
const SESSION_STORAGE_KEY = 'triman_online_session_v1';
const ROLL_ANIMATION_MS = 890;
const HEARTBEAT_INTERVAL_MS = 25000;
const PONG_TIMEOUT_MS = 5500;

export type OnlineConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

interface SavedOnlineSession {
  code: string;
  name: string;
}

function getOrCreateClientToken(): string {
  try {
    const persistent = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (persistent && /^[a-zA-Z0-9_-]{8,80}$/.test(persistent)) {
      return persistent;
    }
  } catch {
    // ignore storage restriction
  }

  try {
    const legacy = window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (legacy && /^[a-zA-Z0-9_-]{8,80}$/.test(legacy)) {
      try {
        window.localStorage.setItem(TOKEN_STORAGE_KEY, legacy);
      } catch {
        // ignore
      }
      return legacy;
    }
  } catch {
    // ignore storage restriction
  }

  let token = '';
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    token = crypto.randomUUID().replace(/-/g, '');
  } else {
    const bytes = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    try {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } catch {
      // ignore
    }
  }
  return token;
}

function loadSavedSession(): SavedOnlineSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedOnlineSession>;
    const code = normalizeRoomCode(parsed.code ?? '');
    const name = sanitizePlayerName(parsed.name ?? '');
    if (!isValidRoomCode(code) || !name) return null;
    return { code, name };
  } catch {
    return null;
  }
}

function saveSession(session: SavedOnlineSession | null) {
  try {
    if (!session) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
}

function setUrlRoomParam(code: string | null) {
  try {
    const url = new URL(window.location.href);
    if (code) {
      url.searchParams.set('room', code);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  } catch {
    // ignore
  }
}

function buildWebSocketUrl(roomCode: string): string {
  const customBase = (import.meta.env.VITE_WS_BASE_URL as string | undefined)?.trim();
  if (customBase && /^wss?:\/\//i.test(customBase)) {
    return `${customBase.replace(/\/+$/, '')}/api/rooms/${roomCode}/ws`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/api/rooms/${roomCode}/ws`;
}

function playRevealFeedback(state: OnlineRoomState, soundEnabled: boolean) {
  if (state.phase === 'PICK_TRIMAN') {
    if (state.lastPickEffect?.type === 'out_of_turn') {
      playChugChime(soundEnabled);
    } else if (state.lastPickEffect?.type === 'triman_free') {
      playTrimanChime(soundEnabled);
    } else {
      playPassTurnSound(soundEnabled);
    }
    return;
  }

  const evaluation = state.lastEvaluation;
  if (!evaluation) {
    // Just crowned Triman
    if (state.lastPickEffect?.type === 'triman_crowned') {
      playTrimanChime(soundEnabled);
    }
    return;
  }

  const hasChug = evaluation.effects.some(
    (e) => e.type === 'triman_chug' || e.type === 'roller_chug' || e.type === 'out_of_turn'
  );
  const hasTriman = evaluation.effects.some(
    (e) => e.type === 'triman_drink' || e.type === 'triman_free'
  );
  const hasCelebration = evaluation.effects.some(
    (e) => e.type === 'double' || e.type === 'everyone' || e.type === 'fingers'
  );

  if (hasChug) {
    playChugChime(soundEnabled);
  } else if (hasCelebration) {
    playDoubleChime(soundEnabled);
  } else if (hasTriman) {
    playTrimanChime(soundEnabled);
  } else if (!evaluation.keepsDice) {
    playPassTurnSound(soundEnabled);
  } else {
    playTrimanChime(soundEnabled);
  }
}

export function useOnlineRoom(soundEnabled: boolean) {
  const [status, setStatus] = useState<OnlineConnectionStatus>('idle');
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [youId, setYouId] = useState<string | null>(null);
  const [serverState, setServerState] = useState<OnlineRoomState | null>(null);
  const [displayState, setDisplayState] = useState<OnlineRoomState | null>(null);
  const [liveDice, setLiveDice] = useState<[number, number]>([3, 4]);
  const [rollTrigger, setRollTrigger] = useState(0);
  const [isRolling, setIsRolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [incomingPoke, setIncomingPoke] = useState<OnlinePokeEvent | null>(null);
  const [pokeOnCooldown, setPokeOnCooldown] = useState(false);

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const wsRef = useRef<WebSocket | null>(null);
  const youIdRef = useRef<string | null>(null);
  const activeSessionRef = useRef<SavedOnlineSession | null>(null);
  const intentionalCloseRef = useRef(false);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const pongTimerRef = useRef<number | null>(null);
  const rollTimerRef = useRef<number | null>(null);
  const pokeBannerTimerRef = useRef<number | null>(null);
  const pokeCooldownTimerRef = useRef<number | null>(null);
  const isRollingRef = useRef(false);
  const latestStateRef = useRef<OnlineRoomState | null>(null);
  const lastSeenRollSeqRef = useRef<number | null>(null);

  const clearPongTimer = useCallback(() => {
    if (pongTimerRef.current !== null) {
      window.clearTimeout(pongTimerRef.current);
      pongTimerRef.current = null;
    }
  }, []);

  const clearPokeTimers = useCallback(() => {
    if (pokeBannerTimerRef.current !== null) {
      window.clearTimeout(pokeBannerTimerRef.current);
      pokeBannerTimerRef.current = null;
    }
    if (pokeCooldownTimerRef.current !== null) {
      window.clearTimeout(pokeCooldownTimerRef.current);
      pokeCooldownTimerRef.current = null;
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pingTimerRef.current !== null) {
      window.clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
    clearPongTimer();
    clearPokeTimers();
    if (rollTimerRef.current !== null) {
      window.clearTimeout(rollTimerRef.current);
      rollTimerRef.current = null;
    }
  }, [clearPongTimer, clearPokeTimers]);

  const sendRaw = useCallback((msg: ClientMessage): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }, []);

  const handleIncomingState = useCallback(
    (incoming: OnlineRoomState, nextYouId: string) => {
      youIdRef.current = nextYouId;
      setYouId(nextYouId);
      setServerState(incoming);
      latestStateRef.current = incoming;

      const prevSeq = lastSeenRollSeqRef.current;
      if (prevSeq === null) {
        // Initial sync on join/reconnect: snap directly without replaying old roll
        lastSeenRollSeqRef.current = incoming.rollSeq;
        setLiveDice(incoming.dice);
        setDisplayState(incoming);
        setIsRolling(false);
        isRollingRef.current = false;
        return;
      }

      if (incoming.rollSeq > prevSeq) {
        // Authoritative new roll arrived -> animate 3D dice on every device in sync
        lastSeenRollSeqRef.current = incoming.rollSeq;
        setIncomingPoke(null);
        playDiceRollSound(soundEnabledRef.current);
        setLiveDice(incoming.dice);
        setRollTrigger((c) => c + 1);
        setIsRolling(true);
        isRollingRef.current = true;

        if (rollTimerRef.current !== null) {
          window.clearTimeout(rollTimerRef.current);
        }
        rollTimerRef.current = window.setTimeout(() => {
          rollTimerRef.current = null;
          isRollingRef.current = false;
          setIsRolling(false);
          const finalState = latestStateRef.current ?? incoming;
          setDisplayState(finalState);
          playRevealFeedback(finalState, soundEnabledRef.current);
        }, ROLL_ANIMATION_MS);
        return;
      }

      // Non-roll state change (join, kick, sip distribution, rules update)
      if (!isRollingRef.current) {
        setLiveDice(incoming.dice);
        setDisplayState(incoming);
      }
    },
    []
  );

  const openConnection = useCallback(
    (session: SavedOnlineSession, isReconnect: boolean) => {
      if (wsRef.current) {
        intentionalCloseRef.current = true;
        try {
          wsRef.current.close(1000, 'Switching room');
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
      if (pingTimerRef.current !== null) {
        window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }
      clearPongTimer();
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      intentionalCloseRef.current = false;
      activeSessionRef.current = session;
      setRoomCode(session.code);
      setStatus(isReconnect ? 'reconnecting' : 'connecting');
      setError(null);

      let ws: WebSocket;
      try {
        ws = new WebSocket(buildWebSocketUrl(session.code));
      } catch {
        setStatus('idle');
        setError('Impossible de se connecter au serveur en ligne.');
        return;
      }

      wsRef.current = ws;

      const sendPingWithDeadline = (timeoutMs = PONG_TIMEOUT_MS) => {
        if (wsRef.current !== ws || ws.readyState !== WebSocket.OPEN) return;
        clearPongTimer();
        try {
          ws.send(JSON.stringify({ type: 'ping' } satisfies ClientMessage));
        } catch {
          try {
            ws.close(4000, 'Ping failed');
          } catch {
            // ignore
          }
          return;
        }
        pongTimerRef.current = window.setTimeout(() => {
          pongTimerRef.current = null;
          if (wsRef.current === ws) {
            try {
              ws.close(4000, 'Pong timeout');
            } catch {
              // ignore
            }
          }
        }, timeoutMs);
      };

      ws.addEventListener('open', () => {
        if (wsRef.current !== ws) return;
        reconnectAttemptRef.current = 0;
        clearPongTimer();
        const token = getOrCreateClientToken();
        try {
          ws.send(
            JSON.stringify({
              type: 'join',
              name: session.name,
              token,
            } satisfies ClientMessage)
          );
        } catch {
          // ignore
        }

        pingTimerRef.current = window.setInterval(() => {
          if (document.visibilityState === 'hidden') return;
          sendPingWithDeadline(PONG_TIMEOUT_MS);
        }, HEARTBEAT_INTERVAL_MS);
      });

      ws.addEventListener('message', (event) => {
        if (wsRef.current !== ws || typeof event.data !== 'string') return;
        clearPongTimer();
        let msg: ServerMessage;
        try {
          msg = JSON.parse(event.data) as ServerMessage;
        } catch {
          return;
        }

        if (msg.type === 'pong') return;

        if (msg.type === 'poke') {
          const pokeEvent: OnlinePokeEvent = {
            fromId: msg.fromId,
            fromName: msg.fromName,
            targetId: msg.targetId,
            targetName: msg.targetName,
            reason: msg.reason,
            timestamp: msg.timestamp,
          };
          setIncomingPoke(pokeEvent);
          setPokeOnCooldown(true);

          if (msg.targetId === youIdRef.current) {
            playPokeBell(soundEnabledRef.current);
          }

          if (pokeBannerTimerRef.current !== null) {
            window.clearTimeout(pokeBannerTimerRef.current);
          }
          pokeBannerTimerRef.current = window.setTimeout(() => {
            pokeBannerTimerRef.current = null;
            setIncomingPoke(null);
          }, 4500);

          if (pokeCooldownTimerRef.current !== null) {
            window.clearTimeout(pokeCooldownTimerRef.current);
          }
          pokeCooldownTimerRef.current = window.setTimeout(() => {
            pokeCooldownTimerRef.current = null;
            setPokeOnCooldown(false);
          }, POKE_COOLDOWN_MS);
          return;
        }

        if (msg.type === 'state') {
          setStatus('connected');
          setError(null);
          handleIncomingState(msg.state, msg.youId);
          return;
        }

        if (msg.type === 'kicked') {
          intentionalCloseRef.current = true;
          activeSessionRef.current = null;
          youIdRef.current = null;
          saveSession(null);
          setUrlRoomParam(null);
          setStatus('idle');
          setRoomCode(null);
          setYouId(null);
          setServerState(null);
          setDisplayState(null);
          setIncomingPoke(null);
          setPokeOnCooldown(false);
          lastSeenRollSeqRef.current = null;
          setError(msg.message);
          return;
        }

        if (msg.type === 'error') {
          setError(msg.message);
          if (!latestStateRef.current) {
            intentionalCloseRef.current = true;
            activeSessionRef.current = null;
            saveSession(null);
            setStatus('idle');
            setRoomCode(null);
            try {
              ws.close(1000, 'Join error');
            } catch {
              // ignore
            }
          }
        }
      });

      ws.addEventListener('close', () => {
        if (wsRef.current !== ws) return;
        wsRef.current = null;
        if (pingTimerRef.current !== null) {
          window.clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        clearPongTimer();

        if (intentionalCloseRef.current || !activeSessionRef.current) {
          return;
        }

        // Exponential backoff reconnect (1s -> 2s -> 4s -> 8s)
        const attempt = reconnectAttemptRef.current;
        if (!latestStateRef.current && attempt >= 2) {
          // Never connected initially -> bail out cleanly with helpful message
          activeSessionRef.current = null;
          saveSession(null);
          setStatus('idle');
          setRoomCode(null);
          setError('Salon inaccessible. Vérifie ta connexion ou le déploiement Cloudflare.');
          return;
        }

        reconnectAttemptRef.current = attempt + 1;
        setStatus('reconnecting');
        const delay = Math.min(8000, 1000 * Math.pow(2, attempt));
        const currentSession = activeSessionRef.current;
        reconnectTimerRef.current = window.setTimeout(() => {
          if (activeSessionRef.current) {
            openConnection(currentSession, true);
          }
        }, delay);
      });
    },
    [handleIncomingState, clearPongTimer]
  );

  // Probe live socket or reconnect immediately on iOS wake-up / network restore
  useEffect(() => {
    const probeOrReconnect = () => {
      const session = activeSessionRef.current;
      if (!session || intentionalCloseRef.current) return;

      const ws = wsRef.current;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        if (reconnectTimerRef.current !== null) {
          window.clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = null;
        }
        reconnectAttemptRef.current = 0;
        openConnection(session, true);
        return;
      }

      if (ws.readyState === WebSocket.OPEN) {
        clearPongTimer();
        try {
          ws.send(JSON.stringify({ type: 'ping' } satisfies ClientMessage));
          pongTimerRef.current = window.setTimeout(() => {
            pongTimerRef.current = null;
            if (wsRef.current === ws) {
              try {
                ws.close(4000, 'Resume pong timeout');
              } catch {
                // ignore
              }
            }
          }, 4000);
        } catch {
          try {
            ws.close(4000, 'Resume ping failed');
          } catch {
            // ignore
          }
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        probeOrReconnect();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', probeOrReconnect);
    window.addEventListener('pageshow', probeOrReconnect);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', probeOrReconnect);
      window.removeEventListener('pageshow', probeOrReconnect);
    };
  }, [openConnection, clearPongTimer]);

  // Auto-rejoin if user reloaded the page while in an active online room
  useEffect(() => {
    let urlRoomCode = '';
    try {
      const raw = new URLSearchParams(window.location.search).get('room') ?? '';
      const clean = normalizeRoomCode(raw);
      if (isValidRoomCode(clean)) urlRoomCode = clean;
    } catch {
      urlRoomCode = '';
    }

    const saved = loadSavedSession();
    if (saved && (!urlRoomCode || saved.code === urlRoomCode)) {
      openConnection(saved, false);
    }
    return () => {
      intentionalCloseRef.current = true;
      clearTimers();
      if (wsRef.current) {
        try {
          wsRef.current.close(1000, 'Unmount');
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
    };
  }, [openConnection, clearTimers]);

  const joinRoom = useCallback(
    (rawCode: string, rawName: string) => {
      const code = normalizeRoomCode(rawCode);
      const name = sanitizePlayerName(rawName);
      if (!name) {
        setError('Entre ton prénom pour jouer en ligne.');
        return;
      }
      if (!isValidRoomCode(code)) {
        setError('Entre un code de salon valide (4 à 8 caractères).');
        return;
      }

      lastSeenRollSeqRef.current = null;
      latestStateRef.current = null;
      const session: SavedOnlineSession = { code, name };
      saveSession(session);
      setUrlRoomParam(code);
      openConnection(session, false);
    },
    [openConnection]
  );

  const createRoom = useCallback(
    (rawName: string) => {
      const name = sanitizePlayerName(rawName);
      if (!name) {
        setError('Entre ton prénom pour créer un salon.');
        return;
      }
      const code = generateRoomCode();
      joinRoom(code, name);
    },
    [joinRoom]
  );

  const leaveRoom = useCallback(() => {
    intentionalCloseRef.current = true;
    activeSessionRef.current = null;
    clearTimers();
    saveSession(null);
    setUrlRoomParam(null);

    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'leave' } satisfies ClientMessage));
        } catch {
          // ignore
        }
      }
      try {
        ws.close(1000, 'Leave');
      } catch {
        // ignore
      }
    }

    lastSeenRollSeqRef.current = null;
    latestStateRef.current = null;
    youIdRef.current = null;
    isRollingRef.current = false;
    setIsRolling(false);
    setIncomingPoke(null);
    setPokeOnCooldown(false);
    setStatus('idle');
    setRoomCode(null);
    setYouId(null);
    setServerState(null);
    setDisplayState(null);
    setError(null);
  }, [clearTimers]);

  const startGame = useCallback(() => {
    sendRaw({ type: 'start_game' });
  }, [sendRaw]);

  const rollDice = useCallback(() => {
    if (isRollingRef.current) return;
    sendRaw({ type: 'roll' });
  }, [sendRaw]);

  const pokeCurrentPlayer = useCallback(() => {
    if (isRollingRef.current) return;
    sendRaw({ type: 'poke' });
  }, [sendRaw]);

  const dismissPoke = useCallback(() => {
    if (pokeBannerTimerRef.current !== null) {
      window.clearTimeout(pokeBannerTimerRef.current);
      pokeBannerTimerRef.current = null;
    }
    setIncomingPoke(null);
  }, []);

  const distributeSips = useCallback(
    (allocations: Record<string, number>) => {
      sendRaw({ type: 'distribute', allocations });
    },
    [sendRaw]
  );

  const pickSlowest = useCallback(
    (playerId: string | null) => {
      sendRaw({ type: 'pick_slowest', playerId });
    },
    [sendRaw]
  );

  const movePlayer = useCallback(
    (playerId: string, direction: -1 | 1) => {
      sendRaw({ type: 'move_player', playerId, direction });
    },
    [sendRaw]
  );

  const kickPlayer = useCallback(
    (playerId: string) => {
      sendRaw({ type: 'kick_player', playerId });
    },
    [sendRaw]
  );

  const setTriman = useCallback(
    (playerId: string) => {
      sendRaw({ type: 'set_triman', playerId });
    },
    [sendRaw]
  );

  const selectTurn = useCallback(
    (index: number) => {
      sendRaw({ type: 'select_turn', index });
    },
    [sendRaw]
  );

  const updateRules = useCallback(
    (patch: Partial<HouseRules>) => {
      sendRaw({ type: 'update_rules', patch });
    },
    [sendRaw]
  );

  const resetScores = useCallback(() => {
    sendRaw({ type: 'reset_scores' });
  }, [sendRaw]);

  const backToLobby = useCallback(() => {
    sendRaw({ type: 'back_to_lobby' });
  }, [sendRaw]);

  const clearError = useCallback(() => setError(null), []);

  return {
    status,
    roomCode,
    youId,
    serverState,
    displayState,
    liveDice,
    rollTrigger,
    isRolling,
    error,
    incomingPoke,
    pokeOnCooldown,
    clearError,
    dismissPoke,
    createRoom,
    joinRoom,
    leaveRoom,
    startGame,
    rollDice,
    pokeCurrentPlayer,
    distributeSips,
    pickSlowest,
    movePlayer,
    kickPlayer,
    setTriman,
    selectTurn,
    updateRules,
    resetScores,
    backToLobby,
  };
}
