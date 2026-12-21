/* ==========================================================================
   TERMO SOLVER — Controlador Principal de Interface e Interações
   ========================================================================== */

(function () {
  const GAMES = window.TERMO_GAMES || [];
  const Solver = window.TermoSolver;
  const Presence = window.TermoPresence;

  const KEYBOARD_ROWS = [
    ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
    ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
    ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACKSPACE']
  ];

  const STATE_CYCLE = ['wrong', 'present', 'correct'];

  const appState = {
    activeTab: 'solver',
    selectedGameId: localStorage.getItem('termo_selected_game') || 'termo',
    rows: [],
    activeRow: 0,
    activeCol: 0,
    candidateFilter: '',
    lastResult: null,
    supportCount: parseInt(localStorage.getItem('termo_support_ads') || '0', 10) || 0,
    adWatching: false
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
    wordBoard: document.getElementById('word-board'),
    boardStatusText: document.getElementById('board-status-text'),
    btnToggleKeyboard: document.getElementById('btn-toggle-keyboard'),
    btnResetBoard: document.getElementById('btn-reset-board'),
    btnNextRow: document.getElementById('btn-next-row'),
    virtualKeyboard: document.getElementById('virtual-keyboard'),

    // Suggestions
    remainingCount: document.getElementById('remaining-count'),
    eliminatedPct: document.getElementById('eliminated-pct'),
    progressFill: document.getElementById('progress-fill'),
    bestWordDisplay: document.getElementById('best-word-display'),
    bestScorePill: document.getElementById('best-score-pill'),
    bestHelperText: document.getElementById('best-helper-text'),
    btnUseBest: document.getElementById('btn-use-best'),
    candidateSearch: document.getElementById('candidate-search'),
    candidatesGrid: document.getElementById('candidates-grid'),
    candidatesSub: document.getElementById('candidates-sub'),
    gameTipText: document.getElementById('game-tip-text'),
    gameTipLink: document.getElementById('game-tip-link'),

    // Support Tab
    btnWatchAd: document.getElementById('btn-watch-ad'),
    adStatusText: document.getElementById('ad-status-text'),
    adProgressInner: document.getElementById('ad-progress-inner'),
    supportCountLabel: document.getElementById('support-count-label'),
    btnShareSite: document.getElementById('btn-share-site'),

    // Toast
    toastStack: document.getElementById('toast-stack')
  };

  /* ========================================================================
     Helpers: Theme, Toast Stack, Spotlight, Rolling Ticker
     ======================================================================== */
  function initTheme() {
    const saved = localStorage.getItem('termo_theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'light');
    applyTheme(theme);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('termo_theme', theme);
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

    // Keep max 3 stacked toasts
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

  /* ========================================================================
     Arc UI Sliding Pill Tabs
     ======================================================================== */
  function updateTabIndicator() {
    const activeBtn = dom.tabButtons.find((b) => b.dataset.tab === appState.activeTab);
    if (!activeBtn || !dom.navIndicator) return;
    dom.navIndicator.style.width = `${activeBtn.offsetWidth}px`;
    dom.navIndicator.style.transform = `translateX(${activeBtn.offsetLeft - 4}px)`;
  }

  function switchTab(tabId) {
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
  }

  /* ========================================================================
     Game Selection & Directory
     ======================================================================== */
  function getSelectedGame() {
    return GAMES.find((g) => g.id === appState.selectedGameId) || GAMES[0];
  }

  function createEmptyRows(count) {
    return Array.from({ length: count }, () => ({
      letters: ['', '', '', '', ''],
      states: ['empty', 'empty', 'empty', 'empty', 'empty']
    }));
  }

  function selectGame(gameId, silent = false) {
    const game = GAMES.find((g) => g.id === gameId) || GAMES[0];
    const prevRows = appState.rows;
    appState.selectedGameId = game.id;
    localStorage.setItem('termo_selected_game', game.id);

    // Adjust row count preserving existing filled rows if possible
    const nextRows = createEmptyRows(game.rows);
    for (let i = 0; i < Math.min(prevRows.length, nextRows.length); i++) {
      nextRows[i] = prevRows[i];
    }
    appState.rows = nextRows;
    if (appState.activeRow >= game.rows) {
      appState.activeRow = game.rows - 1;
    }

    renderGamePicker();
    renderQuickGames();
    renderGamesDirectory();
    renderGameTip();
    renderBoard();
    recalculate();

    closeGameDropdown();
    if (!silent) {
      showToast(`Modo ${game.name} (${game.rows} tentativas) ativado`);
    }
  }

  function renderGamePicker() {
    const game = getSelectedGame();
    dom.gameTriggerDot.style.background = game.accentColor;
    dom.gameTriggerName.textContent = game.name;
    dom.gameTriggerSub.textContent = `${game.platform} · ${game.rows} tentativas`;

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
      btn.innerHTML = `
        <span class="game-badge-dot" style="background:${game.accentColor}"></span>
        <span class="game-option-main">
          <span class="game-option-top">
            <span class="game-option-title">${game.name}</span>
            <span class="game-tag">${game.platform}</span>
          </span>
          <span class="game-option-desc">${game.subtitle}</span>
        </span>
        <span class="game-option-meta">${game.rows}×5</span>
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
          <span class="game-tag">${game.platform}</span>
        </div>
        <p class="game-dir-desc">${game.description}</p>
        <div class="game-dir-meta">
          <span>${game.wordLength} letras</span>
          <span>·</span>
          <span>${game.rows} tentativas</span>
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
     Board & Input Handling (Manual Typing + 1-Click Suggestion Insert)
     ======================================================================== */
  function isRowComplete(row) {
    return row.letters.every((l) => l !== '');
  }

  function isRowEmpty(row) {
    return row.letters.every((l) => l === '');
  }

  function renderBoard(animateRowIdx = -1) {
    dom.wordBoard.innerHTML = '';

    appState.rows.forEach((row, rIdx) => {
      const rowEl = document.createElement('div');
      const hasContent = !isRowEmpty(row);
      rowEl.className = 'word-row'
        + (rIdx === appState.activeRow ? ' is-active-row' : '')
        + (hasContent ? ' has-content' : '');
      rowEl.dataset.row = String(rIdx);

      const idxEl = document.createElement('span');
      idxEl.className = 'row-index';
      idxEl.textContent = String(rIdx + 1);
      rowEl.appendChild(idxEl);

      const tilesWrap = document.createElement('div');
      tilesWrap.className = 'row-tiles';

      for (let cIdx = 0; cIdx < 5; cIdx++) {
        const letter = row.letters[cIdx];
        const state = row.states[cIdx];
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'tile'
          + (letter ? ' is-filled' : '')
          + (rIdx === appState.activeRow && cIdx === appState.activeCol ? ' is-cursor' : '');
        tile.dataset.row = String(rIdx);
        tile.dataset.col = String(cIdx);
        if (state && state !== 'empty') {
          tile.dataset.state = state;
        }
        tile.textContent = letter;
        tile.setAttribute('aria-label', letter
          ? `Linha ${rIdx + 1}, letra ${letter.toUpperCase()}, status ${state}`
          : `Linha ${rIdx + 1}, posição ${cIdx + 1} vazia`);

        if (animateRowIdx === rIdx && letter) {
          tile.style.animationDelay = `${cIdx * 38}ms`;
          tile.classList.add('anim-pop');
        }

        tile.addEventListener('click', () => handleTileClick(rIdx, cIdx, tile));
        tilesWrap.appendChild(tile);
      }

      rowEl.appendChild(tilesWrap);

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'row-clear-btn';
      clearBtn.title = `Limpar linha ${rIdx + 1}`;
      clearBtn.setAttribute('aria-label', `Limpar linha ${rIdx + 1}`);
      clearBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`;
      clearBtn.addEventListener('click', () => clearRow(rIdx));
      rowEl.appendChild(clearBtn);

      dom.wordBoard.appendChild(rowEl);
    });

    updateBoardStatus();
  }

  function updateBoardStatus() {
    const completeRows = appState.rows.filter(isRowComplete).length;
    if (completeRows === 0) {
      dom.boardStatusText.innerHTML = `Digite uma palavra ou <strong>clique em qualquer sugestão</strong>`;
    } else {
      dom.boardStatusText.innerHTML = `<strong>Linha ${appState.activeRow + 1}</strong> · Clique nas letras para alternar as cores`;
    }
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

  function handleTileClick(rIdx, cIdx, tileEl) {
    // Garante que o teclado nativo do celular nunca abra ou permaneça aberto ao tocar na grade
    dismissNativeKeyboard();

    const row = appState.rows[rIdx];
    const letter = row.letters[cIdx];

    if (!letter) {
      // Seleciona essa linha/posição para digitar manualmente usando o teclado embutido (sem teclado nativo)
      appState.activeRow = rIdx;
      const firstEmpty = row.letters.findIndex((l) => l === '');
      appState.activeCol = firstEmpty === -1 ? cIdx : firstEmpty;
      renderBoard();
      if (isMobileViewport()) {
        setMobileKeyboardOpen(true);
      }
      return;
    }

    // Cicla estado: wrong -> present -> correct -> wrong (sem abrir teclado)
    const cur = row.states[cIdx];
    const nextIdx = (STATE_CYCLE.indexOf(cur) + 1) % STATE_CYCLE.length;
    row.states[cIdx] = STATE_CYCLE[nextIdx];
    appState.activeRow = rIdx;

    if (tileEl) {
      tileEl.dataset.state = row.states[cIdx];
      tileEl.setAttribute('aria-label', `Linha ${rIdx + 1}, letra ${letter.toUpperCase()}, status ${row.states[cIdx]}`);
      tileEl.classList.remove('anim-flip');
      void tileEl.offsetWidth;
      tileEl.classList.add('anim-flip');
    }

    updateKeyboardStates();
    recalculate();
  }

  function clearRow(rIdx) {
    dismissNativeKeyboard();
    appState.rows[rIdx] = {
      letters: ['', '', '', '', ''],
      states: ['empty', 'empty', 'empty', 'empty', 'empty']
    };
    appState.activeRow = rIdx;
    appState.activeCol = 0;
    renderBoard();
    updateKeyboardStates();
    recalculate();
  }

  function resetBoard() {
    dismissNativeKeyboard();
    const game = getSelectedGame();
    appState.rows = createEmptyRows(game.rows);
    appState.activeRow = 0;
    appState.activeCol = 0;
    appState.candidateFilter = '';
    dom.candidateSearch.value = '';
    renderBoard();
    updateKeyboardStates();
    recalculate();
    showToast('Tabuleiro limpo');
  }

  function advanceToNextRow() {
    dismissNativeKeyboard();
    const current = appState.rows[appState.activeRow];
    if (!isRowComplete(current)) {
      const rowEl = dom.wordBoard.querySelector(`.word-row[data-row="${appState.activeRow}"]`);
      if (rowEl) {
        rowEl.classList.remove('anim-shake');
        void rowEl.offsetWidth;
        rowEl.classList.add('anim-shake');
      }
      showToast('Complete as 5 letras da linha atual');
      return;
    }
    const nextEmpty = appState.rows.findIndex((r, idx) => idx > appState.activeRow && isRowEmpty(r));
    if (nextEmpty !== -1) {
      appState.activeRow = nextEmpty;
      appState.activeCol = 0;
      renderBoard();
    } else if (appState.activeRow < appState.rows.length - 1) {
      appState.activeRow++;
      appState.activeCol = 0;
      renderBoard();
    }
  }

  /**
   * Insere uma palavra sugerida diretamente na grade com 1 clique!
   */
  function insertSuggestionWord(displayWord) {
    dismissNativeKeyboard();
    const letters = displayWord.toUpperCase().split('');
    if (letters.length !== 5) return;

    // Decide qual linha preencher:
    // Se a linha ativa ainda está vazia ou incompleta -> usa a linha ativa.
    // Se a linha ativa já está completa -> procura a próxima linha vazia.
    let targetRow = appState.activeRow;
    if (isRowComplete(appState.rows[targetRow])) {
      const emptyIdx = appState.rows.findIndex(isRowEmpty);
      if (emptyIdx !== -1) {
        targetRow = emptyIdx;
      } else {
        showToast('Todas as linhas estão preenchidas. Limpe uma linha ou reinicie.');
        return;
      }
    }

    // Herda 'correct' para letras que já são sabidamente verdes naquela posição!
    const knownGreens = ['', '', '', '', ''];
    appState.rows.forEach((r) => {
      if (!isRowComplete(r)) return;
      for (let i = 0; i < 5; i++) {
        if (r.states[i] === 'correct') {
          knownGreens[i] = Solver.normalizeWord(r.letters[i]);
        }
      }
    });

    appState.rows[targetRow] = {
      letters,
      states: letters.map((l, i) => (knownGreens[i] && knownGreens[i] === Solver.normalizeWord(l) ? 'correct' : 'wrong'))
    };

    appState.activeRow = targetRow;
    appState.activeCol = 4;

    // No celular, fecha o teclado embutido após inserir sugestão para facilitar tocar nas cores
    if (isMobileViewport()) {
      setMobileKeyboardOpen(false);
    }

    renderBoard(targetRow);
    updateKeyboardStates();
    recalculate();
    showToast(`${displayWord.toUpperCase()} inserida na linha ${targetRow + 1} — toque nas letras para mudar as cores`);
  }

  function handleLetterInput(ch) {
    const row = appState.rows[appState.activeRow];
    if (isRowComplete(row)) {
      // Se já está completa, avança automaticamente para próxima linha vazia ao digitar
      const nextEmpty = appState.rows.findIndex((r, idx) => idx > appState.activeRow && isRowEmpty(r));
      if (nextEmpty !== -1) {
        appState.activeRow = nextEmpty;
        appState.activeCol = 0;
      } else {
        return;
      }
    }

    const activeRowObj = appState.rows[appState.activeRow];
    const col = activeRowObj.letters.findIndex((l) => l === '');
    if (col === -1) return;

    activeRowObj.letters[col] = ch.toUpperCase();
    activeRowObj.states[col] = 'wrong';
    appState.activeCol = Math.min(4, col + 1);

    renderBoard();

    // Pop animation on newly typed tile
    const tile = dom.wordBoard.querySelector(`.tile[data-row="${appState.activeRow}"][data-col="${col}"]`);
    if (tile) {
      tile.classList.add('anim-pop');
    }

    if (isRowComplete(activeRowObj)) {
      updateKeyboardStates();
      recalculate();
      // No celular, recolhe o teclado virtual ao completar as 5 letras para clicar nas cores sem atrapalhar
      if (isMobileViewport()) {
        setMobileKeyboardOpen(false);
      }
    }
  }

  function handleBackspace() {
    const row = appState.rows[appState.activeRow];
    let lastFilled = -1;
    for (let i = 4; i >= 0; i--) {
      if (row.letters[i] !== '') {
        lastFilled = i;
        break;
      }
    }

    if (lastFilled === -1) {
      if (appState.activeRow > 0) {
        appState.activeRow--;
        appState.activeCol = 4;
        renderBoard();
      }
      return;
    }

    row.letters[lastFilled] = '';
    row.states[lastFilled] = 'empty';
    appState.activeCol = lastFilled;

    renderBoard();
    updateKeyboardStates();
    recalculate();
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
    const priority = { wrong: 1, present: 2, correct: 3 };
    const map = {};

    appState.rows.forEach((row) => {
      if (!isRowComplete(row)) return;
      for (let i = 0; i < 5; i++) {
        const ch = Solver.normalizeWord(row.letters[i]).toUpperCase();
        const st = row.states[i];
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
     Solver Recalculation & Suggestions Rendering
     ======================================================================== */
  function recalculate() {
    const guesses = appState.rows
      .filter(isRowComplete)
      .map((row) => ({
        word: row.letters.join(''),
        states: row.states
      }));

    const result = Solver.solve(guesses);
    appState.lastResult = result;

    // Update metrics with rolling ticker
    animateTicker(dom.remainingCount, result.remainingCount.toLocaleString('pt-BR'));
    dom.eliminatedPct.textContent = guesses.length === 0
      ? 'Base completa'
      : `${result.eliminatedPct.toFixed(1)}% filtrado`;
    dom.progressFill.style.width = `${guesses.length === 0 ? 4 : Math.max(6, result.eliminatedPct)}%`;

    // Update Best Suggestion Card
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
        ? 'Única palavra compatível encontrada! Clique para inserir.'
        : 'Clique no botão ou em qualquer palavra abaixo para colocar direto na grade.';
    } else {
      dom.bestWordDisplay.innerHTML = `<span style="font-size:14px;color:var(--fg-muted)">Nenhuma palavra compatível</span>`;
      dom.bestScorePill.textContent = '0 opções';
      dom.btnUseBest.disabled = true;
      dom.btnUseBest.style.opacity = '0.45';
      dom.bestHelperText.textContent = 'Verifique se alguma cor marcada na grade está diferente do seu jogo.';
    }

    renderCandidateList();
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
      dom.candidatesGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1">
          <strong>Sem resultados</strong>
          Ajuste as cores das letras na grade ou limpe o filtro de busca.
        </div>
      `;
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
     Support Tab — Watch Ad & Share
     ======================================================================== */
  function updateSupportCountUI() {
    if (!dom.supportCountLabel) return;
    dom.supportCountLabel.textContent = appState.supportCount === 0
      ? 'Nenhum apoio registrado neste navegador ainda.'
      : `Você já apoiou ${appState.supportCount} ${appState.supportCount === 1 ? 'vez' : 'vezes'} por aqui. Obrigado!`;
  }

  function startSupportAd() {
    if (appState.adWatching) return;
    appState.adWatching = true;
    dom.btnWatchAd.disabled = true;
    dom.btnWatchAd.textContent = 'Exibindo apoio (5s)...';
    dom.adStatusText.textContent = 'Espaço reservado para anúncio leve (AdSense / Rewarded). Aguarde 5 segundos...';

    const duration = 5000;
    const start = performance.now();

    function step(now) {
      const elapsed = now - start;
      const pct = Math.min(100, (elapsed / duration) * 100);
      dom.adProgressInner.style.width = `${pct}%`;

      if (elapsed < duration) {
        requestAnimationFrame(step);
      } else {
        appState.adWatching = false;
        appState.supportCount++;
        localStorage.setItem('termo_support_ads', String(appState.supportCount));
        dom.btnWatchAd.disabled = false;
        dom.btnWatchAd.textContent = 'Assistir novamente';
        dom.adStatusText.textContent = 'Apoio concluído! Obrigado por manter o solver gratuito e sem anúncios intrusivos.';
        updateSupportCountUI();
        showToast('Obrigado pelo apoio!');
      }
    }

    requestAnimationFrame(step);
  }

  /* ========================================================================
     Events & Bootstrap
     ======================================================================== */
  function bindEvents() {
    // Tabs
    dom.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    window.addEventListener('resize', updateTabIndicator);

    // Theme
    dom.themeToggle.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });

    // Morph Game Picker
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

    // Board Actions
    if (dom.btnToggleKeyboard) {
      dom.btnToggleKeyboard.addEventListener('click', () => {
        dismissNativeKeyboard();
        const isOpen = dom.virtualKeyboard.classList.contains('is-open');
        setMobileKeyboardOpen(!isOpen);
      });
    }
    dom.btnResetBoard.addEventListener('click', resetBoard);
    dom.btnNextRow.addEventListener('click', advanceToNextRow);

    // Best Suggestion Button
    dom.btnUseBest.addEventListener('click', () => {
      if (appState.lastResult && appState.lastResult.best) {
        insertSuggestionWord(appState.lastResult.best.display);
      }
    });

    // Candidate Search
    dom.candidateSearch.addEventListener('input', (e) => {
      appState.candidateFilter = e.target.value;
      renderCandidateList();
    });

    // Support Tab
    dom.btnWatchAd.addEventListener('click', startSupportAd);
    dom.btnShareSite.addEventListener('click', async () => {
      const url = window.location.href;
      try {
        await navigator.clipboard.writeText(url);
        showToast('Link copiado para a área de transferência');
      } catch {
        showToast('Copie o endereço na barra do navegador para compartilhar');
      }
    });

    // Physical Keyboard Input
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

  function init() {
    initTheme();
    initSpotlights();
    renderKeyboard();
    bindEvents();
    selectGame(appState.selectedGameId, true);
    updateSupportCountUI();

    // Sliding tab indicator after fonts/layout settle
    requestAnimationFrame(updateTabIndicator);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(updateTabIndicator);
    }

    // Online Presence Counter
    if (Presence) {
      Presence.init(({ count, mode }) => {
        animateTicker(dom.liveCount, count);
        dom.livePill.title = mode === 'global'
          ? `${count} ${count === 1 ? 'pessoa usando' : 'pessoas usando'} o site agora (tempo real)`
          : `${count} ${count === 1 ? 'aba ativa' : 'abas ativas'} agora (conecte Firebase RTDB em js/presence.js para contagem global)`;
      });
    }
  }

  init();
})();
