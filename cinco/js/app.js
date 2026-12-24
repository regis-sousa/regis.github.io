/* ==========================================================================
   Cinco - Controlador Principal de Interface, Multi-Tabuleiro e Estatísticas
   ========================================================================== */

(function () {
  const GAMES = window.CINCO_GAMES || [];
  const Solver = window.CincoSolver;
  const Stats = window.CincoStats;

  const SESSIONS_STORAGE_KEY = 'cinco_sessions_v1';

  const KEYBOARD_ROWS = [
    ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
    ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
    ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACKSPACE']
  ];

  const STATE_CYCLE = ['wrong', 'present', 'correct'];

  function loadSavedSessions() {
    try {
      const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  const appState = {
    activeTab: 'solver',
    selectedGameId: localStorage.getItem('cinco_selected_game') || 'termo',
    boardLayout: localStorage.getItem('cinco_board_layout') || 'side-by-side',
    suggestionSeed: Math.floor(Math.random() * 1000000000),
    sessionsByGame: loadSavedSessions(),
    candidateFilter: '',
    lastResult: null,
    boardResults: [],
    adSenseInitialized: false
  };

  // DOM References
  const dom = {
    navTabs: document.getElementById('nav-tabs'),
    navIndicator: document.getElementById('nav-indicator'),
    tabButtons: Array.from(document.querySelectorAll('.nav-tab')),
    viewPanels: Array.from(document.querySelectorAll('.view-panel')),
    liveCount: document.getElementById('live-count'),
    livePill: document.getElementById('live-pill'),
    themeToggle: document.getElementById('theme-toggle'),
    themeIconSun: document.getElementById('icon-sun'),
    themeIconMoon: document.getElementById('icon-moon'),

    // Game Picker
    gamePickerTrigger: document.getElementById('game-picker-trigger'),
    gameDropdown: document.getElementById('game-dropdown'),
    gameSearchInput: document.getElementById('game-search-input'),
    gameDropdownList: document.getElementById('game-dropdown-list'),
    gameTriggerDot: document.getElementById('game-trigger-dot'),
    gameTriggerName: document.getElementById('game-trigger-name'),
    gameTriggerSub: document.getElementById('game-trigger-sub'),
    quickGamesRow: document.getElementById('quick-games-row'),
    gamesDirectoryGrid: document.getElementById('games-directory-grid'),

    // Board & Keyboard
    multiBoardBar: document.getElementById('multi-board-bar'),
    boardSwitcher: document.getElementById('board-switcher'),
    boardLayoutButtons: Array.from(document.querySelectorAll('.layout-toggle-btn')),
    wordBoard: document.getElementById('word-board'),
    boardStatusText: document.getElementById('board-status-text'),
    btnToggleKeyboard: document.getElementById('btn-toggle-keyboard'),
    btnMarkWon: document.getElementById('btn-mark-won'),
    btnResetBoard: document.getElementById('btn-reset-board'),
    btnNextRow: document.getElementById('btn-next-row'),
    virtualKeyboard: document.getElementById('virtual-keyboard'),

    // Suggestions
    remainingCount: document.getElementById('remaining-count'),
    eliminatedPct: document.getElementById('eliminated-pct'),
    progressFill: document.getElementById('progress-fill'),
    bestBoardLabel: document.getElementById('best-board-label'),
    bestWordDisplay: document.getElementById('best-word-display'),
    bestScorePill: document.getElementById('best-score-pill'),
    bestHelperText: document.getElementById('best-helper-text'),
    btnShuffleBest: document.getElementById('btn-shuffle-best'),
    btnUseBest: document.getElementById('btn-use-best'),
    candidateSearch: document.getElementById('candidate-search'),
    candidatesGrid: document.getElementById('candidates-grid'),
    candidatesSub: document.getElementById('candidates-sub'),
    btnToggleSuggest: document.getElementById('btn-toggle-suggest'),
    suggestWordForm: document.getElementById('suggest-word-form'),
    suggestWordInput: document.getElementById('suggest-word-input'),
    gameTipText: document.getElementById('game-tip-text'),
    gameTipLink: document.getElementById('game-tip-link'),

    // Statistics Tab
    statsSyncLabel: document.getElementById('stats-sync-label'),
    statOnline: document.getElementById('stat-online'),
    statVisits: document.getElementById('stat-visits'),
    statWords: document.getElementById('stat-words'),
    statCompleted: document.getElementById('stat-completed'),
    statsGamesBars: document.getElementById('stats-games-bars'),
    statAvgAttempts: document.getElementById('stat-avg-attempts'),
    statTopOpener: document.getElementById('stat-top-opener'),
    statDictSize: document.getElementById('stat-dict-size'),
    statSupports: document.getElementById('stat-supports'),
    statPersonalCompleted: document.getElementById('stat-personal-completed'),
    statsLocalNotice: document.getElementById('stats-local-notice'),
    brMapSvg: document.getElementById('br-map-svg'),
    brMapTooltip: document.getElementById('br-map-tooltip'),
    brRankingList: document.getElementById('br-ranking-list'),

    // Support Tab
    btnShareSite: document.getElementById('btn-share-site'),

    // Footer & Toast
    footerDictLabel: document.getElementById('footer-dict-label'),
    toastStack: document.getElementById('toast-stack')
  };

  /* ========================================================================
     Per-Game Session Management (Isolated State + Multi-Board)
     ======================================================================== */
  function getSelectedGame() {
    return GAMES.find((g) => g.id === appState.selectedGameId) || GAMES[0];
  }

  function createFreshSession(game) {
    const numRows = game.rows || 6;
    const numBoards = game.boards || 1;
    return {
      activeBoard: 0,
      activeRow: 0,
      activeCol: 0,
      words: Array.from({ length: numRows }, () => ['', '', '', '', '']),
      boardStates: Array.from({ length: numBoards }, () =>
        Array.from({ length: numRows }, () => ['empty', 'empty', 'empty', 'empty', 'empty'])
      ),
      boardSolvedAt: Array.from({ length: numBoards }, () => -1),
      roundCountedWon: false,
      countedRowWords: {}
    };
  }

  function validateSession(session, game) {
    const numRows = game.rows || 6;
    const numBoards = game.boards || 1;
    if (
      !session ||
      !Array.isArray(session.words) ||
      session.words.length !== numRows ||
      !Array.isArray(session.boardStates) ||
      session.boardStates.length !== numBoards ||
      !Array.isArray(session.boardSolvedAt) ||
      session.boardSolvedAt.length !== numBoards
    ) {
      return createFreshSession(game);
    }
    if (session.activeBoard < 0 || session.activeBoard >= numBoards) session.activeBoard = 0;
    if (session.activeRow < 0 || session.activeRow >= numRows) session.activeRow = 0;
    if (session.activeCol < 0 || session.activeCol > 4) session.activeCol = 0;
    if (!session.countedRowWords || typeof session.countedRowWords !== 'object') {
      session.countedRowWords = {};
    }
    return session;
  }

  function getSession() {
    const game = getSelectedGame();
    const existing = appState.sessionsByGame[game.id];
    const valid = validateSession(existing, game);
    appState.sessionsByGame[game.id] = valid;
    return valid;
  }

  function persistSessions() {
    try {
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(appState.sessionsByGame));
    } catch {
      // ignore storage quota errors
    }
  }

  function isWordComplete(letters) {
    return Array.isArray(letters) && letters.every((l) => l !== '');
  }

  function isWordEmpty(letters) {
    return Array.isArray(letters) && letters.every((l) => l === '');
  }

  function hasAnyContent(session) {
    return session.words.some((w) => !isWordEmpty(w));
  }

  /* ========================================================================
     Helpers: Theme, Toast, Spotlight, Rolling Ticker, Mobile Keyboard
     ======================================================================== */
  function initTheme() {
    const saved = localStorage.getItem('cinco_theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(saved || (prefersDark ? 'dark' : 'light'));
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('cinco_theme', theme);
    if (dom.themeIconSun && dom.themeIconMoon) {
      dom.themeIconSun.style.display = theme === 'dark' ? 'block' : 'none';
      dom.themeIconMoon.style.display = theme === 'dark' ? 'none' : 'block';
    }
  }

  function showToast(message) {
    const item = document.createElement('div');
    item.className = 'toast-item';
    item.textContent = message;
    dom.toastStack.appendChild(item);

    while (dom.toastStack.children.length > 3) {
      dom.toastStack.firstElementChild.remove();
    }

    setTimeout(() => {
      item.classList.add('is-leaving');
      setTimeout(() => item.remove(), 220);
    }, 2600);
  }

  function animateTicker(el, newValue) {
    if (!el) return;
    const str = String(newValue);
    if (el.textContent === str) return;
    el.textContent = str;
    el.classList.remove('ticker-pop');
    void el.offsetWidth;
    el.classList.add('ticker-pop');
  }

  function initSpotlights() {
    document.addEventListener('pointermove', (e) => {
      const card = e.target.closest('.spotlight-card');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      card.style.setProperty('--my', `${e.clientY - rect.top}px`);
    });
  }

  function isMobileViewport() {
    return window.innerWidth <= 860;
  }

  function dismissNativeKeyboard() {
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
      active.blur();
    }
  }

  function setMobileKeyboardOpen(open) {
    if (!dom.virtualKeyboard || !dom.btnToggleKeyboard) return;
    dom.virtualKeyboard.classList.toggle('is-open', open);
    dom.btnToggleKeyboard.classList.toggle('is-active', open);
    dom.btnToggleKeyboard.setAttribute('aria-expanded', String(open));
  }

  /* ========================================================================
     Arc UI Sliding Pill Tabs & Lazy AdSense Init
     ======================================================================== */
  function updateTabIndicator() {
    const activeBtn = dom.tabButtons.find((b) => b.dataset.tab === appState.activeTab);
    if (!activeBtn || !dom.navIndicator) return;
    dom.navIndicator.style.width = `${activeBtn.offsetWidth}px`;
    dom.navIndicator.style.transform = `translateX(${activeBtn.offsetLeft - 4}px)`;
  }

  function initSupportAdSense() {
    if (appState.adSenseInitialized) return;
    const slot = document.querySelector('#adsense-support-slot .adsbygoogle');
    if (!slot) return;
    appState.adSenseInitialized = true;
    requestAnimationFrame(() => {
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // AdSense blocked or not yet ready
      }
    });
  }

  function switchTab(tabId) {
    dismissNativeKeyboard();
    appState.activeTab = tabId;
    dom.tabButtons.forEach((btn) => {
      const active = btn.dataset.tab === tabId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    dom.viewPanels.forEach((panel) => {
      panel.classList.toggle('is-active', panel.id === `view-${tabId}`);
    });
    updateTabIndicator();
    if (tabId === 'support') {
      initSupportAdSense();
    }
  }

  /* ========================================================================
     Game Selection & Directory (Preserves Individual Progress per Game!)
     ======================================================================== */
  function selectGame(gameId, silent = false) {
    const game = GAMES.find((g) => g.id === gameId) || GAMES[0];
    appState.selectedGameId = game.id;
    localStorage.setItem('cinco_selected_game', game.id);

    // Garante sessão independente para este jogo (limpa se nova, ou restaurada de onde parou)
    const session = getSession();
    appState.candidateFilter = '';
    if (dom.candidateSearch) dom.candidateSearch.value = '';

    renderGamePicker();
    renderQuickGames();
    renderGamesDirectory();
    renderGameTip();
    recalculate();
    renderBoard();
    updateKeyboardStates();
    persistSessions();

    closeGameDropdown();
    if (!silent) {
      const resumed = hasAnyContent(session);
      const boardsLabel = (game.boards || 1) > 1 ? ` · ${game.boards} palavras` : '';
      showToast(
        resumed
          ? `${game.name} retomado de onde você parou`
          : `${game.name} (${game.rows} tentativas${boardsLabel})`
      );
    }
  }

  function switchActiveBoard(boardIdx) {
    dismissNativeKeyboard();
    const game = getSelectedGame();
    const numBoards = game.boards || 1;
    if (boardIdx < 0 || boardIdx >= numBoards) return;
    const session = getSession();
    session.activeBoard = boardIdx;
    persistSessions();
    recalculate();
    renderBoard();
    updateKeyboardStates();
  }

  function renderGamePicker() {
    const game = getSelectedGame();
    dom.gameTriggerDot.style.background = game.accentColor;
    dom.gameTriggerName.textContent = game.name;
    const extra = (game.boards || 1) > 1 ? ` · ${game.boards} palavras` : '';
    dom.gameTriggerSub.textContent = `${game.platform} · ${game.rows} tentativas${extra}`;
    renderGameDropdownList(dom.gameSearchInput.value || '');
  }

  function renderGameDropdownList(query) {
    const q = Solver.normalizeWord(query);
    const filtered = GAMES.filter((g) => {
      if (!q) return true;
      const hay = Solver.normalizeWord(`${g.name} ${g.subtitle} ${g.platform} ${g.description}`);
      return hay.includes(q);
    });

    dom.gameDropdownList.innerHTML = '';
    if (filtered.length === 0) {
      dom.gameDropdownList.innerHTML = `<div class="empty-state">Nenhum jogo encontrado para "${query}".</div>`;
      return;
    }

    filtered.forEach((game) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'game-option' + (game.id === appState.selectedGameId ? ' is-selected' : '');
      const meta = (game.boards || 1) > 1 ? `${game.boards}× (${game.rows})` : `${game.rows}×5`;
      btn.innerHTML = `
        <span class="game-badge-dot" style="background:${game.accentColor}"></span>
        <span class="game-option-main">
          <span class="game-option-top">
            <span class="game-option-title">${game.name}</span>
            <span class="game-tag">${game.platform}</span>
          </span>
          <span class="game-option-desc">${game.subtitle}</span>
        </span>
        <span class="game-option-meta">${meta}</span>
      `;
      btn.addEventListener('click', () => selectGame(game.id));
      dom.gameDropdownList.appendChild(btn);
    });
  }

  function renderQuickGames() {
    const featured = GAMES.filter((g) => g.featured);
    dom.quickGamesRow.innerHTML = '<span class="quick-games-label">Atalhos:</span>';
    featured.forEach((game) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'quick-chip' + (game.id === appState.selectedGameId ? ' is-active' : '');
      chip.innerHTML = `
        <span>${game.name}</span>
        ${game.id === 'vogal' ? '<span class="chip-sub">iOS</span>' : ''}
      `;
      chip.addEventListener('click', () => selectGame(game.id));
      dom.quickGamesRow.appendChild(chip);
    });

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'quick-chip';
    moreBtn.textContent = `+${GAMES.length - featured.length} jogos`;
    moreBtn.addEventListener('click', () => switchTab('games'));
    dom.quickGamesRow.appendChild(moreBtn);
  }

  function renderGamesDirectory() {
    dom.gamesDirectoryGrid.innerHTML = '';
    GAMES.forEach((game) => {
      const isSelected = game.id === appState.selectedGameId;
      const card = document.createElement('article');
      card.className = `surface-card spotlight-card game-dir-card ${isSelected ? 'is-selected' : ''}`;
      card.innerHTML = `
        <div class="game-dir-top">
          <div class="game-dir-title-wrap">
            <span class="game-badge-dot" style="background:${game.accentColor}"></span>
            <h3 class="game-dir-title">${game.name}</h3>
          </div>
          <span class="game-tag">${game.devPick ? 'Escolha do Dev · iOS' : game.platform}</span>
        </div>
        <p class="game-dir-desc">${game.description}</p>
        ${game.devNote ? `<div class="dev-pick-note"><strong>Nota:</strong> ${game.devNote}</div>` : ''}
        <div class="game-dir-meta">
          <span>${game.wordLength} letras</span>
          <span>·</span>
          <span>${game.rows} tentativas</span>
          ${(game.boards || 1) > 1 ? `<span>·</span><span>${game.boards} palavras</span>` : ''}
          <span>·</span>
          <span>${game.subtitle}</span>
        </div>
        <div class="game-dir-actions">
          <button type="button" class="btn-primary" data-pick="${game.id}">
            ${isSelected ? 'Selecionado no Solver' : 'Usar no Solver'}
          </button>
          ${game.url ? `<a href="${game.url}" target="_blank" rel="noopener noreferrer" class="btn-ghost" aria-label="Abrir ${game.name}">Abrir ↗</a>` : ''}
        </div>
      `;
      card.querySelector('[data-pick]').addEventListener('click', () => {
        selectGame(game.id);
        switchTab('solver');
      });
      dom.gamesDirectoryGrid.appendChild(card);
    });
  }

  function renderGameTip() {
    const game = getSelectedGame();
    dom.gameTipText.textContent = game.tip;
    if (game.url) {
      dom.gameTipLink.href = game.url;
      dom.gameTipLink.textContent = `Abrir ${game.name} ↗`;
      dom.gameTipLink.style.display = 'inline-flex';
    } else {
      dom.gameTipLink.style.display = 'none';
    }
  }

  function toggleGameDropdown() {
    const isOpen = dom.gameDropdown.classList.toggle('is-open');
    dom.gamePickerTrigger.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) {
      dom.gameSearchInput.value = '';
      renderGameDropdownList('');
      setTimeout(() => dom.gameSearchInput.focus(), 40);
    }
  }

  function closeGameDropdown() {
    dom.gameDropdown.classList.remove('is-open');
    dom.gamePickerTrigger.setAttribute('aria-expanded', 'false');
  }

  /* ========================================================================
     Multi-Board Switcher & Board Rendering
     ======================================================================== */
  function setBoardLayout(layout) {
    appState.boardLayout = layout === 'separate' ? 'separate' : 'side-by-side';
    localStorage.setItem('cinco_board_layout', appState.boardLayout);
    dom.boardLayoutButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.layout === appState.boardLayout);
    });
    renderBoard();
  }

  function renderBoardSwitcher() {
    const game = getSelectedGame();
    const numBoards = game.boards || 1;
    if (!dom.multiBoardBar || !dom.boardSwitcher) return;

    if (numBoards <= 1) {
      dom.multiBoardBar.style.display = 'none';
      dom.boardSwitcher.innerHTML = '';
      return;
    }

    const session = getSession();
    dom.multiBoardBar.style.display = 'flex';
    dom.boardLayoutButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.layout === appState.boardLayout);
    });

    dom.boardSwitcher.innerHTML = '';
    for (let b = 0; b < numBoards; b++) {
      const isSolved = session.boardSolvedAt[b] !== -1;
      const res = appState.boardResults[b];
      const countText = isSolved
        ? '✓'
        : (res ? res.remainingCount.toLocaleString('pt-BR') : '...');
      const label = numBoards <= 4 ? `Palavra ${b + 1}` : `#${b + 1}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.setAttribute('aria-selected', String(b === session.activeBoard));
      btn.className = 'board-tab'
        + (b === session.activeBoard ? ' is-active' : '')
        + (isSolved ? ' is-solved' : '');
      btn.innerHTML = `<span>${label}</span><span class="board-tab-badge">${countText}</span>`;
      btn.addEventListener('click', () => switchActiveBoard(b));
      dom.boardSwitcher.appendChild(btn);
    }
  }

  function buildBoardRows(boardIdx, compact, animateRowIdx) {
    const session = getSession();
    const statesList = session.boardStates[boardIdx];
    const solvedAt = session.boardSolvedAt[boardIdx];
    const isActiveBoard = boardIdx === session.activeBoard;
    const frag = document.createDocumentFragment();

    session.words.forEach((letters, rIdx) => {
      const states = statesList[rIdx];
      const isFrozen = solvedAt !== -1 && rIdx > solvedAt;
      const visibleLetters = isFrozen ? ['', '', '', '', ''] : letters;
      const hasContent = !isWordEmpty(visibleLetters);

      const rowEl = document.createElement('div');
      rowEl.className = 'word-row'
        + (isActiveBoard && rIdx === session.activeRow && !isFrozen ? ' is-active-row' : '')
        + (hasContent ? ' has-content' : '')
        + (isFrozen ? ' is-frozen' : '');
      rowEl.dataset.row = String(rIdx);
      rowEl.dataset.board = String(boardIdx);

      if (!compact) {
        const idxEl = document.createElement('span');
        idxEl.className = 'row-index';
        idxEl.textContent = String(rIdx + 1);
        rowEl.appendChild(idxEl);
      }

      const tilesWrap = document.createElement('div');
      tilesWrap.className = 'row-tiles';

      for (let cIdx = 0; cIdx < 5; cIdx++) {
        const letter = visibleLetters[cIdx];
        const state = isFrozen ? 'empty' : states[cIdx];
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.disabled = isFrozen;
        tile.className = 'tile'
          + (letter ? ' is-filled' : '')
          + (isActiveBoard && !isFrozen && rIdx === session.activeRow && cIdx === session.activeCol ? ' is-cursor' : '');
        tile.dataset.board = String(boardIdx);
        tile.dataset.row = String(rIdx);
        tile.dataset.col = String(cIdx);
        if (state && state !== 'empty') {
          tile.dataset.state = state;
        }
        tile.textContent = letter;
        tile.setAttribute('aria-label', letter
          ? `Palavra ${boardIdx + 1}, linha ${rIdx + 1}, letra ${letter.toUpperCase()}, status ${state}`
          : `Palavra ${boardIdx + 1}, linha ${rIdx + 1}, posição ${cIdx + 1} vazia`);

        if (animateRowIdx === rIdx && letter) {
          tile.style.animationDelay = `${cIdx * 38}ms`;
          tile.classList.add('anim-pop');
        }

        tile.addEventListener('click', () => handleTileClick(boardIdx, rIdx, cIdx, tile));
        tilesWrap.appendChild(tile);
      }

      rowEl.appendChild(tilesWrap);

      if (!compact) {
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'row-clear-btn';
        clearBtn.title = `Limpar linha ${rIdx + 1}`;
        clearBtn.setAttribute('aria-label', `Limpar linha ${rIdx + 1}`);
        clearBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`;
        clearBtn.addEventListener('click', () => clearRow(rIdx));
        rowEl.appendChild(clearBtn);
      }

      frag.appendChild(rowEl);
    });

    return frag;
  }

  function renderBoard(animateRowIdx = -1) {
    const game = getSelectedGame();
    const session = getSession();
    const numBoards = game.boards || 1;
    const isSideBySide = numBoards > 1 && appState.boardLayout === 'side-by-side';

    dom.wordBoard.innerHTML = '';
    dom.wordBoard.classList.toggle('is-side-by-side', isSideBySide);

    if (isSideBySide) {
      for (let b = 0; b < numBoards; b++) {
        const isSolved = session.boardSolvedAt[b] !== -1;
        const res = appState.boardResults[b];
        const countText = isSolved
          ? '✓ Resolvida'
          : (res ? `${res.remainingCount.toLocaleString('pt-BR')} opç.` : '...');

        const cartela = document.createElement('div');
        cartela.className = 'mini-cartela'
          + (b === session.activeBoard ? ' is-active-cartela' : '')
          + (isSolved ? ' is-solved-cartela' : '');

        const head = document.createElement('div');
        head.className = 'mini-cartela-head';
        head.innerHTML = `
          <span class="mini-cartela-title">Palavra ${b + 1}</span>
          <span class="board-tab-badge">${countText}</span>
        `;
        head.addEventListener('click', () => switchActiveBoard(b));
        cartela.appendChild(head);

        const rowsWrap = document.createElement('div');
        rowsWrap.className = 'mini-cartela-rows';
        rowsWrap.appendChild(buildBoardRows(b, true, animateRowIdx));
        cartela.appendChild(rowsWrap);

        dom.wordBoard.appendChild(cartela);
      }
    } else {
      dom.wordBoard.appendChild(buildBoardRows(session.activeBoard, false, animateRowIdx));
    }

    renderBoardSwitcher();
    updateBoardStatus();
  }

  function updateBoardStatus() {
    const game = getSelectedGame();
    const session = getSession();
    const numBoards = game.boards || 1;
    const completeRows = session.words.filter(isWordComplete).length;

    if (dom.btnMarkWon) {
      dom.btnMarkWon.style.display = completeRows > 0 && !session.roundCountedWon ? 'inline-flex' : 'none';
    }

    if (session.roundCountedWon) {
      dom.boardStatusText.innerHTML = `<strong>Jogo concluído!</strong> · Limpe para iniciar o próximo`;
    } else if (completeRows === 0) {
      dom.boardStatusText.innerHTML = `Digite uma palavra ou <strong>toque em qualquer sugestão</strong>`;
    } else if (numBoards > 1) {
      const b = session.activeBoard;
      const solved = session.boardSolvedAt[b] !== -1;
      dom.boardStatusText.innerHTML = solved
        ? `<strong>Palavra ${b + 1} resolvida ✓</strong> · Selecione outra palavra acima`
        : `<strong>Palavra ${b + 1} · Linha ${session.activeRow + 1}</strong> · Toque nas letras para mudar as cores`;
    } else {
      dom.boardStatusText.innerHTML = `<strong>Linha ${session.activeRow + 1}</strong> · Toque nas letras para mudar as cores`;
    }
  }

  /* ========================================================================
     Word Tracking, Multi-Board Solved State & Win Detection
     ======================================================================== */
  function trackRowWord(rowIdx) {
    const session = getSession();
    const letters = session.words[rowIdx];
    if (!isWordComplete(letters)) return;
    const norm = Solver.normalizeWord(letters.join(''));
    if (norm.length !== 5) return;
    if (session.countedRowWords[rowIdx] === norm) return;
    session.countedRowWords[rowIdx] = norm;
    if (Stats) {
      Stats.recordWordSubmitted(norm, appState.selectedGameId, rowIdx === 0);
    }
  }

  function updateSolvedBoards() {
    const game = getSelectedGame();
    const session = getSession();
    const numBoards = game.boards || 1;
    let newlySolvedBoard = -1;

    for (let b = 0; b < numBoards; b++) {
      const prevSolved = session.boardSolvedAt[b];
      const statesList = session.boardStates[b];
      const winIdx = session.words.findIndex(
        (letters, rIdx) => isWordComplete(letters) && statesList[rIdx].every((s) => s === 'correct')
      );
      session.boardSolvedAt[b] = winIdx;
      if (prevSolved === -1 && winIdx !== -1) {
        newlySolvedBoard = b;
      }
    }

    const allSolved = session.boardSolvedAt.every((idx) => idx !== -1);
    if (allSolved && !session.roundCountedWon) {
      const maxRow = Math.max(...session.boardSolvedAt) + 1;
      markCurrentGameWon(maxRow);
    } else if (newlySolvedBoard !== -1 && numBoards > 1) {
      const nextUnsolved = session.boardSolvedAt.findIndex((idx) => idx === -1);
      if (nextUnsolved !== -1) {
        showToast(`Palavra ${newlySolvedBoard + 1} resolvida! Alternando para Palavra ${nextUnsolved + 1}.`);
        session.activeBoard = nextUnsolved;
      }
    }
  }

  function markCurrentGameWon(attemptsOverride) {
    const session = getSession();
    if (session.roundCountedWon) {
      showToast('Esta partida já foi registrada como concluída!');
      return;
    }
    const completeCount = session.words.filter(isWordComplete).length;
    const attempts = attemptsOverride || Math.max(1, completeCount);
    session.roundCountedWon = true;
    persistSessions();
    if (Stats) {
      Stats.recordGameCompleted(attempts, appState.selectedGameId);
    }
    updateBoardStatus();
    showToast(`Vitória registrada em ${attempts} ${attempts === 1 ? 'tentativa' : 'tentativas'}!`);
  }

  /* ========================================================================
     Tile Click, Input & 1-Click Suggestion Insert (Shared Across Boards)
     ======================================================================== */
  function handleTileClick(boardIdx, rIdx, cIdx, tileEl) {
    dismissNativeKeyboard();

    const session = getSession();
    const b = typeof boardIdx === 'number' ? boardIdx : session.activeBoard;
    if (session.boardSolvedAt[b] !== -1 && rIdx > session.boardSolvedAt[b]) return;

    const switchedBoard = session.activeBoard !== b;
    session.activeBoard = b;

    const letters = session.words[rIdx];
    const letter = letters[cIdx];

    if (!letter) {
      session.activeRow = rIdx;
      const firstEmpty = letters.findIndex((l) => l === '');
      session.activeCol = firstEmpty === -1 ? cIdx : firstEmpty;
      persistSessions();
      recalculate();
      renderBoard();
      if (isMobileViewport()) {
        setMobileKeyboardOpen(true);
      }
      return;
    }

    const states = session.boardStates[b][rIdx];
    const cur = states[cIdx];
    const nextIdx = (STATE_CYCLE.indexOf(cur) + 1) % STATE_CYCLE.length;
    states[cIdx] = STATE_CYCLE[nextIdx];
    session.activeRow = rIdx;

    if (tileEl) {
      tileEl.dataset.state = states[cIdx];
      tileEl.setAttribute('aria-label', `Palavra ${b + 1}, linha ${rIdx + 1}, letra ${letter.toUpperCase()}, status ${states[cIdx]}`);
      tileEl.classList.remove('anim-flip');
      void tileEl.offsetWidth;
      tileEl.classList.add('anim-flip');
    }

    const prevBoard = session.activeBoard;
    updateSolvedBoards();
    persistSessions();
    recalculate();
    if (switchedBoard || session.activeBoard !== prevBoard || session.boardSolvedAt[b] !== -1) {
      renderBoard();
    } else {
      renderBoardSwitcher();
      updateMiniCartelaBadges();
    }
    updateKeyboardStates();
  }

  function clearRow(rIdx) {
    dismissNativeKeyboard();
    const game = getSelectedGame();
    const session = getSession();
    const numBoards = game.boards || 1;

    session.words[rIdx] = ['', '', '', '', ''];
    for (let b = 0; b < numBoards; b++) {
      session.boardStates[b][rIdx] = ['empty', 'empty', 'empty', 'empty', 'empty'];
    }
    delete session.countedRowWords[rIdx];
    session.activeRow = rIdx;
    session.activeCol = 0;

    updateSolvedBoards();
    persistSessions();
    recalculate();
    renderBoard();
    updateKeyboardStates();
  }

  function resetBoard() {
    dismissNativeKeyboard();
    const game = getSelectedGame();
    appState.sessionsByGame[game.id] = createFreshSession(game);
    appState.suggestionSeed = Math.floor(Math.random() * 1000000000);
    appState.candidateFilter = '';
    if (dom.candidateSearch) dom.candidateSearch.value = '';

    persistSessions();
    recalculate();
    renderBoard();
    updateKeyboardStates();
    showToast(`Tabuleiro do ${game.name} limpo`);
  }

  function advanceToNextRow() {
    dismissNativeKeyboard();
    const session = getSession();
    const current = session.words[session.activeRow];
    if (!isWordComplete(current)) {
      const rowEl = dom.wordBoard.querySelector(`.word-row[data-row="${session.activeRow}"]`);
      if (rowEl) {
        rowEl.classList.remove('anim-shake');
        void rowEl.offsetWidth;
        rowEl.classList.add('anim-shake');
      }
      showToast('Complete as 5 letras da linha atual');
      return;
    }
    const nextEmpty = session.words.findIndex((w, idx) => idx > session.activeRow && isWordEmpty(w));
    if (nextEmpty !== -1) {
      session.activeRow = nextEmpty;
      session.activeCol = 0;
    } else if (session.activeRow < session.words.length - 1) {
      session.activeRow++;
      session.activeCol = 0;
    }
    persistSessions();
    renderBoard();
  }

  function getKnownGreensForBoard(session, boardIdx, upToRow) {
    const greens = ['', '', '', '', ''];
    const statesList = session.boardStates[boardIdx];
    for (let r = 0; r < session.words.length; r++) {
      if (r === upToRow || !isWordComplete(session.words[r])) continue;
      for (let i = 0; i < 5; i++) {
        if (statesList[r][i] === 'correct') {
          greens[i] = Solver.normalizeWord(session.words[r][i]);
        }
      }
    }
    return greens;
  }

  function getInitialStatesForBoard(session, boardIdx, letters, targetRow) {
    const greens = getKnownGreensForBoard(session, boardIdx, targetRow);
    const knownLetters = new Set(greens.filter(Boolean));
    const statesList = session.boardStates[boardIdx];

    for (let r = 0; r < session.words.length; r++) {
      if (r === targetRow || !isWordComplete(session.words[r])) continue;
      for (let i = 0; i < 5; i++) {
        if (statesList[r][i] === 'present' || statesList[r][i] === 'correct') {
          knownLetters.add(Solver.normalizeWord(session.words[r][i]));
        }
      }
    }

    return letters.map((l, i) => {
      const norm = Solver.normalizeWord(l);
      if (greens[i] && greens[i] === norm) return 'correct';
      if (knownLetters.has(norm)) return 'present';
      return 'wrong';
    });
  }

  function insertSuggestionWord(displayWord) {
    dismissNativeKeyboard();
    const letters = displayWord.toUpperCase().split('');
    if (letters.length !== 5) return;

    const game = getSelectedGame();
    const session = getSession();
    const numBoards = game.boards || 1;

    let targetRow = session.activeRow;
    if (isWordComplete(session.words[targetRow])) {
      const emptyIdx = session.words.findIndex(isWordEmpty);
      if (emptyIdx !== -1) {
        targetRow = emptyIdx;
      } else {
        showToast('Todas as linhas estão preenchidas. Limpe uma linha ou reinicie.');
        return;
      }
    }

    session.words[targetRow] = letters;
    for (let b = 0; b < numBoards; b++) {
      if (session.boardSolvedAt[b] !== -1 && targetRow > session.boardSolvedAt[b]) continue;
      session.boardStates[b][targetRow] = getInitialStatesForBoard(session, b, letters, targetRow);
    }

    session.activeRow = targetRow;
    session.activeCol = 4;

    if (isMobileViewport()) {
      setMobileKeyboardOpen(false);
    }

    trackRowWord(targetRow);
    updateSolvedBoards();
    persistSessions();
    recalculate();
    renderBoard(targetRow);
    updateKeyboardStates();

    const extra = numBoards > 1 ? ` nos ${numBoards} tabuleiros` : '';
    showToast(`${displayWord.toUpperCase()} inserida na linha ${targetRow + 1}${extra}. Ajuste as cores se necessário.`);
  }

  function handleLetterInput(ch) {
    const game = getSelectedGame();
    const session = getSession();
    const numBoards = game.boards || 1;

    if (isWordComplete(session.words[session.activeRow])) {
      const nextEmpty = session.words.findIndex((w, idx) => idx > session.activeRow && isWordEmpty(w));
      if (nextEmpty !== -1) {
        session.activeRow = nextEmpty;
        session.activeCol = 0;
      } else {
        return;
      }
    }

    const rowIdx = session.activeRow;
    const letters = session.words[rowIdx];
    const col = letters.findIndex((l) => l === '');
    if (col === -1) return;

    const upper = ch.toUpperCase();
    letters[col] = upper;
    for (let b = 0; b < numBoards; b++) {
      if (session.boardSolvedAt[b] !== -1 && rowIdx > session.boardSolvedAt[b]) continue;
      session.boardStates[b][rowIdx][col] = 'wrong';
    }
    session.activeCol = Math.min(4, col + 1);

    if (isWordComplete(letters)) {
      for (let b = 0; b < numBoards; b++) {
        if (session.boardSolvedAt[b] !== -1 && rowIdx > session.boardSolvedAt[b]) continue;
        session.boardStates[b][rowIdx] = getInitialStatesForBoard(session, b, letters, rowIdx);
      }
      trackRowWord(rowIdx);
      updateSolvedBoards();
      recalculate();
      if (isMobileViewport()) {
        setMobileKeyboardOpen(false);
      }
    }

    persistSessions();
    renderBoard();

    const tile = dom.wordBoard.querySelector(`.tile[data-board="${session.activeBoard}"][data-row="${rowIdx}"][data-col="${col}"]`);
    if (tile) tile.classList.add('anim-pop');

    if (isWordComplete(letters)) {
      updateKeyboardStates();
    }
  }

  function handleBackspace() {
    const game = getSelectedGame();
    const session = getSession();
    const numBoards = game.boards || 1;
    const rowIdx = session.activeRow;
    const letters = session.words[rowIdx];

    let lastFilled = -1;
    for (let i = 4; i >= 0; i--) {
      if (letters[i] !== '') {
        lastFilled = i;
        break;
      }
    }

    if (lastFilled === -1) {
      if (session.activeRow > 0) {
        session.activeRow--;
        session.activeCol = 4;
        persistSessions();
        renderBoard();
      }
      return;
    }

    letters[lastFilled] = '';
    for (let b = 0; b < numBoards; b++) {
      session.boardStates[b][rowIdx][lastFilled] = 'empty';
    }
    session.activeCol = lastFilled;

    updateSolvedBoards();
    persistSessions();
    recalculate();
    renderBoard();
    updateKeyboardStates();
  }

  /* ========================================================================
     Virtual Keyboard
     ======================================================================== */
  function renderKeyboard() {
    dom.virtualKeyboard.innerHTML = '';
    KEYBOARD_ROWS.forEach((keys) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'kb-row';
      keys.forEach((key) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kb-key' + (key.length > 1 ? ' is-wide' : '');
        btn.dataset.key = key;
        if (key === 'BACKSPACE') {
          btn.innerHTML = '⌫';
          btn.setAttribute('aria-label', 'Apagar');
        } else if (key === 'ENTER') {
          btn.textContent = 'Próx.';
          btn.setAttribute('aria-label', 'Próxima linha');
        } else {
          btn.textContent = key;
        }
        btn.addEventListener('click', () => {
          dismissNativeKeyboard();
          if (key === 'BACKSPACE') handleBackspace();
          else if (key === 'ENTER') advanceToNextRow();
          else handleLetterInput(key);
        });
        rowEl.appendChild(btn);
      });
      dom.virtualKeyboard.appendChild(rowEl);
    });
  }

  function updateKeyboardStates() {
    const session = getSession();
    const b = session.activeBoard;
    const statesList = session.boardStates[b];
    const solvedAt = session.boardSolvedAt[b];
    const priority = { wrong: 1, present: 2, correct: 3 };
    const map = {};

    session.words.forEach((letters, rIdx) => {
      if (solvedAt !== -1 && rIdx > solvedAt) return;
      if (!isWordComplete(letters)) return;
      for (let i = 0; i < 5; i++) {
        const ch = Solver.normalizeWord(letters[i]).toUpperCase();
        const st = statesList[rIdx][i];
        if (!ch || !priority[st]) continue;
        if (!map[ch] || priority[st] > priority[map[ch]]) {
          map[ch] = st;
        }
      }
    });

    dom.virtualKeyboard.querySelectorAll('.kb-key').forEach((btn) => {
      const k = btn.dataset.key;
      if (k.length !== 1) return;
      if (map[k]) btn.dataset.state = map[k];
      else btn.removeAttribute('data-state');
    });
  }

  /* ========================================================================
     Solver Recalculation (Per Board!)
     ======================================================================== */
  function solveBoard(session, boardIdx) {
    const statesList = session.boardStates[boardIdx];
    const solvedAt = session.boardSolvedAt[boardIdx];
    const guesses = [];

    session.words.forEach((letters, rIdx) => {
      if (solvedAt !== -1 && rIdx > solvedAt) return;
      if (!isWordComplete(letters)) return;
      guesses.push({
        word: letters.join(''),
        states: statesList[rIdx]
      });
    });

    return { guessesCount: guesses.length, result: Solver.solve(guesses, appState.suggestionSeed + boardIdx * 1013) };
  }

  function updateMiniCartelaBadges() {
    const session = getSession();
    const badges = dom.wordBoard.querySelectorAll('.mini-cartela .board-tab-badge');
    badges.forEach((badge, b) => {
      const isSolved = session.boardSolvedAt[b] !== -1;
      const res = appState.boardResults[b];
      badge.textContent = isSolved
        ? '✓ Resolvida'
        : (res ? `${res.remainingCount.toLocaleString('pt-BR')} opç.` : '...');
    });
  }

  function recalculate() {
    const game = getSelectedGame();
    const session = getSession();
    const numBoards = game.boards || 1;

    appState.boardResults = [];
    let activeGuessesCount = 0;

    for (let b = 0; b < numBoards; b++) {
      const { guessesCount, result } = solveBoard(session, b);
      appState.boardResults[b] = result;
      if (b === session.activeBoard) {
        appState.lastResult = result;
        activeGuessesCount = guessesCount;
      }
    }

    const result = appState.lastResult;
    if (!result) return;

    animateTicker(dom.remainingCount, result.remainingCount.toLocaleString('pt-BR'));
    const boardPrefix = numBoards > 1 ? `Palavra ${session.activeBoard + 1} · ` : '';
    dom.eliminatedPct.textContent = activeGuessesCount === 0
      ? `${boardPrefix}Base completa`
      : `${boardPrefix}${result.eliminatedPct.toFixed(1)}% filtrado`;
    dom.progressFill.style.width = `${activeGuessesCount === 0 ? 4 : Math.max(6, result.eliminatedPct)}%`;

    if (dom.bestBoardLabel) {
      const greens = getKnownGreensForBoard(session, session.activeBoard, -1);
      const hasGreen = greens.some(Boolean);
      const mask = hasGreen ? ` (${greens.map((g) => (g ? g.toUpperCase() : '_')).join(' ')})` : '';
      dom.bestBoardLabel.textContent = numBoards > 1
        ? `Melhor sugestão · Palavra ${session.activeBoard + 1}${mask}`
        : `Melhor sugestão agora${mask}`;
    }

    if (result.best) {
      dom.bestWordDisplay.innerHTML = result.best.display
        .toUpperCase()
        .split('')
        .map((ch) => `<span class="best-letter-chip">${ch}</span>`)
        .join('');
      dom.bestScorePill.textContent = result.best.metricLabel;
      dom.btnUseBest.disabled = false;
      dom.btnUseBest.style.opacity = '1';
      dom.bestHelperText.textContent = result.remainingCount === 1
        ? 'Única palavra compatível encontrada! Toque para inserir.'
        : 'Toque no botão ou em qualquer palavra abaixo para colocar direto na grade.';
    } else {
      dom.bestWordDisplay.innerHTML = `<span style="font-size:14px;color:var(--fg-muted)">Nenhuma palavra compatível</span>`;
      dom.bestScorePill.textContent = '0 opções';
      dom.btnUseBest.disabled = true;
      dom.btnUseBest.style.opacity = '0.45';
      dom.bestHelperText.textContent = 'Verifique se alguma cor marcada na grade está diferente do seu jogo.';
    }

    renderCandidateList();
    renderBoardSwitcher();
    updateMiniCartelaBadges();
  }

  function renderCandidateList() {
    const result = appState.lastResult;
    if (!result) return;

    const filterNorm = Solver.normalizeWord(appState.candidateFilter);
    const list = filterNorm
      ? result.suggestions.filter((s) => s.norm.includes(filterNorm))
      : result.suggestions;

    const visible = list.slice(0, 60);
    dom.candidatesSub.textContent = list.length > 60
      ? `Mostrando 60 de ${list.length.toLocaleString('pt-BR')}`
      : `${list.length.toLocaleString('pt-BR')} ${list.length === 1 ? 'opção' : 'opções'}`;

    dom.candidatesGrid.innerHTML = '';
    if (visible.length === 0) {
      const canQuickAdd = filterNorm.length === 5 && !Solver.hasWord(filterNorm);
      dom.candidatesGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1">
          <strong>Sem resultados</strong>
          ${canQuickAdd
            ? `A palavra <b>${filterNorm.toUpperCase()}</b> ainda não está na base.`
            : 'Ajuste as cores das letras na grade ou limpe o filtro de busca.'}
          ${canQuickAdd ? `<div style="margin-top:10px"><button type="button" class="btn-primary" id="btn-quick-add-word">+ Adicionar "${filterNorm.toUpperCase()}"</button></div>` : ''}
        </div>
      `;
      const quickBtn = document.getElementById('btn-quick-add-word');
      if (quickBtn) {
        quickBtn.addEventListener('click', () => submitSuggestedWord(filterNorm));
      }
      return;
    }

    const frag = document.createDocumentFragment();
    visible.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'word-pill';
      btn.title = `Inserir ${item.display.toUpperCase()} na grade (${item.metricLabel})`;
      btn.innerHTML = `
        <span>${item.display}</span>
        <span class="word-pill-plus">+</span>
      `;
      btn.addEventListener('click', () => insertSuggestionWord(item.display));
      frag.appendChild(btn);
    });
    dom.candidatesGrid.appendChild(frag);
  }

  /* ========================================================================
     Statistics Tab Rendering
     ======================================================================== */
  function renderStatsUI(snapshot) {
    if (!snapshot) return;

    animateTicker(dom.liveCount, snapshot.onlineCount.toLocaleString('pt-BR'));
    dom.livePill.title = snapshot.isConnected
      ? `${snapshot.onlineCount} ${snapshot.onlineCount === 1 ? 'pessoa online' : 'pessoas online'} agora (tempo real)`
      : `${snapshot.onlineCount} online neste navegador · toque para ver Estatísticas`;

    if (dom.statsSyncLabel) {
      dom.statsSyncLabel.textContent = snapshot.isConnected ? 'Global · tempo real' : 'Modo local';
    }
    if (dom.statsLocalNotice) {
      dom.statsLocalNotice.style.display = snapshot.isConnected ? 'none' : 'block';
    }

    animateTicker(dom.statOnline, snapshot.onlineCount.toLocaleString('pt-BR'));
    animateTicker(dom.statVisits, snapshot.stats.totalVisits.toLocaleString('pt-BR'));
    animateTicker(dom.statWords, snapshot.stats.totalWords.toLocaleString('pt-BR'));
    animateTicker(dom.statCompleted, snapshot.stats.totalGamesCompleted.toLocaleString('pt-BR'));

    if (dom.statAvgAttempts) {
      dom.statAvgAttempts.textContent = snapshot.stats.avgAttempts > 0
        ? `${snapshot.stats.avgAttempts.toFixed(1).replace('.', ',')} tentativas`
        : '-';
    }

    if (dom.statTopOpener) {
      const openers = Object.entries(snapshot.stats.topOpeners || {}).sort((a, b) => b[1] - a[1]);
      dom.statTopOpener.textContent = openers.length > 0
        ? `${openers[0][0].toUpperCase()} (${openers[0][1]}×)`
        : '-';
    }

    if (dom.statDictSize) {
      dom.statDictSize.textContent = Solver.getTotalWords().toLocaleString('pt-BR');
    }

    if (dom.statSupports) {
      dom.statSupports.textContent = snapshot.stats.totalSupports.toLocaleString('pt-BR');
    }

    if (dom.statPersonalCompleted) {
      dom.statPersonalCompleted.textContent = (snapshot.personal.totalGamesCompleted || 0).toLocaleString('pt-BR');
    }

    if (dom.statsGamesBars) {
      const byGame = snapshot.stats.byGame || {};
      const entries = Object.entries(byGame)
        .filter(([, count]) => count > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6);

      if (entries.length === 0) {
        dom.statsGamesBars.innerHTML = `<div class="empty-state" style="padding:18px 8px">Teste uma palavra no Solver para começar a preencher o ranking de jogos.</div>`;
      } else {
        const maxVal = entries[0][1] || 1;
        dom.statsGamesBars.innerHTML = entries.map(([gameId, count]) => {
          const g = GAMES.find((x) => x.id === gameId) || { name: gameId, accentColor: '#71717a' };
          const pct = Math.max(8, Math.round((count / maxVal) * 100));
          return `
            <div class="game-bar-item">
              <div class="game-bar-top">
                <span class="game-bar-name">
                  <span class="game-badge-dot" style="background:${g.accentColor}"></span>
                  ${g.name}
                </span>
                <span class="game-bar-count">${count.toLocaleString('pt-BR')}</span>
              </div>
              <div class="game-bar-track">
                <div class="game-bar-fill" style="width:${pct}%; background:${g.accentColor}"></div>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    updateBrazilMap(snapshot.stats.byState || {});
  }

  let brMapBuilt = false;
  let brMapCurrentData = {};
  let brMapSelectedUF = '';

  function showStateTooltip(uf) {
    const states = window.CINCO_BR_STATES || {};
    const info = states[uf];
    if (!info || !dom.brMapTooltip) return;
    const count = Number(brMapCurrentData[uf]) || 0;
    const label = count === 1 ? 'acesso' : 'acessos';
    dom.brMapTooltip.innerHTML = `${info.name} (${uf}) · <strong>${count.toLocaleString('pt-BR')}</strong> ${label}`;
  }

  function initBrazilMap() {
    if (brMapBuilt || !dom.brMapSvg || !window.CINCO_BR_STATES) return;
    brMapBuilt = true;
    const ns = 'http://www.w3.org/2000/svg';
    const states = window.CINCO_BR_STATES;

    Object.entries(states).forEach(([uf, info]) => {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', info.d);
      path.setAttribute('class', 'br-state-path');
      path.dataset.uf = uf;
      path.setAttribute('aria-label', `${info.name} (${uf})`);

      path.addEventListener('pointerenter', () => {
        showStateTooltip(uf);
      });

      path.addEventListener('click', () => {
        brMapSelectedUF = uf;
        dom.brMapSvg.querySelectorAll('.br-state-path').forEach((p) => {
          p.classList.toggle('is-active-state', p.dataset.uf === uf);
        });
        showStateTooltip(uf);
      });

      dom.brMapSvg.appendChild(path);
    });
  }

  function updateBrazilMap(byState) {
    initBrazilMap();
    brMapCurrentData = byState || {};
    if (!dom.brMapSvg || !window.CINCO_BR_STATES) return;

    const states = window.CINCO_BR_STATES;
    const values = Object.values(brMapCurrentData).map((v) => Number(v) || 0).filter((v) => v > 0);
    const maxVal = values.length > 0 ? Math.max(...values) : 0;

    dom.brMapSvg.querySelectorAll('.br-state-path').forEach((path) => {
      const uf = path.dataset.uf;
      const count = Number(brMapCurrentData[uf]) || 0;
      if (count <= 0 || maxVal <= 0) {
        path.removeAttribute('data-level');
      } else {
        const ratio = count / maxVal;
        let level = 1;
        if (ratio >= 0.75) level = 4;
        else if (ratio >= 0.45) level = 3;
        else if (ratio >= 0.2) level = 2;
        path.dataset.level = String(level);
      }
    });

    const entries = Object.entries(brMapCurrentData)
      .filter(([uf, count]) => states[uf] && Number(count) > 0)
      .map(([uf, count]) => [uf, Number(count)])
      .sort((a, b) => b[1] - a[1]);

    if (brMapSelectedUF) {
      showStateTooltip(brMapSelectedUF);
    } else if (entries.length > 0 && dom.brMapTooltip) {
      showStateTooltip(entries[0][0]);
    }

    if (dom.brRankingList) {
      if (entries.length === 0) {
        dom.brRankingList.innerHTML = `<div class="empty-state" style="padding:12px 4px;text-align:left">Os acessos por estado aparecem aqui conforme novas visitas chegam.</div>`;
      } else {
        const top = entries.slice(0, 6);
        const topMax = top[0][1] || 1;
        dom.brRankingList.innerHTML = top.map(([uf, count]) => {
          const pct = Math.max(10, Math.round((count / topMax) * 100));
          return `
            <div class="game-bar-item">
              <div class="game-bar-top">
                <span class="game-bar-name">${states[uf].name} <span style="color:var(--fg-muted);font-family:var(--font-mono);font-size:11px">${uf}</span></span>
                <span class="game-bar-count">${count.toLocaleString('pt-BR')}</span>
              </div>
              <div class="game-bar-track">
                <div class="game-bar-fill" style="width:${pct}%; background:var(--fg)"></div>
              </div>
            </div>
          `;
        }).join('');
      }
    }
  }

  /* ========================================================================
     Events & Bootstrap
     ======================================================================== */
  function bindEvents() {
    dom.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    window.addEventListener('resize', updateTabIndicator);

    dom.livePill.addEventListener('click', () => switchTab('stats'));

    dom.themeToggle.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });

    dom.gamePickerTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleGameDropdown();
    });
    dom.gameSearchInput.addEventListener('input', (e) => {
      renderGameDropdownList(e.target.value);
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.game-picker-wrap')) {
        closeGameDropdown();
      }
    });

    dom.boardLayoutButtons.forEach((btn) => {
      btn.addEventListener('click', () => setBoardLayout(btn.dataset.layout));
    });

    if (dom.btnToggleKeyboard) {
      dom.btnToggleKeyboard.addEventListener('click', () => {
        dismissNativeKeyboard();
        const isOpen = dom.virtualKeyboard.classList.contains('is-open');
        setMobileKeyboardOpen(!isOpen);
      });
    }
    if (dom.btnMarkWon) {
      dom.btnMarkWon.addEventListener('click', () => markCurrentGameWon());
    }
    dom.btnResetBoard.addEventListener('click', resetBoard);
    dom.btnNextRow.addEventListener('click', advanceToNextRow);

    if (dom.btnShuffleBest) {
      dom.btnShuffleBest.addEventListener('click', () => {
        appState.suggestionSeed = Math.floor(Math.random() * 1000000000);
        recalculate();
      });
    }

    dom.btnUseBest.addEventListener('click', () => {
      if (appState.lastResult && appState.lastResult.best) {
        insertSuggestionWord(appState.lastResult.best.display);
      }
    });

    dom.candidateSearch.addEventListener('input', (e) => {
      appState.candidateFilter = e.target.value;
      renderCandidateList();
    });

    if (dom.btnToggleSuggest && dom.suggestWordForm) {
      dom.btnToggleSuggest.addEventListener('click', () => {
        const isOpen = dom.suggestWordForm.style.display !== 'none';
        dom.suggestWordForm.style.display = isOpen ? 'none' : 'flex';
        dom.btnToggleSuggest.setAttribute('aria-expanded', String(!isOpen));
        if (!isOpen && dom.suggestWordInput) {
          dom.suggestWordInput.focus();
        }
      });

      dom.suggestWordForm.addEventListener('submit', (e) => {
        e.preventDefault();
        submitSuggestedWord(dom.suggestWordInput ? dom.suggestWordInput.value : '');
      });
    }

    if (dom.btnShareSite) {
      dom.btnShareSite.addEventListener('click', async () => {
        const url = window.location.href;
        try {
          await navigator.clipboard.writeText(url);
          showToast('Link copiado para a área de transferência');
        } catch {
          showToast('Copie o endereço na barra do navegador para compartilhar');
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeGameDropdown();
        return;
      }

      if (appState.activeTab !== 'solver') return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        advanceToNextRow();
      } else if (/^[a-zA-ZçÇáàâãéêíóôõúüÁÀÂÃÉÊÍÓÔÕÚÜ]$/.test(e.key)) {
        e.preventDefault();
        const norm = Solver.normalizeWord(e.key);
        if (norm) handleLetterInput(norm);
      }
    });
  }

  function refreshDictionaryLabels() {
    const total = Solver.getTotalWords().toLocaleString('pt-BR');
    if (dom.footerDictLabel) {
      dom.footerDictLabel.textContent = `Cinco · Base PT-BR com ${total} palavras`;
    }
    if (dom.statDictSize) {
      dom.statDictSize.textContent = total;
    }
  }

  function submitSuggestedWord(raw) {
    const norm = Solver.normalizeWord(raw || '');
    if (norm.length !== 5) {
      showToast('Digite uma palavra válida de exatamente 5 letras.');
      return;
    }
    const res = Stats ? Stats.suggestWord(norm) : { ok: Solver.addWord(norm, 6), reason: 'exists' };
    if (!res.ok) {
      if (res.reason === 'exists') {
        showToast(`${norm.toUpperCase()} já está no dicionário!`);
      } else {
        showToast('Digite uma palavra válida de 5 letras.');
      }
      return;
    }

    if (dom.suggestWordInput) dom.suggestWordInput.value = '';
    if (dom.suggestWordForm) dom.suggestWordForm.style.display = 'none';
    if (dom.btnToggleSuggest) dom.btnToggleSuggest.setAttribute('aria-expanded', 'false');

    refreshDictionaryLabels();
    recalculate();
    showToast(`${norm.toUpperCase()} adicionada ao dicionário do Cinco!`);
  }

  function init() {
    initTheme();
    initSpotlights();
    renderKeyboard();
    bindEvents();
    selectGame(appState.selectedGameId, true);
    refreshDictionaryLabels();

    requestAnimationFrame(updateTabIndicator);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(updateTabIndicator);
    }

    if (Stats) {
      Stats.init(renderStatsUI, () => {
        refreshDictionaryLabels();
        recalculate();
      });
    }
  }

  init();
})();
