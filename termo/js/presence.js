/* ==========================================================================
   Presença Online Minimalista
   - Pronto para Firebase Realtime Database (basta preencher databaseURL abaixo)
   - Fallback local automático via BroadcastChannel enquanto sem backend
   ========================================================================== */

(function () {
  /**
   * PARA ATIVAR CONTAGEM GLOBAL REAL (100% GRATUITO NO FIREBASE SPARK):
   * 1. Crie um projeto no Firebase Console -> Realtime Database (modo teste ou regra /presence)
   * 2. Cole a URL do seu banco abaixo, ex: 'https://seu-projeto-default-rtdb.firebaseio.com'
   */
  const PRESENCE_CONFIG = {
    firebaseDatabaseURL: '', // Cole aqui a URL do Firebase Realtime Database para contagem global
    heartbeatMs: 25000,
    staleAfterMs: 65000
  };

  const sessionId = 's_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  let onUpdateCallback = null;
  let currentCount = 1;
  let mode = 'local';

  function emit(count, currentMode) {
    currentCount = Math.max(1, count);
    mode = currentMode;
    if (typeof onUpdateCallback === 'function') {
      onUpdateCallback({ count: currentCount, mode });
    }
  }

  // Modo Global via Firebase Realtime Database REST (sem precisar carregar SDK pesado)
  function startFirebasePresence(baseUrl) {
    const cleanUrl = baseUrl.replace(/\/+$/, '');
    const myNode = `${cleanUrl}/presence/${sessionId}.json`;
    const allNodes = `${cleanUrl}/presence.json`;

    async function heartbeat() {
      try {
        const now = Date.now();
        await fetch(myNode, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ts: now })
        });

        const res = await fetch(allNodes);
        if (!res.ok) throw new Error('RTDB fetch failed');
        const data = await res.json();

        let active = 0;
        if (data && typeof data === 'object') {
          for (const [key, val] of Object.entries(data)) {
            if (val && typeof val.ts === 'number' && now - val.ts < PRESENCE_CONFIG.staleAfterMs) {
              active++;
            } else if (key !== sessionId && val && now - val.ts > PRESENCE_CONFIG.staleAfterMs * 2) {
              // Limpa sessões antigas silenciosamente
              fetch(`${cleanUrl}/presence/${key}.json`, { method: 'DELETE' }).catch(() => {});
            }
          }
        }
        emit(Math.max(1, active), 'global');
      } catch {
        emit(currentCount, 'local');
      }
    }

    heartbeat();
    setInterval(heartbeat, PRESENCE_CONFIG.heartbeatMs);

    window.addEventListener('beforeunload', () => {
      if (navigator.sendBeacon) {
        // Fallback best-effort
        fetch(myNode, { method: 'DELETE', keepalive: true }).catch(() => {});
      }
    });
  }

  // Modo Local via BroadcastChannel (sincroniza abas abertas em tempo real)
  function startLocalPresence() {
    const peers = new Map();
    peers.set(sessionId, Date.now());

    if (typeof BroadcastChannel === 'undefined') {
      emit(1, 'local');
      return;
    }

    const channel = new BroadcastChannel('termo-solver-presence');

    function pruneAndEmit() {
      const now = Date.now();
      for (const [id, ts] of peers.entries()) {
        if (id !== sessionId && now - ts > 12000) {
          peers.delete(id);
        }
      }
      emit(peers.size, 'local');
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

  window.TermoPresence = {
    init(callback) {
      onUpdateCallback = callback;
      if (PRESENCE_CONFIG.firebaseDatabaseURL) {
        startFirebasePresence(PRESENCE_CONFIG.firebaseDatabaseURL);
      } else {
        startLocalPresence();
      }
    }
  };
})();
