/* ==========================================================================
   Cinco — Presença Online em Tempo Real + Estatísticas Globais & Locais
   - Suporte nativo a Firebase Realtime Database (100% gratuito no plano Spark)
   - Enquanto firebaseDatabaseURL estiver vazio, funciona em modo local
   ========================================================================== */

(function () {
  /**
   * CONFIGURAÇÃO DO FIREBASE REALTIME DATABASE:
   * Cole abaixo a URL do seu Realtime Database (ex: 'https://cinco-app-default-rtdb.firebaseio.com')
   * Assim que preenchida, celular + computador + todos os visitantes passam a sincronizar em tempo real!
   */
  const CONFIG = {
    firebaseDatabaseURL: 'https://cinco-stats-default-rtdb.firebaseio.com',
    heartbeatMs: 18000,
    staleAfterMs: 55000,
    pollStatsMs: 20000
  };

  const LOCAL_KEY = 'cinco_local_stats_v1';
  const SESSION_KEY = 'cinco_visit_counted';
  const sessionId = 's_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  function loadLocalStats() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}');
      return {
        totalVisits: parsed.totalVisits || 0,
        totalWords: parsed.totalWords || 0,
        totalGamesCompleted: parsed.totalGamesCompleted || 0,
        totalAttemptsSum: parsed.totalAttemptsSum || 0,
        totalSupports: parsed.totalSupports || 0,
        byGame: parsed.byGame || {},
        topOpeners: parsed.topOpeners || {},
        byState: parsed.byState || {}
      };
    } catch {
      return {
        totalVisits: 0,
        totalWords: 0,
        totalGamesCompleted: 0,
        totalAttemptsSum: 0,
        totalSupports: 0,
        byGame: {},
        topOpeners: {},
        byState: {}
      };
    }
  }

  function saveLocalStats(s) {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(s));
    } catch {
      // ignore storage quota errors
    }
  }

  const state = {
    mode: CONFIG.firebaseDatabaseURL ? 'global' : 'local',
    onlineCount: 1,
    local: loadLocalStats(),
    global: null
  };

  const listeners = new Set();

  function notify() {
    const snapshot = getSnapshot();
    listeners.forEach((fn) => {
      try { fn(snapshot); } catch { /* noop */ }
    });
  }

  function getSnapshot() {
    const active = state.mode === 'global' && state.global ? state.global : state.local;
    const avgAttempts = active.totalGamesCompleted > 0
      ? (active.totalAttemptsSum / active.totalGamesCompleted)
      : 0;

    return {
      mode: state.mode,
      isConnected: Boolean(CONFIG.firebaseDatabaseURL),
      onlineCount: Math.max(1, state.onlineCount),
      stats: {
        totalVisits: active.totalVisits || 0,
        totalWords: active.totalWords || 0,
        totalGamesCompleted: active.totalGamesCompleted || 0,
        totalAttemptsSum: active.totalAttemptsSum || 0,
        avgAttempts,
        totalSupports: active.totalSupports || 0,
        byGame: active.byGame || {},
        topOpeners: active.topOpeners || {},
        byState: active.byState || {}
      },
      personal: { ...state.local }
    };
  }

  /* ========================================================================
     Firebase Realtime Database REST Sync (leve, zero dependências externas)
     ======================================================================== */
  function fbUrl(path) {
    const base = CONFIG.firebaseDatabaseURL.replace(/\/+$/, '');
    return `${base}/${path}.json`;
  }

  // Incremento seguro via PATCH + leitura (ou transação simples otimista via REST)
  async function fbIncrement(path, delta = 1) {
    if (!CONFIG.firebaseDatabaseURL) return;
    try {
      // Usa ServerValue.increment nativo do Firebase RTDB REST API!
      await fetch(fbUrl(path), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ '.sv': { increment: delta } })
      });
    } catch {
      // Silencioso em caso de offline
    }
  }

  async function fbFetchGlobalStats() {
    if (!CONFIG.firebaseDatabaseURL) return;
    try {
      const res = await fetch(fbUrl('stats'));
      if (!res.ok) return;
      const data = await res.json();
      if (data && typeof data === 'object') {
        state.global = {
          totalVisits: Number(data.totalVisits) || 0,
          totalWords: Number(data.totalWords) || 0,
          totalGamesCompleted: Number(data.totalGamesCompleted) || 0,
          totalAttemptsSum: Number(data.totalAttemptsSum) || 0,
          totalSupports: Number(data.totalSupports) || 0,
          byGame: data.byGame || {},
          topOpeners: data.topOpeners || {},
          byState: data.byState || {}
        };
        state.mode = 'global';
        notify();
      }
    } catch {
      // Mantém último snapshot
    }
  }

  function startFirebasePresence() {
    const myNode = fbUrl(`presence/${sessionId}`);
    const allNodes = fbUrl('presence');

    async function heartbeat() {
      try {
        const now = Date.now();
        await fetch(myNode, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ts: now })
        });

        const res = await fetch(allNodes);
        if (!res.ok) throw new Error('Presence read error');
        const data = await res.json();

        let active = 0;
        if (data && typeof data === 'object') {
          for (const [key, val] of Object.entries(data)) {
            if (val && typeof val.ts === 'number' && now - val.ts < CONFIG.staleAfterMs) {
              active++;
            } else if (key !== sessionId && val && now - val.ts > CONFIG.staleAfterMs * 2) {
              fetch(fbUrl(`presence/${key}`), { method: 'DELETE' }).catch(() => {});
            }
          }
        }
        state.onlineCount = Math.max(1, active);
        state.mode = 'global';
        notify();
      } catch {
        notify();
      }
    }

    heartbeat();
    fbFetchGlobalStats();
    setInterval(heartbeat, CONFIG.heartbeatMs);
    setInterval(fbFetchGlobalStats, CONFIG.pollStatsMs);

    window.addEventListener('beforeunload', () => {
      fetch(myNode, { method: 'DELETE', keepalive: true }).catch(() => {});
    });
  }

  /* ========================================================================
     Local Fallback Presence (BroadcastChannel entre abas do mesmo navegador)
     ======================================================================== */
  function startLocalPresence() {
    const peers = new Map();
    peers.set(sessionId, Date.now());

    if (typeof BroadcastChannel === 'undefined') {
      state.onlineCount = 1;
      notify();
      return;
    }

    const channel = new BroadcastChannel('cinco-presence-v1');

    function pruneAndEmit() {
      const now = Date.now();
      for (const [id, ts] of peers.entries()) {
        if (id !== sessionId && now - ts > 12000) {
          peers.delete(id);
        }
      }
      state.onlineCount = Math.max(1, peers.size);
      notify();
    }

    channel.onmessage = (event) => {
      const msg = event.data;
      if (!msg || !msg.id) return;
      if (msg.type === 'ping') {
        peers.set(msg.id, Date.now());
        channel.postMessage({ type: 'pong', id: sessionId });
        pruneAndEmit();
      } else if (msg.type === 'pong') {
        peers.set(msg.id, Date.now());
        pruneAndEmit();
      } else if (msg.type === 'bye') {
        peers.delete(msg.id);
        pruneAndEmit();
      }
    };

    channel.postMessage({ type: 'ping', id: sessionId });
    pruneAndEmit();

    setInterval(() => {
      peers.set(sessionId, Date.now());
      channel.postMessage({ type: 'ping', id: sessionId });
      pruneAndEmit();
    }, 5000);

    window.addEventListener('beforeunload', () => {
      channel.postMessage({ type: 'bye', id: sessionId });
    });
  }

  /* ========================================================================
     Public Tracking API
     ======================================================================== */
  const BR_STATE_NAME_TO_UF = {
    acre: 'AC', alagoas: 'AL', amapa: 'AP', amazonas: 'AM', bahia: 'BA',
    ceara: 'CE', 'distrito federal': 'DF', 'espirito santo': 'ES', goias: 'GO',
    maranhao: 'MA', 'mato grosso': 'MT', 'mato grosso do sul': 'MS',
    'minas gerais': 'MG', para: 'PA', paraiba: 'PB', parana: 'PR',
    pernambuco: 'PE', piaui: 'PI', 'rio de janeiro': 'RJ',
    'rio grande do norte': 'RN', 'rio grande do sul': 'RS', rondonia: 'RO',
    roraima: 'RR', 'santa catarina': 'SC', 'sao paulo': 'SP',
    sergipe: 'SE', tocantins: 'TO'
  };

  function resolveBrazilUF(regionStr, regionCode) {
    if (regionCode && /^[A-Z]{2}$/.test(regionCode.toUpperCase()) && Object.values(BR_STATE_NAME_TO_UF).includes(regionCode.toUpperCase())) {
      return regionCode.toUpperCase();
    }
    if (!regionStr) return null;
    const clean = regionStr
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/^state of /, '')
      .trim();
    return BR_STATE_NAME_TO_UF[clean] || null;
  }

  async function recordBrazilStateOnce() {
    const GEO_KEY = 'cinco_geo_uf_recorded';
    if (sessionStorage.getItem(GEO_KEY)) return;
    sessionStorage.setItem(GEO_KEY, '1');

    let uf = null;
    try {
      const res = await fetch('https://get.geojs.io/v1/ip/geo.json');
      if (res.ok) {
        const d = await res.json();
        if (d && (d.country_code === 'BR' || d.country === 'Brazil')) {
          uf = resolveBrazilUF(d.region, d.region_code);
        }
      }
    } catch { /* fallback below */ }

    if (!uf) {
      try {
        const res2 = await fetch('https://ipwho.is/');
        if (res2.ok) {
          const d2 = await res2.json();
          if (d2 && d2.country_code === 'BR') {
            uf = resolveBrazilUF(d2.region, d2.region_code);
          }
        }
      } catch { /* silent */ }
    }

    if (!uf) return;
    state.local.byState[uf] = (state.local.byState[uf] || 0) + 1;
    saveLocalStats(state.local);
    if (state.global) {
      state.global.byState[uf] = (state.global.byState[uf] || 0) + 1;
    }
    notify();
    fbIncrement(`stats/byState/${uf}`, 1);
  }

  function recordVisit() {
    recordBrazilStateOnce();
    if (sessionStorage.getItem(SESSION_KEY)) return;
    sessionStorage.setItem(SESSION_KEY, '1');
    state.local.totalVisits++;
    saveLocalStats(state.local);
    if (state.global) state.global.totalVisits++;
    notify();
    fbIncrement('stats/totalVisits', 1);
  }

  function recordWordSubmitted(wordNorm, gameId, isFirstRow) {
    state.local.totalWords++;
    state.local.byGame[gameId] = (state.local.byGame[gameId] || 0) + 1;
    if (isFirstRow && wordNorm && wordNorm.length === 5) {
      state.local.topOpeners[wordNorm] = (state.local.topOpeners[wordNorm] || 0) + 1;
    }
    saveLocalStats(state.local);

    if (state.global) {
      state.global.totalWords++;
      state.global.byGame[gameId] = (state.global.byGame[gameId] || 0) + 1;
      if (isFirstRow && wordNorm && wordNorm.length === 5) {
        state.global.topOpeners[wordNorm] = (state.global.topOpeners[wordNorm] || 0) + 1;
      }
    }
    notify();

    fbIncrement('stats/totalWords', 1);
    if (gameId) fbIncrement(`stats/byGame/${gameId}`, 1);
    if (isFirstRow && wordNorm && wordNorm.length === 5) {
      fbIncrement(`stats/topOpeners/${wordNorm}`, 1);
    }
  }

  function recordGameCompleted(attemptsCount, gameId) {
    const attempts = Math.max(1, Math.min(9, attemptsCount || 1));
    state.local.totalGamesCompleted++;
    state.local.totalAttemptsSum += attempts;
    saveLocalStats(state.local);

    if (state.global) {
      state.global.totalGamesCompleted++;
      state.global.totalAttemptsSum += attempts;
    }
    notify();

    fbIncrement('stats/totalGamesCompleted', 1);
    fbIncrement('stats/totalAttemptsSum', attempts);
    if (gameId) fbIncrement(`stats/completedByGame/${gameId}`, 1);
  }

  function recordSupport() {
    state.local.totalSupports++;
    saveLocalStats(state.local);
    if (state.global) state.global.totalSupports++;
    notify();
    fbIncrement('stats/totalSupports', 1);
  }

  const CUSTOM_WORDS_KEY = 'cinco_custom_words_v1';

  function loadLocalCustomWords() {
    try {
      const list = JSON.parse(localStorage.getItem(CUSTOM_WORDS_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function saveLocalCustomWord(wordNorm) {
    const list = loadLocalCustomWords();
    if (!list.includes(wordNorm)) {
      list.push(wordNorm);
      try {
        localStorage.setItem(CUSTOM_WORDS_KEY, JSON.stringify(list));
      } catch { /* ignore */ }
    }
  }

  async function syncCustomWords(onWordsLoaded) {
    let addedAny = false;
    if (window.CincoSolver) {
      loadLocalCustomWords().forEach((w) => {
        if (window.CincoSolver.addWord(w, 6)) addedAny = true;
      });
    }

    if (CONFIG.firebaseDatabaseURL && window.CincoSolver) {
      try {
        const res = await fetch(fbUrl('customWords'));
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data === 'object') {
            Object.keys(data).forEach((w) => {
              if (data[w] && window.CincoSolver.addWord(w, 6)) addedAny = true;
            });
          }
        }
      } catch { /* ignore offline */ }
    }

    if (addedAny && typeof onWordsLoaded === 'function') {
      onWordsLoaded();
    }
  }

  function suggestWord(wordNorm) {
    if (!wordNorm || wordNorm.length !== 5) return { ok: false, reason: 'invalid' };
    if (window.CincoSolver && window.CincoSolver.hasWord(wordNorm)) {
      return { ok: false, reason: 'exists' };
    }
    if (window.CincoSolver) {
      window.CincoSolver.addWord(wordNorm, 6);
    }
    saveLocalCustomWord(wordNorm);
    if (CONFIG.firebaseDatabaseURL) {
      fetch(fbUrl(`customWords/${wordNorm}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: 'true'
      }).catch(() => {});
    }
    fbIncrement(`wordSuggestions/${wordNorm}`, 1);
    return { ok: true };
  }

  window.CincoStats = {
    init(listener, onWordsLoaded) {
      if (typeof listener === 'function') listeners.add(listener);
      recordVisit();
      syncCustomWords(onWordsLoaded);
      if (CONFIG.firebaseDatabaseURL) {
        startFirebasePresence();
      } else {
        startLocalPresence();
      }
      notify();
    },
    subscribe(listener) {
      if (typeof listener === 'function') listeners.add(listener);
    },
    getSnapshot,
    recordWordSubmitted,
    recordGameCompleted,
    recordSupport,
    suggestWord
  };
})();
