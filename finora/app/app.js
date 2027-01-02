/* ==========================================================================
   Finora Main Application Controller
   - Zeroed clean start + Full Editability
   - Interconnected Predicted Ledger (Adiantamento, Salário, Fixas, Faturas)
   - UIStacks-inspired Leaderboard (Sliding Pill, Static Ranks, FLIP Glide, Rolling Scores)
   ========================================================================== */

(function () {
  const Store = window.FinoraStore;
  const UI = window.ArcUI;
  const PRIVACY_KEY = 'finora_hide_values_v1';
  let hideValues = false;
  try {
    hideValues = localStorage.getItem(PRIVACY_KEY) === '1';
  } catch (e) {}
  const fmt = (val) => (hideValues ? 'R$ •••••' : Store.formatBRL(val));

  let Cloud = null;
  let currentFbUser = null;
  let unsubWorkspace = null;
  let isBooted = false;
  let state = null;

  const LAST_VIEW_KEY = 'finora_last_view_v1';
  let currentView = (() => {
    try {
      return localStorage.getItem(LAST_VIEW_KEY) || 'overview';
    } catch (e) {
      return 'overview';
    }
  })();
  let txFilter = 'all';
  let txAccountFilter = 'all';
  let debtStatusFilter = 'all';
  let txViewMode = 'list'; // 'list' | 'cards'
  let txSpacious = false;
  let lbMode = 'all'; // 'all' | 'realized' | 'predicted'
  let prevLbScores = {};

  const nowDate = new Date();
  let calYear = nowDate.getFullYear();
  let calMonth = nowDate.getMonth(); // 0-11
  let calSelectedIncomeId = 'all';
  let calClickMode = 'dayoff'; // 'dayoff' | 'absence'

  let txYear = nowDate.getFullYear();
  let txMonth = nowDate.getMonth(); // 0-11

  let cardYear = nowDate.getFullYear();
  let cardMonth = nowDate.getMonth(); // 0-11
  let selectedCardId = null;

  let showHoleritesDetail = false;
  let holYear = nowDate.getFullYear();
  let holMonth = nowDate.getMonth(); // 0-11
  let holIncomeFilter = 'all';

  const WEEKDAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const MONTH_NAMES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ];

  const VIEW_TITLES = {
    overview: 'Visão Geral',
    transactions: 'Lançamentos',
    timeline: 'Linha do Tempo',
    reconciliation: 'Conciliação & Open Finance',
    income: 'Renda',
    schedule: 'Escala',
    accounts: 'Contas',
    accountStatement: 'Extrato da Conta',
    cards: 'Cartões',
    debts: 'Dívidas',
    profile: 'Meu Perfil',
    categories: 'Categorias',
    settings: 'Configurações',
    support: 'Suporte',
    roadmap: 'Roadmap',
  };

  const contentEl = document.getElementById('app-content');
  const titleEl = document.getElementById('topbar-title');
  const userNameEl = document.getElementById('topbar-user-name');
  const sidebarEl = document.getElementById('app-sidebar');
  const backdropEl = document.getElementById('sidebar-backdrop');
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalBox = document.getElementById('modal-box');

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function saveAndRender() {
    if (Cloud && currentFbUser && state) {
      Cloud.saveWorkspace(state).catch((err) => {
        console.error(err);
        UI.toast('Não foi possível sincronizar com a nuvem. Verifique sua conexão.', 'warning');
      });
    }
    render();
  }

  function accountName(id) {
    if (!id) return 'Sem conta vinculada';
    const strId = String(id);
    if (strId.startsWith('card:')) {
      const cardId = strId.slice(5);
      const c = (state.cards || []).find((x) => x.id === cardId);
      return c ? `${c.name} (Cartão)` : 'Cartão removido';
    }
    const a = (state.accounts || []).find((x) => x.id === id);
    return a ? a.name : 'Conta removida';
  }

  function getAccountOrCardLogo(id) {
    if (!id) return null;
    const strId = String(id);
    if (strId.startsWith('card:')) {
      const c = (state.cards || []).find((x) => x.id === strId.slice(5));
      return c ? (c.bankId || c.bank || null) : null;
    }
    const accObj = (state.accounts || []).find((a) => a.id === id);
    if (!accObj) return null;
    const parentAccObj = accObj.isSubaccount ? (state.accounts || []).find((a) => a.id === accObj.parentId) : null;
    return accObj.bankId || accObj.bank || (parentAccObj && (parentAccObj.bankId || parentAccObj.bank)) || null;
  }

  function isSameBankLabel(name, bank) {
    const a = String(name || '').trim().toLowerCase();
    const b = String(bank || '').trim().toLowerCase();
    if (!b) return true;
    return a === b || a.includes(b) || b.includes(a);
  }

  function formatAccountOption(acc) {
    if (!acc) return '';
    return isSameBankLabel(acc.name, acc.bank) ? acc.name : `${acc.name} (${acc.bank})`;
  }

  function formatAccountSub(acc) {
    if (!acc) return '';
    return isSameBankLabel(acc.name, acc.bank) ? acc.type : `${acc.bank} · ${acc.type}`;
  }

  function formatCardChip(card) {
    if (!card) return '';
    return isSameBankLabel(card.name, card.bank)
      ? `•••• ${card.last4}`
      : `${card.bank} · •••• ${card.last4}`;
  }

  function cardName(id) {
    if (!id) return '';
    const c = state.cards.find((x) => x.id === id);
    return c ? c.name : 'Cartão removido';
  }

  function getCardGuaranteedLimit(cardId) {
    const linkedSubs = state.accounts.filter(
      (a) => a.isSubaccount && a.countsAsCardLimit && a.linkedCardId === cardId && (Number(a.balance) || 0) > 0
    );
    const guaranteedTotal = Store.round2(linkedSubs.reduce((s, a) => s + (Number(a.balance) || 0), 0));
    return { guaranteedTotal, linkedSubs };
  }

  function getMetrics() {
    const mainAccounts = state.accounts.filter((a) => !a.isSubaccount);
    const subAccounts = state.accounts.filter((a) => a.isSubaccount);
    const availableBalance = Store.round2(
      mainAccounts
        .filter((a) => !a.excludeFromPaymentBalance)
        .reduce((s, a) => s + (Number(a.balance) || 0), 0)
    );
    const subBalance = Store.round2(subAccounts.reduce((s, a) => s + (Number(a.balance) || 0), 0));

    const payrolls = state.incomes.map((inc) => ({
      income: inc,
      calc: Store.calculateIncomePayroll(inc, state.debts, state.absences),
    }));

    const expectedNetIncome = Store.round2(payrolls.reduce((s, p) => s + p.calc.netMonthly, 0));
    const totalFixedBills = Store.round2(state.recurringBills.reduce((s, b) => s + (Number(b.amount) || 0), 0));
    const currentYm = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
    const totalCardsInvoice = Store.round2(
      state.cards.reduce((s, c) => s + Store.getCardInvoiceForMonth(c, currentYm).total, 0)
    );
    const predictedItems = Store.getPredictedItems(state);
    const freeMargin = Store.round2(expectedNetIncome - totalFixedBills - totalCardsInvoice);

    return {
      mainAccounts,
      subAccounts,
      availableBalance,
      subBalance,
      payrolls,
      expectedNetIncome,
      totalFixedBills,
      totalCardsInvoice,
      predictedItems,
      freeMargin,
    };
  }

  // Mobile section mapping (4 bottom sections + top sub-tabs)
  const MOBILE_SECTIONS = {
    geral: {
      label: 'Geral',
      views: [
        { id: 'overview', label: 'Visão Geral' },
        { id: 'transactions', label: 'Lançamentos' },
        { id: 'timeline', label: 'Linha do Tempo' },
        { id: 'reconciliation', label: 'Conciliação' },
      ],
    },
    trabalho: {
      label: 'Trabalho & Renda',
      views: [
        { id: 'income', label: 'Renda' },
        { id: 'schedule', label: 'Escala' },
      ],
    },
    carteira: {
      label: 'Carteira',
      views: [
        { id: 'accounts', label: 'Contas' },
        { id: 'cards', label: 'Cartões' },
        { id: 'debts', label: 'Dívidas' },
      ],
    },
    sistema: {
      label: 'Sistema',
      views: [
        { id: 'settings', label: 'Configurações' },
        { id: 'support', label: 'Suporte' },
        { id: 'profile', label: 'Meu perfil' },
      ],
    },
  };

  function getMobileSectionForView(view) {
    for (const [secKey, sec] of Object.entries(MOBILE_SECTIONS)) {
      if (sec.views.some((v) => v.id === view)) return secKey;
    }
    return 'geral';
  }

  function syncMobileNav(view) {
    const activeSecKey = getMobileSectionForView(view);
    document.querySelectorAll('#mobile-bottom-nav .mbn-item').forEach((btn) => {
      const isAct = btn.dataset.section === activeSecKey;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-current', isAct ? 'page' : 'false');
    });

    const subnavEl = document.getElementById('mobile-subnav');
    if (subnavEl) {
      const sec = MOBILE_SECTIONS[activeSecKey];
      subnavEl.innerHTML = (sec ? sec.views : [])
        .map(
          (v) =>
            `<button type="button" class="mobile-subnav-tab ${v.id === view ? 'is-active' : ''}" data-mobile-view="${v.id}">${esc(v.label)}</button>`
        )
        .join('');
      subnavEl.querySelectorAll('[data-mobile-view]').forEach((btn) => {
        btn.addEventListener('click', () => navigate(btn.dataset.mobileView));
      });
    }
  }

  // Navigation
  function navigate(view) {
    currentView = VIEW_TITLES[view] ? view : 'overview';
    try {
      localStorage.setItem(LAST_VIEW_KEY, currentView);
    } catch (e) {}
    titleEl.textContent = VIEW_TITLES[currentView] || 'Finora';
    document.querySelectorAll('#sidebar-nav .nav-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === currentView);
    });
    syncMobileNav(currentView);
    sidebarEl.classList.remove('is-open');
    backdropEl.classList.remove('is-open');
    render();
  }

  document.querySelectorAll('#mobile-bottom-nav .mbn-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const secKey = btn.dataset.section;
      const sec = MOBILE_SECTIONS[secKey];
      if (!sec || !sec.views.length) return;
      if (getMobileSectionForView(currentView) === secKey) {
        syncMobileNav(currentView);
        return;
      }
      navigate(sec.views[0].id);
    });
  });

  if (!VIEW_TITLES[currentView]) currentView = 'overview';
  titleEl.textContent = VIEW_TITLES[currentView] || 'Finora';
  document.querySelectorAll('#sidebar-nav .nav-item').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.view === currentView);
  });
  syncMobileNav(currentView);

  document.querySelectorAll('#sidebar-nav .nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.view));
  });

  document.querySelectorAll('[data-nav-go]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.navGo));
  });

  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    sidebarEl.classList.add('is-open');
    backdropEl.classList.add('is-open');
  });

  backdropEl.addEventListener('click', () => {
    sidebarEl.classList.remove('is-open');
    backdropEl.classList.remove('is-open');
  });

  document.getElementById('btn-theme').addEventListener('click', () => UI.toggleTheme());

  const privacyBtn = document.getElementById('btn-privacy-values');
  function syncPrivacyButton() {
    if (!privacyBtn) return;
    privacyBtn.setAttribute('aria-pressed', hideValues ? 'true' : 'false');
    privacyBtn.setAttribute('aria-label', hideValues ? 'Mostrar valores' : 'Ocultar valores');
    privacyBtn.setAttribute('title', hideValues ? 'Mostrar valores' : 'Ocultar valores');
    privacyBtn.innerHTML = hideValues
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  }
  syncPrivacyButton();
  if (privacyBtn) {
    privacyBtn.addEventListener('click', () => {
      hideValues = !hideValues;
      try {
        localStorage.setItem(PRIVACY_KEY, hideValues ? '1' : '0');
      } catch (e) {}
      syncPrivacyButton();
      render();
    });
  }

  function syncOwnerAdminButton(email) {
    const existing = document.getElementById('btn-owner-admin');
    const isOwner = Boolean(Cloud && Cloud.isOwnerEmail(email));
    const adminTags = Array.isArray(state && state.user && state.user.adminTags) ? state.user.adminTags : [];
    const isSocio = adminTags.includes('socio');
    const isSuporte = adminTags.includes('suporte');
    const hasPortalAccess = isOwner || isSocio || isSuporte;
    if (hasPortalAccess) {
      const label = isOwner
        ? 'Admin'
        : (isSocio && isSuporte ? 'Painel' : isSocio ? 'Executivo' : 'Suporte');
      const title = isOwner
        ? 'Portal Admin'
        : (isSocio && isSuporte ? 'Painel Executivo & Suporte' : isSocio ? 'Painel Executivo Finora' : 'Portal de Suporte');
      const topbarRight = document.querySelector('.topbar-right');
      const userMenu = document.getElementById('user-menu-dd');
      if (topbarRight && userMenu) {
        const adminLink = existing || document.createElement('a');
        adminLink.id = 'btn-owner-admin';
        adminLink.href = '../admin/';
        adminLink.className = 'arc-btn arc-btn-ghost arc-btn-sm';
        adminLink.title = title;
        adminLink.innerHTML =
          `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg><span>${label}</span>`;
        if (!existing) topbarRight.insertBefore(adminLink, userMenu);
      }
    } else if (existing) {
      existing.remove();
    }
  }

  document.getElementById('btn-logout').addEventListener('click', async () => {
    if (unsubWorkspace) {
      unsubWorkspace();
      unsubWorkspace = null;
    }
    if (Cloud) {
      try {
        await Cloud.signOutUser();
      } catch (e) {}
    }
    window.location.href = '../login/';
  });

  document.querySelectorAll('[data-open-modal]').forEach((btn) => {
    btn.addEventListener('click', () => openModal(btn.dataset.openModal));
  });

  // Modal helpers
  function closeModal() {
    modalBackdrop.classList.remove('is-open');
    modalBox.classList.remove('arc-dialog-lg');
  }

  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalBackdrop.classList.contains('is-open')) {
      closeModal();
    }
  });

  function showModal(html, large = false) {
    modalBox.classList.toggle('arc-dialog-lg', large);
    modalBox.innerHTML = html;
    modalBox.scrollTop = 0;
    modalBackdrop.classList.add('is-open');
    modalBox.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
    UI.initMoneyInputs(modalBox);
    enhanceAccountSelects(modalBox);
  }

  let accPickerDocListenerAdded = false;
  function enhanceAccountSelects(root) {
    if (!root || !state || !Array.isArray(state.accounts) || state.accounts.length === 0) return;
    if (!accPickerDocListenerAdded) {
      accPickerDocListenerAdded = true;
      document.addEventListener('click', (e) => {
        if (!e.target.closest('.finora-acc-picker')) {
          document.querySelectorAll('.finora-acc-picker.is-open').forEach((el) => {
            el.classList.remove('is-open');
            const m = el.querySelector('div');
            if (m) m.style.display = 'none';
          });
        }
      });
    }

    const accById = new Map(state.accounts.map((a) => [a.id, a]));
    const subIds = new Set(state.accounts.filter((a) => a.isSubaccount).map((a) => a.id));

    root.querySelectorAll('select').forEach((sel) => {
      if (sel.dataset.accPickerEnhanced || sel.hasAttribute('data-no-acc-picker')) return;
      const opts = Array.from(sel.options || []);
      const hasSubOption = opts.some((o) => subIds.has(o.value));
      const hasMainOption = opts.some((o) => {
        const a = accById.get(o.value);
        return a && !a.isSubaccount;
      });
      if (!hasMainOption || !hasSubOption) return;

      sel.dataset.accPickerEnhanced = '1';
      sel.style.display = 'none';

      const optValSet = new Set(opts.map((o) => o.value));
      const extraOpts = opts.filter((o) => !accById.has(o.value));
      const mainAccs = state.accounts.filter((a) => !a.isSubaccount && optValSet.has(a.id));
      const getSubsFor = (mainAcc) => state.accounts.filter((a) => (
        a.isSubaccount
        && optValSet.has(a.id)
        && (a.parentId === mainAcc.id || (!a.parentId && a.bank && a.bank === mainAcc.bank))
      ));

      const wrap = document.createElement('div');
      wrap.className = 'finora-acc-picker';
      wrap.style.cssText = 'position:relative;width:100%;';

      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'arc-select';
      trigger.style.cssText = 'width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;cursor:pointer;background-image:none;padding-right:12px;';

      const menu = document.createElement('div');
      menu.style.cssText = 'display:none;position:absolute;left:0;right:0;top:calc(100% + 5px);z-index:1200;background:var(--bg-surface, var(--surface, #fff));border:1px solid var(--border-default, var(--border-subtle));border-radius:14px;padding:6px;box-shadow:0 12px 32px rgba(0,0,0,0.14);max-height:260px;overflow-y:auto;';

      let levelParent = null;

      const updateTrigger = () => {
        const curVal = sel.value;
        const curAcc = accById.get(curVal);
        let labelText = '';
        if (curAcc) {
          if (curAcc.isSubaccount) {
            const parent = state.accounts.find((a) => !a.isSubaccount && (a.id === curAcc.parentId || a.bank === curAcc.bank));
            labelText = parent ? `${parent.name} · ${curAcc.name} (Subconta)` : `${curAcc.name} (Subconta)`;
          } else {
            labelText = `${curAcc.name} (Conta corrente)`;
          }
        } else {
          const matchedOpt = opts.find((o) => o.value === curVal);
          labelText = matchedOpt ? matchedOpt.textContent : 'Selecionar conta...';
        }
        trigger.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(labelText)}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:13px;height:13px;flex-shrink:0;opacity:0.65"><polyline points="6 9 12 15 18 9"/></svg>`;
      };

      const selectValue = (val) => {
        sel.value = val;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        updateTrigger();
        wrap.classList.remove('is-open');
        menu.style.display = 'none';
        levelParent = null;
      };

      const renderMenu = () => {
        const curVal = sel.value;
        if (!levelParent) {
          menu.innerHTML = `
            ${extraOpts.map((o) => `
              <button type="button" data-pick-val="${esc(o.value)}" style="width:100%;text-align:left;padding:7px 10px;border:none;border-radius:9px;background:${curVal === o.value ? 'var(--surface-subtle)' : 'transparent'};color:var(--text-secondary);font-size:12.5px;cursor:pointer;display:flex;align-items:center;justify-content:space-between">
                <span>${esc(o.textContent)}</span>
                ${curVal === o.value ? '<span style="color:#10b981;font-weight:700">✓</span>' : ''}
              </button>
            `).join('')}
            ${mainAccs.map((acc) => {
              const subs = getSubsFor(acc);
              const isSelectedBranch = curVal === acc.id || subs.some((s) => s.id === curVal);
              return `
                <button type="button" data-pick-main="${esc(acc.id)}" style="width:100%;text-align:left;padding:8px 10px;border:none;border-radius:9px;background:${isSelectedBranch ? 'var(--surface-subtle)' : 'transparent'};color:var(--foreground);font-size:12.5px;font-weight:${isSelectedBranch ? '600' : '500'};cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px">
                  <span style="display:flex;align-items:center;gap:7px;min-width:0">
                    ${Store.renderBankLogo(acc.bankId || acc.bank, 18)}
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(acc.name)}</span>
                  </span>
                  <span style="font-size:11px;color:var(--text-muted);white-space:nowrap">${subs.length > 0 ? `${subs.length} subconta${subs.length > 1 ? 's' : ''} ›` : (curVal === acc.id ? '✓' : '')}</span>
                </button>
              `;
            }).join('')}
          `;
          menu.querySelectorAll('[data-pick-val]').forEach((b) => {
            b.addEventListener('click', () => selectValue(b.dataset.pickVal));
          });
          menu.querySelectorAll('[data-pick-main]').forEach((b) => {
            b.addEventListener('click', () => {
              const acc = accById.get(b.dataset.pickMain);
              if (!acc) return;
              const subs = getSubsFor(acc);
              if (subs.length === 0) {
                selectValue(acc.id);
              } else {
                levelParent = acc;
                renderMenu();
              }
            });
          });
        } else {
          const subs = getSubsFor(levelParent);
          menu.innerHTML = `
            <button type="button" data-pick-back="1" style="width:100%;text-align:left;padding:6px 10px;border:none;border-radius:8px;background:transparent;color:var(--text-muted);font-size:11.5px;font-weight:600;cursor:pointer;margin-bottom:4px">
              ‹ Voltar para contas
            </button>
            <button type="button" data-pick-val="${esc(levelParent.id)}" style="width:100%;text-align:left;padding:8px 10px;border:none;border-radius:9px;background:${curVal === levelParent.id ? 'var(--surface-subtle)' : 'transparent'};color:var(--foreground);font-size:12.5px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:space-between">
              <span>${esc(levelParent.name)} · Conta corrente</span>
              ${curVal === levelParent.id ? '<span style="color:#10b981;font-weight:700">✓</span>' : ''}
            </button>
            <div style="height:1px;background:var(--border-subtle);margin:5px 4px"></div>
            <div style="padding:2px 10px 4px;font-size:10px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em">Subcontas</div>
            ${subs.map((sub) => `
              <button type="button" data-pick-val="${esc(sub.id)}" style="width:100%;text-align:left;padding:7px 10px;border:none;border-radius:9px;background:${curVal === sub.id ? 'var(--surface-subtle)' : 'transparent'};color:var(--foreground);font-size:12.5px;cursor:pointer;display:flex;align-items:center;justify-content:space-between">
                <span>${esc(sub.name)}</span>
                ${curVal === sub.id ? '<span style="color:#10b981;font-weight:700">✓</span>' : ''}
              </button>
            `).join('')}
          `;
          menu.querySelector('[data-pick-back]')?.addEventListener('click', () => {
            levelParent = null;
            renderMenu();
          });
          menu.querySelectorAll('[data-pick-val]').forEach((b) => {
            b.addEventListener('click', () => selectValue(b.dataset.pickVal));
          });
        }
      };

      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !wrap.classList.contains('is-open');
        document.querySelectorAll('.finora-acc-picker.is-open').forEach((el) => {
          el.classList.remove('is-open');
          const m = el.querySelector('div');
          if (m) m.style.display = 'none';
        });
        if (willOpen) {
          levelParent = null;
          renderMenu();
          wrap.classList.add('is-open');
          menu.style.display = 'block';
        }
      });

      menu.addEventListener('click', (e) => e.stopPropagation());

      updateTrigger();
      wrap.appendChild(trigger);
      wrap.appendChild(menu);
      sel.parentNode.insertBefore(wrap, sel.nextSibling);
    });
  }

  let catChartPeriod = 'current'; // 'current' | 'all' | 'YYYY-MM'
  let catChartScope = 'all'; // 'all' | 'realized' | 'predicted'

  function renderCategoryAnalysisCard() {
    const now = new Date();
    const curY = now.getFullYear();
    const curM = now.getMonth();
    const curKey = `${curY}-${String(curM + 1).padStart(2, '0')}`;

    // Build month options (last 12 months)
    const monthOpts = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(curY, curM - i, 1);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = i === 0 ? `Mês atual (${MONTH_NAMES[d.getMonth()].slice(0, 3)})` : `${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
      monthOpts.push({ value: i === 0 ? 'current' : k, key: k, label });
    }

    const activeMonthKey = catChartPeriod === 'current' ? curKey : catChartPeriod;
    const catMap = new Map();
    const addCat = (name, val) => {
      const v = Number(val) || 0;
      if (v <= 0) return;
      const clean = String(name || 'A identificar').trim() || 'A identificar';
      catMap.set(clean, Store.round2((catMap.get(clean) || 0) + v));
    };

    if (catChartScope === 'all' || catChartScope === 'realized') {
      (state.transactions || []).forEach((t) => {
        if (t.type !== 'expense') return;
        if (catChartPeriod !== 'all') {
          const k = String(t.date || '').slice(0, 7);
          if (k !== activeMonthKey) return;
        }
        addCat(t.category || 'A identificar', t.amount);
      });
    }

    if (catChartScope === 'all' || catChartScope === 'predicted') {
      const m = getMetrics();
      const predList = catChartPeriod === 'current' || catChartPeriod === 'all'
        ? (m.predictedItems || [])
        : [];
      predList.forEach((p) => {
        if (p.type !== 'expense') return;
        addCat(p.category || (p.kind === 'card' ? 'Cartão de Crédito' : 'A identificar'), p.amount);
      });
    }

    const sorted = Array.from(catMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    const total = sorted.reduce((s, x) => s + x.value, 0);

    const palette = ['#0F1012', '#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ef4444', '#64748b'];
    const topSlices = sorted.slice(0, 6);
    if (sorted.length > 6) {
      const rest = sorted.slice(6).reduce((s, x) => s + x.value, 0);
      topSlices.push({ name: 'Outras', value: Store.round2(rest) });
    }

    const R = 52;
    const C = 2 * Math.PI * R;
    let offset = 0;
    const arcsHtml = total > 0
      ? topSlices.map((s, idx) => {
          const pct = s.value / total;
          const dash = Math.max(0, pct * C - 2);
          const color = palette[idx % palette.length];
          const el = `<circle cx="66" cy="66" r="${R}" fill="none" stroke="${color}" stroke-width="14" stroke-dasharray="${dash.toFixed(2)} ${(C - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" stroke-linecap="butt" transform="rotate(-90 66 66)"><title>${esc(s.name)}: ${fmt(s.value)} (${(pct * 100).toFixed(1)}%)</title></circle>`;
          offset += pct * C;
          return el;
        }).join('')
      : `<circle cx="66" cy="66" r="${R}" fill="none" stroke="var(--border-subtle)" stroke-width="14" />`;

    return `
      <section class="arc-card" id="finora-cat-chart-card" style="display:flex;flex-direction:column;gap:14px">
        <div class="card-head" style="align-items:flex-start;gap:10px;flex-wrap:wrap">
          <div>
            <h3 class="card-title">Análise por categoria</h3>
            <p class="card-sub">Saídas distribuídas por categoria</p>
          </div>
          <select class="arc-select" id="cat-chart-period" aria-label="Período do gráfico" style="height:30px;font-size:12px;width:auto;min-width:130px;padding:0 24px 0 10px">
            <option value="all" ${catChartPeriod === 'all' ? 'selected' : ''}>Todos os meses</option>
            ${monthOpts.map((o) => `<option value="${esc(o.value)}" ${catChartPeriod === o.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
          </select>
        </div>

        <div class="arc-tabs" id="cat-chart-scope-tabs" style="width:100%;display:grid;grid-template-columns:repeat(3,1fr)">
          <button type="button" class="arc-tab ${catChartScope === 'all' ? 'is-active' : ''}" data-cscope="all">Tudo</button>
          <button type="button" class="arc-tab ${catChartScope === 'realized' ? 'is-active' : ''}" data-cscope="realized">Realizado</button>
          <button type="button" class="arc-tab ${catChartScope === 'predicted' ? 'is-active' : ''}" data-cscope="predicted">Previsto</button>
        </div>

        ${total > 0 ? `
          <div style="display:flex;align-items:center;justify-content:center;padding:4px 0">
            <div style="position:relative;width:132px;height:132px">
              <svg viewBox="0 0 132 132" width="132" height="132" aria-label="Gráfico de categorias">
                ${arcsHtml}
              </svg>
              <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;pointer-events:none;padding:12px">
                <span style="font-size:10px;text-transform:uppercase;letter-spacing:0.05em;color:var(--text-muted);font-weight:600">Total</span>
                <strong class="tabular" style="font-size:13px;color:var(--text-primary);margin-top:2px">${fmt(total)}</strong>
                <span style="font-size:10.5px;color:var(--text-muted)">${sorted.length} cat.</span>
              </div>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px">
            ${topSlices.map((s, idx) => {
              const pct = total > 0 ? (s.value / total) * 100 : 0;
              const color = palette[idx % palette.length];
              return `
                <div style="display:flex;flex-direction:column;gap:4px">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12.5px">
                    <span style="display:inline-flex;align-items:center;gap:7px;min-width:0;color:var(--text-primary);font-weight:500">
                      <span style="width:8px;height:8px;border-radius:999px;background:${color};flex-shrink:0"></span>
                      <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.name)}</span>
                    </span>
                    <span class="tabular" style="font-weight:600;color:var(--text-primary);white-space:nowrap">${fmt(s.value)} <span style="font-weight:400;color:var(--text-muted);font-size:11px">(${pct.toFixed(0)}%)</span></span>
                  </div>
                  <div style="height:5px;border-radius:999px;background:var(--border-subtle);overflow:hidden">
                    <div style="height:100%;width:${Math.max(2, pct).toFixed(1)}%;background:${color};border-radius:999px"></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="empty-state" style="padding:26px 14px">
            <h3>Sem saídas neste filtro</h3>
            <p>Alterne o período ou filtro acima para visualizar a distribuição por categoria.</p>
          </div>
        `}
      </section>
    `;
  }

  // =========================================================================
  // UISTACKS LEADERBOARD ENGINE (FLIP Glide + Static Ranks + Rolling Numbers)
  // =========================================================================
  function buildLeaderboardData(mode) {
    const m = getMetrics();
    const now = new Date();
    const curY = now.getFullYear();
    const curM = now.getMonth();
    const map = new Map();

    const addItem = (id, name, meta, tag, amount, kind, confirmId = null) => {
      if (amount <= 0) return;
      if (map.has(id)) {
        map.get(id).score = Store.round2(map.get(id).score + amount);
      } else {
        map.set(id, { id, name, meta, tag, score: Store.round2(amount), kind, confirmId });
      }
    };

    if (mode === 'all' || mode === 'realized') {
      const curKey = `${curY}-${String(curM + 1).padStart(2, '0')}`;
      (state.transactions || []).forEach((t) => {
        if (t.type === 'transfer') return;
        if (String(t.date || '').slice(0, 7) !== curKey) return;
        const cat = t.category || 'A identificar';
        const key = `cat_${cat}_${t.type}`;
        addItem(
          key,
          cat,
          t.type === 'income' ? 'Realizado no mês' : 'Realizado no mês',
          t.type === 'income' ? 'Entrada' : 'Saída',
          Number(t.amount) || 0,
          t.type
        );
      });
    }

    if (mode === 'all' || mode === 'predicted') {
      (m.predictedItems || []).forEach((p) => {
        const key = `pred_${p.kind}_${p.id}`;
        addItem(
          key,
          p.description,
          `Previsto · Dia ${p.day}`,
          p.type === 'income' ? 'Previsto' : 'Previsto',
          Number(p.amount) || 0,
          p.type,
          p.id
        );
      });
    }

    return Array.from(map.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);
  }

  function animateRollingScore(el, fromVal, toVal) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || fromVal === toVal) {
      el.textContent = fmt(toVal);
      return;
    }
    const start = performance.now();
    const dur = 600;
    function tick(now) {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = fromVal + (toVal - fromVal) * eased;
      el.textContent = fmt(val);
      if (t < 1) requestAnimationFrame(tick);
      else el.textContent = fmt(toVal);
    }
    requestAnimationFrame(tick);
  }

  function updateLeaderboard(animate = true) {
    const card = document.getElementById('finora-leaderboard');
    if (!card) return;

    const listEl = card.querySelector('.lb-list');
    const pillsWrap = card.querySelector('.lb-pills');
    const indicator = card.querySelector('.lb-pill-indicator');
    const activePill = pillsWrap.querySelector(`.lb-pill[data-lb="${lbMode}"]`);

    pillsWrap.querySelectorAll('.lb-pill').forEach((p) => {
      const isAct = p.dataset.lb === lbMode;
      p.classList.toggle('is-active', isAct);
      p.setAttribute('aria-checked', String(isAct));
    });

    if (activePill && indicator) {
      indicator.style.width = `${activePill.offsetWidth}px`;
      indicator.style.transform = `translateX(${activePill.offsetLeft}px)`;
    }

    // Record First positions for FLIP
    const firstRects = new Map();
    if (animate) {
      listEl.querySelectorAll('.lb-row[data-row-id]').forEach((row) => {
        firstRects.set(row.dataset.rowId, row.getBoundingClientRect().top);
      });
    }

    const rows = buildLeaderboardData(lbMode);
    if (rows.length === 0) {
      listEl.innerHTML = `
        <li style="padding:26px 12px;text-align:center;font-size:13px;color:var(--text-muted)">
          Nenhum valor neste filtro ainda. Cadastre uma fonte de renda, conta ou lançamento para ver o ranking animado.
        </li>
      `;
      return;
    }

    const staticRanksHtml = `
      <li aria-hidden="true" class="lb-ranks-static">
        ${rows
          .map(
            (_, idx) => `
          <div class="lb-rank-slot">
            <span class="lb-medal ${idx < 3 ? `lb-medal-${idx + 1}` : ''}">${idx + 1}</span>
          </div>
        `
          )
          .join('')}
      </li>
    `;

    const rowsHtml = rows
      .map((r, idx) => {
        const initial = (r.name || 'F').trim().charAt(0).toUpperCase();
        const deltaCls = r.kind === 'income' || r.kind === 'sub' ? 'is-up' : r.kind === 'expense' ? 'is-down' : '';
        const deltaGlyph = r.kind === 'income' || r.kind === 'sub' ? '↑' : r.kind === 'expense' ? '↓' : '-';
        return `
          <li class="lb-row ${idx === 0 ? 'is-highlight' : ''}" data-row-id="${esc(r.id)}">
            <span class="lb-rank-spacer"></span>
            <span class="lb-avatar">${esc(initial)}</span>
            <div class="lb-ident">
              <div class="lb-name-line">
                <span class="lb-name">${esc(r.name)}</span>
                <span class="lb-tag">${esc(r.tag)}</span>
              </div>
              <span class="lb-meta">${esc(r.meta)}</span>
            </div>
            <span class="lb-score" data-score="${r.score}">${fmt(r.score)}</span>
            <span class="lb-delta ${deltaCls}">${deltaGlyph}</span>
          </li>
        `;
      })
      .join('');

    listEl.innerHTML = staticRanksHtml + rowsHtml;

    // FLIP Invert + Play & Rolling Score
    listEl.querySelectorAll('.lb-row[data-row-id]').forEach((row) => {
      const id = row.dataset.rowId;
      const scoreEl = row.querySelector('.lb-score');
      const newScore = Number(scoreEl.dataset.score) || 0;
      const oldScore = prevLbScores[id] ?? 0;

      if (animate) {
        animateRollingScore(scoreEl, oldScore, newScore);
      }
      prevLbScores[id] = newScore;

      if (animate && firstRects.has(id)) {
        const oldTop = firstRects.get(id);
        const newTop = row.getBoundingClientRect().top;
        const dy = oldTop - newTop;
        if (Math.abs(dy) > 1) {
          row.style.transition = 'none';
          row.style.transform = `translateY(${dy}px)`;
          row.getBoundingClientRect();
          row.style.transition = 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)';
          row.style.transform = 'translateY(0)';
        }
      }
    });
  }

  function getLicenseMeta(plan) {
    const p = String(plan || 'Essencial');
    if (/vital|lifetime|founder/i.test(p)) {
      return {
        label: 'Vitalício',
        desc: 'Licença vitalícia sem data de expiração',
        cls: 'is-lifetime',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 18h20"/><path d="m4 14 2-8 6 4 6-4 2 8Z"/></svg>',
      };
    }
    if (/pro|nora/i.test(p)) {
      return {
        label: 'Pro + Nora',
        desc: 'Acesso completo ao Finora e assistente Nora',
        cls: 'is-pro',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2Z"/></svg>',
      };
    }
    if (/trial/i.test(p)) {
      return {
        label: 'Trial',
        desc: 'Período de avaliação da conta',
        cls: 'is-trial',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>',
      };
    }
    return {
      label: 'Essencial',
      desc: 'Licença padrão ativa na sua conta',
      cls: 'is-essential',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg>',
    };
  }

  function renderLicenseTag(plan) {
    const meta = getLicenseMeta(plan);
    return `<span class="license-tag ${meta.cls}">${meta.icon}<span>${esc(meta.label)}</span></span>`;
  }

  function firstNameOf(name) {
    const clean = String(name || 'Usuário').trim();
    return clean.split(/\s+/)[0] || 'Usuário';
  }

  function timeToMinutes(hhmm) {
    const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return 24 * 60 + 1;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  const ALL_USER_TAG_KEYS = ['founder', 'license', 'pioneer', 'admin', 'socio', 'suporte', 'test'];

  function getUserTagPrefs() {
    const raw = (state && state.user && state.user.tagPrefs) || {};
    const buildPlace = (src) => {
      const obj = src || {};
      const out = {};
      ALL_USER_TAG_KEYS.forEach((k) => {
        out[k] = obj[k] !== false;
      });
      return out;
    };
    return {
      overview: buildPlace(raw.overview),
      menu: buildPlace(raw.menu),
      profile: buildPlace(raw.profile)
    };
  }

  function getAvailableUserTags() {
    const u = (state && state.user) || {};
    const email = String(u.email || '').trim().toLowerCase();
    const isOwner = email === 'regiss.contato@gmail.com';
    const planLow = String(u.plan || '').trim().toLowerCase();
    const adminTags = Array.isArray(u.adminTags) ? u.adminTags.map((t) => String(t || '').toLowerCase()) : [];
    const fn = Number(u.founderNumber);
    const isTestAcc = String(u.testAccountStatus || '').toLowerCase() === 'accepted';
    const hasPioneer = !isTestAcc && fn >= 1 && fn <= 100;
    const pioneerLabel = u.pronoun === 'ela/dela' ? 'Pioneira' : 'Pioneiro';
    const socioLabel = u.pronoun === 'ela/dela' ? 'Sócia' : 'Sócio';
    const licMeta = getLicenseMeta(u.plan);
    const pioneerGoldCls = fn <= 5 ? ' is-gold' : '';

    const pillStyle = (bg, border, color) =>
      `display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 10px;border-radius:999px;font-size:11.5px;font-weight:600;line-height:1;white-space:nowrap;background:${bg};border:1px solid ${border};color:${color}`;

    const list = [];
    if (isOwner || planLow.includes('founder') || adminTags.includes('founder')) {
      const founderSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="width:12px;height:12px"><path d="M6 3h12l4 6-10 13L2 9z"/><path d="M2 9h20"/></svg>';
      const founderHtml = `<span style="${pillStyle('linear-gradient(135deg,#fffbeb 0%,#fef3c7 100%)', '#e5c158', '#92400e')}">${founderSvg} Founder</span>`;
      list.push({
        key: 'founder',
        title: 'Founder',
        desc: 'Selo de fundador do Finora.',
        badgeHtml: founderHtml,
        menuHtml: founderHtml
      });
    }
    list.push({
      key: 'license',
      title: `Licença ${licMeta.label}`,
      desc: licMeta.desc,
      badgeHtml: renderLicenseTag(u.plan),
      menuHtml: renderLicenseTag(u.plan)
    });
    if (hasPioneer) {
      list.push({
        key: 'pioneer',
        title: `${pioneerLabel} Finora #${fn}º`,
        desc: 'Selo dos 100 primeiros usuários.',
        badgeHtml: `<span class="finora-pioneer-badge is-profile${pioneerGoldCls}">${pioneerLabel} #${fn}º</span>`,
        menuHtml: `<span class="finora-pioneer-badge${pioneerGoldCls}" title="${pioneerLabel} Finora #${fn}º de 100">#${fn}º</span>`
      });
    }
    if (adminTags.includes('admin')) {
      const adminHtml = `<span style="${pillStyle('#0f1012', '#0f1012', '#ffffff')}">Admin</span>`;
      list.push({
        key: 'admin',
        title: 'Admin',
        desc: 'Administrador do portal Finora.',
        badgeHtml: adminHtml,
        menuHtml: adminHtml
      });
    }
    if (adminTags.includes('socio')) {
      const socioHtml = `<span style="${pillStyle('#fef3e2', '#f3cfa0', '#b45309')}">★ ${socioLabel}</span>`;
      list.push({
        key: 'socio',
        title: socioLabel,
        desc: `Selo de ${socioLabel} do Finora.`,
        badgeHtml: socioHtml,
        menuHtml: socioHtml
      });
    }
    if (adminTags.includes('suporte')) {
      const supSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:12px;height:12px"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>';
      const supHtml = `<span style="${pillStyle('#eaf4fc', '#b9dbf5', '#1d6fa5')}">${supSvg} Suporte</span>`;
      list.push({
        key: 'suporte',
        title: 'Suporte',
        desc: 'Equipe de atendimento e suporte.',
        badgeHtml: supHtml,
        menuHtml: supHtml
      });
    }
    if (isTestAcc) {
      const testHtml = `<span style="${pillStyle('#f3ebff', '#d7c0fb', '#7c3aed')}">◈ Conta Teste</span>`;
      list.push({
        key: 'test',
        title: 'Conta Teste',
        desc: 'Conta autorizada para testes no Finora.',
        badgeHtml: testHtml,
        menuHtml: testHtml
      });
    }
    return list;
  }

  function renderUserTagsForPlace(place) {
    const prefs = getUserTagPrefs();
    const placePrefs = prefs[place] || {};
    return getAvailableUserTags()
      .filter((t) => placePrefs[t.key] !== false)
      .map((t) => (place === 'menu' ? t.menuHtml : t.badgeHtml))
      .join('');
  }

  function renderAdminRoleBadges(adminTags, pronoun) {
    const tags = Array.isArray(adminTags) ? adminTags : [];
    const socioLabel = pronoun === 'ela/dela' ? 'Sócia' : 'Sócio';
    const out = [];
    if (tags.includes('socio')) {
      out.push(`<span class="arc-badge" style="height:20px;font-size:10.5px;background:rgba(217,119,6,0.14);color:#b45309;border:1px solid rgba(217,119,6,0.3)" title="Acesso ao Painel Executivo Finora">★ ${socioLabel}</span>`);
    }
    if (tags.includes('suporte')) {
      out.push(`<span class="arc-badge arc-badge-info" style="height:20px;font-size:10.5px" title="Equipe de Suporte Finora">🛡 Suporte</span>`);
    }
    return out.join('');
  }

  // =========================================================================
  // RENDER VIEWS
  // =========================================================================
  function render() {
    if (!state) return;
    if (Store.syncCustomBankLogos) Store.syncCustomBankLogos(state.accounts);
    syncOwnerAdminButton(state.user.email);
    const displayName = state.user.preferredName || 'Usuário';
    const firstName = firstNameOf(displayName);
    userNameEl.textContent = firstName;
    const menuNameEl = document.getElementById('user-menu-name');
    if (menuNameEl) menuNameEl.textContent = firstName;
    const menuLicEl = document.getElementById('user-menu-license');
    const fn = Number(state.user.founderNumber);
    const isTestAcc = String(state.user.testAccountStatus || '').toLowerCase() === 'accepted';
    const pioneerLabel = state.user.pronoun === 'ela/dela' ? 'Pioneira' : 'Pioneiro';
    const tagPrefs = getUserTagPrefs();
    const pioneerPill = (!isTestAcc && fn >= 1 && fn <= 100 && tagPrefs.menu.pioneer)
      ? `<span class="finora-pioneer-badge${fn <= 5 ? ' is-gold' : ''}" title="${pioneerLabel} Finora #${fn}º de 100">#${fn}º</span>`
      : '';
    const licensePill = tagPrefs.menu.license ? renderLicenseTag(state.user.plan) : '';
    const adminRolePills = tagPrefs.menu.adminRoles ? renderAdminRoleBadges(state.user.adminTags, state.user.pronoun) : '';
    if (menuLicEl) {
      menuLicEl.innerHTML = `${pioneerPill}${licensePill}${adminRolePills}`;
      menuLicEl.style.display = (pioneerPill || licensePill || adminRolePills) ? '' : 'none';
    }

    const predCountEl = document.getElementById('nav-pred-count');
    if (predCountEl) {
      const pendingCount = Store.getPredictedItems(state).length;
      predCountEl.textContent = String(pendingCount);
      predCountEl.style.display = pendingCount > 0 ? 'inline-flex' : 'none';
    }

    syncSidebarGreetingPill();

    if (currentView === 'overview') renderOverview();
    else if (currentView === 'transactions') renderTransactions();
    else if (currentView === 'timeline') renderTimeline();
    else if (currentView === 'reconciliation') renderReconciliation();
    else if (currentView === 'income') renderIncome();
    else if (currentView === 'schedule') renderSchedule();
    else if (currentView === 'accounts') renderAccounts();
    else if (currentView === 'accountStatement') renderAccountStatement();
    else if (currentView === 'cards') renderCards();
    else if (currentView === 'debts') renderDebts();
    else if (currentView === 'profile') renderProfile();
    else if (currentView === 'categories') renderCategories();
    else if (currentView === 'settings') renderSettings();
    else if (currentView === 'support') renderSupport();
    else if (currentView === 'roadmap') renderRoadmap();

    UI.initDropdowns(contentEl);
    UI.initMoneyInputs(contentEl);
    enhanceAccountSelects(contentEl);
    syncTestAccountConsentBanner();
  }

  let statementAccId = null;
  let statementReturnView = 'accounts';
  let statementYear = nowDate.getFullYear();
  let statementMonth = nowDate.getMonth();

  function openAccountStatement(accId) {
    if (!accId) return;
    if (currentView !== 'accountStatement') statementReturnView = currentView || 'accounts';
    statementAccId = accId;
    statementYear = nowDate.getFullYear();
    statementMonth = nowDate.getMonth();
    navigate('accountStatement');
  }

  function renderAccountStatement() {
    const acc = (state.accounts || []).find((a) => a.id === statementAccId);
    if (!acc) {
      navigate(statementReturnView || 'accounts');
      return;
    }
    const ym = `${statementYear}-${String(statementMonth + 1).padStart(2, '0')}`;
    const parentAcc = acc.isSubaccount ? (state.accounts || []).find((a) => a.id === acc.parentId) : null;

    // Collect ALL transactions for this account, sorted newest-first, to compute exact running balance backwards from current real balance
    const allAccTxs = (state.transactions || [])
      .map((t, idx) => ({ t, idx }))
      .filter(({ t }) => t && t.date && (t.accountId === acc.id || t.toAccountId === acc.id))
      .sort((a, b) => {
        const cmp = String(b.t.date).localeCompare(String(a.t.date));
        return cmp !== 0 ? cmp : b.idx - a.idx;
      });

    let runningBal = Number(acc.balance) || 0;
    const monthEntries = [];
    let totalIn = 0;
    let totalOut = 0;

    allAccTxs.forEach(({ t }) => {
      const amt = Number(t.amount) || 0;
      const isIncomingTransfer = t.type === 'transfer' && t.toAccountId === acc.id && t.accountId !== acc.id;
      const isOutgoingTransfer = t.type === 'transfer' && t.accountId === acc.id;
      const isIn = t.type === 'income' || isIncomingTransfer;
      const delta = t.excludedFromBalance ? 0 : (isIn ? amt : -amt);
      const balanceAfter = Store.round2(runningBal);

      if (String(t.date).startsWith(ym)) {
        if (isIn) totalIn = Store.round2(totalIn + amt);
        else totalOut = Store.round2(totalOut + amt);
        monthEntries.push({
          t,
          amt,
          isIn,
          isIncomingTransfer,
          isOutgoingTransfer,
          balanceAfter,
        });
      }
      runningBal = Store.round2(runningBal - delta);
    });

    // Group month entries by day (YYYY-MM-DD), newest day first
    const byDay = new Map();
    monthEntries.forEach((entry) => {
      const dayKey = String(entry.t.date).slice(0, 10);
      if (!byDay.has(dayKey)) byDay.set(dayKey, []);
      byDay.get(dayKey).push(entry);
    });

    const monthEndBal = monthEntries.length > 0 ? monthEntries[0].balanceAfter : Store.round2(runningBal);

    contentEl.innerHTML = `
      <div class="view-head" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:16px">
        <div style="display:flex;align-items:center;gap:10px">
          <button type="button" class="js-upload-bank-logo" data-acc-id="${esc(acc.id)}" title="Clique para alterar a logo deste banco" style="border:none;background:transparent;padding:0;cursor:pointer;display:inline-flex;border-radius:10px;position:relative">
            ${Store.renderBankLogo(acc.bankId || acc.bank || (parentAcc && (parentAcc.bankId || parentAcc.bank)), 34, acc.customLogo)}
          </button>
          <div>
            <h1 class="view-title" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0">
              <span>${esc(acc.name)}</span>
              <span class="arc-badge" style="height:21px;font-size:11px">${acc.isSubaccount ? 'Subconta' : 'Conta corrente'}</span>
            </h1>
            <p class="view-sub" style="margin:2px 0 0">Extrato mensal detalhado · Saldo atual: <strong class="tabular" style="color:var(--foreground)">${fmt(acc.balance)}</strong></p>
          </div>
        </div>
        <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-left:auto">
          <div style="width:210px;flex:0 0 auto">
            <select class="arc-select" id="stmt-account-select" aria-label="Selecionar conta para extrato" style="height:36px;border-radius:999px;font-size:13px;font-weight:500;padding:0 32px 0 14px">
              ${(state.accounts || []).filter((a) => !a.isSubaccount).map((mainA) => {
                const subs = (state.accounts || []).filter((s) => s.isSubaccount && s.parentId === mainA.id);
                return `
                  <option value="${esc(mainA.id)}" ${mainA.id === acc.id ? 'selected' : ''}>${esc(mainA.name)}</option>
                  ${subs.map((sub) => `<option value="${esc(sub.id)}" ${sub.id === acc.id ? 'selected' : ''}>↳ ${esc(sub.name)} (${esc(mainA.name)})</option>`).join('')}
                `;
              }).join('')}
            </select>
          </div>
          <div style="display:inline-flex;align-items:center;height:36px;border-radius:999px;border:1px solid var(--border-default, var(--border-subtle));background:var(--surface-subtle);padding:0 4px;gap:4px;flex:0 0 auto">
            <button type="button" id="btn-stmt-prev" aria-label="Mês anterior" style="width:28px;height:28px;border-radius:999px;border:none;background:transparent;color:var(--text-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <span style="min-width:128px;text-align:center;font-size:13px;font-weight:700;color:var(--foreground)">${esc(MONTH_NAMES[statementMonth])} ${statementYear}</span>
            <button type="button" id="btn-stmt-next" aria-label="Próximo mês" style="width:28px;height:28px;border-radius:999px;border:none;background:transparent;color:var(--text-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>
          <button type="button" id="btn-stmt-back" class="arc-btn arc-btn-secondary arc-btn-sm" style="border-radius:999px;height:36px;flex:0 0 auto">‹ Voltar</button>
        </div>
      </div>

      <section class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));margin-bottom:18px">
        <div class="kpi-card">
          <div class="kpi-label"><span>Entradas no mês</span><span class="arc-badge arc-badge-success">+</span></div>
          <div class="kpi-value tabular amount-pos">+ ${fmt(totalIn)}</div>
          <div class="kpi-sub">${monthEntries.filter((e) => e.isIn).length} crédito(s)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Saídas no mês</span><span class="arc-badge arc-badge-danger">-</span></div>
          <div class="kpi-value tabular amount-neg">- ${fmt(totalOut)}</div>
          <div class="kpi-sub">${monthEntries.filter((e) => !e.isIn).length} débito(s)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Saldo ao fim do mês</span><span class="arc-badge">${esc(MONTH_NAMES[statementMonth])}</span></div>
          <div class="kpi-value tabular">${fmt(monthEndBal)}</div>
          <div class="kpi-sub">${monthEntries.length} lançamento(s) no extrato</div>
        </div>
      </section>

      ${byDay.size === 0 ? `
        <div class="arc-card" style="padding:40px 20px;text-align:center;color:var(--text-muted);font-size:13.5px">
          Nenhuma movimentação registrada nesta conta em <strong>${esc(MONTH_NAMES[statementMonth])} ${statementYear}</strong>.
        </div>
      ` : Array.from(byDay.entries()).map(([dayKey, items]) => {
        const dayCloseBal = items[0].balanceAfter;
        return `
          <section class="arc-card" style="padding:14px 18px;margin-bottom:12px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding-bottom:10px;margin-bottom:8px;border-bottom:1px solid var(--border-subtle);flex-wrap:wrap">
              <strong style="font-size:13.5px;color:var(--foreground)">${esc(fmtIsoDateBr(dayKey) || dayKey)}</strong>
              <span style="font-size:12px;color:var(--text-secondary)">Saldo do dia: <strong class="tabular" style="color:var(--foreground)">${fmt(dayCloseBal)}</strong></span>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${items.map(({ t, amt, isIn, isIncomingTransfer, isOutgoingTransfer, balanceAfter }) => {
                const badgeTxt = isIncomingTransfer ? 'Transf. recebida' : isOutgoingTransfer ? 'Transf. enviada' : (t.category || (isIn ? 'Entrada' : 'Saída'));
                return `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 10px;border-radius:10px;background:var(--surface-subtle);flex-wrap:wrap">
                    <div style="min-width:0;flex:1">
                      <div style="font-size:13.5px;font-weight:600;color:var(--foreground)">${esc(t.description || badgeTxt)}</div>
                      <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px">${esc(badgeTxt)}</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:10px;white-space:nowrap">
                      <div style="text-align:right">
                        <div class="tabular ${isIn ? 'amount-pos' : 'amount-neg'}" style="font-size:13.5px;font-weight:700">${isIn ? '+' : '-'} ${fmt(amt)}</div>
                        <div class="tabular" style="font-size:11px;color:var(--text-muted);margin-top:2px">Saldo: <strong style="color:var(--text-secondary)">${fmt(balanceAfter)}</strong></div>
                      </div>
                      ${t.id ? `<button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" style="height:28px;font-size:11.5px" onclick="window.FinoraApp.openModal('editTx', '${esc(t.id)}')">Editar</button>` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </section>
        `;
      }).join('')}
    `;

    document.getElementById('stmt-account-select')?.addEventListener('change', (ev) => {
      const nextId = ev.target.value;
      if (nextId) {
        statementAccId = nextId;
        renderAccountStatement();
      }
    });
    document.getElementById('btn-stmt-back')?.addEventListener('click', () => {
      navigate(statementReturnView || 'accounts');
    });
    document.getElementById('btn-stmt-prev')?.addEventListener('click', () => {
      const d = new Date(statementYear, statementMonth - 1, 1);
      statementYear = d.getFullYear();
      statementMonth = d.getMonth();
      renderAccountStatement();
    });
    document.getElementById('btn-stmt-next')?.addEventListener('click', () => {
      const d = new Date(statementYear, statementMonth + 1, 1);
      statementYear = d.getFullYear();
      statementMonth = d.getMonth();
      renderAccountStatement();
    });
  }

  let timelineFilter = 'all';
  function renderTimeline() {
    const events = [];
    // 1. Confirmed transactions
    (state.transactions || []).forEach((t) => {
      if (!t || !t.date) return;
      const isTransfer = t.type === 'transfer';
      const isIncome = t.type === 'income';
      events.push({
        date: String(t.date).slice(0, 10),
        kind: isTransfer ? 'transfer' : isIncome ? 'income' : 'expense',
        title: t.description || (isTransfer ? 'Transferência' : isIncome ? 'Receita' : 'Despesa'),
        subtitle: t.category || (isTransfer ? 'Entre contas' : 'Lançamento'),
        amount: Number(t.amount) || 0,
        sign: isIncome ? '+' : isTransfer ? '' : '-',
        badge: isTransfer ? 'Transferência' : isIncome ? 'Entrada' : 'Saída',
        color: isTransfer ? '#3b82f6' : isIncome ? '#10b981' : '#ef4444',
        useLogo: true,
      });
    });
    // 2. Holerites (salários, 13º, PLR, férias)
    (state.holerites || []).forEach((h) => {
      if (!h || !h.month) return;
      const dt = `${String(h.month).slice(0, 7)}-28`;
      events.push({
        date: dt,
        kind: 'salary',
        title: `${h.label || h.kindLabel || 'Holerite'} · ${h.company || 'Empresa CLT'}`,
        subtitle: `Líquido em folha (${String(h.month).slice(0, 7)})`,
        amount: Number(h.net) || 0,
        sign: '+',
        badge: 'Salário / Holerite',
        color: '#10b981',
        useLogo: false,
      });
    });
    // 3. Debt payments & CLT reconciliations
    (state.debts || []).forEach((d) => {
      (d.payments || []).forEach((p) => {
        if (!p || !p.date) return;
        events.push({
          date: String(p.date).slice(0, 10),
          kind: 'debt',
          title: `Pagamento · ${d.name || 'Dívida'}`,
          subtitle: d.creditor || 'Dívida',
          amount: Number(p.amount) || 0,
          sign: '-',
          badge: d.status === 'Quitada' ? 'Quitação' : 'Dívida',
          color: '#f59e0b',
          useLogo: false,
        });
      });
      if (d.isCltLoan && d.reconciledInstallments) {
        Object.keys(d.reconciledInstallments).forEach((instNum) => {
          const rec = d.reconciledInstallments[instNum];
          if (!rec || !rec.month) return;
          events.push({
            date: `${String(rec.month).slice(0, 7)}-28`,
            kind: 'debt',
            title: `${d.name || 'Consignado'} · Parcela #${instNum}/${d.totalInstallments || '?'}`,
            subtitle: `${d.creditor || 'Consignado CLT'} · Conciliada na folha`,
            amount: Number(rec.amount) || Number(d.monthlyInstallment) || 0,
            sign: '-',
            badge: 'Consignado',
            color: '#f59e0b',
            useLogo: false,
          });
        });
      }
    });

    const filtered = events
      .filter((ev) => {
        if (timelineFilter === 'all') return true;
        if (timelineFilter === 'salary') return ev.kind === 'salary' || ev.kind === 'income';
        if (timelineFilter === 'expense') return ev.kind === 'expense';
        if (timelineFilter === 'debt') return ev.kind === 'debt';
        if (timelineFilter === 'transfer') return ev.kind === 'transfer';
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    // Group by YYYY-MM
    const groups = new Map();
    filtered.forEach((ev) => {
      const ym = ev.date.slice(0, 7);
      if (!groups.has(ym)) groups.set(ym, []);
      groups.get(ym).push(ev);
    });

    const totalIn = Store.round2(filtered.filter((e) => e.sign === '+').reduce((s, e) => s + e.amount, 0));
    const totalOut = Store.round2(filtered.filter((e) => e.sign === '-').reduce((s, e) => s + e.amount, 0));

    contentEl.innerHTML = `
      <div class="view-head" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div>
          <h1 class="view-title">Linha do Tempo Financeira</h1>
          <p class="view-sub">Visão cronológica de salários, compras, dívidas, quitações e transferências</p>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;width:100%">
          <div class="arc-tabs" id="tl-filter-tabs" style="width:fit-content">
            <button type="button" class="arc-tab ${timelineFilter === 'all' ? 'is-active' : ''}" data-tl-filter="all">Tudo (${events.length})</button>
            <button type="button" class="arc-tab ${timelineFilter === 'salary' ? 'is-active' : ''}" data-tl-filter="salary">Entradas &amp; Salários</button>
            <button type="button" class="arc-tab ${timelineFilter === 'expense' ? 'is-active' : ''}" data-tl-filter="expense">Compras &amp; Saídas</button>
            <button type="button" class="arc-tab ${timelineFilter === 'debt' ? 'is-active' : ''}" data-tl-filter="debt">Dívidas &amp; Quitações</button>
            <button type="button" class="arc-tab ${timelineFilter === 'transfer' ? 'is-active' : ''}" data-tl-filter="transfer">Transferências</button>
          </div>
          <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" style="border-radius:999px;height:36px;margin-left:auto" onclick="window.FinoraApp.navigate('transactions')">‹ Voltar para Lançamentos</button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:18px">
        <div class="arc-card" style="padding:14px 16px">
          <div style="font-size:11px;color:var(--text-muted)">Eventos no filtro</div>
          <div class="tabular" style="font-size:1.3rem;font-weight:700;margin-top:4px">${filtered.length}</div>
        </div>
        <div class="arc-card" style="padding:14px 16px">
          <div style="font-size:11px;color:var(--text-muted)">Total de entradas</div>
          <div class="tabular amount-pos" style="font-size:1.3rem;font-weight:700;margin-top:4px">+ ${fmt(totalIn)}</div>
        </div>
        <div class="arc-card" style="padding:14px 16px">
          <div style="font-size:11px;color:var(--text-muted)">Total de saídas</div>
          <div class="tabular amount-neg" style="font-size:1.3rem;font-weight:700;margin-top:4px">- ${fmt(totalOut)}</div>
        </div>
      </div>

      ${groups.size === 0 ? `
        <div class="arc-card" style="padding:36px 20px;text-align:center;color:var(--text-muted);font-size:13px">
          Nenhum evento encontrado na linha do tempo para este filtro.
        </div>
      ` : Array.from(groups.entries()).map(([ym, items]) => `
        <section style="margin-bottom:20px">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
            <h2 style="font-size:14px;font-weight:700;color:var(--foreground);margin:0">${esc(formatYMName(ym))}</h2>
            <span style="font-size:11.5px;color:var(--text-muted)">${items.length} evento${items.length === 1 ? '' : 's'}</span>
          </div>
          <div style="border-left:2px solid var(--border-subtle);margin-left:8px;padding-left:18px;display:flex;flex-direction:column;gap:8px">
            ${items.slice(0, 60).map((ev) => `
              <div style="position:relative;padding:11px 14px;border-radius:13px;background:var(--bg-surface, var(--surface));border:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                <span style="position:absolute;left:-25px;top:50%;transform:translateY(-50%);width:10px;height:10px;border-radius:50%;background:${ev.color};border:2px solid var(--bg-canvas, #fff)"></span>
                <div style="min-width:0;flex:1">
                  <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
                    <span class="data-row-title" style="font-size:13.5px">${ev.useLogo ? fmtDescWithLogo(ev.title) : esc(ev.title)}</span>
                    <span class="arc-badge" style="height:19px;font-size:10px">${esc(ev.badge)}</span>
                  </div>
                  <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px">${esc(fmtIsoDateBr(ev.date) || ev.date)} · ${esc(ev.subtitle)}</div>
                </div>
                <div class="tabular ${ev.sign === '+' ? 'amount-pos' : ev.sign === '-' ? 'amount-neg' : ''}" style="font-size:13.5px;font-weight:700;white-space:nowrap">
                  ${ev.sign ? `${ev.sign} ` : ''}${fmt(ev.amount)}
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      `).join('')}
    `;

    contentEl.querySelectorAll('#tl-filter-tabs [data-tl-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        timelineFilter = btn.dataset.tlFilter || 'all';
        renderTimeline();
      });
    });
  }

  function syncTestAccountConsentBanner() {
    const existing = document.getElementById('finora-test-account-banner');
    const st = state && state.user ? state.user.testAccountStatus : 'none';
    if (st !== 'pending') {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;
    const banner = document.createElement('div');
    banner.id = 'finora-test-account-banner';
    banner.style.cssText = 'margin:12px 24px 0;padding:14px 18px;border-radius:14px;border:1px solid rgba(217,119,6,0.38);background:rgba(217,119,6,0.1);display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap';
    banner.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;min-width:220px;flex:1">
        <span style="font-size:18px">🧪</span>
        <div style="font-size:13px;color:var(--foreground);line-height:1.4">
          <strong>Solicitação de Conta Teste:</strong> o administrador marcou esta conta como conta de testes do Finora (fica fora das métricas oficiais). Você aceita?
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
        <button type="button" class="arc-btn arc-btn-primary arc-btn-sm" id="btn-accept-test-acc">Aceitar conta teste</button>
        <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-decline-test-acc">Recusar</button>
      </div>
    `;
    if (contentEl && contentEl.parentNode) {
      contentEl.parentNode.insertBefore(banner, contentEl);
    }
    const acceptBtn = document.getElementById('btn-accept-test-acc');
    const declineBtn = document.getElementById('btn-decline-test-acc');
    if (acceptBtn) {
      acceptBtn.addEventListener('click', async () => {
        await UI.withBtnLoading(acceptBtn, 'Confirmando...', async () => {
          state.user.testAccountStatus = 'accepted';
          if (Cloud && state.user.uid) await Cloud.setUserTestAccountStatus(state.user.uid, 'accepted');
          saveAndRender();
          UI.toast('Conta aprovada como Conta Teste.', 'success');
        });
      });
    }
    if (declineBtn) {
      declineBtn.addEventListener('click', async () => {
        await UI.withBtnLoading(declineBtn, 'Recusando...', async () => {
          state.user.testAccountStatus = 'declined';
          if (Cloud && state.user.uid) await Cloud.setUserTestAccountStatus(state.user.uid, 'declined');
          saveAndRender();
          UI.toast('Solicitação de conta teste recusada.', 'info');
        });
      });
    }
  }

  function fmtDescWithLogo(text) {
    return esc(text);
  }

  let overviewForecastDays = 30;

  function buildCashflowProjection(horizonDays) {
    const m = getMetrics();
    const days = Math.max(7, Number(horizonDays) || 30);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const pad2 = (n) => String(n).padStart(2, '0');
    const toIso = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const todayIso = toIso(today);

    const endDate = new Date(today);
    endDate.setDate(endDate.getDate() + days);
    const endIso = toIso(endDate);

    // Collect all months touched between today and endDate
    const months = [];
    const cursor = new Date(today.getFullYear(), today.getMonth(), 1);
    while (cursor <= endDate) {
      months.push({ y: cursor.getFullYear(), m: cursor.getMonth() });
      cursor.setMonth(cursor.getMonth() + 1);
    }

    const dailyDelta = new Map();
    let estIncomeTotal = 0;
    let estExpenseTotal = 0;
    let hasEstimatedIncome = false;
    const dailyIn = new Map();
    const dailyOut = new Map();

    const addDelta = (iso, amt, isEstInc) => {
      if (!iso || iso < todayIso || iso > endIso) return;
      dailyDelta.set(iso, Store.round2((dailyDelta.get(iso) || 0) + amt));
      if (amt > 0) {
        dailyIn.set(iso, Store.round2((dailyIn.get(iso) || 0) + amt));
        estIncomeTotal = Store.round2(estIncomeTotal + amt);
        if (isEstInc) hasEstimatedIncome = true;
      } else if (amt < 0) {
        dailyOut.set(iso, Store.round2((dailyOut.get(iso) || 0) + Math.abs(amt)));
        estExpenseTotal = Store.round2(estExpenseTotal + Math.abs(amt));
      }
    };

    // 1. Predicted items (salários, adiantamentos, contas fixas) across horizon months
    months.forEach(({ y, m: mo }) => {
      try {
        const ym = `${y}-${pad2(mo + 1)}`;
        const preds = Store.getPredictedItems(state, ym) || [];
        preds.forEach((p) => {
          if (!p || !p.date || p.date < todayIso || p.date > endIso) return;
          const val = Number(p.amount) || 0;
          if (val <= 0) return;
          addDelta(p.date, p.type === 'income' ? val : -val, p.type === 'income');
        });
      } catch (err) {
        console.warn('Erro ao projetar previsões do mês:', err);
      }
    });

    // 2. Scheduled / future transactions already registered
    (state.transactions || []).forEach((t) => {
      if (!t || !t.date || t.type === 'transfer') return;
      if (t.date <= todayIso && t.status !== 'pending') return;
      if (t.date < todayIso || t.date > endIso) return;
      const val = Number(t.amount) || 0;
      if (val <= 0) return;
      addDelta(t.date, t.type === 'income' ? val : -val, t.type === 'income');
    });

    const points = [];
    let running = Number(m.availableBalance) || 0;
    let minVal = running;
    let minIso = todayIso;
    let maxVal = running;

    for (let i = 0; i <= days; i += 1) {
      const d = new Date(today);
      d.setDate(d.getDate() + i);
      const iso = toIso(d);
      const dayDelta = dailyDelta.has(iso) ? Store.round2(dailyDelta.get(iso)) : 0;
      const dayInVal = dailyIn.has(iso) ? Store.round2(dailyIn.get(iso)) : 0;
      const dayOutVal = dailyOut.has(iso) ? Store.round2(dailyOut.get(iso)) : 0;
      if (dayDelta !== 0) {
        running = Store.round2(running + dayDelta);
      }
      if (running < minVal) {
        minVal = running;
        minIso = iso;
      }
      if (running > maxVal) maxVal = running;
      const wk = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][d.getDay()];
      const mo = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][d.getMonth()];
      points.push({
        iso,
        dayLabel: `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`,
        fullLabel: `${wk}, ${pad2(d.getDate())} ${mo}`,
        value: running,
        delta: dayDelta,
        dayIn: dayInVal,
        dayOut: dayOutVal,
      });
    }

    return {
      days,
      startBalance: Number(m.availableBalance) || 0,
      endBalance: points.length ? points[points.length - 1].value : running,
      endLabel: points.length ? points[points.length - 1].dayLabel : '',
      minVal,
      minLabel: `${minIso.slice(8, 10)}/${minIso.slice(5, 7)}`,
      maxVal,
      estIncomeTotal,
      estExpenseTotal,
      hasEstimatedIncome,
      points,
    };
  }

  let lastForecastChartMeta = null;

  function buildSmoothSvgPath(pts) {
    if (!pts || !pts.length) return '';
    if (pts.length === 1) return `M${pts[0].x},${pts[0].y}`;
    const n = pts.length;
    const slopes = new Array(n).fill(0);
    const secants = [];
    for (let i = 0; i < n - 1; i++) {
      const dx = pts[i + 1].x - pts[i].x;
      secants.push(dx ? (pts[i + 1].y - pts[i].y) / dx : 0);
    }
    slopes[0] = secants[0];
    slopes[n - 1] = secants[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (secants[i - 1] * secants[i] <= 0) {
        slopes[i] = 0;
      } else {
        slopes[i] = (secants[i - 1] + secants[i]) / 2;
      }
    }
    for (let i = 0; i < n - 1; i++) {
      if (secants[i] === 0) {
        slopes[i] = 0;
        slopes[i + 1] = 0;
      } else {
        const a = slopes[i] / secants[i];
        const b = slopes[i + 1] / secants[i];
        const h = Math.hypot(a, b);
        if (h > 3) {
          const t = 3 / h;
          slopes[i] = t * a * secants[i];
          slopes[i + 1] = t * b * secants[i];
        }
      }
    }
    let d = `M${pts[0].x},${pts[0].y}`;
    for (let i = 0; i < n - 1; i++) {
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const dx = (p2.x - p1.x) / 3;
      const cp1x = Number((p1.x + dx).toFixed(1));
      const cp1y = Number((p1.y + slopes[i] * dx).toFixed(1));
      const cp2x = Number((p2.x - dx).toFixed(1));
      const cp2y = Number((p2.y - slopes[i + 1] * dx).toFixed(1));
      d += ` C${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
    }
    return d;
  }

  function renderCashflowForecastCard(horizonDays) {
    const proj = buildCashflowProjection(horizonDays);
    const W = 720;
    const H = 200;
    const padL = 56;
    const padR = 16;
    const padT = 18;
    const padB = 30;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const span = Math.max(10, proj.maxVal - proj.minVal);
    const yMin = proj.minVal - span * 0.14;
    const yMax = proj.maxVal + span * 0.14;
    const ySpan = Math.max(1, yMax - yMin);

    const coords = proj.points.map((pt, idx) => {
      const x = padL + (proj.points.length > 1 ? (idx / (proj.points.length - 1)) * innerW : 0);
      const y = padT + innerH - ((pt.value - yMin) / ySpan) * innerH;
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), idx, ...pt };
    });

    lastForecastChartMeta = { coords, W, H, padL, padR, padT, padB, innerW, innerH };

    const linePath = buildSmoothSvgPath(coords);
    const zeroInRange = yMin < 0 && yMax > 0;
    const zeroY = zeroInRange ? Number((padT + innerH - ((0 - yMin) / ySpan) * innerH).toFixed(1)) : null;
    const baseY = zeroY !== null ? zeroY : (padT + innerH);
    const areaPath = coords.length > 1
      ? `${linePath} L${coords[coords.length - 1].x},${baseY} L${coords[0].x},${baseY} Z`
      : '';
    const endPt = coords[coords.length - 1];
    const startPt = coords[0];
    const isNegEnd = proj.endBalance < 0;
    const allNeg = proj.maxVal < 0;
    const strokeCol = isNegEnd ? '#ef4444' : '#10b981';
    const zeroPct = zeroY !== null ? `${Math.max(0, Math.min(100, ((zeroY - padT) / innerH) * 100)).toFixed(2)}%` : null;
    const lineStrokeAttr = zeroY !== null ? 'url(#finoraCfStrokeGrad)' : (allNeg ? '#ef4444' : '#10b981');
    const areaFillAttr = zeroY !== null ? 'url(#finoraCfSplitAreaGrad)' : 'url(#finoraCfGrad)';
    const midIdx = Math.floor((coords.length - 1) / 2);

    // 3 horizontal reference ticks (align middle tick to exact R$ 0 when zero is in range)
    const tickVals = zeroY !== null
      ? [yMax - ySpan * 0.08, 0, yMin + ySpan * 0.08]
      : [yMax - ySpan * 0.08, (yMax + yMin) / 2, yMin + ySpan * 0.08];
    const yTicks = tickVals.map((val) => ({
      val,
      y: Number((padT + innerH - ((val - yMin) / ySpan) * innerH).toFixed(1)),
      label: fmtCompactBRL(val),
    }));

    return `
      <section class="arc-card" id="finora-cashflow-forecast" style="padding:18px 20px;display:flex;flex-direction:column;gap:14px">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <h3 class="card-title" style="margin:0">Previsão Financeira</h3>
              <span class="arc-badge" style="height:20px;font-size:10.5px;border-radius:999px">Estimativa</span>
            </div>
            <p style="font-size:12.5px;color:var(--text-secondary);margin-top:3px">
              Em <strong>${esc(proj.endLabel)}</strong>, seu saldo disponível previsto será de
              <strong class="tabular" style="color:${isNegEnd ? 'var(--danger)' : 'var(--foreground)'}">${fmt(proj.endBalance)}</strong>
            </p>
          </div>
          <div class="arc-tabs" id="forecast-horizon-tabs" style="width:fit-content">
            ${[7, 15, 30, 60, 90].map((d) => `<button type="button" class="arc-tab ${proj.days === d ? 'is-active' : ''}" data-fhorizon="${d}">${d}d</button>`).join('')}
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px">
          <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
            <div style="font-size:11px;color:var(--text-muted)">Saldo hoje</div>
            <div class="tabular" style="font-size:14px;font-weight:600;margin-top:2px">${fmt(proj.startBalance)}</div>
          </div>
          <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
            <div style="font-size:11px;color:var(--text-muted)">Receitas previstas (${proj.days}d)</div>
            <div class="tabular amount-pos" style="font-size:14px;font-weight:600;margin-top:2px">+ ${fmt(proj.estIncomeTotal)}</div>
          </div>
          <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
            <div style="font-size:11px;color:var(--text-muted)">Pagamentos previstos (${proj.days}d)</div>
            <div class="tabular amount-neg" style="font-size:14px;font-weight:600;margin-top:2px">- ${fmt(proj.estExpenseTotal)}</div>
          </div>
          <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
            <div style="font-size:11px;color:var(--text-muted)">Menor saldo (${esc(proj.minLabel)})</div>
            <div class="tabular" style="font-size:14px;font-weight:600;margin-top:2px;color:${proj.minVal < 0 ? 'var(--danger)' : 'var(--foreground)'}">${fmt(proj.minVal)}</div>
          </div>
        </div>

        <div id="finora-cf-chart-wrap" style="position:relative;width:100%;user-select:none;touch-action:pan-y;cursor:crosshair">
          <svg id="finora-cf-svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;overflow:visible" role="img" aria-label="Gráfico interativo de previsão de caixa">
            <defs>
              <linearGradient id="finoraCfGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="${strokeCol}" stop-opacity="0.20"/>
                <stop offset="85%" stop-color="${strokeCol}" stop-opacity="0.02"/>
                <stop offset="100%" stop-color="${strokeCol}" stop-opacity="0"/>
              </linearGradient>
              ${zeroY !== null ? `
                <linearGradient id="finoraCfStrokeGrad" gradientUnits="userSpaceOnUse" x1="0" y1="${padT}" x2="0" y2="${padT + innerH}">
                  <stop offset="0%" stop-color="#10b981"/>
                  <stop offset="${zeroPct}" stop-color="#10b981"/>
                  <stop offset="${zeroPct}" stop-color="#ef4444"/>
                  <stop offset="100%" stop-color="#ef4444"/>
                </linearGradient>
                <linearGradient id="finoraCfSplitAreaGrad" gradientUnits="userSpaceOnUse" x1="0" y1="${padT}" x2="0" y2="${padT + innerH}">
                  <stop offset="0%" stop-color="#10b981" stop-opacity="0.22"/>
                  <stop offset="${zeroPct}" stop-color="#10b981" stop-opacity="0.02"/>
                  <stop offset="${zeroPct}" stop-color="#ef4444" stop-opacity="0.02"/>
                  <stop offset="100%" stop-color="#ef4444" stop-opacity="0.22"/>
                </linearGradient>
              ` : ''}
            </defs>
            ${yTicks.map((t) => `
              <line x1="${padL}" y1="${t.y}" x2="${W - padR}" y2="${t.y}" stroke="var(--border-subtle)" stroke-dasharray="3 4" stroke-width="1"/>
              <text x="${padL - 8}" y="${t.y + 3.5}" font-size="10" fill="var(--text-muted)" text-anchor="end" class="tabular">${esc(t.label)}</text>
            `).join('')}
            ${zeroY !== null ? `<line x1="${padL}" y1="${zeroY}" x2="${W - padR}" y2="${zeroY}" stroke="var(--danger)" stroke-opacity="0.45" stroke-dasharray="4 3" stroke-width="1.2"/>` : ''}
            ${areaPath ? `<path d="${areaPath}" fill="${areaFillAttr}"/>` : ''}
            <path d="${linePath}" fill="none" stroke="${lineStrokeAttr}" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/>
            ${startPt ? `<circle cx="${startPt.x}" cy="${startPt.y}" r="3.5" fill="var(--bg-surface)" stroke="${startPt.value < 0 ? '#ef4444' : '#10b981'}" stroke-width="2"/>` : ''}
            ${endPt ? `<circle cx="${endPt.x}" cy="${endPt.y}" r="4" fill="${endPt.value < 0 ? '#ef4444' : '#10b981'}"/>` : ''}
            <line id="cf-hover-line" x1="0" y1="${padT}" x2="0" y2="${padT + innerH}" stroke="var(--text-muted)" stroke-opacity="0.5" stroke-dasharray="3 3" stroke-width="1.2" style="display:none;pointer-events:none"/>
            <circle id="cf-hover-halo" cx="0" cy="0" r="10" fill="${strokeCol}" fill-opacity="0.18" style="display:none;pointer-events:none"/>
            <circle id="cf-hover-dot" cx="0" cy="0" r="4.5" fill="var(--bg-surface)" stroke="${strokeCol}" stroke-width="2.5" style="display:none;pointer-events:none"/>
            ${startPt ? `<text x="${startPt.x}" y="${H - 8}" font-size="10.5" fill="var(--text-muted)" text-anchor="start">Hoje (${esc(startPt.dayLabel)})</text>` : ''}
            ${coords[midIdx] ? `<text x="${coords[midIdx].x}" y="${H - 8}" font-size="10.5" fill="var(--text-muted)" text-anchor="middle">${esc(coords[midIdx].dayLabel)}</text>` : ''}
            ${endPt ? `<text x="${endPt.x}" y="${H - 8}" font-size="10.5" fill="var(--text-muted)" text-anchor="end">${esc(endPt.dayLabel)}</text>` : ''}
          </svg>
          <div id="cf-hover-tooltip" style="display:none;position:absolute;top:0;left:0;z-index:20;pointer-events:none;min-width:175px;padding:10px 12px;border-radius:12px;background:var(--bg-elevated, var(--bg-surface));border:1px solid var(--border-default, var(--border-subtle));box-shadow:0 10px 28px rgba(0,0,0,0.16);backdrop-filter:blur(8px);transition:transform 0.06s ease"></div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--text-muted);border-top:1px solid var(--border-subtle);padding-top:8px">
          <span>Passe o mouse sobre a curva para inspecionar o saldo previsto dia a dia.</span>
          <span>Receitas previstas são estimativas e podem variar.</span>
        </div>
      </section>
    `;
  }

  function bindCashflowForecastHover() {
    const wrap = document.getElementById('finora-cf-chart-wrap');
    const svg = document.getElementById('finora-cf-svg');
    const hoverLine = document.getElementById('cf-hover-line');
    const hoverHalo = document.getElementById('cf-hover-halo');
    const hoverDot = document.getElementById('cf-hover-dot');
    const tooltip = document.getElementById('cf-hover-tooltip');
    if (!wrap || !svg || !hoverLine || !hoverHalo || !hoverDot || !tooltip || !lastForecastChartMeta) return;
    const { coords, W, padL, innerW } = lastForecastChartMeta;
    if (!coords.length) return;

    function showAtClientX(clientX) {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const svgX = ((clientX - rect.left) / rect.width) * W;
      const clampedX = Math.max(padL, Math.min(padL + innerW, svgX));
      let nearest = coords[0];
      let minDist = Math.abs(coords[0].x - clampedX);
      for (let i = 1; i < coords.length; i++) {
        const d = Math.abs(coords[i].x - clampedX);
        if (d < minDist) {
          minDist = d;
          nearest = coords[i];
        }
      }
      const ptCol = nearest.value < 0 ? '#ef4444' : '#10b981';
      hoverLine.setAttribute('x1', nearest.x);
      hoverLine.setAttribute('x2', nearest.x);
      hoverLine.style.display = 'block';
      hoverHalo.setAttribute('cx', nearest.x);
      hoverHalo.setAttribute('cy', nearest.y);
      hoverHalo.setAttribute('fill', ptCol);
      hoverHalo.style.display = 'block';
      hoverDot.setAttribute('cx', nearest.x);
      hoverDot.setAttribute('cy', nearest.y);
      hoverDot.setAttribute('stroke', ptCol);
      hoverDot.style.display = 'block';

      const dIn = Number(nearest.dayIn) || 0;
      const dOut = Number(nearest.dayOut) || 0;
      const hasMov = dIn > 0 || dOut > 0;
      const breakdownHtml = hasMov ? `
        <div style="margin-top:6px;padding-top:6px;border-top:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:3px;font-size:11.5px">
          <div style="display:flex;justify-content:space-between;gap:12px"><span style="color:var(--text-muted)">Entradas</span><span class="tabular" style="color:#10b981;font-weight:600">+ ${fmt(dIn)}</span></div>
          <div style="display:flex;justify-content:space-between;gap:12px"><span style="color:var(--text-muted)">Saídas</span><span class="tabular" style="color:#ef4444;font-weight:600">- ${fmt(dOut)}</span></div>
          <div style="display:flex;justify-content:space-between;gap:12px"><span style="color:var(--text-muted)">Líquido do dia</span><span class="tabular" style="color:${nearest.delta >= 0 ? '#10b981' : '#ef4444'};font-weight:600">${nearest.delta >= 0 ? '+' : '-'} ${fmt(Math.abs(nearest.delta))}</span></div>
        </div>
      ` : `<div style="font-size:11px;color:var(--text-muted);margin-top:4px">Sem movimentação prevista</div>`;

      tooltip.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px">
          <span style="font-size:11.5px;font-weight:600;color:var(--text-secondary)">${esc(nearest.fullLabel)}</span>
          <span style="font-size:10px;padding:1px 6px;border-radius:999px;background:var(--surface-subtle);color:var(--text-muted)">${nearest.idx === 0 ? 'Hoje' : 'Previsto'}</span>
        </div>
        <div style="font-size:10.5px;color:var(--text-muted)">Saldo previsto</div>
        <div class="tabular" style="font-size:15px;font-weight:700;color:${nearest.value < 0 ? '#ef4444' : 'var(--text-primary)'}">${fmt(nearest.value)}</div>
        ${breakdownHtml}
      `;
      tooltip.style.display = 'block';

      const wrapRect = wrap.getBoundingClientRect();
      const pxX = (nearest.x / W) * rect.width;
      const pxY = (nearest.y / lastForecastChartMeta.H) * rect.height;
      const ttW = tooltip.offsetWidth || 180;
      const ttH = tooltip.offsetHeight || 74;
      let left = pxX + 14;
      if (left + ttW > wrapRect.width - 6) {
        left = Math.max(6, pxX - ttW - 14);
      }
      const top = Math.max(4, Math.min(wrapRect.height - ttH - 4, pxY - ttH / 2));
      tooltip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    }

    wrap.addEventListener('pointermove', (e) => showAtClientX(e.clientX));
    wrap.addEventListener('pointerdown', (e) => showAtClientX(e.clientX));
    wrap.addEventListener('pointerleave', () => {
      hoverLine.style.display = 'none';
      hoverHalo.style.display = 'none';
      hoverDot.style.display = 'none';
      tooltip.style.display = 'none';
    });
  }

  function fmtCompactBRL(val) {
    if (hideValues) return 'R$ •••';
    const raw = Number(val) || 0;
    const sign = raw < 0 ? '-' : '';
    const n = Math.abs(raw);
    if (n >= 1000000) return `${sign}R$ ${(n / 1000000).toFixed(1).replace('.', ',')}M`;
    if (n >= 1000) return `${sign}R$ ${(n / 1000).toFixed(1).replace('.', ',')}k`;
    return `${sign}R$ ${Math.round(n)}`;
  }

  // 1. OVERVIEW
  function syncSidebarGreetingPill() {
    const greetPill = document.getElementById('finora-greet-pill');
    const greetIntro = document.getElementById('finora-greet-intro');
    const greetBrand = document.getElementById('finora-greet-brand');
    const greetBrandText = document.getElementById('finora-greet-brand-text');
    const greetCursor = document.getElementById('finora-greet-cursor');
    const greetOrb = document.getElementById('finora-greet-orb');
    const eyesOpenG = document.getElementById('finora-eyes-open');
    const eyesHappyG = document.getElementById('finora-eyes-happy');
    const eyeL = document.getElementById('finora-eye-l');
    const eyeR = document.getElementById('finora-eye-r');
    if (!greetPill || !greetOrb || !eyeL || !eyeR) return;

    const firstName = String((state && state.user && state.user.preferredName) || '').trim().split(/\s+/)[0];

    const startIntroIfReady = () => {
      if (!isBooted || !state || !state.user || greetPill.dataset.introStarted === '1') return;
      const runIntro = () => {
        if (greetPill.dataset.introStarted === '1') return;
        greetPill.dataset.introStarted = '1';
        greetPill.style.opacity = '1';
        const fullGreeting = firstName ? `Olá, ${firstName}` : 'Olá';
        if (greetIntro) {
          greetIntro.textContent = '';
          greetIntro.style.opacity = '1';
        }
        let gIdx = 0;
        const typeGreetingNext = () => {
          gIdx += 1;
          if (greetIntro) greetIntro.textContent = fullGreeting.slice(0, gIdx);
          if (gIdx < fullGreeting.length) {
            setTimeout(typeGreetingNext, 115);
          } else {
            setTimeout(() => {
              if (typeof greetPill._triggerHappyBlink === 'function') greetPill._triggerHappyBlink(380);
              setTimeout(() => {
                greetPill.dataset.introDone = '1';
                if (greetIntro) greetIntro.style.opacity = '0';
                greetPill.style.width = '44px';

                setTimeout(() => {
                  if (greetIntro) greetIntro.style.display = 'none';
                  greetOrb.style.right = 'auto';
                  greetOrb.style.left = '4px';

                  requestAnimationFrame(() => {
                    greetPill.style.width = '100%';
                    if (greetBrand) greetBrand.style.opacity = '1';
                    if (greetCursor) greetCursor.style.display = 'inline';

                    const word = 'Finora';
                    let idx = 0;
                    const typeNext = () => {
                      idx += 1;
                      if (greetBrandText) greetBrandText.textContent = word.slice(0, idx);
                      if (idx < word.length) {
                        setTimeout(typeNext, 165);
                      } else {
                        setTimeout(() => {
                          if (greetCursor) greetCursor.style.display = 'none';
                        }, 520);
                      }
                    };
                    setTimeout(typeNext, 260);
                  });
                }, 540);
              }, 380);
            }, 950);
          }
        };
        setTimeout(typeGreetingNext, 240);
      };

      if (document.readyState === 'complete') {
        requestAnimationFrame(() => setTimeout(runIntro, 180));
      } else {
        window.addEventListener('load', () => setTimeout(runIntro, 180), { once: true });
      }
    };

    if (greetPill.dataset.bound === '1') {
      startIntroIfReady();
      return;
    }
    greetPill.dataset.bound = '1';

    // Bind Lançamentos sidebar submenu toggle (Extrato & Linha do Tempo)
    const txSubToggle = document.getElementById('btn-nav-tx-sub-toggle');
    const txSubMenu = document.getElementById('nav-tx-submenu');
    if (txSubToggle && txSubMenu) {
      txSubToggle.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const isOpen = txSubMenu.style.display === 'flex';
        txSubMenu.style.display = isOpen ? 'none' : 'flex';
        txSubToggle.setAttribute('aria-expanded', String(!isOpen));
        txSubToggle.style.transform = isOpen ? 'translateY(-50%)' : 'translateY(-50%) rotate(180deg)';
      });
    }
    const txSubStmt = document.getElementById('btn-nav-sub-statement');
    if (txSubStmt) {
      txSubStmt.addEventListener('click', () => {
        const mainAccs = (state.accounts || []).filter((a) => !a.isSubaccount);
        const targetId = mainAccs[0] ? mainAccs[0].id : (state.accounts[0] ? state.accounts[0].id : null);
        if (!targetId) {
          UI.toast('Cadastre uma conta bancária primeiro para ver o extrato.', 'warning');
          return;
        }
        openAccountStatement(targetId);
      });
    }

    let isHappy = false;
    let happyTimer = null;

    const syncOrbState = () => {
      if (eyesOpenG) eyesOpenG.style.display = !isHappy ? '' : 'none';
      if (eyesHappyG) eyesHappyG.style.display = isHappy ? '' : 'none';
    };

    const triggerHappyBlink = (ms = 420) => {
      isHappy = true;
      syncOrbState();
      clearTimeout(happyTimer);
      happyTimer = setTimeout(() => {
        isHappy = false;
        syncOrbState();
      }, ms);
    };
    greetPill._triggerHappyBlink = triggerHappyBlink;

    // Clicking the pill just gives a friendly blink (no text input / chat)
    greetPill.addEventListener('click', () => {
      triggerHappyBlink(550);
    });

    startIntroIfReady();

    let targetLx = 0;
    let targetLy = 0;
    let curLx = 0;
    let curLy = 0;
    let lastMouseMoveAt = 0;
    let isBlinking = false;

    const applyEyes = (lx, ly, blinkScaleY = 1) => {
      const maxShift = 20;
      const gx = 50 + lx * maxShift;
      const gy = 50 + ly * maxShift;
      const persp = Math.sqrt(Math.max(0.4, 1 - 0.5 * lx * lx));
      const gap = 8.2 * persp;
      const rxL = 6.2 * (1 - 0.25 * Math.max(0, -lx));
      const rxR = 6.2 * (1 - 0.25 * Math.max(0, lx));
      const ry = Math.max(0.8, 9.2 * (1 - 0.1 * Math.abs(ly)) * blinkScaleY);

      eyeL.setAttribute('cx', (gx - gap).toFixed(2));
      eyeL.setAttribute('cy', gy.toFixed(2));
      eyeL.setAttribute('rx', rxL.toFixed(2));
      eyeL.setAttribute('ry', ry.toFixed(2));
      eyeR.setAttribute('cx', (gx + gap).toFixed(2));
      eyeR.setAttribute('cy', gy.toFixed(2));
      eyeR.setAttribute('rx', rxR.toFixed(2));
      eyeR.setAttribute('ry', ry.toFixed(2));
    };

    const shouldFollowMouse = () => {
      if (state && state.user && typeof state.user.mascotFollowMouse === 'boolean') {
        try { localStorage.setItem('finora_mascot_follow_mouse', state.user.mascotFollowMouse ? 'true' : 'false'); } catch (_) {}
        return state.user.mascotFollowMouse;
      }
      try {
        return localStorage.getItem('finora_mascot_follow_mouse') !== 'false';
      } catch (_) {
        return true;
      }
    };

    window.addEventListener('mousemove', (ev) => {
      if (!shouldFollowMouse()) return;
      lastMouseMoveAt = Date.now();
      if (isHappy) return;
      const rect = greetOrb.getBoundingClientRect();
      if (!rect.width) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = ev.clientX - cx;
      const dy = ev.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const strength = Math.min(1, dist / 220);
      targetLx = (dx / dist) * strength;
      targetLy = (dy / dist) * strength;
    }, { passive: true });

    // Smooth animation loop: tracks mouse when enabled & moving, sways gaze side-to-side when idle or follow-mouse is off
    const tickEyes = (ts) => {
      if (!isHappy) {
        const idleMs = Date.now() - lastMouseMoveAt;
        if (!shouldFollowMouse() || idleMs > 2200) {
          const t = ts / 1000;
          targetLx = Math.sin(t * 1.15) * 0.62;
          targetLy = Math.sin(t * 0.7) * 0.22 - 0.08;
        }
        curLx += (targetLx - curLx) * 0.12;
        curLy += (targetLy - curLy) * 0.12;
        applyEyes(curLx, curLy, isBlinking ? 0.12 : 1);
      }
      requestAnimationFrame(tickEyes);
    };
    requestAnimationFrame(tickEyes);

    // Periodic natural blink every ~3.8s when open
    setInterval(() => {
      if (isHappy) return;
      isBlinking = true;
      setTimeout(() => {
        isBlinking = false;
      }, 150);
    }, 3800);
  }

  function renderOverview() {
    const m = getMetrics();
    const totalCommitments = Store.round2(m.totalFixedBills + m.totalCardsInvoice);

    const buoyantChipsHtml =
      state.accounts.length > 0
        ? state.accounts
            .slice(0, 6)
            .map(
              (a) => `
          <span class="buoyant-chip" style="cursor:pointer" title="${esc(a.name)}: ${fmt(a.balance)} (clique para ver extrato)" onclick="window.FinoraApp.openModal('accountStatement', '${a.id}')">
            ${Store.renderBankLogo(a.bankId || a.bank, 20)}
            <span>${esc(a.name)}</span>
            <span class="tabular" style="opacity:0.72">${fmtCompactBRL(a.balance)}</span>
          </span>
        `
            )
            .join('')
        : `
          <button type="button" class="buoyant-chip" style="cursor:pointer" onclick="window.FinoraApp.openModal('account')">
            <span style="display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:rgba(20,20,24,0.12);font-weight:600">+</span>
            <span>Adicionar conta bancária</span>
          </button>
        `;

    const bubbleItems = [];
    if (m.expectedNetIncome > 0) {
      bubbleItems.push({
        label: 'Renda prevista',
        value: m.expectedNetIncome,
        displayValue: fmtCompactBRL(m.expectedNetIncome),
      });
    }
    const fundedAccounts = m.mainAccounts.filter((a) => (Number(a.balance) || 0) > 0);
    if (fundedAccounts.length > 0 && fundedAccounts.length <= 3) {
      fundedAccounts.forEach((a) => {
        bubbleItems.push({
          label: a.name,
          value: Number(a.balance),
          displayValue: fmtCompactBRL(a.balance),
        });
      });
    } else if (m.availableBalance > 0) {
      bubbleItems.push({
        label: 'Saldo livre',
        value: m.availableBalance,
        displayValue: fmtCompactBRL(m.availableBalance),
      });
    }
    if (m.totalFixedBills > 0) {
      bubbleItems.push({
        label: 'Contas fixas',
        value: m.totalFixedBills,
        displayValue: fmtCompactBRL(m.totalFixedBills),
      });
    }
    if (m.totalCardsInvoice > 0) {
      bubbleItems.push({
        label: 'Cartões',
        value: m.totalCardsInvoice,
        displayValue: fmtCompactBRL(m.totalCardsInvoice),
      });
    }

    const todayStr = todayISO();
    const todayDow = WEEKDAY_NAMES[nowDate.getDay()];
    const todayFormatted = `${todayDow}, ${nowDate.getDate()} de ${MONTH_NAMES[nowDate.getMonth()]} de ${nowDate.getFullYear()}`;
    const todayPredictedFromMetrics = m.predictedItems.filter((p) => p.date === todayStr);
    const overduePredictedFromMetrics = m.predictedItems.filter((p) => p.date && p.date < todayStr && !p.confirmed);
    const todayOneTimeScheduled = (state.recurringBills || [])
      .filter((b) => b.oneTime && b.targetDate === todayStr && !state.confirmedPredictions[`bill_${b.id}_${todayStr.slice(0, 7)}`])
      .filter((b) => !todayPredictedFromMetrics.some((p) => p.id === `bill_${b.id}_${todayStr.slice(0, 7)}`))
      .map((b) => ({
        id: `bill_${b.id}_${todayStr.slice(0, 7)}`,
        type: b.type || 'expense',
        description: b.name,
        category: b.category || 'Agendado',
        amount: Number(b.amount) || 0,
        date: todayStr,
      }));
    const overdueOneTimeScheduled = (state.recurringBills || [])
      .filter((b) => b.oneTime && b.targetDate && b.targetDate < todayStr && !state.confirmedPredictions[`bill_${b.id}_${b.targetDate.slice(0, 7)}`])
      .filter((b) => !overduePredictedFromMetrics.some((p) => p.id === `bill_${b.id}_${b.targetDate.slice(0, 7)}`))
      .map((b) => ({
        id: `bill_${b.id}_${b.targetDate.slice(0, 7)}`,
        type: b.type || 'expense',
        description: b.name,
        category: b.category || 'Agendado',
        amount: Number(b.amount) || 0,
        date: b.targetDate,
        isOverdue: true,
      }));
    const overduePredicted = [
      ...overduePredictedFromMetrics.map((p) => ({ ...p, isOverdue: true })),
      ...overdueOneTimeScheduled,
    ];
    const todayPredicted = [...overduePredicted, ...todayPredictedFromMetrics, ...todayOneTimeScheduled];
    const todayRealized = (state.transactions || []).filter((t) => t.date === todayStr);
    const sortedIncomes = state.incomes.slice().sort((a, b) => {
      const diff = timeToMinutes(a.shiftStart) - timeToMinutes(b.shiftStart);
      if (diff !== 0) return diff;
      const diffEnd = timeToMinutes(a.shiftEnd) - timeToMinutes(b.shiftEnd);
      if (diffEnd !== 0) return diffEnd;
      return String(a.company || a.name || '').localeCompare(String(b.company || b.name || ''), 'pt-BR');
    });
    const todayScheduleTags = sortedIncomes.map((inc) => {
      const hasAbs = state.absences.some((a) => a.incomeId === inc.id && a.date === todayStr);
      const isOff = Store.isIncomeDayOff(inc, nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
      const label = inc.company || inc.name;
      if (hasAbs) {
        return `<span class="arc-badge arc-badge-danger">Falta · ${esc(label)}</span>`;
      }
      if (isOff) {
        return `<span class="arc-badge arc-badge-success">Folga · ${esc(label)}</span>`;
      }
      const hours = inc.shiftStart && inc.shiftEnd ? ` (${inc.shiftStart} às ${inc.shiftEnd})` : '';
      return `<span class="arc-badge">Trabalho · ${esc(label)}${esc(hours)}</span>`;
    });

    const ovTagsRow = renderUserTagsForPlace('overview');

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <h2 style="font-size:1.35rem;font-weight:500;margin:0">Olá, ${esc(state.user.preferredName)}</h2>
            ${ovTagsRow}
          </div>
          <p style="font-size:13px;color:var(--text-secondary);margin-top:2px">Tudo interligado em tempo real</p>
        </div>
      </div>

      <!-- Today Summary Card (Always starts minimized) -->
      <section class="arc-card" style="padding:14px 20px;display:flex;flex-direction:column;gap:0">
        <div id="overview-today-toggle" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;cursor:pointer;user-select:none">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <span class="arc-badge arc-badge-info">Hoje</span>
            <strong style="font-size:14px;font-weight:500">${esc(todayFormatted)}</strong>
            ${(todayPredicted.length + todayRealized.length) > 0
              ? `<span style="font-size:12px;color:var(--text-muted)">(${todayPredicted.length + todayRealized.length} item${(todayPredicted.length + todayRealized.length) === 1 ? '' : 's'})</span>`
              : ''}
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            ${todayScheduleTags.length > 0 ? todayScheduleTags.join('') : '<span style="font-size:12px;color:var(--text-muted)">Sem escala cadastrada</span>'}
            <button type="button" id="btn-overview-today-toggle" class="arc-btn arc-btn-ghost arc-btn-sm" style="height:28px;font-size:12px;color:var(--text-secondary);border-radius:999px">▾ Mostrar</button>
          </div>
        </div>
        <div id="overview-today-body" style="display:none;margin-top:12px">
        ${(todayPredicted.length > 0 || todayRealized.length > 0) ? `
          <div class="data-list" style="border-top:1px solid var(--border-subtle);padding-top:8px">
            ${todayPredicted.map((p) => {
              const isInc = p.type === 'income';
              const isOver = Boolean(p.isOverdue);
              const dShort = p.date ? `${p.date.slice(8, 10)}/${p.date.slice(5, 7)}` : '';
              return `
                <div class="data-row is-predicted" style="padding:8px 10px${isOver ? ';border-left:2.5px solid #ef4444' : ''}">
                  <div class="data-row-main">
                    <span class="data-row-title">${fmtDescWithLogo(p.description)}</span>
                    <span class="data-row-meta">
                      ${isOver ? `<span class="arc-badge arc-badge-danger" style="height:18px;font-size:10px">Atrasado · ${dShort}</span>` : 'Previsto para hoje'} · ${esc(p.category)}
                    </span>
                  </div>
                  <div class="data-row-right">
                    <span class="tabular ${isInc ? 'amount-pos' : 'amount-neg'}">${isInc ? '+' : '-'} ${fmt(p.amount)}</span>
                    <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.confirmPredicted('${esc(p.id)}')">
                      ${isInc ? 'Recebido' : 'Pago'}
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
            ${todayRealized.map((t) => {
              const isInc = t.type === 'income';
              const isTr = t.type === 'transfer';
              const cls = isInc ? 'amount-pos' : isTr ? 'amount-neu' : 'amount-neg';
              const sign = isInc ? '+' : isTr ? '⇄' : '-';
              const stLabel = isInc ? 'Recebido' : isTr ? 'Transferência' : 'Pago';
              return `
                <div class="data-row" style="padding:8px 10px">
                  <div class="data-row-main">
                    <span class="data-row-title">${fmtDescWithLogo(t.description)}</span>
                    <span class="data-row-meta"><span class="arc-badge arc-badge-success" style="height:18px;font-size:10px">${stLabel}</span> · ${esc(t.category || 'Geral')}</span>
                  </div>
                  <div class="data-row-right">
                    <span class="tabular ${cls}">${sign} ${fmt(t.amount)}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `
          <div style="font-size:12.5px;color:var(--text-muted);border-top:1px solid var(--border-subtle);padding-top:8px">
            Nenhum pagamento ou recebimento previsto para hoje.
          </div>
        `}
        </div>
      </section>

      <section class="grid-2">
        <!-- Featured Pastel Hero Margin Card + Buoyant Bank Bubbles -->
        <div class="hero-margin-card">
          <div class="hero-margin-top">
            <span style="font-size:12.5px;font-weight:500;opacity:0.78">Margem livre estimada</span>
            <span class="hero-margin-pill">
              <span class="hero-margin-dot ${m.freeMargin < 0 ? 'is-danger' : ''}"></span>
              <span>${m.freeMargin >= 0 ? 'Margem saudável' : 'Atenção no mês'}</span>
            </span>
          </div>
          <div>
            <div class="hero-margin-val tabular">${fmt(m.freeMargin)}</div>
            <div class="hero-margin-sub" style="margin-top:4px">Base em tempo real para futuras consultas da assistente Nora</div>
          </div>
          <div class="buoyant-row">${buoyantChipsHtml}</div>
        </div>

        <!-- Proportional Packed-Circle Physics Bubbles -->
        <section class="arc-card" style="padding:18px 20px;display:flex;flex-direction:column;gap:8px">
          <div class="card-head" style="margin-bottom:0">
            <div>
              <h3 class="card-title">Distribuição financeira</h3>
              <p class="card-sub">Passe o cursor sobre as bolhas proporcionais</p>
            </div>
            <span class="arc-badge">${bubbleItems.length} bloco(s)</span>
          </div>
          <div class="bubble-stage" id="overview-bubbles"></div>
        </section>
      </section>

      <section class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(210px,1fr))">
        <div class="kpi-card" id="kpi-card-available">
          <div class="kpi-label"><span>Saldo p/ pagamentos</span><span class="arc-badge">Livre</span></div>
          <div class="kpi-value tabular">${fmt(m.availableBalance)}</div>
          <div class="kpi-sub">${m.mainAccounts.length} conta(s) corrente(s)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Saldo de todas as contas</span><span class="arc-badge">Total</span></div>
          <div class="kpi-value tabular">${fmt(Store.round2((m.availableBalance || 0) + (m.subBalance || 0)))}</div>
          <div class="kpi-sub">Reservado (subcontas): <strong class="tabular" style="color:var(--foreground)">${fmt(m.subBalance || 0)}</strong></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Renda líquida prevista</span><span class="arc-badge">Mês</span></div>
          <div class="kpi-value tabular">${fmt(m.expectedNetIncome)}</div>
          <div class="kpi-sub">${state.incomes.length} fonte(s) de renda ativa(s)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Compromissos do mês</span><span class="arc-badge">Fixas + Cartões</span></div>
          <div class="kpi-value tabular">${fmt(totalCommitments)}</div>
          <div class="kpi-sub">${state.recurringBills.length} fixa(s) · ${state.cards.length} cartão(ões)</div>
        </div>
      </section>

      <section class="arc-card" style="padding:16px 20px;display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
          <div>
            <h3 class="card-title" style="margin:0">Contas &amp; Saldos</h3>
            <p class="card-sub" style="margin:2px 0 0">Clique em uma conta para abrir o extrato mensal</p>
          </div>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:12.5px">
            <span style="color:var(--text-secondary)">Total: <strong class="tabular" style="color:var(--foreground)">${fmt(Store.round2((m.availableBalance || 0) + (m.subBalance || 0)))}</strong></span>
            <span style="color:var(--text-secondary)">Reservado (subcontas): <strong class="tabular" style="color:var(--foreground)">${fmt(m.subBalance || 0)}</strong></span>
          </div>
        </div>
        ${(() => {
          const ovAccounts = m.mainAccounts.filter((a) => !a.hideFromOverview);
          if (m.mainAccounts.length === 0) {
            return '<div style="font-size:12.5px;color:var(--text-muted)">Nenhuma conta cadastrada ainda.</div>';
          }
          if (ovAccounts.length === 0) {
            return '<div style="font-size:12.5px;color:var(--text-muted)">Todas as contas estão ocultas na Visão Geral. Ative o toggle na aba Contas para exibir.</div>';
          }
          return `
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px">
              ${ovAccounts.map((acc) => {
                const subs = m.subAccounts.filter((s) => s.parentId === acc.id);
                const subsTotal = Store.round2(subs.reduce((s, x) => s + (Number(x.balance) || 0), 0));
                const bal = Number(acc.balance) || 0;
                return `
                  <button type="button" onclick="window.FinoraApp.openModal('accountStatement', '${acc.id}')" style="text-align:left;padding:11px 13px;border-radius:12px;border:1px solid var(--border-subtle);background:var(--surface-subtle);cursor:pointer;display:flex;flex-direction:column;gap:6px;transition:border-color 0.15s ease">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%">
                      <div style="display:flex;align-items:center;gap:8px;min-width:0">
                        ${Store.renderBankLogo(acc.bankId || acc.bank, 22, acc.customLogo)}
                        <span style="font-size:13px;font-weight:600;color:var(--foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(acc.name)}</span>
                      </div>
                    <span class="tabular ${bal < 0 ? 'amount-neg' : ''}" style="font-size:13px;font-weight:700;color:var(--foreground);white-space:nowrap">${fmt(bal)}</span>
                  </div>
                  ${subs.length > 0 ? `
                    <div style="font-size:11px;color:var(--text-muted);display:flex;align-items:center;justify-content:space-between;width:100%;padding-top:4px;border-top:1px solid var(--border-subtle)">
                      <span>Reservado (${subs.length} subconta${subs.length > 1 ? 's' : ''})</span>
                      <strong class="tabular" style="color:var(--text-secondary)">${fmt(subsTotal)}</strong>
                    </div>
                  ` : ''}
                </button>
              `;
              }).join('')}
            </div>
          `;
        })()}
      </section>

      ${renderCashflowForecastCard(overviewForecastDays)}

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;align-items:stretch">
        <!-- Movimentações do mês (Estilo Ranking) -->
        <section class="lb-card" id="finora-leaderboard">
          <div class="lb-header">
            <div>
              <h3 class="lb-title">Previstos &amp; Realizados</h3>
              <p class="lb-desc">${MONTH_NAMES[new Date().getMonth()]} ${new Date().getFullYear()} · Agrupado por categoria e previsões do mês</p>
            </div>
            <div class="lb-pills" role="radiogroup" aria-label="Filtro do mês">
              <span class="lb-pill-indicator" aria-hidden="true"></span>
              <button class="lb-pill ${lbMode === 'all' ? 'is-active' : ''}" data-lb="all" type="button" role="radio">Tudo</button>
              <button class="lb-pill ${lbMode === 'realized' ? 'is-active' : ''}" data-lb="realized" type="button" role="radio">Realizado</button>
              <button class="lb-pill ${lbMode === 'predicted' ? 'is-active' : ''}" data-lb="predicted" type="button" role="radio">Previsto</button>
            </div>
          </div>
          <div class="lb-viewport">
            <div class="lb-scroll" role="region" aria-label="Lista do mês">
              <ol class="lb-list"></ol>
            </div>
          </div>
        </section>

        <!-- Análise por Categoria (Gráfico Finora) -->
        ${renderCategoryAnalysisCard()}
      </div>
    `;

    // Bind expandable main accounts inside Saldo p/ pagamentos KPI card
    const forecastTabs = document.getElementById('forecast-horizon-tabs');
    if (forecastTabs) {
      forecastTabs.querySelectorAll('[data-fhorizon]').forEach((tab) => {
        tab.addEventListener('click', () => {
          overviewForecastDays = Number(tab.dataset.fhorizon) || 30;
          renderOverview();
        });
      });
    }
    bindCashflowForecastHover();

    const catPeriodEl = document.getElementById('cat-chart-period');
    if (catPeriodEl) {
      catPeriodEl.addEventListener('change', (e) => {
        catChartPeriod = e.target.value || 'current';
        renderOverview();
      });
    }
    const catScopeTabs = document.getElementById('cat-chart-scope-tabs');
    if (catScopeTabs) {
      catScopeTabs.querySelectorAll('[data-cscope]').forEach((btn) => {
        btn.addEventListener('click', () => {
          catChartScope = btn.dataset.cscope || 'all';
          renderOverview();
        });
      });
    }

    syncSidebarGreetingPill();

    const todayToggleRow = document.getElementById('overview-today-toggle');
    const todayToggleBtn = document.getElementById('btn-overview-today-toggle');
    const todayBody = document.getElementById('overview-today-body');
    if (todayToggleRow && todayBody) {
      todayToggleRow.addEventListener('click', () => {
        const isOpen = todayBody.style.display !== 'none';
        todayBody.style.display = isOpen ? 'none' : 'block';
        if (todayToggleBtn) todayToggleBtn.textContent = isOpen ? '▾ Mostrar' : '▴ Minimizar';
      });
    }

    const toggleAccsBtn = document.getElementById('btn-toggle-kpi-accs');
    const accsPanel = document.getElementById('kpi-main-accs-panel');
    const accsChevron = document.getElementById('kpi-accs-chevron');
    if (toggleAccsBtn && accsPanel && m.mainAccounts.length > 0) {
      let kpiAccsOpen = false;
      let kpiAccsPage = 0;
      const pageSize = 3;
      const totalPages = Math.ceil(m.mainAccounts.length / pageSize);

      const renderKpiAccs = () => {
        const slice = m.mainAccounts.slice(kpiAccsPage * pageSize, (kpiAccsPage + 1) * pageSize);
        accsPanel.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:5px">
            ${slice.map((acc) => {
              const bal = Number(acc.balance) || 0;
              return `
                <div title="${esc(formatAccountOption(acc))}" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 7px;border-radius:8px;border:1px solid var(--border-subtle);background:var(--surface-subtle)">
                  ${Store.renderBankLogo(acc.bankId || acc.bank, 18)}
                  <span class="tabular ${bal < 0 ? 'amount-neg' : ''}" style="font-size:11.5px;font-weight:600;white-space:nowrap">${fmt(bal)}</span>
                </div>
              `;
            }).join('')}
          </div>
          ${totalPages > 1 ? `
            <div style="display:flex;align-items:center;justify-content:space-between;margin-top:2px;gap:6px">
              <span style="font-size:10.5px;color:var(--text-muted)">${kpiAccsPage + 1}/${totalPages}</span>
              <div style="display:inline-flex;gap:3px">
                <button type="button" class="finora-dp-nav" id="kpi-accs-prev" style="width:20px;height:20px;font-size:12px" ${kpiAccsPage <= 0 ? 'disabled' : ''} aria-label="Anterior">&lsaquo;</button>
                <button type="button" class="finora-dp-nav" id="kpi-accs-next" style="width:20px;height:20px;font-size:12px" ${kpiAccsPage >= totalPages - 1 ? 'disabled' : ''} aria-label="Próximo">&rsaquo;</button>
              </div>
            </div>
          ` : ''}
        `;
        const prevBtn = accsPanel.querySelector('#kpi-accs-prev');
        const nextBtn = accsPanel.querySelector('#kpi-accs-next');
        if (prevBtn) {
          prevBtn.addEventListener('click', () => {
            if (kpiAccsPage > 0) {
              kpiAccsPage -= 1;
              renderKpiAccs();
            }
          });
        }
        if (nextBtn) {
          nextBtn.addEventListener('click', () => {
            if (kpiAccsPage < totalPages - 1) {
              kpiAccsPage += 1;
              renderKpiAccs();
            }
          });
        }
      };

      toggleAccsBtn.addEventListener('click', () => {
        kpiAccsOpen = !kpiAccsOpen;
        accsPanel.style.display = kpiAccsOpen ? 'flex' : 'none';
        if (accsChevron) accsChevron.style.transform = kpiAccsOpen ? 'rotate(180deg)' : 'rotate(0deg)';
        if (kpiAccsOpen) renderKpiAccs();
      });
    }

    // Bind Leaderboard pills
    const card = document.getElementById('finora-leaderboard');
    card.querySelectorAll('.lb-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        lbMode = btn.dataset.lb;
        updateLeaderboard(true);
      });
    });
    requestAnimationFrame(() => {
      updateLeaderboard(false);
      UI.mountBubbleCluster(document.getElementById('overview-bubbles'), bubbleItems, {
        height: 230,
        emptyText: 'Cadastre um banco ou fonte de renda para interagir com as bolhas proporcionais.',
      });
    });
  }

  let txSearchQuery = '';

  // 2. TRANSACTIONS & RECURRING BILLS (Interconnected with Predicted items & Month Selector!)
  function renderTransactions() {
    const txYM = `${txYear}-${String(txMonth + 1).padStart(2, '0')}`;
    const monthPredicted = Store.getPredictedItems(state, txYM);
    const qNorm = String(txSearchQuery || '').trim().toLowerCase();
    const qNum = qNorm.replace(/r\$\s*/g, '').replace(/\./g, '').replace(',', '.');
    const matchesTxSearch = (desc, cat, accLabel, dateStr, amount) => {
      if (!qNorm) return true;
      const hay = `${desc || ''} ${cat || ''} ${accLabel || ''} ${dateStr || ''}`.toLowerCase();
      if (hay.includes(qNorm)) return true;
      const amt = Number(amount) || 0;
      const brStr = amt.toFixed(2).replace('.', ',');
      const dotStr = amt.toFixed(2);
      if (brStr.includes(qNorm) || dotStr.includes(qNorm) || (qNum && (dotStr.includes(qNum) || String(Math.round(amt)).includes(qNum)))) return true;
      return false;
    };
    const matchesTxAccount = (accId, toAccId = null, cardId = null) => {
      if (!txAccountFilter || txAccountFilter === 'all') return true;
      if (txAccountFilter.startsWith('card:')) {
        const targetCardId = txAccountFilter.slice(5);
        return accId === txAccountFilter || cardId === targetCardId;
      }
      if (accId === txAccountFilter || toAccId === txAccountFilter) return true;
      // Also include subaccounts whose parentId is the selected main account
      const subA = accId ? (state.accounts || []).find((a) => a.id === accId && a.parentId === txAccountFilter) : null;
      const subB = toAccId ? (state.accounts || []).find((a) => a.id === toAccId && a.parentId === txAccountFilter) : null;
      return Boolean(subA || subB);
    };
    const predictedFiltered = monthPredicted.filter((p) => {
      const srcId = (state.receivedSchedules && state.receivedSchedules[`src_${p.id}`]) || p.accountId || null;
      if (!matchesTxAccount(srcId, null, p.cardId || null)) return false;
      if (!matchesTxSearch(p.description, p.category, accountName(srcId), p.date, p.amount)) return false;
      if (txFilter === 'all' || txFilter === 'predicted') return true;
      return p.type === txFilter;
    });
    const confirmedFiltered = state.transactions.filter((t) => {
      if (txFilter === 'predicted') return false;
      const inMonth = !t.date || t.date.startsWith(txYM);
      if (!inMonth) return false;
      if (!matchesTxAccount(t.accountId, t.toAccountId, t.cardId || null)) return false;
      if (!matchesTxSearch(t.description, t.category, accountName(t.accountId), t.date, t.amount)) return false;
      return txFilter === 'all' || t.type === txFilter;
    });

    const filterMainAccounts = (state.accounts || []).filter((a) => !a.isSubaccount);
    const filterCards = state.cards || [];

    contentEl.innerHTML = `
      <div class="cal-toolbar">
        <div class="cal-month-nav">
          <button class="arc-btn arc-btn-secondary arc-btn-sm arc-btn-icon" type="button" onclick="window.FinoraApp.shiftTxMonth(-1)" aria-label="Mês anterior">‹</button>
          <div class="cal-month-label">${MONTH_NAMES[txMonth]} ${txYear}</div>
          <button class="arc-btn arc-btn-secondary arc-btn-sm arc-btn-icon" type="button" onclick="window.FinoraApp.shiftTxMonth(1)" aria-label="Próximo mês">›</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <button type="button" onclick="window.FinoraApp.openTelegramBotModal()" class="arc-btn arc-btn-secondary arc-btn-sm arc-btn-icon" title="Bot do Finora no Telegram (@finora_regis_bot)" aria-label="Bot do Finora no Telegram" style="width:34px;height:34px;padding:0;justify-content:center;color:#229ED9">
            <svg viewBox="0 0 24 24" fill="currentColor" style="width:17px;height:17px" aria-hidden="true"><path d="M21.94 4.66a1.15 1.15 0 0 0-1.22-.2L2.84 11.46a1.1 1.1 0 0 0 .08 2.07l4.47 1.48 1.72 5.47a1 1 0 0 0 1.66.41l2.5-2.43 4.86 3.57a1.15 1.15 0 0 0 1.8-.68l2.55-15.44a1.15 1.15 0 0 0-.54-1.25zM9.74 14.37l8.2-6.1-6.52 7.36-.34 3.06-1.34-4.32z"/></svg>
          </button>
          <button class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-open-fixed-bills-modal" type="button">Contas fixas</button>
        </div>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <div class="arc-tabs" role="tablist">
            <button class="arc-tab ${txFilter === 'all' ? 'is-active' : ''}" onclick="window.FinoraApp.setTxFilter('all')">Todos</button>
            <button class="arc-tab ${txFilter === 'predicted' ? 'is-active' : ''}" onclick="window.FinoraApp.setTxFilter('predicted')">Previstos (${predictedFiltered.length})</button>
            <button class="arc-tab ${txFilter === 'income' ? 'is-active' : ''}" onclick="window.FinoraApp.setTxFilter('income')">Entradas</button>
            <button class="arc-tab ${txFilter === 'expense' ? 'is-active' : ''}" onclick="window.FinoraApp.setTxFilter('expense')">Saídas</button>
            <button class="arc-tab ${txFilter === 'transfer' ? 'is-active' : ''}" onclick="window.FinoraApp.setTxFilter('transfer')">Transferências</button>
          </div>
          <select class="arc-select" id="tx-account-filter" aria-label="Filtrar por banco ou cartão" style="height:34px;font-size:12.5px;min-width:165px;width:auto">
            <option value="all" ${txAccountFilter === 'all' ? 'selected' : ''}>Todas as contas</option>
            ${filterMainAccounts.length > 0 ? `
              <optgroup label="Contas bancárias">
                ${filterMainAccounts.map((a) => `<option value="${esc(a.id)}" ${txAccountFilter === a.id ? 'selected' : ''}>${esc(formatAccountOption(a))}</option>`).join('')}
              </optgroup>
            ` : ''}
            ${filterCards.length > 0 ? `
              <optgroup label="Cartões de crédito">
                ${filterCards.map((c) => `<option value="card:${esc(c.id)}" ${txAccountFilter === `card:${c.id}` ? 'selected' : ''}>${esc(c.name)} (Cartão)</option>`).join('')}
              </optgroup>
            ` : ''}
          </select>
        </div>

        <div class="morph-toolbar">
          <div style="position:relative;display:inline-flex;align-items:center">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="position:absolute;left:10px;width:14px;height:14px;color:var(--text-muted);pointer-events:none"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" id="tx-search-input" class="arc-input" value="${esc(txSearchQuery)}" placeholder="Buscar palavra ou valor..." aria-label="Filtrar lançamentos por palavra ou valor" style="height:32px;padding:0 26px 0 30px;font-size:12.5px;width:210px;border-radius:999px" />
            ${txSearchQuery ? `<button type="button" id="tx-search-clear" aria-label="Limpar busca" style="position:absolute;right:8px;border:none;background:transparent;color:var(--text-muted);cursor:pointer;font-size:13px;padding:0 2px">×</button>` : ''}
          </div>
          <div class="arc-tabs" id="tx-view-tabs" role="tablist" aria-label="Modo de visualização">
            <button class="arc-tab ${txViewMode === 'list' ? 'is-active' : ''}" data-tx-mode="list" type="button" onclick="window.FinoraApp.setTxViewMode('list')">Lista</button>
            <button class="arc-tab ${txViewMode === 'cards' ? 'is-active' : ''}" data-tx-mode="cards" type="button" onclick="window.FinoraApp.setTxViewMode('cards')">Cards</button>
            <button class="arc-tab ${txViewMode === 'daily' ? 'is-active' : ''}" data-tx-mode="daily" type="button" onclick="window.FinoraApp.setTxViewMode('daily')">Por dia</button>
          </div>
        </div>
      </div>

      <div>
        <section class="arc-card">
          <div class="card-head" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <div>
              <h3 class="card-title">${txViewMode === 'daily' ? `Detalhamento por dia (${MONTH_NAMES[txMonth]} ${txYear})` : `Extrato &amp; Previsões (${MONTH_NAMES[txMonth]} ${txYear})`}</h3>
              <p class="card-sub">${txViewMode === 'daily' ? 'Previsão de saldo dia a dia e origem de pagamento (conta corrente ou caixinha)' : 'Itens claros são previstos automaticamente de salários, fixas e cartões'}</p>
            </div>
            ${(() => {
              const pendingCatCount = (state.transactions || []).filter((t) => t.type !== 'transfer' && (!t.category || String(t.category).trim().toLowerCase() === 'a identificar')).length;
              return `
                <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openBulkCategorizeModal()" title="Selecionar vários lançamentos e aplicar categoria em lote">
                  <span>Categorizar em massa</span>
                  ${pendingCatCount > 0 ? `<span class="arc-badge" style="margin-left:4px;height:18px;font-size:10.5px;padding:0 6px">${pendingCatCount}</span>` : ''}
                </button>
              `;
            })()}
          </div>

          ${(() => {
            const mainAccs = state.accounts.filter((a) => !a.isSubaccount);
            const subAccs = state.accounts.filter((a) => a.isSubaccount);
            const srcMap = state.receivedSchedules || {};
            const getEffectiveSourceId = (p) => srcMap[`src_${p.id}`] || p.accountId || '';
            const renderSourceSelect = (p) => {
              if (p.type === 'income') return '';
              const curSrc = getEffectiveSourceId(p);
              const curAcc = (state.accounts || []).find((a) => a.id === curSrc);
              const curLogoKey = curAcc ? (curAcc.bankId || curAcc.bank) : '';
              return `
                <button type="button" onclick="event.stopPropagation(); window.FinoraApp.openSourcePickerPopover(this, '${esc(p.id)}')" title="${curAcc ? `Origem prevista: ${esc(curAcc.name)} (clique para trocar)` : 'Definir banco de origem'}" aria-label="Definir banco de origem" style="height:28px;min-width:34px;padding:0 7px;border-radius:999px;border:1px solid var(--border-subtle);background:var(--surface);display:inline-flex;align-items:center;justify-content:center;gap:4px;cursor:pointer">
                  ${curAcc
                    ? Store.renderBankLogo(curLogoKey, 18, curAcc.customLogo)
                    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;color:var(--text-muted)"><path d="M3 21h18"/><path d="M3 10h18"/><path d="M5 6l7-3 7 3"/><path d="M4 10v11"/><path d="M20 10v11"/><path d="M8 14v3"/><path d="M12 14v3"/><path d="M16 14v3"/></svg>'}
                </button>
              `;
            };

            const renderRecBadges = (sources) => {
              if (!Array.isArray(sources) || sources.length === 0) return '';
              const map = {
                openfinance: { label: '✓ Open Finance', cls: 'arc-badge-info' },
                ofx: { label: '✓ Extrato OFX', cls: 'arc-badge-success' },
                csv: { label: '✓ Extrato CSV', cls: 'arc-badge-success' },
                pdf: { label: '✓ Extrato PDF', cls: 'arc-badge-success' },
              };
              return sources
                .map((s) => {
                  const meta = map[s] || { label: `✓ ${s}`, cls: 'arc-badge-success' };
                  return `<span class="arc-badge ${meta.cls}" style="height:19px;font-size:10.5px">${meta.label}</span>`;
                })
                .join('');
            };

            if (txViewMode === 'daily') {
              const m = getMetrics();
              let runningBal = Number(m.availableBalance) || 0;
              const byDay = {};
              const ensureDay = (iso) => {
                if (!byDay[iso]) byDay[iso] = { iso, items: [] };
                return byDay[iso];
              };

              predictedFiltered.forEach((p) => {
                const iso = p.date || `${txYM}-${String(p.day || 1).padStart(2, '0')}`;
                ensureDay(iso).items.push({ kind: 'pred', data: p });
              });
              confirmedFiltered.forEach((t) => {
                const iso = t.date || `${txYM}-01`;
                ensureDay(iso).items.push({ kind: 'tx', data: t });
              });

              const sortedDays = Object.keys(byDay).sort();
              const ptWeekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

              if (sortedDays.length === 0) {
                return `
                  <div class="empty-state" style="border:none;padding:28px 12px">
                    <h3>Nenhum lançamento neste mês</h3>
                    <p>Registre uma entrada, saída ou cadastre seu salário em Rendas para ver a previsão diária.</p>
                  </div>
                `;
              }

              return `
                <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:10px 12px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle);margin-bottom:12px;font-size:12.5px">
                  <span style="color:var(--text-secondary)">Saldo atual em contas correntes (base da projeção):</span>
                  <strong class="tabular" style="font-size:14px;color:var(--foreground)">${fmt(runningBal)}</strong>
                </div>
                <div class="daily-groups">
                  ${sortedDays.map((iso) => {
                    const group = byDay[iso];
                    const [yy, mm, dd] = iso.split('-').map(Number);
                    const wd = yy && mm && dd ? ptWeekdays[new Date(yy, mm - 1, dd).getDay()] : '';
                    let dayPredDelta = 0;
                    group.items.forEach((entry) => {
                      if (entry.kind === 'pred') {
                        const p = entry.data;
                        const srcId = getEffectiveSourceId(p);
                        const srcAcc = srcId ? state.accounts.find((a) => a.id === srcId) : null;
                        const isFromSub = Boolean(srcAcc && srcAcc.isSubaccount);
                        if (p.type === 'income') dayPredDelta = Store.round2(dayPredDelta + p.amount);
                        else if (!isFromSub) dayPredDelta = Store.round2(dayPredDelta - p.amount);
                      }
                    });
                    runningBal = Store.round2(runningBal + dayPredDelta);
                    return `
                      <div class="daily-group-card">
                        <div class="daily-group-head">
                          <span class="daily-group-date">Dia ${String(dd || 1).padStart(2, '0')}/${String(mm || 1).padStart(2, '0')} ${wd ? `· ${wd}` : ''}</span>
                          <div class="daily-group-bal">
                            <span>Saldo previsto:</span>
                            <strong class="tabular" style="color:${runningBal < 0 ? 'var(--danger)' : 'var(--foreground)'}">${fmt(runningBal)}</strong>
                          </div>
                        </div>
                        <div class="data-list" style="padding:4px 8px">
                          ${group.items.map((entry) => {
                            if (entry.kind === 'pred') {
                              const p = entry.data;
                              const isInc = p.type === 'income';
                              const srcId = getEffectiveSourceId(p);
                              const srcAcc = srcId ? state.accounts.find((a) => a.id === srcId) : null;
                              return `
                                <div class="data-row is-predicted">
                                  <div class="data-row-main">
                                    <span class="data-row-title">${fmtDescWithLogo(p.description)}</span>
                                    <span class="data-row-meta">
                                      <span class="arc-badge" style="height:19px;font-size:10.5px">Previsto</span>
                                      <span>${esc(p.category)}</span>
                                      ${srcAcc && srcAcc.isSubaccount ? `<span class="arc-badge arc-badge-info" style="height:19px;font-size:10.5px">Caixinha: ${esc(srcAcc.name)}</span>` : ''}
                                    </span>
                                  </div>
                                  <div class="data-row-right" style="flex-wrap:wrap;justify-content:flex-end">
                                    ${renderSourceSelect(p)}
                                    <span class="tabular ${isInc ? 'amount-pos' : 'amount-neg'}">${isInc ? '+' : '-'} ${fmt(p.amount)}</span>
                                    <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.confirmPredicted('${esc(p.id)}', '${txYM}')">
                                      ${isInc ? 'Recebido' : 'Pago'}
                                    </button>
                                  </div>
                                </div>
                              `;
                            }
                            const t = entry.data;
                            const cls = t.type === 'income' ? 'amount-pos' : t.type === 'expense' ? 'amount-neg' : 'amount-neu';
                            const sign = t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '⇄';
                            const bankLogoKey = getAccountOrCardLogo(t.accountId);
                            const accLabel = t.type === 'transfer' ? `${accountName(t.accountId)} → ${accountName(t.toAccountId)}` : accountName(t.accountId);
                            return `
                              <div class="data-row" style="display:flex;flex-direction:column;align-items:stretch;gap:6px;padding:11px 12px;cursor:pointer" title="Clique para editar este lançamento" onclick="window.FinoraApp.openModal('editTx', '${t.id}')">
                                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%">
                                  <span class="data-row-title" style="min-width:0;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(t.description)}">${fmtDescWithLogo(t.description)}</span>
                                  <span class="${cls} tabular" style="font-weight:600;font-size:14px;white-space:nowrap;flex-shrink:0">${sign} ${fmt(t.amount)}</span>
                                </div>
                                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;flex-wrap:wrap">
                                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;font-size:12px;color:var(--text-secondary)">
                                    <span style="display:inline-flex;align-items:center;gap:5px;color:var(--foreground);font-weight:500">
                                      ${bankLogoKey ? Store.renderBankLogo(bankLogoKey, 16) : ''}
                                      <span>${esc(accLabel)}</span>
                                    </span>
                                    <span style="opacity:0.45">·</span>
                                    <span>${esc(t.category || 'A identificar')}</span>
                                    ${renderRecBadges(t.reconciledSources)}
                                  </div>
                                  <div style="display:flex;align-items:center;gap:4px;flex-shrink:0" onclick="event.stopPropagation()">
                                    <button class="arc-btn arc-btn-ghost arc-btn-sm" style="height:24px;padding:0 8px;font-size:11.5px" onclick="window.FinoraApp.openModal('editTx', '${t.id}')">Editar</button>
                                    <button class="arc-btn arc-btn-ghost arc-btn-sm" style="height:24px;padding:0 6px;font-size:12px" onclick="window.FinoraApp.deleteTx('${t.id}')" title="Remover">×</button>
                                  </div>
                                </div>
                              </div>
                            `;
                          }).join('')}
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `;
            }

            return `
              <div id="tx-morph-list" class="data-list morph-list ${txViewMode === 'cards' ? 'is-cards' : ''} ${txSpacious ? 'is-spacious' : ''}">
                ${predictedFiltered.map((p) => {
                  const isInc = p.type === 'income';
                  const srcId = getEffectiveSourceId(p);
                  const predCard = p.cardId ? (state.cards || []).find((c) => c.id === p.cardId) : null;
                  const srcLogoKey = srcId
                    ? getAccountOrCardLogo(srcId)
                    : (predCard ? (predCard.bankId || predCard.bank || (predCard.linkedAccountId ? getAccountOrCardLogo(predCard.linkedAccountId) : null)) : null);
                  const srcLabel = srcId ? accountName(srcId) : (predCard ? predCard.name : '');
                  return `
                    <div class="data-row is-predicted" style="display:flex;flex-direction:column;align-items:stretch;gap:6px;padding:11px 12px" data-flip-id="pred_${esc(p.id)}">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%">
                        <span class="data-row-title" style="min-width:0;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(p.description)}">${fmtDescWithLogo(p.description)}</span>
                        <span class="tabular ${isInc ? 'amount-pos' : 'amount-neg'}" style="font-weight:600;font-size:14px;white-space:nowrap;flex-shrink:0">${isInc ? '+' : '-'} ${fmt(p.amount)}</span>
                      </div>
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;flex-wrap:wrap">
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;font-size:12px;color:var(--text-secondary)">
                          ${srcLabel ? `
                            <span style="display:inline-flex;align-items:center;gap:5px;color:var(--foreground);font-weight:500">
                              ${srcLogoKey ? Store.renderBankLogo(srcLogoKey, 16) : ''}
                              <span>${esc(srcLabel)}</span>
                            </span>
                            <span style="opacity:0.45">·</span>
                          ` : ''}
                          <span class="arc-badge" style="height:19px;font-size:10.5px">Previsto</span>
                          <span>Dia ${p.day}</span>
                          <span style="opacity:0.45">·</span>
                          <span>${esc(p.category || 'Geral')}</span>
                        </div>
                        <div style="display:flex;align-items:center;gap:4px;flex-shrink:0">
                          <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" style="width:28px;height:26px;padding:0;justify-content:center" onclick="window.FinoraApp.editPredicted('${esc(p.id)}')" title="Editar este lançamento previsto" aria-label="Editar">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" style="width:13.5px;height:13.5px"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                          </button>
                          <button class="arc-btn arc-btn-secondary arc-btn-sm" style="height:26px;font-size:11.5px" onclick="window.FinoraApp.confirmPredicted('${esc(p.id)}', '${txYM}')">
                            ${isInc ? 'Marcar recebido' : 'Marcar pago'}
                          </button>
                        </div>
                      </div>
                    </div>
                  `;
                }).join('')}

                ${confirmedFiltered.map((t) => {
                  const cls = t.type === 'income' ? 'amount-pos' : t.type === 'expense' ? 'amount-neg' : 'amount-neu';
                  const sign = t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '⇄';
                  const bankLogoKey = getAccountOrCardLogo(t.accountId);
                  const accLabel = t.type === 'transfer' ? `${accountName(t.accountId)} → ${accountName(t.toAccountId)}` : accountName(t.accountId);
                  return `
                    <div class="data-row" style="display:flex;flex-direction:column;align-items:stretch;gap:6px;padding:11px 12px;cursor:pointer" title="Clique para editar este lançamento" onclick="window.FinoraApp.openModal('editTx', '${t.id}')" data-flip-id="tx_${esc(t.id)}">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%">
                        <span class="data-row-title" style="min-width:0;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(t.description)}">${fmtDescWithLogo(t.description)}</span>
                        <span class="${cls} tabular" style="font-weight:600;font-size:14px;white-space:nowrap;flex-shrink:0">${sign} ${fmt(t.amount)}</span>
                      </div>
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;flex-wrap:wrap">
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;font-size:12px;color:var(--text-secondary)">
                          <span style="display:inline-flex;align-items:center;gap:5px;color:var(--foreground);font-weight:500">
                            ${bankLogoKey ? Store.renderBankLogo(bankLogoKey, 16) : ''}
                            <span>${esc(accLabel)}</span>
                          </span>
                          <span style="opacity:0.45">·</span>
                          <span class="mono" style="font-size:11.5px">${esc(fmtIsoDateBr(t.date) || t.date)}</span>
                          <span style="opacity:0.45">·</span>
                          <span>${esc(t.category || 'A identificar')}</span>
                          ${renderRecBadges(t.reconciledSources)}
                        </div>
                        <div style="display:flex;align-items:center;gap:4px;flex-shrink:0" onclick="event.stopPropagation()">
                          <button class="arc-btn arc-btn-ghost arc-btn-sm" style="height:24px;padding:0 8px;font-size:11.5px" onclick="window.FinoraApp.openModal('editTx', '${t.id}')">Editar</button>
                          <button class="arc-btn arc-btn-ghost arc-btn-sm" style="height:24px;padding:0 6px;font-size:12px" onclick="window.FinoraApp.deleteTx('${t.id}')" title="Remover">×</button>
                        </div>
                      </div>
                    </div>
                  `;
                }).join('')}

                ${predictedFiltered.length === 0 && confirmedFiltered.length === 0 ? `
                  <div class="empty-state" style="border:none;padding:28px 12px">
                    <h3>Nenhum lançamento ainda</h3>
                    <p>Registre uma entrada, saída ou cadastre seu salário em Rendas para ver as previsões aqui.</p>
                  </div>
                ` : ''}
              </div>
            `;
          })()}
        </section>
      </div>
    `;

    const txAccFilterEl = document.getElementById('tx-account-filter');
    if (txAccFilterEl) {
      txAccFilterEl.addEventListener('change', () => {
        txAccountFilter = txAccFilterEl.value || 'all';
        renderTransactions();
      });
    }

    const txSearchEl = document.getElementById('tx-search-input');
    if (txSearchEl) {
      txSearchEl.addEventListener('input', (e) => {
        txSearchQuery = e.target.value;
        const pos = e.target.selectionStart || txSearchQuery.length;
        renderTransactions();
        const nextInput = document.getElementById('tx-search-input');
        if (nextInput) {
          nextInput.focus();
          try { nextInput.setSelectionRange(pos, pos); } catch (_) {}
        }
      });
    }
    const txSearchClearEl = document.getElementById('tx-search-clear');
    if (txSearchClearEl) {
      txSearchClearEl.addEventListener('click', () => {
        txSearchQuery = '';
        renderTransactions();
        document.getElementById('tx-search-input')?.focus();
      });
    }

    const openStmtBtn = document.getElementById('btn-open-statement-from-tx');
    if (openStmtBtn) {
      openStmtBtn.addEventListener('click', () => {
        const mainAccs = (state.accounts || []).filter((a) => !a.isSubaccount);
        const targetId = (txAccountFilter && txAccountFilter !== 'all' && !String(txAccountFilter).startsWith('card:'))
          ? txAccountFilter
          : (mainAccs[0] ? mainAccs[0].id : (state.accounts[0] ? state.accounts[0].id : null));
        if (!targetId) {
          UI.toast('Cadastre uma conta bancária primeiro para ver o extrato.', 'warning');
          return;
        }
        openAccountStatement(targetId);
      });
    }

    const openBillsBtn = document.getElementById('btn-open-fixed-bills-modal');
    if (openBillsBtn) {
      const openFixedBillsDialog = (expandedBillId = null, expandedBillTab = null, showAllSlots = false, typeFilter = 'all') => {
        const rawStart = String((state.user && state.user.startMonth) || '').trim();
        const startIso = rawStart.length === 10 ? rawStart : rawStart.length === 7 ? `${rawStart}-01` : '';
        const viewedYm = `${txYear}-${String(txMonth + 1).padStart(2, '0')}`;
        const received = state.receivedSchedules || {};
        const visibleBills = (state.recurringBills || []).filter((b) => {
          if (b.oneOffDate) return false;
          if (!startIso) return true;
          const daysInM = new Date(txYear, txMonth + 1, 0).getDate();
          const dueD = Math.max(1, Math.min(daysInM, Number(b.dueDay) || 10));
          const billIso = `${viewedYm}-${String(dueD).padStart(2, '0')}`;
          return billIso >= startIso;
        });
        const expenseBillsCount = visibleBills.filter((b) => b.txType !== 'income').length;
        const incomeBillsCount = visibleBills.filter((b) => b.txType === 'income').length;
        const filteredBills = visibleBills.filter((b) => {
          if (typeFilter === 'expense') return b.txType !== 'income';
          if (typeFilter === 'income') return b.txType === 'income';
          return true;
        });

        const buildMonthSlots = (b) => {
          const slots = [];
          const skipped = Array.isArray(b.skippedMonths) ? b.skippedMonths : [];
          for (let off = -12; off <= 24; off++) {
            const d = new Date(txYear, txMonth + off, 1);
            const y = d.getFullYear();
            const m = d.getMonth();
            const ym = `${y}-${String(m + 1).padStart(2, '0')}`;
            const daysInM = new Date(y, m + 1, 0).getDate();
            const dueDay = Math.max(1, Math.min(daysInM, Number(b.dueDay) || 10));
            const dueIso = `${ym}-${String(dueDay).padStart(2, '0')}`;
            if (startIso && dueIso < startIso) continue;
            const isPaid = Boolean(received[`bill_paid_${b.id}_${ym}`] || received[`bill_${b.id}_${ym}`]);
            const isSkipped = skipped.includes(ym);
            slots.push({
              ym,
              label: `${MONTH_NAMES[m].slice(0, 3)}/${String(y).slice(2)}`,
              dueStr: `${String(dueDay).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}/${y}`,
              isCurrent: off === 0,
              isPaid,
              isSkipped,
            });
          }
          return slots;
        };

        const expenseBills = visibleBills.filter((b) => b.txType !== 'income');
        const incomeBills = visibleBills.filter((b) => b.txType === 'income');
        const totalExpFixed = Store.round2(expenseBills.reduce((s, b) => s + (Number(b.amount) || 0), 0));
        const totalIncFixed = Store.round2(incomeBills.reduce((s, b) => s + (Number(b.amount) || 0), 0));
        const netFixed = Store.round2(totalIncFixed - totalExpFixed);

        const renderBillCard = (b) => {
          const skipped = Array.isArray(b.skippedMonths) ? b.skippedMonths : [];
          const isSkippedNow = skipped.includes(viewedYm);
          const isPaidNow = Boolean(received[`bill_paid_${b.id}_${viewedYm}`] || received[`bill_${b.id}_${viewedYm}`]);
          const isExpanded = expandedBillId === b.id;
          const slots = buildMonthSlots(b);
          const nextPending = slots.find((s) => !s.isPaid && !s.isSkipped && s.ym >= viewedYm);
          const isIncomeBill = b.txType === 'income';
          const accentColor = isIncomeBill ? '#10b981' : '#ef4444';
          return `
            <div data-bill-card="${esc(b.id)}" style="border:1px solid var(--border);border-left:3.5px solid ${accentColor};border-radius:14px;padding:14px 16px;background:${isSkippedNow ? 'var(--surface-subtle)' : 'var(--bg-surface, var(--surface))'};box-shadow:0 2px 8px rgba(15,16,18,0.04);opacity:${isSkippedNow ? '0.72' : '1'};transition:border-color 0.15s ease">
              <div style="display:flex;flex-direction:column;gap:10px">
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:14px">
                  <div style="display:flex;flex-direction:column;gap:4px;min-width:0">
                    <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
                      <span style="font-size:14.5px;font-weight:700;color:var(--foreground)">${esc(b.name)}</span>
                      <span class="arc-badge ${isIncomeBill ? 'arc-badge-success' : ''}" style="height:20px;font-size:10.5px">${isIncomeBill ? 'Entrada' : 'Saída'}</span>
                      ${isPaidNow
                        ? `<span class="arc-badge arc-badge-success" style="height:20px;font-size:10.5px">${isIncomeBill ? 'Recebido' : 'Pago'}</span>`
                        : isSkippedNow
                          ? '<span class="arc-badge" style="height:20px;font-size:10.5px">Pulado este mês</span>'
                          : '<span class="arc-badge arc-badge-warning" style="height:20px;font-size:10.5px">Pendente</span>'}
                    </div>
                    <div style="font-size:12px;color:var(--text-secondary)">
                      Dia ${b.dueDay}${b.businessDaysOnly !== false ? ' (dia útil)' : ''} · ${esc(b.category)} · ${esc(accountName(b.accountId))}${nextPending ? ` · Próx.: ${nextPending.dueStr}` : ''}
                    </div>
                  </div>
                  <span class="tabular ${isIncomeBill ? 'amount-pos' : ''}" style="font-weight:700;font-size:15.5px;white-space:nowrap;color:${isIncomeBill ? '#10b981' : 'var(--foreground)'}">${isIncomeBill ? '+ ' : '- '}${fmt(b.amount)}</span>
                </div>
                <div style="display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--border-subtle)">
                  <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm js-bill-toggle-detail" data-bill-id="${esc(b.id)}">${isExpanded ? 'Ocultar parcelas' : 'Parcelas'}</button>
                  ${!isPaidNow && !isIncomeBill ? `<button type="button" class="arc-btn arc-btn-secondary arc-btn-sm js-bill-skip-month" data-bill-id="${esc(b.id)}" data-ym="${viewedYm}">${isSkippedNow ? 'Reativar mês' : 'Não pagar este mês'}</button>` : ''}
                  <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" onclick="window.FinoraApp.openModal('editBill', '${b.id}')">Editar</button>
                  ${!isPaidNow && !isSkippedNow ? `<button type="button" class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.payBill('${b.id}')">${isIncomeBill ? 'Receber' : 'Pagar'}</button>` : ''}
                </div>
              </div>
              ${isExpanded ? (() => {
                const pendingSlots = slots.filter((s) => !s.isPaid);
                const paidSlots = slots.filter((s) => s.isPaid);
                const activeCol = expandedBillTab === 'paid' ? 'paid' : 'pending';
                const showPending = activeCol === 'pending';
                const showPaid = activeCol === 'paid';
                const visPending = showAllSlots ? pendingSlots : pendingSlots.slice(0, 10);
                const visPaid = showAllSlots ? paidSlots : paidSlots.slice(0, 10);
                return `
                  <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:8px">
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                      <button type="button" class="js-bill-col-toggle" data-bill-id="${esc(b.id)}" data-col="pending" style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-radius:10px;border:1px solid ${showPending ? '#0F1012' : 'var(--border)'};background:${showPending ? '#0F1012' : 'var(--surface-subtle)'};color:${showPending ? '#FFFFFF' : 'var(--foreground)'};font-size:12px;font-weight:600;cursor:pointer">
                        <span>Pendentes (${pendingSlots.length})</span>
                        <span>${showPending ? '●' : '○'}</span>
                      </button>
                      <button type="button" class="js-bill-col-toggle" data-bill-id="${esc(b.id)}" data-col="paid" style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-radius:10px;border:1px solid ${showPaid ? '#0F1012' : 'var(--border)'};background:${showPaid ? '#0F1012' : 'var(--surface-subtle)'};color:${showPaid ? '#FFFFFF' : 'var(--foreground)'};font-size:12px;font-weight:600;cursor:pointer">
                        <span>${isIncomeBill ? 'Recebidas' : 'Pagas'} (${paidSlots.length})</span>
                        <span>${showPaid ? '●' : '○'}</span>
                      </button>
                    </div>
                    <div style="max-height:220px;overflow-y:auto;scrollbar-width:thin;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle);padding:4px 10px">
                    ${showPending ? `
                      <div style="display:flex;flex-direction:column">
                        ${visPending.length ? visPending.map((s) => `
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 2px;border-bottom:1px solid var(--border-subtle);font-size:12.5px">
                            <div style="display:flex;align-items:center;gap:8px;min-width:0">
                              <strong style="color:${s.isSkipped ? 'var(--text-muted)' : 'var(--foreground)'};text-decoration:${s.isSkipped ? 'line-through' : 'none'}">${s.label}</strong>
                              <span style="font-size:11.5px;color:var(--text-muted)">Venc.: ${s.dueStr}</span>
                              ${s.isSkipped ? '<span style="font-size:11px;color:var(--text-muted)">(Pulado)</span>' : ''}
                            </div>
                            ${!isIncomeBill ? `<button type="button" class="arc-btn arc-btn-ghost arc-btn-sm js-bill-skip-month" data-bill-id="${esc(b.id)}" data-ym="${s.ym}" style="height:24px;font-size:11px;padding:0 8px">${s.isSkipped ? 'Reativar' : 'Não pagar'}</button>` : ''}
                          </div>
                        `).join('') : '<div style="font-size:12px;color:var(--text-muted);padding:10px 4px;text-align:center">Nenhuma parcela pendente.</div>'}
                        ${pendingSlots.length > 10 ? `
                          <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm js-bill-more-slots" data-bill-id="${esc(b.id)}" data-col="pending" style="margin:6px auto;font-size:11.5px">
                            ${showAllSlots ? 'Mostrar menos ▴' : `Visualizar mais (+${pendingSlots.length - 10}) ▾`}
                          </button>
                        ` : ''}
                      </div>
                    ` : ''}
                    ${showPaid ? `
                      <div style="display:flex;flex-direction:column">
                        ${visPaid.length ? visPaid.map((s) => `
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 2px;border-bottom:1px solid var(--border-subtle);font-size:12.5px">
                            <div style="display:flex;align-items:center;gap:8px;min-width:0">
                              <strong>${s.label}</strong>
                              <span style="font-size:11.5px;color:var(--text-muted)">Venc.: ${s.dueStr}</span>
                            </div>
                            <span style="font-size:11.5px;font-weight:600;color:var(--success)">${isIncomeBill ? 'Recebido' : 'Pago'}</span>
                          </div>
                        `).join('') : `<div style="font-size:12px;color:var(--text-muted);padding:10px 4px;text-align:center">Nenhuma parcela ${isIncomeBill ? 'recebida' : 'paga'} registrada.</div>`}
                        ${paidSlots.length > 10 ? `
                          <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm js-bill-more-slots" data-bill-id="${esc(b.id)}" data-col="paid" style="margin:6px auto;font-size:11.5px">
                            ${showAllSlots ? 'Mostrar menos ▴' : `Visualizar mais (+${paidSlots.length - 10}) ▾`}
                          </button>
                        ` : ''}
                      </div>
                    ` : ''}
                    </div>
                  </div>
                `;
              })() : ''}
            </div>
          `;
        };

        const billsContentHtml = typeFilter === 'all'
          ? `
            ${expenseBills.length > 0 ? `
              <div style="display:flex;flex-direction:column;gap:10px">
                <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);padding:2px 2px 0">Saídas fixas (${expenseBills.length})</div>
                ${expenseBills.map(renderBillCard).join('')}
              </div>
            ` : ''}
            ${incomeBills.length > 0 ? `
              <div style="display:flex;flex-direction:column;gap:10px;${expenseBills.length > 0 ? 'margin-top:8px;padding-top:14px;border-top:1px dashed var(--border)' : ''}">
                <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#10b981;padding:2px 2px 0">Entradas fixas (${incomeBills.length})</div>
                ${incomeBills.map(renderBillCard).join('')}
              </div>
            ` : ''}
          `
          : filteredBills.map(renderBillCard).join('');

        const prevScrollTop = document.getElementById('fixed-bills-scroll-box')?.scrollTop || 0;

        showModal(`
          <div class="arc-dialog-head">
            <div>
              <h3 class="arc-dialog-title">Contas fixas &amp; recorrentes</h3>
              <p class="arc-dialog-desc">${MONTH_NAMES[txMonth]} ${txYear} · Gerencie suas entradas e saídas recorrentes</p>
            </div>
            <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:14px">
            <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
              <div style="font-size:11px;color:var(--text-muted)">Saídas fixas</div>
              <div class="tabular amount-neg" style="font-size:14.5px;font-weight:700;margin-top:2px">- ${fmt(totalExpFixed)}</div>
            </div>
            <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
              <div style="font-size:11px;color:var(--text-muted)">Entradas fixas</div>
              <div class="tabular amount-pos" style="font-size:14.5px;font-weight:700;margin-top:2px">+ ${fmt(totalIncFixed)}</div>
            </div>
            <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
              <div style="font-size:11px;color:var(--text-muted)">Líquido fixo</div>
              <div class="tabular" style="font-size:14.5px;font-weight:700;margin-top:2px;color:${netFixed >= 0 ? '#10b981' : '#ef4444'}">${netFixed >= 0 ? '+' : '-'} ${fmt(Math.abs(netFixed))}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px">
            <div class="arc-tabs" style="width:fit-content">
              <button type="button" class="arc-tab js-bill-type-tab ${typeFilter === 'all' ? 'is-active' : ''}" data-bill-type="all">Todas (${visibleBills.length})</button>
              <button type="button" class="arc-tab js-bill-type-tab ${typeFilter === 'expense' ? 'is-active' : ''}" data-bill-type="expense">Saídas (${expenseBillsCount})</button>
              <button type="button" class="arc-tab js-bill-type-tab ${typeFilter === 'income' ? 'is-active' : ''}" data-bill-type="income">Entradas (${incomeBillsCount})</button>
            </div>
          </div>
          <div id="fixed-bills-scroll-box" style="max-height:58vh;overflow-y:auto;scrollbar-width:none;margin-bottom:12px;display:flex;flex-direction:column;gap:12px">
            ${filteredBills.length ? billsContentHtml : `
              <div class="empty-state" style="padding:28px 16px">
                <h3>Nenhuma conta fixa neste filtro</h3>
                <p>Cadastre aluguel, internet, assinaturas ou entradas recorrentes para acompanhar automaticamente todo mês.</p>
              </div>
            `}
          </div>
          <div class="arc-dialog-foot">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Fechar</button>
            <button type="button" class="arc-btn arc-btn-primary arc-btn-sm" id="btn-modal-new-bill">+ Nova conta fixa</button>
          </div>
        `);

        const fbDialog = document.querySelector('#modal-root .arc-dialog');
        if (fbDialog) {
          fbDialog.style.maxWidth = '760px';
          fbDialog.style.width = '94vw';
        }
        const scrollBox = document.getElementById('fixed-bills-scroll-box');
        if (scrollBox) {
          scrollBox.scrollTop = prevScrollTop;
          if (expandedBillId) {
            const expCard = scrollBox.querySelector(`[data-bill-card="${expandedBillId}"]`);
            if (expCard) expCard.scrollIntoView({ block: 'nearest' });
          }
        }

        document.querySelectorAll('.js-bill-type-tab').forEach((btn) => {
          btn.addEventListener('click', () => {
            openFixedBillsDialog(null, null, false, btn.dataset.billType || 'all');
          });
        });

        document.querySelectorAll('.js-bill-toggle-detail').forEach((btn) => {
          btn.addEventListener('click', () => {
            const bid = btn.dataset.billId;
            openFixedBillsDialog(expandedBillId === bid ? null : bid, 'pending', false, typeFilter);
          });
        });

        document.querySelectorAll('.js-bill-col-toggle').forEach((btn) => {
          btn.addEventListener('click', () => {
            const bid = btn.dataset.billId;
            const col = btn.dataset.col;
            openFixedBillsDialog(bid, col, false, typeFilter);
          });
        });

        document.querySelectorAll('.js-bill-more-slots').forEach((btn) => {
          btn.addEventListener('click', () => {
            openFixedBillsDialog(btn.dataset.billId, btn.dataset.col, !showAllSlots, typeFilter);
          });
        });

        document.querySelectorAll('.js-bill-skip-month').forEach((btn) => {
          btn.addEventListener('click', () => {
            const bid = btn.dataset.billId;
            const targetYm = btn.dataset.ym;
            const bill = (state.recurringBills || []).find((x) => x.id === bid);
            if (!bill) return;
            if (!Array.isArray(bill.skippedMonths)) bill.skippedMonths = [];
            const idx = bill.skippedMonths.indexOf(targetYm);
            if (idx >= 0) {
              bill.skippedMonths.splice(idx, 1);
              UI.toast(`Conta reativada para ${targetYm.slice(5, 7)}/${targetYm.slice(0, 4)}.`, 'success');
            } else {
              bill.skippedMonths.push(targetYm);
              UI.toast(`Conta removida dos lançamentos de ${targetYm.slice(5, 7)}/${targetYm.slice(0, 4)}.`, 'success');
            }
            saveAndRender();
            openFixedBillsDialog(expandedBillId, expandedBillTab, showAllSlots, typeFilter);
          });
        });

        const newBillBtn = document.getElementById('btn-modal-new-bill');
        if (newBillBtn) {
          newBillBtn.addEventListener('click', () => {
            openModal('bill');
          });
        }
      };

      openBillsBtn.addEventListener('click', () => openFixedBillsDialog(null, null, false, 'all'));
    }
  }

  // 3. INCOME, WORK SCHEDULE, ABSENCES (DSR) & HOLERITE
  function normalizeHoleriteMonth(h) {
    if (h && /^\d{4}-\d{2}$/.test(String(h.month || ''))) return h.month;
    const comp = String((h && h.competence) || '');
    const m1 = comp.match(/\b(0?[1-9]|1[0-2])\s*\/\s*(20\d{2})\b/);
    if (m1) return `${m1[2]}-${String(m1[1]).padStart(2, '0')}`;
    const norm = comp.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const map = {
      janeiro: '01', jan: '01', fevereiro: '02', fev: '02', marco: '03', mar: '03',
      abril: '04', abr: '04', maio: '05', mai: '05', junho: '06', jun: '06',
      julho: '07', jul: '07', agosto: '08', ago: '08', setembro: '09', set: '09',
      outubro: '10', out: '10', novembro: '11', nov: '11', dezembro: '12', dez: '12',
    };
    const m2 = norm.match(/\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[\s\/-]+(20\d{2})\b/);
    if (m2 && map[m2[1]]) return `${m2[2]}-${map[m2[1]]}`;
    return `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
  }

  function renderHoleritesDetail() {
    const holYM = `${holYear}-${String(holMonth + 1).padStart(2, '0')}`;
    const allHols = (state.holerites || []).map((h) => ({ ...h, month: normalizeHoleriteMonth(h) }));

    // Unique months that have holerites, sorted desc
    const monthCounts = new Map();
    allHols.forEach((h) => {
      monthCounts.set(h.month, (monthCounts.get(h.month) || 0) + 1);
    });
    const monthsWithData = Array.from(monthCounts.entries()).sort((a, b) => b[0].localeCompare(a[0]));

    const monthHols = allHols.filter((h) => h.month === holYM);
    const filteredHols = monthHols.filter((h) => {
      if (holIncomeFilter === 'all') return true;
      return h.incomeId === holIncomeFilter;
    });

    const totalGross = Store.round2(filteredHols.reduce((s, h) => s + (Number(h.gross) || 0), 0));
    const totalBonus = Store.round2(filteredHols.reduce((s, h) => s + (Number(h.bonus) || 0), 0));
    const totalAdv = Store.round2(filteredHols.reduce((s, h) => s + (Number(h.advance) || 0), 0));
    const totalInss = Store.round2(filteredHols.reduce((s, h) => s + (Number(h.inss) || 0), 0));
    const totalIrrf = Store.round2(filteredHols.reduce((s, h) => s + (Number(h.irrf) || 0), 0));
    const totalVt = Store.round2(filteredHols.reduce((s, h) => s + (Number(h.vt) || 0), 0));
    const totalLoan = Store.round2(filteredHols.reduce((s, h) => s + (Number(h.cltLoan) || 0), 0));
    const totalAbs = Store.round2(filteredHols.reduce((s, h) => s + (Number(h.absences) || 0), 0));
    const totalOther = Store.round2(filteredHols.reduce((s, h) => s + (Number(h.otherDiscounts) || 0), 0));
    const totalDiscounts = Store.round2(totalInss + totalIrrf + totalVt + totalLoan + totalAbs + totalOther);
    const totalNet = Store.round2(filteredHols.reduce((s, h) => s + (Number(h.net) || 0), 0));
    const advCount = filteredHols.filter((h) => h.kind === 'advance').length;
    const salCount = filteredHols.length - advCount;

    const jobLabelOf = (h) => {
      if (h.incomeId) {
        const inc = state.incomes.find((i) => i.id === h.incomeId);
        if (inc) return inc.company || inc.name;
      }
      return h.company || 'Sem trabalho vinculado';
    };

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <button class="arc-btn arc-btn-secondary arc-btn-sm" type="button" onclick="window.FinoraApp.closeHoleritesDetail()">← Voltar para Rendas</button>
          <div>
            <h2 style="font-size:1.25rem;font-weight:500;margin:0">Detalhamento de Holerites</h2>
            <p style="font-size:12.5px;color:var(--text-secondary);margin-top:2px">Compilado mensal de todos os holerites anexados (adiantamentos e salários)</p>
          </div>
        </div>
        <button class="arc-btn arc-btn-primary arc-btn-sm" type="button" onclick="window.FinoraApp.openModal('holerite', '${holIncomeFilter !== 'all' ? holIncomeFilter : ''}')">+ Anexar / Interpretar Holerite</button>
      </div>

      <section class="arc-card" style="padding:14px 18px;display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
          <div class="cal-month-nav">
            <button class="arc-btn arc-btn-secondary arc-btn-sm arc-btn-icon" type="button" onclick="window.FinoraApp.shiftHolMonth(-1)" aria-label="Mês anterior">‹</button>
            <div class="cal-month-label">${MONTH_NAMES[holMonth]} ${holYear}</div>
            <button class="arc-btn arc-btn-secondary arc-btn-sm arc-btn-icon" type="button" onclick="window.FinoraApp.shiftHolMonth(1)" aria-label="Próximo mês">›</button>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <button type="button" class="arc-btn ${holIncomeFilter === 'all' ? 'arc-btn-primary' : 'arc-btn-secondary'} arc-btn-sm" onclick="window.FinoraApp.setHolIncomeFilter('all')">Todos os trabalhos</button>
            ${state.incomes.map((inc) => `
              <button type="button" class="arc-btn ${holIncomeFilter === inc.id ? 'arc-btn-primary' : 'arc-btn-secondary'} arc-btn-sm" onclick="window.FinoraApp.setHolIncomeFilter('${inc.id}')">
                ${esc(inc.company || inc.name)}
              </button>
            `).join('')}
          </div>
        </div>

        ${monthsWithData.length > 0 ? `
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--border-subtle)">
            <span style="font-size:11.5px;color:var(--text-muted);margin-right:4px">Meses com holerite:</span>
            ${monthsWithData.slice(0, 12).map(([ym, cnt]) => `
              <button type="button" class="arc-btn ${ym === holYM ? 'arc-btn-primary' : 'arc-btn-ghost'} arc-btn-sm" style="height:26px;font-size:11.5px" onclick="window.FinoraApp.setHolYM('${ym}')">
                ${formatYMName(ym)} (${cnt})
              </button>
            `).join('')}
          </div>
        ` : ''}
      </section>

      <section class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label"><span>Total Líquido (${MONTH_NAMES[holMonth].slice(0, 3)})</span><span class="arc-badge arc-badge-success">${filteredHols.length} holerite(s)</span></div>
          <div class="kpi-value tabular" style="color:var(--success)">${fmt(totalNet)}</div>
          <div class="kpi-sub">${salCount} salário(s) · ${advCount} adiantamento(s)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Total Bruto + Extras</span></div>
          <div class="kpi-value tabular">${fmt(Store.round2(totalGross + totalBonus))}</div>
          <div class="kpi-sub">Base ${fmt(totalGross)} · Extras ${fmt(totalBonus)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Total de Descontos</span></div>
          <div class="kpi-value tabular amount-neg">${fmt(totalDiscounts)}</div>
          <div class="kpi-sub">INSS ${fmt(totalInss)} · IRRF ${fmt(totalIrrf)}${totalLoan > 0 ? ` · Consignado ${fmt(totalLoan)}` : ''}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Desc. Adiantamentos</span></div>
          <div class="kpi-value tabular">${fmt(totalAdv)}</div>
          <div class="kpi-sub">${totalVt > 0 ? `VT ${fmt(totalVt)}` : 'VT R$ 0,00'}${totalAbs > 0 ? ` · Faltas ${fmt(totalAbs)}` : ''}</div>
        </div>
      </section>

      ${filteredHols.length > 0 && totalDiscounts > 0 ? `
        <section class="arc-card" style="padding:16px 20px">
          <h3 class="card-title" style="margin-bottom:10px">Compilado de descontos em ${MONTH_NAMES[holMonth]} ${holYear}</h3>
          <div class="payroll-breakdown">
            ${totalInss > 0 ? `<div class="payroll-line"><span>INSS</span><span class="tabular amount-neg">- ${fmt(totalInss)}</span></div>` : ''}
            ${totalIrrf > 0 ? `<div class="payroll-line"><span>IRRF</span><span class="tabular amount-neg">- ${fmt(totalIrrf)}</span></div>` : ''}
            ${totalVt > 0 ? `<div class="payroll-line"><span>Vale Transporte</span><span class="tabular amount-neg">- ${fmt(totalVt)}</span></div>` : ''}
            ${totalLoan > 0 ? `<div class="payroll-line"><span>Empréstimo Consignado CLT</span><span class="tabular amount-neg">- ${fmt(totalLoan)}</span></div>` : ''}
            ${totalAbs > 0 ? `<div class="payroll-line"><span>Faltas / DSR</span><span class="tabular amount-neg">- ${fmt(totalAbs)}</span></div>` : ''}
            ${totalOther > 0 ? `<div class="payroll-line"><span>Outros descontos</span><span class="tabular amount-neg">- ${fmt(totalOther)}</span></div>` : ''}
            <div class="payroll-line is-total"><span>Total de descontos</span><span class="tabular amount-neg">- ${fmt(totalDiscounts)}</span></div>
          </div>
        </section>
      ` : ''}

      <section class="arc-card">
        <div class="card-head">
          <div>
            <h3 class="card-title">Holerites registrados em ${MONTH_NAMES[holMonth]} ${holYear}</h3>
            <p class="card-sub">Você pode registrar mais de um holerite no mesmo mês (ex.: adiantamento + salário ou múltiplos trabalhos)</p>
          </div>
        </div>
        <div class="data-list">
          ${filteredHols.map((h) => {
            const isAdv = h.kind === 'advance';
            const totalHDesc = Store.round2((Number(h.inss) || 0) + (Number(h.irrf) || 0) + (Number(h.vt) || 0) + (Number(h.cltLoan) || 0) + (Number(h.absences) || 0) + (Number(h.otherDiscounts) || 0));
            return `
              <div class="data-row" style="flex-direction:column;align-items:stretch;gap:8px">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                  <div class="data-row-main">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                      <span class="data-row-title">${esc(jobLabelOf(h))}</span>
                      <span class="arc-badge ${isAdv ? 'arc-badge-info' : ''}">${isAdv ? 'Adiantamento' : 'Salário Mensal'}</span>
                      ${h.beforeStartDate
                        ? '<span class="arc-badge">Histórico · fora do saldo</span>'
                        : h.applyToPrediction !== false
                        ? '<span class="arc-badge arc-badge-success">Previsão ajustada</span>'
                        : ''}
                      ${h.fileName ? `<span class="arc-badge" style="font-size:11px">PDF: ${esc(h.fileName)}</span>` : ''}
                    </div>
                    <span class="data-row-meta">
                      Bruto ${fmt(h.gross)}${(Number(h.bonus) || 0) > 0 ? ` + Extras ${fmt(h.bonus)}` : ''} · Descontos ${fmt(totalHDesc)}${(Number(h.advance) || 0) > 0 ? ` · Desc. Adiant. ${fmt(h.advance)}` : ''}
                    </span>
                  </div>
                  <div class="data-row-right">
                    <span class="tabular amount-pos" style="font-weight:600;font-size:15px">${fmt(h.net)}</span>
                    <button class="arc-btn arc-btn-ghost arc-btn-sm" type="button" onclick="window.FinoraApp.deleteHolerite('${h.id}')" title="Remover holerite">×</button>
                  </div>
                </div>
              </div>
            `;
          }).join('') || `
            <div class="empty-state" style="padding:28px 16px">
              <h3>Nenhum holerite registrado em ${MONTH_NAMES[holMonth]} ${holYear}</h3>
              <p>Anexe o PDF do seu holerite (mesmo de meses anteriores ao início do controle) para montar o compilado mensal aqui.</p>
              <button class="arc-btn arc-btn-primary arc-btn-sm" type="button" onclick="window.FinoraApp.openModal('holerite', '${holIncomeFilter !== 'all' ? holIncomeFilter : ''}')">+ Anexar PDF do Holerite</button>
            </div>
          `}
        </div>
      </section>
    `;
  }

  function renderIncome() {
    if (showHoleritesDetail) {
      renderHoleritesDetail();
      return;
    }

    const m = getMetrics();
    const holCount = (state.holerites || []).length;

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div style="display:flex;align-items:center;gap:8px">
          <h2 style="font-size:1.25rem;font-weight:500;margin:0">Fontes de renda &amp; Folha automática</h2>
          <span class="help-tip-wrap">
            <button type="button" class="help-tip-btn" id="btn-income-help" aria-label="Sobre as fontes de renda" aria-expanded="false">?</button>
            <div class="help-tip-pop" id="income-help-pop" role="tooltip">
              Tudo que você cadastra aqui gera automaticamente os lançamentos previstos (adiantamento e líquido) na aba Lançamentos.
            </div>
          </span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="arc-btn arc-btn-secondary arc-btn-sm" type="button" onclick="window.FinoraApp.openModal('vacation')" ${state.incomes.length === 0 ? 'disabled' : ''}>🌴 Férias</button>
          <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('holerite')">Interpretar Holerite</button>
          <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('income')">+ Nova Renda</button>
        </div>
      </div>

      ${m.payrolls.length === 0 ? `
        <div class="empty-state">
          <h3>Nenhuma fonte de renda cadastrada</h3>
          <p>Cadastre seu emprego CLT (com adiantamento dia 15, INSS, escala e DSR), estágio ou freelancer. Os valores previstos vão aparecer automaticamente nos lançamentos.</p>
          <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('income')">+ Cadastrar primeira fonte de renda</button>
        </div>
      ` : `
        <div class="grid-2">
          ${m.payrolls.map(({ income, calc }) => {
            const myAbs = state.absences.filter((a) => a.incomeId === income.id);
            return `
              <article class="arc-card">
                <div class="card-head">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                      <h3 class="card-title">${esc(income.name)}</h3>
                      <span class="arc-badge">${esc(income.type)}</span>
                    </div>
                    <p class="card-sub">${esc(income.company || 'Autônomo')} · Valor/dia: <strong class="tabular">${fmt(calc.dailyRate)}</strong></p>
                  </div>
                  <div class="arc-dropdown">
                    <button class="arc-dropdown-trigger" type="button" aria-haspopup="menu" aria-expanded="false">
                      <span>Ações</span>
                      <svg class="arc-dropdown-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m6 9 6 6 6-6"/></svg>
                    </button>
                    <div class="arc-dropdown-menu" role="menu">
                      <button class="arc-dropdown-item" type="button" onclick="window.FinoraApp.openModal('editIncome', '${income.id}')">Editar fonte de renda</button>
                      <button class="arc-dropdown-item" type="button" onclick="window.FinoraApp.openModal('schedule', '${income.id}')">Editar escala &amp; horário</button>
                      <button class="arc-dropdown-item" type="button" onclick="window.FinoraApp.openModal('absence', '${income.id}')">Registrar falta (DSR)</button>
                      <button class="arc-dropdown-item" type="button" onclick="window.FinoraApp.openModal('holerite', '${income.id}')">Registrar holerite</button>
                      <div class="arc-dropdown-sep"></div>
                      <button class="arc-dropdown-item is-danger" type="button" onclick="window.FinoraApp.deleteIncome('${income.id}')">Excluir fonte</button>
                    </div>
                  </div>
                </div>

                <div class="payroll-breakdown">
                  <div class="payroll-line">
                    <span>Salário / Renda Bruta</span>
                    <span class="tabular" style="font-weight:500">${fmt(calc.gross)}</span>
                  </div>
                  ${income.type === 'CLT' && income.hasAdvance ? `
                    <div class="payroll-line">
                      <span>Adiantamento (${income.advancePercent}% no dia ${calc.advanceDay})</span>
                      <span class="tabular amount-pos">${fmt(calc.advanceAmount)}</span>
                    </div>
                  ` : ''}
                  ${income.type === 'CLT' ? `
                    <div class="payroll-line">
                      <span>INSS (tabela progressiva)</span>
                      <span class="tabular amount-neg">- ${fmt(calc.inss)}</span>
                    </div>
                    <div class="payroll-line">
                      <span>IRRF estimado</span>
                      <span class="tabular amount-neg">- ${fmt(calc.irrf)}</span>
                    </div>
                  ` : ''}
                  ${calc.vtDiscount > 0 ? `
                    <div class="payroll-line">
                      <span>Vale Transporte</span>
                      <span class="tabular amount-neg">- ${fmt(calc.vtDiscount)}</span>
                    </div>
                  ` : ''}
                  ${calc.cltLoanDiscount > 0 ? `
                    <div class="payroll-line">
                      <span>Empréstimo CLT vinculado (${calc.linkedLoans.length})</span>
                      <span class="tabular amount-neg">- ${fmt(calc.cltLoanDiscount)}</span>
                    </div>
                  ` : ''}
                  ${calc.absenceDiscount > 0 ? `
                    <div class="payroll-line">
                      <span>Faltas (${calc.absenceDays}d) + DSR (${calc.dsrDays}d)</span>
                      <span class="tabular amount-neg">- ${fmt(calc.absenceDiscount)}</span>
                    </div>
                  ` : ''}
                  <div class="payroll-line is-total">
                    <span>Líquido total do mês</span>
                    <span class="tabular amount-pos">${fmt(calc.netMonthly)}</span>
                  </div>
                  ${income.type === 'CLT' && income.hasAdvance ? `
                    <div class="payroll-line" style="font-size:12.5px;color:var(--text-secondary)">
                      <span>Restante líquido previsto (dia ${calc.payDay})</span>
                      <span class="tabular" style="font-weight:600;color:var(--foreground)">${fmt(calc.endOfMonthNet)}</span>
                    </div>
                  ` : ''}
                </div>

                <div style="margin-top:14px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12.5px;color:var(--text-secondary)">
                  <span class="arc-badge">Escala ${esc(income.scheduleType)}</span>
                  <span class="arc-badge">${esc(income.shiftStart)} às ${esc(income.shiftEnd)}</span>
                  <span class="arc-badge">${income.dayOffMode === 'fixa' ? 'Folgas: ' + ((income.daysOff || []).join(', ') || 'Fixas') : 'Folgas alternadas'}</span>
                  ${income.accountId ? `<span class="arc-badge">Cai em: ${esc(accountName(income.accountId))}</span>` : ''}
                  <button class="arc-btn arc-btn-ghost arc-btn-sm" style="margin-left:auto" onclick="window.FinoraApp.openScheduleFor('${income.id}')">Calendário do mês →</button>
                </div>

                ${myAbs.length > 0 ? `
                  <div class="subaccount-list">
                    <div style="font-size:12px;font-weight:500;color:var(--text-secondary)">Faltas lançadas neste mês</div>
                    ${myAbs.map((a) => `
                      <div class="subaccount-pill">
                        <div>
                          <div style="font-size:13px;font-weight:500">${esc(a.date)} · ${a.type === 'unjustified' ? 'Sem justificativa (Dia + DSR)' : a.type === 'half' ? 'Meio período' : 'Justificada'}</div>
                          <div style="font-size:12px;color:var(--text-muted)">${esc(a.note || 'Sem observação')}</div>
                        </div>
                        <button class="arc-btn arc-btn-ghost arc-btn-sm" onclick="window.FinoraApp.deleteAbsence('${a.id}')">Remover</button>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </article>
            `;
          }).join('')}
        </div>
      `}

      <section class="arc-card" id="holerites-confirmed-card">
        <div class="card-head" style="margin-bottom:14px">
          <div>
            <h3 class="card-title">Holerites confirmados</h3>
            <p class="card-sub">Histórico mês a mês de holerites interpretados e revisados</p>
          </div>
          <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('holerite')">+ Interpretar Holerite</button>
        </div>
        <div id="hol-hist-nav" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid var(--border-subtle)"></div>
        <div id="hol-hist-body"></div>
      </section>
    `;

    // Seed Concentrix admission & 2025/2026 compulsory vacations once if user has Concentrix and no vacations yet
    state.vacations = Array.isArray(state.vacations) ? state.vacations : [];
    const cnxInc = (state.incomes || []).find((i) => /concentrix/i.test(String(i.company || i.name || '')));
    if (cnxInc) {
      let seeded = false;
      if (!cnxInc.admissionDate) {
        cnxInc.admissionDate = '2023-06-01';
        cnxInc.vacationMode = 'compulsory';
        seeded = true;
      }
      if (state.vacations.length === 0) {
        state.vacations.push(
          {
            id: Store.uid('vac'),
            incomeId: cnxInc.id,
            company: cnxInc.company || cnxInc.name || 'Concentrix',
            startDate: '2025-04-28',
            endDate: '2025-05-27',
            returnDate: '2025-05-28',
            acqStart: '2023-06-01',
            acqEnd: '2024-05-31',
            days: 30,
            compulsory: true,
          },
          {
            id: Store.uid('vac'),
            incomeId: cnxInc.id,
            company: cnxInc.company || cnxInc.name || 'Concentrix',
            startDate: '2026-04-28',
            endDate: '2026-05-27',
            returnDate: '2026-05-28',
            acqStart: '2024-06-01',
            acqEnd: '2025-05-31',
            days: 30,
            compulsory: true,
          }
        );
        seeded = true;
      }
      if (seeded) {
        if (typeof Store.saveState === 'function') Store.saveState(state);
        if (typeof scheduleCloudSave === 'function') scheduleCloudSave();
      }
    }

    // Helper: compute proportional vacation shading [startPct, endPct] within a given year/month
    function getVacationMonthSpan(year, monthIdx) {
      const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
      const mStart = new Date(year, monthIdx, 1);
      const mEnd = new Date(year, monthIdx, daysInMonth);
      for (const v of (state.vacations || [])) {
        if (!v.startDate || !v.endDate) continue;
        const vs = new Date(`${v.startDate}T00:00:00`);
        const ve = new Date(`${v.endDate}T23:59:59`);
        if (ve < mStart || vs > mEnd) continue;
        const effStartDay = vs > mStart ? vs.getDate() : 1;
        const effEndDay = ve < mEnd ? ve.getDate() : daysInMonth;
        const startPct = Math.max(0, Math.round(((effStartDay - 1) / daysInMonth) * 100));
        const endPct = Math.min(100, Math.round((effEndDay / daysInMonth) * 100));
        return { startPct, endPct, label: `${fmtIsoDateBr(v.startDate)} a ${fmtIsoDateBr(v.endDate)}` };
      }
      return null;
    }

    // Render Year dropdown + 12 Month buttons + monthly payslip details
    (function renderHoleritesHistory() {
      const navEl = document.getElementById('hol-hist-nav');
      const bodyEl = document.getElementById('hol-hist-body');
      if (!navEl || !bodyEl) return;

      const allHols = Array.isArray(state.holerites) ? state.holerites : [];
      const nowD = new Date();
      const curYear = nowD.getFullYear();
      const curMonthIdx = nowD.getMonth();
      if (typeof holYear !== 'number' || !holYear) holYear = curYear;
      if (typeof holMonth !== 'number' || holMonth < -1 || holMonth > 11) holMonth = curMonthIdx;

      const yearSet = new Set([curYear, holYear]);
      allHols.forEach((h) => {
        const y = Number(String(h.month || '').slice(0, 4));
        if (y >= 1990 && y <= 2050) yearSet.add(y);
      });
      const years = Array.from(yearSet).sort((a, b) => b - a);
      const shortMonths = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

      const monthsWithData = new Set();
      const monthsWithFerias = new Set();
      const isFeriasHol = (h) => h.folhaType === 'ferias' || h.kind === 'ferias' || /f[eé]rias/i.test(String(h.folhaLabel || ''));
      allHols.forEach((h) => {
        if (String(h.month || '').startsWith(`${holYear}-`)) {
          const m = Number(String(h.month).slice(5, 7));
          if (m >= 1 && m <= 12) {
            monthsWithData.add(m - 1);
            if (isFeriasHol(h)) monthsWithFerias.add(m - 1);
          }
        }
      });

      const isAnnualSelected = holMonth === -1;
      const annualBtnStyle = isAnnualSelected
        ? 'height:32px;padding:0 13px;border-radius:999px;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:5px;margin-left:auto;background:var(--foreground);color:var(--bg-surface, #fff);border:1px solid var(--foreground);transition:all 0.15s ease;'
        : 'height:32px;padding:0 13px;border-radius:999px;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:5px;margin-left:auto;background:var(--surface-subtle);color:var(--foreground);border:1px solid var(--border-default, var(--border-subtle));transition:all 0.15s ease;';

      navEl.innerHTML = `
        <div style="display:inline-flex;align-items:center;height:32px;border-radius:999px;border:1px solid var(--border-default, var(--border-subtle));background:var(--surface-subtle);padding:0 3px;gap:2px">
          <button type="button" data-hol-year-delta="-1" aria-label="Ano anterior" title="Ano anterior (${holYear - 1})" style="width:26px;height:26px;border-radius:999px;border:none;background:transparent;color:var(--text-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background 0.15s ease">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="width:13px;height:13px"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <span class="tabular" style="min-width:42px;text-align:center;font-size:12.5px;font-weight:700;color:var(--foreground);user-select:none">${holYear}</span>
          <button type="button" data-hol-year-delta="1" aria-label="Próximo ano" title="Próximo ano (${holYear + 1})" style="width:26px;height:26px;border-radius:999px;border:none;background:transparent;color:var(--text-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background 0.15s ease">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="width:13px;height:13px"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>
        ${shortMonths.map((label, mIdx) => {
          const isCurrent = holYear === curYear && mIdx === curMonthIdx;
          const isSelected = mIdx === holMonth;
          const hasData = monthsWithData.has(mIdx);
          const vacSpan = getVacationMonthSpan(holYear, mIdx);
          const hasFerias = Boolean(vacSpan);
          let style = 'height:32px;padding:0 11px;border-radius:999px;font-size:12px;font-weight:500;cursor:pointer;display:inline-flex;align-items:center;gap:5px;transition:all 0.15s ease;position:relative;overflow:hidden;';
          if (isSelected && isCurrent) {
            style += 'background:#10b981;color:#fff;border:1px solid #10b981;font-weight:600;';
          } else if (isSelected) {
            style += 'background:var(--foreground);color:var(--bg-surface, #fff);border:1px solid var(--foreground);font-weight:600;';
          } else if (vacSpan) {
            style += `background:linear-gradient(90deg, transparent ${vacSpan.startPct}%, rgba(245,158,11,0.26) ${vacSpan.startPct}%, rgba(245,158,11,0.26) ${vacSpan.endPct}%, transparent ${vacSpan.endPct}%);color:var(--foreground);border:1px solid rgba(245,158,11,0.45);font-weight:600;`;
          } else if (isCurrent) {
            style += 'background:rgba(16,185,129,0.16);color:#059669;border:1px solid rgba(16,185,129,0.45);font-weight:600;';
          } else {
            style += 'background:transparent;color:var(--text-secondary);border:1px solid var(--border-subtle);';
          }
          const indicator = hasFerias
            ? '<span style="font-size:11.5px;line-height:1" title="Férias registradas">🌴</span>'
            : hasData
              ? `<span style="width:5px;height:5px;border-radius:50%;background:${isSelected ? 'currentColor' : '#10b981'};opacity:0.9"></span>`
              : '';
          return `<button type="button" data-hol-month="${mIdx}" style="${style}" title="${label}/${holYear}${vacSpan ? ` · Férias: ${vacSpan.label}` : ''}${isCurrent ? ' (Mês atual)' : ''}">${label}${indicator}</button>`;
        }).join('')}
        <button type="button" data-hol-month="-1" style="${annualBtnStyle}" title="Consolidado anual de Janeiro a Dezembro de ${holYear}">Resumo anual</button>
      `;

      const calcDesc = (h) => {
        const isAdvSheet = h.folhaType === 'advance' || h.kind === 'advance';
        if (h.totalDiscounts !== undefined && h.totalDiscounts !== null && h.totalDiscounts !== '' && Number.isFinite(Number(h.totalDiscounts))) {
          const td = Store.round2(Math.max(0, Number(h.totalDiscounts)));
          if (td > 0 || isAdvSheet) return td;
        }
        const sumParts = Store.round2(
          (isAdvSheet ? 0 : (Number(h.advance) || 0))
          + (Number(h.inss) || 0)
          + (Number(h.irrf) || 0)
          + (Number(h.vt) || 0)
          + (Number(h.cltLoan) || 0)
          + (Number(h.absences) || 0)
          + (Number(h.otherDiscounts) || 0)
        );
        if (sumParts > 0) return sumParts;
        const prov = Number(h.totalProventos) || Store.round2((Number(h.gross) || 0) + (Number(h.bonus) || 0));
        const net = Number(h.net) || 0;
        if (prov > 0 && net > 0 && prov > net) return Store.round2(prov - net);
        return 0;
      };
      const calcProv = (h) => {
        const raw = Number(h.totalProventos) || Store.round2((Number(h.gross) || 0) + (Number(h.bonus) || 0));
        if (raw > 0) return raw;
        const derived = Store.round2((Number(h.net) || 0) + calcDesc(h));
        return derived > 0 ? derived : 0;
      };

      if (isAnnualSelected) {
        const yearHols = allHols.filter((h) => String(h.month || '').startsWith(`${holYear}-`));
        if (!yearHols.length) {
          bodyEl.innerHTML = `
            <div style="padding:26px 16px;text-align:center;color:var(--text-muted);font-size:13px;border:1px dashed var(--border-subtle);border-radius:14px">
              Nenhum holerite registrado em <strong>${holYear}</strong>.
            </div>
          `;
        } else {
          const hasAdvanceConfigured = (state.incomes || []).some((inc) => inc.hasAdvance)
            || yearHols.some((h) => h.folhaType === 'advance' || h.kind === 'advance' || (Number(h.advance) || 0) > 0);
          const excludeAdv = hasAdvanceConfigured && Boolean(window.__holAnnualExcludeAdv);

          const monthsWithMensalAdvDiscount = new Set();
          yearHols.forEach((h) => {
            if ((h.folhaType !== 'advance' && h.kind !== 'advance') && (Number(h.advance) || 0) > 0) {
              monthsWithMensalAdvDiscount.add(String(h.month || ''));
            }
          });

          const calcAnnualProv = (h) => {
            const isAdvSheet = h.folhaType === 'advance' || h.kind === 'advance';
            if (excludeAdv && isAdvSheet && monthsWithMensalAdvDiscount.has(String(h.month || ''))) {
              return 0;
            }
            return calcProv(h);
          };
          const calcAnnualDesc = (h) => {
            const d = calcDesc(h);
            if (excludeAdv) return Store.round2(Math.max(0, d - (Number(h.advance) || 0)));
            return d;
          };

          const sumP = Store.round2(yearHols.reduce((s, h) => s + calcAnnualProv(h), 0));
          const sumD = Store.round2(yearHols.reduce((s, h) => s + calcAnnualDesc(h), 0));
          const sumN = Store.round2(yearHols.reduce((s, h) => s + (Number(h.net) || 0), 0));
          const byMonth = shortMonths.map((label, mIdx) => {
            const ymKey = `${holYear}-${String(mIdx + 1).padStart(2, '0')}`;
            const items = yearHols.filter((h) => String(h.month || '') === ymKey);
            if (!items.length) return null;
            return {
              mIdx,
              label,
              count: items.length,
              hasFerias: items.some(isFeriasHol),
              prov: Store.round2(items.reduce((s, h) => s + calcAnnualProv(h), 0)),
              desc: Store.round2(items.reduce((s, h) => s + calcAnnualDesc(h), 0)),
              net: Store.round2(items.reduce((s, h) => s + (Number(h.net) || 0), 0)),
            };
          }).filter(Boolean);

          bodyEl.innerHTML = `
            ${hasAdvanceConfigured ? `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:11px 14px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle);margin-bottom:12px">
                <div style="font-size:12px;color:var(--text-secondary);line-height:1.45;flex:1;min-width:220px">
                  <strong style="color:var(--foreground)">Por que os descontos parecem maiores?</strong> A empresa paga o adiantamento quinzenal e depois lança esse mesmo valor como desconto na folha mensal.
                </div>
                <button type="button" id="btn-hol-toggle-excl-adv" style="display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 13px;border-radius:999px;font-size:12px;font-weight:600;cursor:pointer;border:1px solid ${excludeAdv ? '#10b981' : 'var(--border-default, var(--border-subtle))'};background:${excludeAdv ? 'rgba(16,185,129,0.14)' : 'var(--bg-surface, var(--surface))'};color:${excludeAdv ? '#059669' : 'var(--foreground)'};transition:all 0.15s ease">
                  <span style="width:16px;height:16px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;border:1.5px solid ${excludeAdv ? '#10b981' : 'var(--text-muted)'};background:${excludeAdv ? '#10b981' : 'transparent'};color:#fff;font-size:10px">${excludeAdv ? '✓' : ''}</span>
                  <span>Desconsiderar adiantamento</span>
                </button>
              </div>
            ` : ''}
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px">
              <div style="padding:12px 14px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
                <div style="font-size:11px;color:var(--text-muted)">Total de proventos (${holYear})${excludeAdv ? ' · Real' : ''}</div>
                <div class="tabular" style="font-size:16px;font-weight:700;margin-top:3px">${fmt(sumP)}</div>
              </div>
              <div style="padding:12px 14px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
                <div style="font-size:11px;color:var(--text-muted)">Total de descontos (${holYear})${excludeAdv ? ' · Real' : ''}</div>
                <div class="tabular amount-neg" style="font-size:16px;font-weight:700;margin-top:3px">- ${fmt(sumD)}</div>
              </div>
              <div style="padding:12px 14px;border-radius:12px;background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.28)">
                <div style="font-size:11px;color:#059669;font-weight:600">Total líquido anual (${holYear})</div>
                <div class="tabular amount-pos" style="font-size:16px;font-weight:700;margin-top:3px">${fmt(sumN)}</div>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${byMonth.map((row) => `
                <button type="button" data-hol-jump-month="${row.mIdx}" style="width:100%;text-align:left;padding:11px 14px;border-radius:12px;background:var(--bg-surface, var(--surface));border:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;cursor:pointer">
                  <div style="display:flex;align-items:center;gap:8px">
                    <strong style="font-size:13px;color:var(--foreground)">${row.label}/${holYear}</strong>
                    <span class="arc-badge" style="height:20px;font-size:10.5px;border-radius:999px">${row.count} folha${row.count > 1 ? 's' : ''}</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;font-size:12.5px">
                    <span style="color:var(--text-secondary)">Proventos: <strong class="tabular" style="color:var(--foreground)">${fmt(row.prov)}</strong></span>
                    <span style="color:var(--text-secondary)">Descontos: <strong class="tabular amount-neg">- ${fmt(row.desc)}</strong></span>
                    <span style="color:var(--text-secondary)">Líquido: <strong class="tabular amount-pos">${fmt(row.net)}</strong></span>
                  </div>
                </button>
              `).join('')}
            </div>
          `;
          const toggleAdvBtn = document.getElementById('btn-hol-toggle-excl-adv');
          if (toggleAdvBtn) {
            toggleAdvBtn.addEventListener('click', () => {
              window.__holAnnualExcludeAdv = !window.__holAnnualExcludeAdv;
              renderHoleritesHistory();
            });
          }
          bodyEl.querySelectorAll('[data-hol-jump-month]').forEach((b) => {
            b.addEventListener('click', () => {
              holMonth = Number(b.dataset.holJumpMonth);
              renderHoleritesHistory();
            });
          });
        }
      } else {
        const targetYm = `${holYear}-${String(holMonth + 1).padStart(2, '0')}`;
        const monthHols = allHols.filter((h) => String(h.month || '') === targetYm);

        if (!monthHols.length) {
          bodyEl.innerHTML = `
            <div style="padding:26px 16px;text-align:center;color:var(--text-muted);font-size:13px;border:1px dashed var(--border-subtle);border-radius:14px">
              Nenhum holerite registrado em <strong>${shortMonths[holMonth]}/${holYear}</strong>.
              <div style="margin-top:8px">
                <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('holerite')">+ Anexar holerite deste mês</button>
              </div>
            </div>
          `;
        } else {
          const sumProventos = Store.round2(monthHols.reduce((s, h) => s + calcProv(h), 0));
          const sumDescontos = Store.round2(monthHols.reduce((s, h) => s + calcDesc(h), 0));
          const sumLiquido = Store.round2(monthHols.reduce((s, h) => s + (Number(h.net) || 0), 0));

          bodyEl.innerHTML = `
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px">
              <div style="padding:12px 14px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
                <div style="font-size:11px;color:var(--text-muted)">Total de proventos (${shortMonths[holMonth]}/${holYear})</div>
                <div class="tabular" style="font-size:16px;font-weight:700;margin-top:3px">${fmt(sumProventos)}</div>
              </div>
              <div style="padding:12px 14px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
                <div style="font-size:11px;color:var(--text-muted)">Total de descontos</div>
                <div class="tabular amount-neg" style="font-size:16px;font-weight:700;margin-top:3px">- ${fmt(sumDescontos)}</div>
              </div>
              <div style="padding:12px 14px;border-radius:12px;background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.28)">
                <div style="font-size:11px;color:#059669;font-weight:600">Total líquido do mês</div>
                <div class="tabular amount-pos" style="font-size:16px;font-weight:700;margin-top:3px">${fmt(sumLiquido)}</div>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:10px">
              ${monthHols.map((h) => {
                const prov = calcProv(h);
                const desc = calcDesc(h);
                const folhaTag = h.folhaLabel || (h.kind === 'advance' ? 'Adiantamento' : 'Mensal');
                const parts = [];
                if (h.gross) parts.push(`Base ${fmt(h.gross)}`);
                if (h.bonus) parts.push(`Adicionais ${fmt(h.bonus)}`);
                if (h.advance) parts.push(`Adiant. ${fmt(h.advance)}`);
                if (h.inss) parts.push(`INSS ${fmt(h.inss)}`);
                if (h.irrf) parts.push(`IRRF ${fmt(h.irrf)}`);
                if (h.cltLoan) parts.push(`Consignado ${fmt(h.cltLoan)}`);
                if (h.absences) parts.push(`Faltas/DSR ${fmt(h.absences)}`);
                if (h.otherDiscounts) parts.push(`Outros desc. ${fmt(h.otherDiscounts)}`);
                return `
                  <div style="padding:13px 15px;border-radius:14px;background:var(--bg-surface, var(--surface));border:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:8px">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                        <strong style="font-size:13.5px;color:var(--foreground)">${esc(h.company || 'Holerite')}</strong>
                        <span class="arc-badge" style="height:21px;font-size:11px;border-radius:999px">${esc(folhaTag)}</span>
                        ${h.beforeStartDate ? '<span class="arc-badge" style="height:20px;font-size:10.5px;border-radius:999px;opacity:0.75">Histórico</span>' : ''}
                      </div>
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                        ${h.pdfId ? `<button type="button" class="arc-btn arc-btn-secondary arc-btn-sm btn-view-hol-pdf" data-pdf-id="${esc(h.pdfId)}" style="height:28px;font-size:11.5px;border-radius:999px">📄 Ver PDF</button>` : ''}
                        <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm btn-del-hol" data-hol-id="${esc(h.id)}" style="height:28px;font-size:11.5px;color:var(--text-muted)" title="Remover registro">✕</button>
                      </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;font-size:12.5px">
                      <span>Proventos: <strong class="tabular">${fmt(prov)}</strong></span>
                      <span>Descontos: <strong class="tabular amount-neg">- ${fmt(desc)}</strong></span>
                      <span>Líquido: <strong class="tabular amount-pos">${fmt(h.net)}</strong></span>
                    </div>
                    ${parts.length ? `<div style="font-size:11.5px;color:var(--text-secondary);padding-top:6px;border-top:1px solid var(--border-subtle)">${parts.join(' · ')}</div>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `;
        }
      }

      navEl.querySelectorAll('[data-hol-year-delta]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const delta = Number(btn.dataset.holYearDelta) || 0;
          holYear = Math.max(1990, Math.min(2099, (holYear || curYear) + delta));
          renderHoleritesHistory();
        });
      });
      navEl.querySelectorAll('[data-hol-month]').forEach((btn) => {
        btn.addEventListener('click', () => {
          holMonth = Number(btn.dataset.holMonth);
          renderHoleritesHistory();
        });
      });
      bodyEl.querySelectorAll('.btn-view-hol-pdf').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const pdfId = btn.dataset.pdfId;
          const Cloud = window.FinoraCloud;
          if (!Cloud || typeof Cloud.getHoleritePdf !== 'function') {
            UI.toast('Consulta de PDF na nuvem indisponível no momento.', 'warning');
            return;
          }
          const orig = btn.textContent;
          btn.textContent = 'Abrindo...';
          btn.disabled = true;
          try {
            const docData = await Cloud.getHoleritePdf(pdfId);
            if (!docData || !docData.base64) {
              UI.toast('PDF não encontrado na nuvem.', 'warning');
              return;
            }
            const bin = atob(docData.base64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
            const blob = new Blob([bytes], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);
            window.open(url, '_blank', 'noopener');
          } catch (err) {
            console.error(err);
            UI.toast('Não foi possível abrir o PDF da nuvem.', 'warning');
          } finally {
            btn.textContent = orig;
            btn.disabled = false;
          }
        });
      });
      bodyEl.querySelectorAll('.btn-del-hol').forEach((btn) => {
        btn.addEventListener('click', () => {
          const hid = btn.dataset.holId;
          state.holerites = (state.holerites || []).filter((x) => x.id !== hid);
          saveAndRender();
          UI.toast('Registro de holerite removido.', 'info');
        });
      });
    })();

    const helpBtn = document.getElementById('btn-income-help');
    const helpPop = document.getElementById('income-help-pop');
    if (helpBtn && helpPop) {
      helpBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = helpPop.classList.toggle('is-open');
        helpBtn.setAttribute('aria-expanded', String(open));
      });
      document.addEventListener(
        'click',
        (e) => {
          if (!helpBtn.contains(e.target) && !helpPop.contains(e.target)) {
            helpPop.classList.remove('is-open');
            helpBtn.setAttribute('aria-expanded', 'false');
          }
        },
        { once: false }
      );
    }
  }

  // 3B. MONTHLY WORK SCHEDULE CALENDAR (Escala)
  function renderSchedule() {
    if (state.incomes.length === 0) {
      contentEl.innerHTML = `
        <div class="empty-state">
          <h3>Nenhuma fonte de renda cadastrada para montar escala</h3>
          <p>Cadastre seu emprego CLT, estágio ou freelancer em Rendas &amp; Holerite para visualizar o calendário do mês, suas folgas fixas ou marcar suas folgas alternadas.</p>
          <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('income')">+ Cadastrar fonte de renda</button>
        </div>
      `;
      return;
    }

    // Validate selected income still exists
    if (calSelectedIncomeId !== 'all' && !state.incomes.some((i) => i.id === calSelectedIncomeId)) {
      calSelectedIncomeId = 'all';
    }

    const selectedInc = calSelectedIncomeId === 'all' ? null : state.incomes.find((i) => i.id === calSelectedIncomeId);
    const ym = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
    const firstDow = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const todayStr = todayISO();

    // Summary counters for selected income or all
    let workDaysCount = 0;
    let offDaysCount = 0;
    let partialOffDaysCount = 0;
    let absenceCount = 0;
    const targetIncomes = selectedInc ? [selectedInc] : state.incomes;

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${ym}-${String(d).padStart(2, '0')}`;
      if (selectedInc) {
        const isOff = Store.isIncomeDayOff(selectedInc, calYear, calMonth, d);
        const hasAbs = state.absences.some((a) => a.incomeId === selectedInc.id && a.date === iso);
        if (hasAbs) absenceCount++;
        if (isOff) offDaysCount++;
        else workDaysCount++;
      } else {
        const anyWork = targetIncomes.some((inc) => !Store.isIncomeDayOff(inc, calYear, calMonth, d));
        const anyOff = targetIncomes.some((inc) => Store.isIncomeDayOff(inc, calYear, calMonth, d));
        if (anyWork) {
          workDaysCount++;
          if (anyOff) partialOffDaysCount++;
        } else {
          offDaysCount++;
        }
        absenceCount += state.absences.filter((a) => a.date === iso).length;
      }
    }

    const hintText = selectedInc
      ? calClickMode === 'absence'
        ? `Modo Marcar Falta (DSR) ativo para ${esc(selectedInc.company || selectedInc.name)}: clique em qualquer dia para marcar ou remover uma falta não justificada (recalcula o holerite na hora).`
        : selectedInc.dayOffMode === 'aleatoria'
        ? `Escala com folgas alternadas (${esc(selectedInc.company || selectedInc.name)}): clique nos dias de FOLGA deste mês. Os dias não marcados ficam automaticamente como escalado.`
        : `Escala com folgas fixas (${(selectedInc.daysOff || []).join(', ') || 'Sábado, Domingo'}): já preenchida automaticamente. Clique em qualquer dia se quiser ajustar uma exceção.`
      : 'Visão unificada de todos os seus trabalhos. Cada dia mostra a tag de trabalho ou folga de cada fonte de renda. Selecione um trabalho específico acima para clicar e marcar folgas ou faltas.';

    // Build calendar cells
    let cellsHtml = '';
    for (let i = 0; i < firstDow; i++) {
      cellsHtml += `<div class="cal-cell is-empty"></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${ym}-${String(day).padStart(2, '0')}`;
      const isToday = iso === todayStr;

      let tagsHtml = '';
      let cellDayOff = false;

      if (selectedInc) {
        const isOff = Store.isIncomeDayOff(selectedInc, calYear, calMonth, day);
        const hasAbs = state.absences.some((a) => a.incomeId === selectedInc.id && a.date === iso);
        const isHoliday = Array.isArray(selectedInc.holidaysByMonth && selectedInc.holidaysByMonth[ym]) && selectedInc.holidaysByMonth[ym].includes(day);
        cellDayOff = (isOff || isHoliday) && !hasAbs;

        if (hasAbs) {
          tagsHtml += `<span class="cal-tag cal-tag-absence">Falta (DSR)</span>`;
        } else if (isHoliday) {
          tagsHtml += `<span class="cal-tag" style="background:rgba(245,158,11,0.16);color:#b45309;border:1px solid rgba(245,158,11,0.35)">Feriado</span>`;
        } else if (isOff) {
          tagsHtml += `<span class="cal-tag cal-tag-off">Folga</span>`;
        } else {
          const shortName = selectedInc.company || selectedInc.name;
          tagsHtml += `<span class="cal-tag cal-tag-work">${esc(shortName)}</span>`;
          if (selectedInc.shiftStart && selectedInc.shiftEnd) {
            tagsHtml += `<span style="font-size:10px;color:var(--text-muted)">${esc(selectedInc.shiftStart)} às ${esc(selectedInc.shiftEnd)}</span>`;
          }
        }
      } else {
        const allOff = targetIncomes.every((inc) => {
          const hol = Array.isArray(inc.holidaysByMonth && inc.holidaysByMonth[ym]) && inc.holidaysByMonth[ym].includes(day);
          return Store.isIncomeDayOff(inc, calYear, calMonth, day) || hol;
        });
        cellDayOff = allOff;
        targetIncomes.forEach((inc) => {
          const isOff = Store.isIncomeDayOff(inc, calYear, calMonth, day);
          const hasAbs = state.absences.some((a) => a.incomeId === inc.id && a.date === iso);
          const isHoliday = Array.isArray(inc.holidaysByMonth && inc.holidaysByMonth[ym]) && inc.holidaysByMonth[ym].includes(day);
          const label = inc.company || inc.name;
          if (hasAbs) {
            tagsHtml += `<span class="cal-tag cal-tag-absence">Falta · ${esc(label)}</span>`;
          } else if (isHoliday) {
            tagsHtml += `<span class="cal-tag" style="background:rgba(245,158,11,0.16);color:#b45309;border:1px solid rgba(245,158,11,0.35)">Feriado · ${esc(label)}</span>`;
          } else if (isOff) {
            tagsHtml += `<span class="cal-tag cal-tag-off">Folga · ${esc(label)}</span>`;
          } else {
            tagsHtml += `<span class="cal-tag cal-tag-work">${esc(label)}</span>`;
          }
        });
      }

      const clickAttr = selectedInc ? `onclick="window.FinoraApp.toggleCalDayOff('${selectedInc.id}', ${day})"` : '';
      cellsHtml += `
        <button type="button" class="cal-cell ${selectedInc ? 'is-interactive' : ''} ${cellDayOff ? 'is-dayoff' : ''} ${isToday ? 'is-today' : ''}" ${clickAttr}>
          <div class="cal-day-num">
            <span>${day}</span>
            ${isToday ? '<span style="font-size:10px;color:var(--foreground)">Hoje</span>' : ''}
          </div>
          <div class="cal-tags">${tagsHtml}</div>
        </button>
      `;
    }

    const calModeLabel = calClickMode === 'absence' ? 'Marcar Falta' : calClickMode === 'holiday' ? 'Marcar Feriado' : 'Marcar Folga';

    contentEl.innerHTML = `
      <div class="cal-toolbar">
        <div class="cal-month-nav">
          <button class="arc-btn arc-btn-secondary arc-btn-sm arc-btn-icon" type="button" onclick="window.FinoraApp.shiftCalMonth(-1)" aria-label="Mês anterior">‹</button>
          <div class="cal-month-label">${MONTH_NAMES[calMonth]} ${calYear}</div>
          <button class="arc-btn arc-btn-secondary arc-btn-sm arc-btn-icon" type="button" onclick="window.FinoraApp.shiftCalMonth(1)" aria-label="Próximo mês">›</button>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          ${selectedInc ? `
            <div class="arc-dropdown">
              <button type="button" class="arc-dropdown-trigger arc-btn arc-btn-primary arc-btn-sm" aria-haspopup="menu" aria-expanded="false" style="height:34px;border-radius:999px;padding:0 13px;gap:6px">
                <span>${calModeLabel}</span>
                <svg class="arc-dropdown-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:13px;height:13px"><path d="m6 9 6 6 6-6"/></svg>
              </button>
              <div class="arc-dropdown-menu" role="menu" style="min-width:190px;padding:6px;border-radius:14px">
                <button type="button" class="arc-dropdown-item" style="border-radius:9px;justify-content:space-between;font-weight:${calClickMode === 'dayoff' ? '600' : '500'}" onclick="window.FinoraApp.setCalClickMode('dayoff')">
                  <span>Marcar Folga</span>${calClickMode === 'dayoff' ? '<span style="color:#10b981;font-weight:700">✓</span>' : ''}
                </button>
                <button type="button" class="arc-dropdown-item" style="border-radius:9px;justify-content:space-between;font-weight:${calClickMode === 'absence' ? '600' : '500'}" onclick="window.FinoraApp.setCalClickMode('absence')">
                  <span>Marcar Falta (DSR)</span>${calClickMode === 'absence' ? '<span style="color:#10b981;font-weight:700">✓</span>' : ''}
                </button>
                <button type="button" class="arc-dropdown-item" style="border-radius:9px;justify-content:space-between;font-weight:${calClickMode === 'holiday' ? '600' : '500'}" onclick="window.FinoraApp.setCalClickMode('holiday')">
                  <span>Marcar Feriado</span>${calClickMode === 'holiday' ? '<span style="color:#10b981;font-weight:700">✓</span>' : ''}
                </button>
              </div>
            </div>
            <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('schedule', '${selectedInc.id}')">Configurar escala</button>
          ` : `
            <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('absence')">Registrar Falta (DSR)</button>
          `}
        </div>
      </div>

      <div class="cal-job-pills">
        <button type="button" class="arc-btn ${calSelectedIncomeId === 'all' ? 'arc-btn-primary' : 'arc-btn-secondary'} arc-btn-sm" onclick="window.FinoraApp.selectCalIncome('all')">
          Todos os trabalhos (${state.incomes.length})
        </button>
        ${state.incomes.map((inc) => `
          <button type="button" class="arc-btn ${calSelectedIncomeId === inc.id ? 'arc-btn-primary' : 'arc-btn-secondary'} arc-btn-sm" onclick="window.FinoraApp.selectCalIncome('${inc.id}')">
            ${esc(inc.company || inc.name)} · ${inc.dayOffMode === 'aleatoria' ? 'Folgas alternadas' : 'Folgas fixas'}
          </button>
        `).join('')}
      </div>

      <section class="kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="kpi-card">
          <div class="kpi-label"><span>${selectedInc ? 'Dias escalados' : 'Dias com expediente'}</span><span class="arc-badge">${MONTH_NAMES[calMonth]}</span></div>
          <div class="kpi-value tabular">${workDaysCount} dias</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>${selectedInc ? 'Folgas no mês' : 'Folga total'}</span><span class="arc-badge arc-badge-success">Folga</span></div>
          <div class="kpi-value tabular" style="color:var(--success)">${offDaysCount} dias</div>
          ${!selectedInc && partialOffDaysCount > 0 ? `<div class="kpi-sub">+ ${partialOffDaysCount} dia(s) com folga em 1 trabalho</div>` : ''}
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Faltas registradas</span><span class="arc-badge ${absenceCount > 0 ? 'arc-badge-danger' : ''}">DSR</span></div>
          <div class="kpi-value tabular">${absenceCount}</div>
        </div>
      </section>

      <div class="cal-hint">${hintText}</div>

      <section class="arc-card" style="padding:16px">
        <div class="cal-grid" style="margin-bottom:6px">
          ${WEEKDAY_SHORT.map((d) => `<div class="cal-dow">${d}</div>`).join('')}
        </div>
        <div class="cal-grid">
          ${cellsHtml}
        </div>
      </section>
    `;
    UI.initDropdowns(contentEl);
  }

  // 4. ACCOUNTS & SUBACCOUNTS
  const SUB_COLLAPSE_KEY = 'finora_subaccounts_collapsed';
  function getCollapsedSubMap() {
    try {
      const raw = localStorage.getItem(SUB_COLLAPSE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return {};
  }
  function saveCollapsedSubMap(map) {
    try {
      localStorage.setItem(SUB_COLLAPSE_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  function renderAccounts() {
    const m = getMetrics();
    const collapsedMap = getCollapsedSubMap();
    const accountsWithSubs = m.mainAccounts.filter((acc) => m.subAccounts.some((s) => s.parentId === acc.id));
    const allCollapsed = accountsWithSubs.length > 0 && accountsWithSubs.every((acc) => Boolean(collapsedMap[acc.id]));

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <h2 style="font-size:1.25rem;font-weight:500">Contas bancárias &amp; Subcontas</h2>
          <p style="font-size:13px;color:var(--text-secondary)">Subcontas (Caixinha, Porquinho, Cofrinho, Investimento) ficam vinculadas ao banco original e não entram no saldo para pagamentos.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${accountsWithSubs.length > 0 ? `
            <button class="arc-btn arc-btn-ghost arc-btn-sm" type="button" onclick="window.FinoraApp.toggleAllSubaccounts()">
              ${allCollapsed ? 'Expandir subcontas' : 'Minimizar subcontas'}
            </button>
          ` : ''}
          <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('subaccount')" ${m.mainAccounts.length === 0 ? 'disabled' : ''}>+ Nova Subconta</button>
          <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('account')">+ Nova Conta</button>
        </div>
      </div>

      <section class="kpi-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        <div class="kpi-card">
          <div class="kpi-label"><span>Disponível para pagamentos</span><span class="arc-badge arc-badge-success">Contas principais</span></div>
          <div class="kpi-value tabular">${fmt(m.availableBalance)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Guardado em subcontas</span><span class="arc-badge arc-badge-info">Fora do saldo p/ pagamentos</span></div>
          <div class="kpi-value tabular">${fmt(m.subBalance)}</div>
        </div>
      </section>

      ${m.mainAccounts.length === 0 ? `
        <div class="empty-state">
          <h3>Nenhuma conta cadastrada</h3>
          <p>Comece cadastrando seu banco principal (ex.: Nubank, Inter, Mercado Pago) e depois crie subcontas como Caixinha ou Porquinho.</p>
          <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('account')">+ Criar primeira conta</button>
        </div>
      ` : `
        <div class="grid-2">
          ${m.mainAccounts.map((acc) => {
            const subs = m.subAccounts.filter((s) => s.parentId === acc.id);
            const subsTotal = Store.round2(subs.reduce((s, x) => s + (Number(x.balance) || 0), 0));
            const isCollapsed = Boolean(collapsedMap[acc.id]);
            return `
              <article class="arc-card">
                <div class="card-head" style="margin-bottom:8px">
                  <div style="display:flex;align-items:center;gap:12px;min-width:0;cursor:pointer" title="Clique para ver o extrato desta conta" onclick="window.FinoraApp.openModal('accountStatement', '${acc.id}')">
                    <button type="button" class="js-upload-bank-logo" data-acc-id="${esc(acc.id)}" title="Clique para anexar/alterar a logo deste banco" style="border:none;background:transparent;padding:0;cursor:pointer;display:inline-flex;border-radius:10px;flex-shrink:0">
                      ${Store.renderBankLogo(acc.bankId || acc.bank, 34, acc.customLogo)}
                    </button>
                    <div style="min-width:0">
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                        <h3 class="card-title" style="margin:0">${esc(acc.name)}</h3>
                        <button type="button" role="switch" aria-checked="${!acc.hideFromOverview}" onclick="event.stopPropagation(); window.FinoraApp.toggleAccountOverview('${esc(acc.id)}')" title="${acc.hideFromOverview ? 'Oculto na Visão Geral (clique para exibir)' : 'Visível na Visão Geral (clique para ocultar)'}" aria-label="Exibir na Visão Geral" style="position:relative;width:30px;height:17px;border-radius:999px;border:none;padding:0;cursor:pointer;background:${acc.hideFromOverview ? 'var(--border-default, #d1d5db)' : '#10b981'};transition:background 0.18s ease;flex-shrink:0;display:inline-flex;align-items:center">
                          <span style="width:13px;height:13px;border-radius:999px;background:#ffffff;box-shadow:0 1px 2px rgba(0,0,0,0.2);transform:translateX(${acc.hideFromOverview ? '2px' : '15px'});transition:transform 0.18s ease;display:block"></span>
                        </button>
                      </div>
                      <p class="card-sub">${esc(formatAccountSub(acc))}</p>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:10px">
                    <div style="text-align:right;cursor:pointer" title="Ver extrato" onclick="window.FinoraApp.openModal('accountStatement', '${acc.id}')">
                      <div class="tabular" style="font-family:var(--font-display);font-size:1.25rem;font-weight:500">${fmt(acc.balance)}</div>
                    </div>
                    <button class="arc-btn arc-btn-ghost arc-btn-sm" onclick="window.FinoraApp.openModal('editAccount', '${acc.id}')">Editar</button>
                  </div>
                </div>

                <div class="subaccount-list">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                    ${subs.length > 0 ? `
                      <button type="button" class="subaccount-toggle-btn ${isCollapsed ? 'is-collapsed' : ''}" onclick="window.FinoraApp.toggleSubaccounts('${acc.id}')" aria-expanded="${String(!isCollapsed)}">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                        <span>Subcontas vinculadas (${subs.length})</span>
                        ${isCollapsed ? `<span class="tabular" style="color:var(--text-muted)">· ${fmt(subsTotal)}</span>` : ''}
                      </button>
                    ` : `
                      <span style="font-size:12px;font-weight:500;color:var(--text-secondary)">Subcontas vinculadas (0)</span>
                    `}
                    <button class="arc-btn arc-btn-ghost arc-btn-sm" onclick="window.FinoraApp.openModal('subaccount', '${acc.id}')">+ Criar subconta</button>
                  </div>
                  <div class="subaccount-items ${isCollapsed && subs.length > 0 ? 'is-collapsed' : ''}">
                    ${subs.map((sub) => {
                      const bal = Number(sub.balance) || 0;
                      const invested = sub.investedAmount !== undefined && sub.investedAmount !== null ? Number(sub.investedAmount) : bal;
                      const yieldAmt = Store.round2(bal - invested);
                      return `
                      <div class="subaccount-pill" style="gap:10px;align-items:center">
                        <div style="min-width:0;flex:1;cursor:pointer" title="Clique para ver o extrato desta subconta" onclick="window.FinoraApp.openModal('accountStatement', '${sub.id}')">
                          <div style="font-size:13px;font-weight:500">${esc(sub.name)}</div>
                          <div style="font-size:11.5px;color:var(--text-muted)">
                            ${esc(sub.type)}${yieldAmt > 0 ? ` · Guardado ${fmt(invested)}` : ''}
                          </div>
                          ${yieldAmt > 0 || (sub.countsAsCardLimit && sub.linkedCardId) ? `
                            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">
                              ${yieldAmt > 0 ? `<span class="arc-badge arc-badge-success" style="height:19px;font-size:10.5px">+ ${fmt(yieldAmt)} juros</span>` : ''}
                              ${sub.countsAsCardLimit && sub.linkedCardId ? `<span class="arc-badge arc-badge-info" style="height:19px;font-size:10.5px">+ Limite · ${esc(cardName(sub.linkedCardId))}</span>` : ''}
                            </div>
                          ` : ''}
                        </div>
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:nowrap;flex-shrink:0;justify-content:flex-end">
                          <div style="text-align:right;margin-right:4px;white-space:nowrap">
                            <div class="tabular" style="font-weight:600;font-size:13.5px" title="Disponível para retirar">${fmt(bal)}</div>
                            ${sub.goal ? `<div style="font-size:11px;color:var(--text-muted)">Meta ${fmt(sub.goal)}</div>` : `<div style="font-size:10.5px;color:var(--text-muted)">Disponível</div>`}
                          </div>
                          <button class="arc-btn arc-btn-secondary arc-btn-sm" type="button" style="white-space:nowrap;${bal > 0 ? '' : 'opacity:0.45;cursor:not-allowed;color:var(--text-muted)'}" ${bal > 0 ? `onclick="window.FinoraApp.openModal('redeemSub', '${sub.id}')"` : 'disabled title="Sem saldo disponível para resgatar"'}>Resgatar</button>
                          <button class="arc-btn arc-btn-ghost arc-btn-sm" type="button" style="white-space:nowrap" onclick="window.FinoraApp.openModal('editAccount', '${sub.id}')">Editar</button>
                        </div>
                      </div>
                      `;
                    }).join('') || '<div style="font-size:12.5px;color:var(--text-muted)">Nenhuma caixinha ou subconta neste banco.</div>'}
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `}
    `;
  }

  function formatYMName(ym) {
    const [y, m] = String(ym || '').split('-').map(Number);
    if (!y || !m) return ym || '';
    return `${MONTH_NAMES[m - 1]} ${y}`;
  }

  // 5. CREDIT CARDS & MONTHLY INVOICES
  function renderCardInvoiceDetail(card) {
    const cardYM = `${cardYear}-${String(cardMonth + 1).padStart(2, '0')}`;
    const inv = Store.getCardInvoiceForMonth(card, cardYM, state.receivedSchedules);
    const { committedTotal, unpaidMonthsCount } = Store.getCardCommittedLimit(card, state.receivedSchedules);
    const used = inv.total;
    const baseLimit = Number(card.limit) || 0;
    const { guaranteedTotal, linkedSubs } = getCardGuaranteedLimit(card.id);
    const effectiveLimit = Store.round2(baseLimit + guaranteedTotal);
    const avail = Store.round2(effectiveLimit - committedTotal);
    const pctDisplay = effectiveLimit > 0 ? Math.round((committedTotal / effectiveLimit) * 100) : (committedTotal > 0 ? 100 : 0);
    const pct = Math.min(100, Math.max(0, pctDisplay));
    const statusCls = inv.isPaid ? 'arc-badge-success' : inv.status === 'Aberta' ? 'arc-badge-info' : inv.status === 'Fechada' ? '' : 'arc-badge-warning';

    const recurringTotal = Store.round2(inv.items.filter((i) => i.recurring).reduce((s, i) => s + (Number(i.amount) || 0), 0));
    const installmentTotal = Store.round2(inv.items.filter((i) => !i.recurring && (Number(i.totalInstallments) || 1) > 1).reduce((s, i) => s + (Number(i.amount) || 0), 0));
    const singleTotal = Store.round2(Math.max(0, used - recurringTotal - installmentTotal));

    // Quick month pills around the currently selected month (-1, 0, +1, +2)
    const quickMonths = [-1, 0, 1, 2].map((offset) => {
      const d = new Date(cardYear, cardMonth + offset, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = `${MONTH_NAMES[d.getMonth()].slice(0, 3)}/${String(d.getFullYear()).slice(2)}`;
      const mInv = Store.getCardInvoiceForMonth(card, ym, state.receivedSchedules);
      return { ym, label, total: mInv.total, isPaid: mInv.isPaid, active: ym === cardYM };
    });

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <button class="arc-btn arc-btn-secondary arc-btn-sm" type="button" onclick="window.FinoraApp.closeCardInvoice()">← Voltar aos cartões</button>
          <div style="display:flex;align-items:center;gap:10px">
            ${Store.renderBankLogo(card.bankId || card.bank, 32)}
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <h2 style="font-size:1.2rem;font-weight:500;margin:0">${esc(card.name)}</h2>
                <span class="arc-badge ${statusCls}" style="height:20px;font-size:11px">Fatura ${inv.status}</span>
              </div>
              <div style="font-size:12px;color:var(--text-secondary)">${esc(formatCardChip(card))} · Fechamento dia ${card.closingDay} · Vencimento dia ${card.dueDay}</div>
            </div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <button class="arc-btn arc-btn-ghost arc-btn-sm" type="button" onclick="window.FinoraApp.openModal('editCard', '${card.id}')">Configurar</button>
          ${inv.total > 0 && !inv.isPaid
            ? `<button class="arc-btn arc-btn-secondary arc-btn-sm" type="button" onclick="window.FinoraApp.confirmPredicted('card_inv_${card.id}_${cardYM}', '${cardYM}')">Registrar pagamento</button>`
            : inv.isPaid
            ? `<button class="arc-btn arc-btn-ghost arc-btn-sm" type="button" onclick="window.FinoraApp.unpayCardInvoice('${card.id}', '${cardYM}')">Desfazer pagamento</button>`
            : ''}
          <button class="arc-btn arc-btn-primary arc-btn-sm" type="button" onclick="window.FinoraApp.openModal('cardPurchase', '${card.id}', '${cardYM}')">+ Lançar nesta fatura</button>
        </div>
      </div>

      <section class="arc-card" style="padding:14px 18px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div class="cal-month-nav">
          <button class="arc-btn arc-btn-secondary arc-btn-sm arc-btn-icon" type="button" onclick="window.FinoraApp.shiftCardMonth(-1)" aria-label="Fatura anterior">‹</button>
          <div class="cal-month-label">${MONTH_NAMES[cardMonth]} ${cardYear}</div>
          <button class="arc-btn arc-btn-secondary arc-btn-sm arc-btn-icon" type="button" onclick="window.FinoraApp.shiftCardMonth(1)" aria-label="Próxima fatura">›</button>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          ${quickMonths.map((qm) => `
            <button type="button" class="arc-btn ${qm.active ? 'arc-btn-primary' : 'arc-btn-secondary'} arc-btn-sm" onclick="window.FinoraApp.setCardYM('${qm.ym}')">
              <span>${qm.label}${qm.isPaid ? ' ✓' : ''}</span>
              <span class="tabular" style="opacity:0.8;font-size:11.5px">${fmtCompactBRL(qm.total)}</span>
            </button>
          `).join('')}
        </div>
      </section>

      <section class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label"><span>Fatura ${MONTH_NAMES[cardMonth].slice(0, 3)}/${String(cardYear).slice(2)}</span><span class="arc-badge ${statusCls}">${inv.status}</span></div>
          <div class="kpi-value tabular">${fmt(used)}</div>
          <div class="kpi-sub">${inv.items.length} lançamento(s) · Venc. ${String(card.dueDay).padStart(2, '0')}/${String(cardMonth + 1).padStart(2, '0')}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Limite disponível</span><span class="arc-badge ${avail < 0 ? 'arc-badge-danger' : ''}">${pctDisplay}% usado</span></div>
          <div class="kpi-value tabular" style="color:${avail < 0 ? 'var(--danger)' : 'var(--success)'}">${avail < 0 ? `- ${fmt(Math.abs(avail))}` : fmt(avail)}</div>
          <div class="kpi-sub">Total: ${fmt(effectiveLimit)} · Comprometido: ${fmt(committedTotal)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Comprometido total</span><span class="arc-badge">${unpaidMonthsCount} fatura(s)</span></div>
          <div class="kpi-value tabular">${fmt(committedTotal)}</div>
          <div class="kpi-sub">Soma de todas as faturas em aberto</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Parceladas &amp; Recorrentes</span></div>
          <div class="kpi-value tabular">${fmt(Store.round2(installmentTotal + recurringTotal))}</div>
          <div class="kpi-sub">À vista nesta fatura: ${fmt(singleTotal)}</div>
        </div>
      </section>

      ${guaranteedTotal > 0 ? `
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;padding:10px 14px;border-radius:12px;background:var(--surface);border:1px solid var(--border);font-size:12.5px">
          <span style="color:var(--text-secondary)">Limite composto: Base <strong class="tabular" style="color:var(--foreground)">${fmt(baseLimit)}</strong> + Garantido <strong class="tabular" style="color:var(--success)">${fmt(guaranteedTotal)}</strong></span>
          <span class="arc-badge arc-badge-success">${esc(linkedSubs.map((s) => s.name).join(', '))}</span>
        </div>
      ` : ''}

      <section class="arc-card">
        <div class="card-head">
          <div>
            <h3 class="card-title">Detalhamento da fatura de ${MONTH_NAMES[cardMonth]} ${cardYear}</h3>
            <p class="card-sub">Todas as compras à vista, parcelas e assinaturas cobradas neste mês</p>
          </div>
          <button class="arc-btn arc-btn-secondary arc-btn-sm" type="button" onclick="window.FinoraApp.openModal('cardPurchase', '${card.id}', '${cardYM}')">+ Adicionar valor</button>
        </div>

        <div class="arc-progress" style="margin-bottom:16px">
          <div class="arc-progress-bar ${pctDisplay > 80 ? 'is-danger' : ''}" style="width:${pct}%"></div>
        </div>

        <div class="data-list">
          ${inv.items.map((p) => `
            <div class="data-row">
              <div class="data-row-main">
                <span class="data-row-title">${fmtDescWithLogo(p.description)}</span>
                <span class="data-row-meta">
                  <span>Data ${esc(p.date)}</span> · <span>${esc(p.category)}</span>
                  ${p.recurring
                    ? '<span class="arc-badge arc-badge-info" style="height:19px;font-size:10.5px">Recorrente</span>'
                    : `<span>· ${esc(p.displayInstallment || p.installments)}</span>`
                  }
                </span>
              </div>
              <div class="data-row-right">
                <span class="tabular" style="font-weight:600">${fmt(p.amount)}</span>
                <button class="arc-btn arc-btn-ghost arc-btn-sm" onclick="window.FinoraApp.deleteCardPurchase('${card.id}', '${p.id}')" title="Remover">×</button>
              </div>
            </div>
          `).join('') || `
            <div class="empty-state" style="padding:28px 16px">
              <h3>Fatura zerada em ${MONTH_NAMES[cardMonth]} ${cardYear}</h3>
              <p>Nenhum lançamento registrado para esta fatura ainda. Use o botão abaixo para lançar uma compra, assinatura ou valor cheio nesta fatura.</p>
              <button class="arc-btn arc-btn-primary arc-btn-sm" type="button" onclick="window.FinoraApp.openModal('cardPurchase', '${card.id}', '${cardYM}')">+ Lançar nesta fatura</button>
            </div>
          `}
        </div>
      </section>
    `;
  }

  function renderCards() {
    if (selectedCardId) {
      const selectedCard = state.cards.find((c) => c.id === selectedCardId);
      if (selectedCard) {
        renderCardInvoiceDetail(selectedCard);
        return;
      }
      selectedCardId = null;
    }

    const cardYM = `${cardYear}-${String(cardMonth + 1).padStart(2, '0')}`;
    const nowCal = new Date();
    const currentCalendarYM = `${nowCal.getFullYear()}-${String(nowCal.getMonth() + 1).padStart(2, '0')}`;
    const resolveCardDisplayInvoice = (card) => {
      let dispYM = cardYM;
      let dispInv = Store.getCardInvoiceForMonth(card, dispYM, state.receivedSchedules);
      if (cardYM === currentCalendarYM && dispInv.isPaid) {
        let [y, m] = dispYM.split('-').map(Number);
        for (let step = 0; step < 12; step += 1) {
          m += 1;
          if (m > 12) { m = 1; y += 1; }
          const nextYM = `${y}-${String(m).padStart(2, '0')}`;
          const nextInv = Store.getCardInvoiceForMonth(card, nextYM, state.receivedSchedules);
          dispYM = nextYM;
          dispInv = nextInv;
          if (!nextInv.isPaid) break;
        }
      }
      const [dy, dm] = dispYM.split('-').map(Number);
      const dispShort = `${MONTH_NAMES[(dm || 1) - 1].slice(0, 3)}/${String(dy || cardYear).slice(2)}`;
      const dispFull = `${MONTH_NAMES[(dm || 1) - 1]} ${dy || cardYear}`;
      return { dispYM, dispInv, dispShort, dispFull };
    };
    const totalMonthInvoices = Store.round2(
      state.cards.reduce((s, c) => s + resolveCardDisplayInvoice(c).dispInv.total, 0)
    );

    contentEl.innerHTML = `
      <div class="cal-toolbar">
        <div>
          <h2 style="font-size:1.25rem;font-weight:500">Cartões &amp; Faturas</h2>
          <p style="font-size:13px;color:var(--text-secondary)">Clique em Acessar fatura para ver o detalhamento completo, avançar os meses e registrar o pagamento para liberar o limite.</p>
        </div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <div class="cal-month-nav">
            <button class="arc-btn arc-btn-secondary arc-btn-sm arc-btn-icon" type="button" onclick="window.FinoraApp.shiftCardMonth(-1)" aria-label="Fatura anterior">‹</button>
            <div class="cal-month-label">${MONTH_NAMES[cardMonth]} ${cardYear}</div>
            <button class="arc-btn arc-btn-secondary arc-btn-sm arc-btn-icon" type="button" onclick="window.FinoraApp.shiftCardMonth(1)" aria-label="Próxima fatura">›</button>
          </div>
          <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('card')">+ Novo Cartão</button>
        </div>
      </div>

      ${state.cards.length > 0 ? `
        <section class="kpi-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
          <div class="kpi-card">
            <div class="kpi-label"><span>Total das faturas (${MONTH_NAMES[cardMonth]})</span><span class="arc-badge">${state.cards.length} cartão(ões)</span></div>
            <div class="kpi-value tabular">${fmt(totalMonthInvoices)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label"><span>Limite total somado</span><span class="arc-badge arc-badge-success">Base + Garantido</span></div>
            <div class="kpi-value tabular">${fmt(Store.round2(state.cards.reduce((s, c) => s + (Number(c.limit) || 0) + getCardGuaranteedLimit(c.id).guaranteedTotal, 0)))}</div>
          </div>
        </section>
      ` : ''}

      ${state.cards.length === 0 ? `
        <div class="empty-state">
          <h3>Nenhum cartão de crédito cadastrado</h3>
          <p>Adicione seus cartões com limite, dia de fechamento e vencimento para acompanhar cada fatura mensal, compras parceladas e assinaturas recorrentes.</p>
          <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('card')">+ Cadastrar cartão</button>
        </div>
      ` : `
        <div class="grid-2">
          ${state.cards.map((card) => {
            const { dispYM, dispInv: inv, dispShort, dispFull } = resolveCardDisplayInvoice(card);
            const { committedTotal, unpaidMonthsCount } = Store.getCardCommittedLimit(card, state.receivedSchedules);
            const used = inv.total;
            const baseLimit = Number(card.limit) || 0;
            const { guaranteedTotal, linkedSubs } = getCardGuaranteedLimit(card.id);
            const effectiveLimit = Store.round2(baseLimit + guaranteedTotal);
            const avail = Store.round2(effectiveLimit - committedTotal);
            const pctDisplay = effectiveLimit > 0 ? Math.round((committedTotal / effectiveLimit) * 100) : (committedTotal > 0 ? 100 : 0);
            const pct = Math.min(100, Math.max(0, pctDisplay));
            const statusCls = inv.isPaid ? 'arc-badge-success' : inv.status === 'Aberta' ? 'arc-badge-info' : inv.status === 'Fechada' ? '' : 'arc-badge-warning';
            const totalAllPurchases = (card.purchases || []).length;
            return `
              <article class="arc-card">
                <div class="cc-header" style="margin-bottom:10px">
                  <div style="display:flex;align-items:center;gap:12px;min-width:0">
                    ${Store.renderBankLogo(card.bankId || card.bank, 34)}
                    <div style="min-width:0">
                      <h3 class="card-title" style="margin:0">${esc(card.name)}</h3>
                      <div class="cc-chip">${esc(formatCardChip(card))}</div>
                    </div>
                  </div>
                  <span class="arc-badge ${statusCls}" style="height:22px;font-size:11px;flex-shrink:0">Fatura ${inv.status}</span>
                </div>

                <div style="display:flex;align-items:center;gap:6px;flex-wrap:nowrap;margin-bottom:14px">
                  <button class="arc-btn arc-btn-primary arc-btn-sm" type="button" style="white-space:nowrap" onclick="window.FinoraApp.openCardInvoice('${card.id}', '${dispYM}')">Acessar fatura</button>
                  <button class="arc-btn arc-btn-secondary arc-btn-sm" type="button" style="white-space:nowrap" onclick="window.FinoraApp.openModal('cardPurchase', '${card.id}', '${dispYM}')">+ Compra</button>
                  <button class="arc-btn arc-btn-ghost arc-btn-sm" type="button" style="white-space:nowrap;margin-left:auto" onclick="window.FinoraApp.openModal('editCard', '${card.id}')" title="Configurar cartão">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                    <span>Configurar</span>
                  </button>
                </div>

                <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:10px">
                  <div>
                    <div style="font-size:11.5px;color:var(--text-muted)">Fatura ${dispShort}</div>
                    <div class="tabular" style="font-weight:600;font-size:1rem">${fmt(used)}</div>
                  </div>
                  <div>
                    <div style="font-size:11.5px;color:var(--text-muted)">Limite disponível</div>
                    <div class="tabular" style="font-weight:600;font-size:1rem;color:${avail < 0 ? 'var(--danger)' : 'var(--success)'}">${avail < 0 ? `- ${fmt(Math.abs(avail))}` : fmt(avail)}</div>
                  </div>
                  <div>
                    <div style="font-size:11.5px;color:var(--text-muted)">Comprometido</div>
                    <div class="tabular" style="font-weight:500;font-size:13px">${fmt(committedTotal)} (${unpaidMonthsCount}m)</div>
                  </div>
                </div>

                ${guaranteedTotal > 0 ? `
                  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;padding:8px 10px;border-radius:10px;background:var(--surface-muted);border:1px solid var(--border-subtle);font-size:12px;margin-bottom:12px">
                    <span style="color:var(--text-secondary)">Limite total <strong class="tabular" style="color:var(--foreground)">${fmt(effectiveLimit)}</strong></span>
                    <span class="arc-badge arc-badge-success" style="height:20px;font-size:11px">Base ${fmt(baseLimit)} + ${fmt(guaranteedTotal)} (${esc(linkedSubs.map((s) => s.name).join(', '))})</span>
                  </div>
                ` : ''}

                <div class="arc-progress" style="margin-bottom:16px">
                  <div class="arc-progress-bar ${pctDisplay > 80 ? 'is-danger' : ''}" style="width:${pct}%"></div>
                </div>

                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
                  <span style="font-size:12px;font-weight:500;color:var(--text-secondary)">Lançamentos desta fatura (${inv.items.length})</span>
                  <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" style="height:26px;font-size:12px" onclick="window.FinoraApp.openCardInvoice('${card.id}', '${dispYM}')">Ver detalhamento ›</button>
                </div>

                <div class="data-list">
                  ${inv.items.slice(0, 4).map((p) => `
                    <div class="data-row">
                      <div class="data-row-main">
                        <span class="data-row-title">${fmtDescWithLogo(p.description)}</span>
                        <span class="data-row-meta">
                          <span>Compra ${esc(p.date)}</span> · <span>${esc(p.category)}</span>
                          ${p.recurring
                            ? '<span class="arc-badge arc-badge-info" style="height:19px;font-size:10.5px">Recorrente</span>'
                            : `<span>· ${esc(p.displayInstallment || p.installments)}</span>`
                          }
                        </span>
                      </div>
                      <div class="data-row-right">
                        <span class="tabular" style="font-weight:500">${fmt(p.amount)}</span>
                        <button class="arc-btn arc-btn-ghost arc-btn-sm" onclick="window.FinoraApp.deleteCardPurchase('${card.id}', '${p.id}')" title="Remover">×</button>
                      </div>
                    </div>
                  `).join('') || `
                    <p style="font-size:13px;color:var(--text-muted);padding:8px 0">
                      ${totalAllPurchases > 0
                        ? `Nenhuma compra cai na fatura de ${dispFull}. Clique em Acessar fatura para navegar pelos outros meses.`
                        : 'Nenhuma compra lançada neste cartão ainda.'}
                    </p>
                  `}
                  ${inv.items.length > 4 ? `
                    <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" style="width:100%;margin-top:4px" onclick="window.FinoraApp.openCardInvoice('${card.id}', '${dispYM}')">Ver todos os ${inv.items.length} lançamentos da fatura</button>
                  ` : ''}
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `}
    `;
  }

  // CLT LOAN TIMELINE HELPERS
  function addMonthsToIsoDate(isoDate, monthOffset) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
    if (!m) return { iso: '', label: '', fullBr: '' };
    const y = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10) - 1;
    const d = parseInt(m[3], 10);
    const totalMonths = y * 12 + mo + (Number(monthOffset) || 0);
    const targetY = Math.floor(totalMonths / 12);
    const targetMo = ((totalMonths % 12) + 12) % 12;
    const maxDay = new Date(targetY, targetMo + 1, 0).getDate();
    const targetD = Math.min(d, maxDay);
    const iso = `${targetY}-${String(targetMo + 1).padStart(2, '0')}-${String(targetD).padStart(2, '0')}`;
    const shortMonth = (MONTH_NAMES[targetMo] || '').slice(0, 3);
    const label = `${shortMonth}/${String(targetY).slice(2)}`;
    const fullBr = `${String(targetD).padStart(2, '0')}/${String(targetMo + 1).padStart(2, '0')}/${targetY}`;
    return { iso, label, fullBr };
  }

  function fmtIsoDateBr(isoDate) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
    if (!m) return '';
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function getCltPaidSet(debt) {
    const total = Math.max(0, Number(debt?.totalInstallments) || 0);
    const set = new Set();
    if (Array.isArray(debt?.paidInstallmentNumbers)) {
      debt.paidInstallmentNumbers.forEach((n) => {
        const num = parseInt(n, 10);
        if (Number.isFinite(num) && num >= 1 && (total === 0 || num <= total)) set.add(num);
      });
    } else {
      const count = Math.max(0, Math.min(total, Number(debt?.paidInstallments) || 0));
      for (let i = 1; i <= count; i += 1) set.add(i);
    }
    return set;
  }

  // 6. DEBTS & CLT LOANS
  const expandedCltDebts = new Set();

  function renderDebts() {
    const allDebts = state.debts || [];
    const allClt = allDebts
      .filter((d) => d.isCltLoan)
      .slice()
      .sort((a, b) => (a.startDate || a.firstInstallmentDate || '9999-99-99').localeCompare(b.startDate || b.firstInstallmentDate || '9999-99-99'));
    const allExt = allDebts.filter((d) => !d.isCltLoan);

    const getDebtRemaining = (d) => {
      if (d.status === 'Quitada') return 0;
      if (d.isCltLoan) {
        const totalInst = Math.max(1, Number(d.totalInstallments) || 1);
        const instVal = Number(d.monthlyInstallment) || 0;
        const paidCount = getCltPaidSet(d).size;
        if (instVal > 0) return Store.round2(Math.max(0, instVal * (totalInst - paidCount)));
      }
      return Math.max(0, Number(d.currentAmount) || 0);
    };

    const pendingClt = Store.round2(allClt.reduce((s, d) => s + getDebtRemaining(d), 0));
    const pendingExt = Store.round2(allExt.reduce((s, d) => s + getDebtRemaining(d), 0));
    const totalPending = Store.round2(pendingClt + pendingExt);
    const activeCltCount = allClt.filter((d) => getDebtRemaining(d) > 0 && d.status !== 'Quitada').length;
    const activeExtCount = allExt.filter((d) => d.status !== 'Quitada').length;
    const monthlyPlannedClt = Store.round2(
      allClt.filter((d) => d.status !== 'Quitada' && getDebtRemaining(d) > 0).reduce((s, d) => s + (Number(d.monthlyInstallment) || 0), 0)
    );
    const monthlyPlannedExt = Store.round2(
      allExt.filter((d) => d.status !== 'Quitada' && d.autoPredict && Number(d.monthlyInstallment) > 0).reduce((s, d) => s + (Number(d.monthlyInstallment) || 0), 0)
    );
    const totalMonthlyPlanned = Store.round2(monthlyPlannedClt + monthlyPlannedExt);

    const statusFilters = [
      { id: 'all', label: 'Todas' },
      { id: 'Em dia', label: 'Em dia' },
      { id: 'Em dia (desconto em folha)', label: 'Em dia (folha)' },
      { id: 'Vou renegociar', label: 'Vou renegociar' },
      { id: 'Pensando', label: 'Pensando' },
      { id: 'Futuramente renegocio', label: 'Futuramente renegocio' },
      { id: 'Quitada', label: 'Quitada' },
    ];

    const matchesStatusFilter = (d) => {
      if (debtStatusFilter === 'all') return true;
      return d.status === debtStatusFilter;
    };

    const cltDebts = allClt.filter(matchesStatusFilter);
    const extDebts = allExt.filter(matchesStatusFilter);
    const filteredTotal = cltDebts.length + extDebts.length;

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <h2 style="font-size:1.25rem;font-weight:500">Dívidas externas &amp; Empréstimos CLT</h2>
          <p style="font-size:13px;color:var(--text-secondary)">Acompanhe o saldo pendente, filtre por situação e gere previsões mensais automáticas em Lançamentos.</p>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <button class="arc-btn arc-btn-secondary arc-btn-sm" type="button" onclick="window.FinoraApp.openModal('cltReconcile')" ${allClt.length === 0 ? 'disabled' : ''}>Conciliação consignado</button>
          <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('debt')">+ Nova Dívida / Consignado</button>
        </div>
      </div>

      ${allDebts.length > 0 ? `
        <section class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label"><span>Total pendente</span><span class="arc-badge ${totalPending > 0 ? 'arc-badge-warning' : 'arc-badge-success'}">${activeCltCount + activeExtCount} ativa(s)</span></div>
            <div class="kpi-value tabular">${fmt(totalPending)}</div>
            <div class="kpi-sub">Soma restante de consignados e dívidas externas</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label"><span>Pendente Consignado CLT</span><span class="arc-badge arc-badge-info">${activeCltCount} contrato(s)</span></div>
            <div class="kpi-value tabular">${fmt(pendingClt)}</div>
            <div class="kpi-sub">Desconto em folha: ${fmt(monthlyPlannedClt)}/mês</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label"><span>Pendente Dívidas externas</span><span class="arc-badge">${activeExtCount} dívida(s)</span></div>
            <div class="kpi-value tabular">${fmt(pendingExt)}</div>
            <div class="kpi-sub">Parcelas previstas: ${fmt(monthlyPlannedExt)}/mês</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label"><span>Parcelas previstas/mês</span><span class="arc-badge">CLT + Externas</span></div>
            <div class="kpi-value tabular">${fmt(totalMonthlyPlanned)}</div>
            <div class="kpi-sub">Comprometimento mensal com dívidas ativas</div>
          </div>
        </section>

        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          ${statusFilters.map((f) => {
            const count = f.id === 'all' ? allDebts.length : allDebts.filter((d) => d.status === f.id).length;
            const active = debtStatusFilter === f.id;
            return `
              <button type="button" class="arc-btn ${active ? 'arc-btn-primary' : 'arc-btn-secondary'} arc-btn-sm" style="height:30px;font-size:12px" onclick="window.FinoraApp.setDebtStatusFilter('${esc(f.id)}')">
                <span>${esc(f.label)}</span>
                <span style="opacity:0.75;font-size:11px">(${count})</span>
              </button>
            `;
          }).join('')}
        </div>
      ` : ''}

      ${allDebts.length === 0 ? `
        <div class="empty-state">
          <h3>Nenhuma dívida ou empréstimo cadastrado</h3>
          <p>Você pode mapear dívidas externas com histórico de propostas ou cadastrar um empréstimo CLT que desconta direto do seu salário previsto.</p>
          <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('debt')">+ Cadastrar dívida</button>
        </div>
      ` : filteredTotal === 0 ? `
        <div class="empty-state" style="padding:32px 16px">
          <h3>Nenhuma dívida em "${esc(debtStatusFilter)}"</h3>
          <p>Altere o filtro acima ou clique em Todas para ver todos os registros.</p>
          <button class="arc-btn arc-btn-secondary arc-btn-sm" type="button" onclick="window.FinoraApp.setDebtStatusFilter('all')">Ver todas as dívidas</button>
        </div>
      ` : ''}

      ${cltDebts.length > 0 ? `
        <section class="arc-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Empréstimos CLT (Desconto automático em folha)</h3>
              <p class="card-sub">Clique em qualquer parcela na linha do tempo para marcar ou desmarcar como paga e recalcular o restante</p>
            </div>
          </div>
          <div class="data-list">
            ${cltDebts.map((d) => {
              const payments = d.payments || [];
              const totalInst = Math.max(1, Number(d.totalInstallments) || 1);
              const instVal = Number(d.monthlyInstallment) || 0;
              const paidSet = getCltPaidSet(d);
              const paidCount = paidSet.size;
              const totalContract = instVal > 0 ? Store.round2(instVal * totalInst) : (Number(d.originalAmount) || 0);
              const paidTotal = instVal > 0 ? Store.round2(instVal * paidCount) : Store.round2(Math.max(0, totalContract - (Number(d.currentAmount) || 0)));
              const remaining = instVal > 0 ? Store.round2(Math.max(0, totalContract - paidTotal)) : (Number(d.currentAmount) || 0);
              const pct = totalInst > 0 ? Math.min(100, Math.round((paidCount / totalInst) * 100)) : 0;
              const isPaidOff = d.status === 'Quitada' || paidCount >= totalInst;
              const startBr = fmtIsoDateBr(d.contractStartDate);
              const firstBr = fmtIsoDateBr(d.firstInstallmentDate);

              const recMap = (d.reconciledInstallments && typeof d.reconciledInstallments === 'object') ? d.reconciledInstallments : {};
              const timelineChips = [];
              for (let i = 1; i <= totalInst; i += 1) {
                const info = addMonthsToIsoDate(d.firstInstallmentDate, i - 1);
                const isPaid = paidSet.has(i);
                const recInfo = recMap[i] || recMap[String(i)];
                const recBadge = recInfo
                  ? `<span style="display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border-radius:50%;background:#10b981;color:#fff;font-size:9px;margin-left:3px;flex-shrink:0" title="Conciliada com holerite de ${esc(formatYMName(recInfo.month || ''))}">✓</span>`
                  : '';
                timelineChips.push(`
                  <button type="button" class="clt-inst-chip ${isPaid ? 'is-paid' : ''}" onclick="window.FinoraApp.toggleCltInstallment('${d.id}', ${i})" title="Parcela ${i}/${totalInst}${info.fullBr ? ` (${info.fullBr})` : ''} · ${recInfo ? `Conciliada com holerite (${formatYMName(recInfo.month || '')})` : isPaid ? 'Paga (clique para desmarcar)' : 'Em aberto (clique para marcar como paga)'}">
                    <span class="clt-inst-num" style="display:inline-flex;align-items:center">${isPaid && !recInfo ? '✓ ' : ''}#${i}${recBadge}</span>
                    <span class="clt-inst-date">${esc(info.label || `Parc. ${i}`)}</span>
                  </button>
                `);
              }

              const isCardExpanded = Boolean(window.__expandedDebtCards && window.__expandedDebtCards.has(d.id));
              return `
                <div class="data-row" style="flex-direction:column;align-items:stretch;gap:${isCardExpanded ? '10px' : '0'};padding:${isCardExpanded ? '14px 12px' : '11px 12px'}">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                    <div class="data-row-main" style="cursor:pointer" onclick="window.FinoraApp.toggleDebtCard('${d.id}')">
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                        <span class="data-row-title">${esc(d.name)}</span>
                        <span class="arc-badge arc-badge-info" style="height:20px;font-size:10.5px">${esc(d.creditor)}</span>
                        ${isPaidOff ? '<span class="arc-badge arc-badge-success" style="height:20px;font-size:10.5px">Quitada</span>' : `<span style="font-size:11.5px;color:var(--text-muted)">${paidCount}/${totalInst} pagas</span>`}
                      </div>
                      ${isCardExpanded ? `
                        <span class="data-row-meta">
                          Desconta de: ${esc(d.company || 'CLT')}
                          ${startBr ? ` · Início ${startBr}` : ''}
                          ${firstBr ? ` · 1ª parcela ${firstBr}` : ''}
                        </span>
                      ` : ''}
                    </div>
                    <div class="data-row-right">
                      <span class="tabular amount-neg" style="font-weight:600">- ${fmt(instVal)}/mês</span>
                      <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" style="font-size:12px;color:var(--text-secondary)" onclick="window.FinoraApp.toggleDebtCard('${d.id}')">
                        ${isCardExpanded ? '▴ Minimizar' : '▾ Detalhes'}
                      </button>
                      <button class="arc-btn arc-btn-ghost arc-btn-sm" onclick="window.FinoraApp.openModal('editDebt', '${d.id}')">Editar</button>
                    </div>
                  </div>

                  ${isCardExpanded ? `
                    <div class="clt-summary-bar">
                      <div class="clt-summary-item">
                        <span class="clt-summary-label">Total (${totalInst}x)</span>
                        <span class="clt-summary-val tabular">${fmt(totalContract)}</span>
                      </div>
                      <div class="clt-summary-item">
                        <span class="clt-summary-label">Já pago (${paidCount}/${totalInst})</span>
                        <span class="clt-summary-val tabular" style="color:var(--success)">${fmt(paidTotal)}</span>
                      </div>
                      <div class="clt-summary-item">
                        <span class="clt-summary-label">Restante (${totalInst - paidCount}x)</span>
                        <span class="clt-summary-val tabular">${fmt(remaining)}</span>
                      </div>
                    </div>

                    <div class="arc-progress" style="height:6px">
                      <div class="arc-progress-bar" style="width:${pct}%"></div>
                    </div>

                    <div>
                      <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" style="padding:4px 8px;font-size:12px;color:var(--text-secondary)" onclick="window.FinoraApp.toggleCltTimeline('${d.id}')">
                        ${expandedCltDebts.has(d.id) ? `▴ Ocultar parcelas (${totalInst}x)` : `▾ Mostrar parcelas (${totalInst}x)`}
                      </button>
                    </div>

                    ${expandedCltDebts.has(d.id) ? `
                      <div class="clt-timeline-grid">
                        ${timelineChips.join('')}
                      </div>
                    ` : ''}
                  ` : ''}

                  ${payments.length > 0 ? `
                    <div style="display:flex;flex-wrap:wrap;gap:6px;padding-top:4px;border-top:1px solid var(--border-subtle)">
                      ${payments.slice().reverse().map((p) => `
                        <span class="arc-badge" style="font-size:11px;gap:5px">
                          <span>${p.method === 'payroll' ? 'Descontada' : 'Paga'} em ${esc(p.date)}</span>
                          <span class="tabular" style="font-weight:600">${fmt(p.amount)}</span>
                          ${p.excludedFromBalance ? '<span style="opacity:0.7">· fora do saldo</span>' : ''}
                        </span>
                      `).join('')}
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </section>
      ` : ''}

      ${extDebts.length > 0 ? `
        <div class="grid-2">
          ${extDebts.map((d) => {
            const badgeCls =
              d.status === 'Vou renegociar'
                ? 'arc-badge-warning'
                : d.status === 'Quitada'
                ? 'arc-badge-success'
                : d.status === 'Em dia'
                ? 'arc-badge-info'
                : 'arc-badge';
            const payments = d.payments || [];
            const srcAcc = d.sourceAccountId ? state.accounts.find((a) => a.id === d.sourceAccountId) : null;
            const dstAcc = d.destAccountId ? state.accounts.find((a) => a.id === d.destAccountId) : null;
            return `
              <article class="arc-card">
                <div class="card-head">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                      <h3 class="card-title">${esc(d.name)}</h3>
                      <span class="arc-badge ${badgeCls}">${esc(d.status)}</span>
                    </div>
                    <p class="card-sub">${esc(d.creditor)} · Original: ${fmt(d.originalAmount)}</p>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px">
                    <div style="text-align:right">
                      <div style="font-size:11px;color:var(--text-muted)">Valor atual</div>
                      <div class="tabular" style="font-family:var(--font-display);font-size:1.2rem;font-weight:500">${fmt(d.currentAmount)}</div>
                    </div>
                    <button class="arc-btn arc-btn-ghost arc-btn-sm" onclick="window.FinoraApp.openModal('editDebt', '${d.id}')">Editar</button>
                  </div>
                </div>

                ${d.autoPredict && Number(d.monthlyInstallment) > 0 && d.status !== 'Quitada' ? `
                  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;padding:8px 10px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle);font-size:12px;margin-bottom:10px">
                    <span style="color:var(--text-secondary)">
                      Previsão dia <strong style="color:var(--foreground)">${d.dueDay || 10}</strong>${d.businessDaysOnly ? ' (dia útil)' : ''} ·
                      <strong class="tabular" style="color:var(--foreground)">${fmt(d.monthlyInstallment)}/mês</strong>
                    </span>
                    <span class="arc-badge arc-badge-info" style="height:20px;font-size:11px">
                      ${d.paymentMethod === 'transfer_pay'
                        ? `Transf. ${esc(srcAcc ? srcAcc.name : 'Conta X')} → ${esc(dstAcc ? dstAcc.name : 'Outro banco')}`
                        : `Débito ${esc(srcAcc ? srcAcc.name : 'Conta')}`}
                    </span>
                  </div>
                ` : ''}

                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px">
                  <span style="font-size:12px;font-weight:500;color:var(--text-secondary)">Histórico (${(d.updates || []).length} atualizações · ${payments.length} pagamento(s))</span>
                  <div style="display:flex;gap:6px;flex-wrap:wrap">
                    ${d.status === 'Quitada' ? '' : `<button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('debtPayment', '${d.id}')">Marcar paga</button>`}
                    <button class="arc-btn arc-btn-ghost arc-btn-sm" onclick="window.FinoraApp.openModal('debtUpdate', '${d.id}')">+ Proposta</button>
                  </div>
                </div>

                ${payments.length > 0 ? `
                  <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">
                    ${payments.slice().reverse().map((p) => `
                      <span class="arc-badge arc-badge-success" style="font-size:11px;gap:5px">
                        <span>${p.method === 'payroll' ? 'Descontada do salário' : p.method === 'transfer_pay' ? 'Transferida' : 'Paga'} em ${esc(p.date)}</span>
                        <span class="tabular" style="font-weight:600">${fmt(p.amount)}</span>
                        ${p.excludedFromBalance ? '<span style="opacity:0.75">· fora do saldo</span>' : ''}
                      </span>
                    `).join('')}
                  </div>
                ` : ''}

                <div class="debt-timeline">
                  ${(d.updates || []).slice().reverse().map((u) => `
                    <div class="debt-update-item">
                      <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline">
                        <strong style="font-weight:500">${esc(u.where)}</strong>
                        <span class="tabular" style="font-weight:600">${fmt(u.value)}</span>
                      </div>
                      <div style="font-size:12px;color:var(--text-muted);margin:2px 0">
                        Visto em ${esc(u.date)} · Decisão: <span style="color:var(--foreground)">${esc(u.decision)}</span>
                      </div>
                      ${u.note ? `<div style="font-size:12.5px;color:var(--text-secondary)">${esc(u.note)}</div>` : ''}
                    </div>
                  `).join('') || '<div style="font-size:12.5px;color:var(--text-muted)">Nenhuma atualização registrada ainda.</div>'}
                </div>
              </article>
            `;
          }).join('')}
        </div>
      ` : ''}
    `;
  }

  // 7. PROFILE (User Identity, License Icon+Tag & Password)
  function renderProfile() {
    const licMeta = getLicenseMeta(state.user.plan);
    const firstName = firstNameOf(state.user.preferredName || state.user.email);
    const initial = firstName.charAt(0).toUpperCase();
    const tagPrefs = getUserTagPrefs();
    const availableTags = getAvailableUserTags();
    const profileTagsHtml = renderUserTagsForPlace('profile');
    const anyTagVisible = availableTags.some((t) => tagPrefs.overview[t.key] || tagPrefs.menu[t.key] || tagPrefs.profile[t.key]);

    contentEl.innerHTML = `
      <section class="arc-card" style="padding:22px 24px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px;background:linear-gradient(135deg, var(--surface) 0%, var(--surface-subtle) 100%)">
        <div style="display:flex;align-items:center;gap:16px;min-width:0">
          <div style="width:56px;height:56px;border-radius:18px;background:#0F1012;color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-size:1.35rem;font-weight:700;flex-shrink:0;box-shadow:0 6px 16px rgba(0,0,0,0.14)">${esc(initial)}</div>
          <div style="min-width:0">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <h2 style="font-size:1.25rem;font-weight:600;margin:0;letter-spacing:-0.02em">${esc(state.user.preferredName || firstName)}</h2>
              ${profileTagsHtml}
            </div>
            <p style="font-size:13px;color:var(--text-secondary);margin-top:4px">${esc(state.user.email)} · ${esc(licMeta.desc)}</p>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.navigate('settings')">Configurações</button>
        </div>
      </section>

      <section class="arc-card">
        <div class="card-head" style="flex-wrap:wrap;gap:10px">
          <div>
            <h3 class="card-title">Minhas Tags e Exibição</h3>
            <p class="card-sub">Toque nos botões de cada tag para escolher onde ela aparece (preto = visível)</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-tags-hide-all" ${!anyTagVisible ? 'disabled style="opacity:0.55"' : ''}>Ocultar todas</button>
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-tags-show-all">Mostrar todas</button>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${availableTags.map((t) => {
            const places = [
              { id: 'overview', label: 'Painel' },
              { id: 'menu', label: 'Menu' },
              { id: 'profile', label: 'Perfil' }
            ];
            return `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 14px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--surface-subtle)">
                <div style="display:flex;align-items:center;gap:10px;min-width:180px;flex-wrap:wrap">
                  ${t.badgeHtml}
                  <span style="font-size:12px;color:var(--text-secondary)">${esc(t.desc)}</span>
                </div>
                <div style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap">
                  ${places.map((p) => {
                    const active = tagPrefs[p.id] && tagPrefs[p.id][t.key] !== false;
                    return `<button type="button" class="js-tag-pill" data-place="${p.id}" data-tag="${t.key}" style="height:28px;padding:0 12px;border-radius:999px;font-size:11.5px;font-weight:${active ? '600' : '500'};border:1px solid ${active ? '#0F1012' : 'var(--border)'};background:${active ? '#0F1012' : 'var(--surface)'};color:${active ? '#FFFFFF' : 'var(--text-secondary)'};cursor:pointer;transition:all 0.15s ease">${p.label}</button>`;
                  }).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <div class="grid-2">
        <section class="arc-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Dados pessoais</h3>
              <p class="card-sub">Como você aparece no Finora e seus dados de contato</p>
            </div>
          </div>
          <form id="profile-edit-form" style="display:flex;flex-direction:column;gap:14px">
            <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:12px">
              <div class="arc-field">
                <label class="arc-label" for="prof-pref-name">Como prefere ser chamado(a)</label>
                <input class="arc-input" id="prof-pref-name" value="${esc(state.user.preferredName)}" required />
              </div>
              <div class="arc-field">
                <label class="arc-label" for="prof-pronoun">Pronome</label>
                <select class="arc-select" id="prof-pronoun">
                  <option value="ele/dele" ${(state.user.pronoun || 'ele/dele') === 'ele/dele' ? 'selected' : ''}>ele/dele</option>
                  <option value="ela/dela" ${state.user.pronoun === 'ela/dela' ? 'selected' : ''}>ela/dela</option>
                </select>
              </div>
            </div>
            <div class="arc-field">
              <label class="arc-label" for="prof-email">E-mail da conta</label>
              <input class="arc-input" id="prof-email" type="email" value="${esc(state.user.email)}" readonly style="opacity:0.7" />
            </div>
            <div class="arc-field">
              <label class="arc-label" for="prof-phone">Telefone (WhatsApp)</label>
              <input class="arc-input mono" id="prof-phone" type="tel" inputmode="numeric" maxlength="18" value="${esc(state.user.phone || '')}" placeholder="(85) 9 9999-9999" />
            </div>
            <div style="display:flex;justify-content:flex-end">
              <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar alterações</button>
            </div>
          </form>
        </section>

        <section class="arc-card" style="display:flex;flex-direction:column;justify-content:space-between">
          <div>
            <div class="card-head">
              <div>
                <h3 class="card-title">Segurança e Acesso</h3>
                <p class="card-sub">Defina ou atualize sua senha para entrar com e-mail em qualquer dispositivo</p>
              </div>
            </div>
            <form id="profile-pass-form" style="display:flex;flex-direction:column;gap:14px">
              <div class="arc-field">
                <label class="arc-label" for="prof-new-pass">Nova senha (mínimo 6 caracteres)</label>
                <input class="arc-input" id="prof-new-pass" type="password" minlength="6" placeholder="Digite sua nova senha" required />
              </div>
              <div style="display:flex;justify-content:flex-end">
                <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm" id="btn-prof-save-pass">Atualizar senha</button>
              </div>
            </form>
          </div>
          <div style="margin-top:18px;padding:12px 14px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle);font-size:12px;color:var(--text-secondary);line-height:1.45">
            Sua conta está protegida por autenticação Firebase. Seus dados financeiros ficam sincronizados na nuvem em tempo real.
          </div>
        </section>
      </div>
    `;

    contentEl.querySelectorAll('.js-tag-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const place = btn.dataset.place;
        const tag = btn.dataset.tag;
        const next = getUserTagPrefs();
        if (next[place]) next[place][tag] = !next[place][tag];
        state.user.tagPrefs = next;
        saveAndRender();
      });
    });

    const setAllTagsState = (val) => {
      const makePlace = () => {
        const o = {};
        ALL_USER_TAG_KEYS.forEach((k) => { o[k] = val; });
        return o;
      };
      state.user.tagPrefs = { overview: makePlace(), menu: makePlace(), profile: makePlace() };
      saveAndRender();
    };

    const btnHideAll = document.getElementById('btn-tags-hide-all');
    if (btnHideAll) {
      btnHideAll.addEventListener('click', () => {
        setAllTagsState(false);
        UI.toast('Todas as tags foram ocultadas.', 'success');
      });
    }

    const btnShowAll = document.getElementById('btn-tags-show-all');
    if (btnShowAll) {
      btnShowAll.addEventListener('click', () => {
        setAllTagsState(true);
        UI.toast('Todas as tags foram ativadas.', 'success');
      });
    }

    const phoneEl = document.getElementById('prof-phone');
    let isFormattingPhone = false;
    const applyPhoneMask = (e) => {
      if (isFormattingPhone || (e && e.isComposing)) return;
      const formatted = Store.formatPhone(phoneEl.value);
      if (phoneEl.value !== formatted) {
        isFormattingPhone = true;
        phoneEl.value = formatted;
        isFormattingPhone = false;
      }
    };
    phoneEl.addEventListener('input', applyPhoneMask);
    phoneEl.addEventListener('blur', applyPhoneMask);

    document.getElementById('profile-edit-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.user.preferredName = document.getElementById('prof-pref-name').value.trim();
      state.user.pronoun = document.getElementById('prof-pronoun').value || 'ele/dele';
      state.user.phone = phoneEl.value.trim();
      saveAndRender();
      UI.toast('Perfil atualizado.', 'success');
    });

    document.getElementById('profile-pass-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pwInput = document.getElementById('prof-new-pass');
      const saveBtn = document.getElementById('btn-prof-save-pass');
      const pw = pwInput.value;
      if (!pw || pw.length < 6) {
        UI.toast('A senha precisa ter pelo menos 6 caracteres.', 'warning');
        return;
      }
      await UI.withBtnLoading(saveBtn, 'Salvando...', async () => {
        try {
          await Cloud.setAccountPassword(pw);
          pwInput.value = '';
          UI.toast('Senha salva! Agora você pode entrar com e-mail e senha.', 'success');
        } catch (err) {
          const code = err && err.code ? err.code : '';
          if (code === 'auth/requires-recent-login') {
            UI.toast('Por segurança, saia e entre novamente uma vez antes de alterar a senha.', 'warning');
          } else {
            UI.toast('Não foi possível salvar a senha. Tente novamente.', 'warning');
          }
          console.error(err);
        }
      });
    });
  }

  // 8. SETTINGS (Start Date, Notifications, Appearance & Data)
  // 8B. SUPPORT & REPORTES (Tickets, Protocol, Status Timeline & Persistent Chat)
  let supportTickets = [];
  let supportTicketsLoaded = false;
  let supportLoading = false;
  let selectedSupportTicketId = null;

  function fmtDateTimeBR(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  function normalizeSupportStatus(st) {
    if (st === 'Em análise' || st === 'Em andamento') return 'Com a equipe';
    if (st === 'Respondido') return 'Aguardando você';
    if (st === 'Resolvido') return 'Finalizado';
    return st || 'Aberto';
  }

  function supportStatusBadgeCls(st) {
    const s = normalizeSupportStatus(st);
    if (s === 'Finalizado') return 'arc-badge-success';
    if (s === 'Aguardando você') return 'arc-badge-info';
    if (s === 'Com a equipe') return 'arc-badge-warning';
    return 'arc-badge';
  }

  async function refreshSupportTickets(selectId = null) {
    if (!Cloud || typeof Cloud.listMySupportTickets !== 'function') return;
    supportLoading = true;
    try {
      supportTickets = await Cloud.listMySupportTickets();
      supportTicketsLoaded = true;
      if (selectId) selectedSupportTicketId = selectId;
      else if (selectedSupportTicketId && !supportTickets.some((t) => t.id === selectedSupportTicketId)) selectedSupportTicketId = null;
      else if (selectedSupportTicketId && !supportTickets.some((t) => t.id === selectedSupportTicketId)) {
        selectedSupportTicketId = supportTickets[0] ? supportTickets[0].id : null;
      }
    } catch (err) {
      console.error(err);
      UI.toast('Não foi possível carregar seus chamados.', 'warning');
    } finally {
      supportLoading = false;
      if (currentView === 'support') renderSupport();
    }
  }

  const SUP_READ_KEY = 'finora_sup_read_v1';
  function getSupportReadMap() {
    try {
      return JSON.parse(localStorage.getItem(SUP_READ_KEY) || '{}') || {};
    } catch (_) {
      return {};
    }
  }
  function getLastAdminMsgAt(ticket) {
    const msgs = Array.isArray(ticket && ticket.messages) ? ticket.messages : [];
    for (let i = msgs.length - 1; i >= 0; i -= 1) {
      if (msgs[i] && msgs[i].sender === 'admin') return String(msgs[i].at || ticket.updatedAt || '');
    }
    return '';
  }
  function markSupportTicketRead(ticket) {
    if (!ticket || !ticket.id) return;
    const lastAt = getLastAdminMsgAt(ticket);
    if (!lastAt) return;
    const map = getSupportReadMap();
    if (map[ticket.id] === lastAt) return;
    map[ticket.id] = lastAt;
    try { localStorage.setItem(SUP_READ_KEY, JSON.stringify(map)); } catch (_) {}
  }
  function getUnreadSupportCount() {
    const map = getSupportReadMap();
    return (supportTickets || []).filter((t) => {
      if (normalizeSupportStatus(t.status) === 'Finalizado') return false;
      const lastAt = getLastAdminMsgAt(t);
      return lastAt && map[t.id] !== lastAt;
    }).length;
  }
  function updateSupportNavBadge() {
    const el = document.getElementById('nav-support-count');
    if (!el) return;
    const count = getUnreadSupportCount();
    el.textContent = String(count);
    el.style.display = count > 0 ? 'inline-flex' : 'none';
  }
  function showClickableSupportNotification(text, ticketId) {
    if (UI.getToastPref && UI.getToastPref() === 'hidden') return;
    const existing = document.getElementById('finora-sup-live-notif');
    if (existing) existing.remove();
    const pref = UI.getToastPref ? UI.getToastPref() : 'bottom-right';
    const isTop = pref === 'top-right';
    const el = document.createElement('button');
    el.type = 'button';
    el.id = 'finora-sup-live-notif';
    el.style.cssText = `
      position:fixed;${isTop ? 'top:18px' : 'bottom:22px'};right:20px;z-index:9999;
      display:flex;align-items:center;gap:10px;max-width:360px;padding:12px 15px;
      border-radius:14px;border:1px solid var(--border);background:var(--surface-raised);
      color:var(--foreground);box-shadow:var(--shadow-floating);cursor:pointer;
      text-align:left;font-family:var(--font-body);font-size:13px;line-height:1.35;
    `;
    el.innerHTML = `
      <span style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:999px;background:var(--info-subtle);color:var(--info);flex-shrink:0">💬</span>
      <span style="display:flex;flex-direction:column;gap:2px">
        <strong style="font-size:12.5px">${esc(text)}</strong>
        <span style="font-size:11.5px;color:var(--text-secondary)">Clique para abrir o chat do suporte →</span>
      </span>
    `;
    el.addEventListener('click', () => {
      el.remove();
      selectedSupportTicketId = ticketId || null;
      navigate('support');
    });
    document.body.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.remove(); }, 7000);
  }

  let supShiftSpaceBound = false;
  if (!supShiftSpaceBound) {
    supShiftSpaceBound = true;
    document.addEventListener('keydown', (e) => {
      if (!e.shiftKey || (e.code !== 'Space' && e.key !== ' ')) return;
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const inp = document.getElementById('sup-reply-input');
      if (!inp) return;
      e.preventDefault();
      inp.focus();
      inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  let unsubSupportTickets = null;
  function startSupportTicketsListener() {
    if (unsubSupportTickets) {
      unsubSupportTickets();
      unsubSupportTickets = null;
    }
    if (!Cloud || typeof Cloud.subscribeMySupportTickets !== 'function') return;
    let initialized = false;
    let prevMap = new Map();
    unsubSupportTickets = Cloud.subscribeMySupportTickets((items) => {
      if (initialized) {
        items.forEach((t) => {
          const prev = prevMap.get(t.id);
          if (!prev) return;
          const prevMsgs = Array.isArray(prev.messages) ? prev.messages.length : 0;
          const nextMsgs = Array.isArray(t.messages) ? t.messages.length : 0;
          const statusChanged = prev.status !== t.status;
          const hasNewAdminMsg =
            nextMsgs > prevMsgs &&
            t.messages[nextMsgs - 1] &&
            t.messages[nextMsgs - 1].sender === 'admin';

          const viewingThisTicket = currentView === 'support' && selectedSupportTicketId === t.id;
          if (!viewingThisTicket) {
            if (hasNewAdminMsg) {
              showClickableSupportNotification(`Nova mensagem do Suporte no chamado ${t.protocol}`, t.id);
            } else if (statusChanged) {
              showClickableSupportNotification(`Chamado ${t.protocol} atualizado para "${t.status}"`, t.id);
            }
          } else if (hasNewAdminMsg) {
            markSupportTicketRead(t);
          }
        });
      }
      prevMap = new Map(items.map((t) => [t.id, t]));
      initialized = true;

      supportTickets = items;
      supportTicketsLoaded = true;
      if (selectedSupportTicketId && !items.some((t) => t.id === selectedSupportTicketId)) {
        selectedSupportTicketId = null;
      }
      updateSupportNavBadge();
      if (currentView === 'support') renderSupport();
    });
  }

  let roadmapItems = [];
  let unsubRoadmapItems = null;
  function ensureRoadmapListener() {
    if (unsubRoadmapItems || !Cloud || typeof Cloud.subscribeRoadmapItems !== 'function') return;
    unsubRoadmapItems = Cloud.subscribeRoadmapItems((items) => {
      roadmapItems = items;
      if (currentView === 'roadmap') renderRoadmap();
    });
  }

  function renderRoadmap() {
    ensureRoadmapListener();
    const myUid = (state && state.user && state.user.uid) || (Cloud && Cloud.auth && Cloud.auth.currentUser && Cloud.auth.currentUser.uid) || '';
    contentEl.innerHTML = `
      <section class="arc-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px">
        <div>
          <h2 class="card-title" style="font-size:1.15rem">Roadmap de Futuras Atualizações</h2>
          <p class="card-sub">Vote com ▲ (priorizar) ou ▼ (menor prioridade) para ajudar a definir o que vem primeiro no Finora</p>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.navigate('support')">‹ Voltar para Suporte</button>
          <button type="button" class="arc-btn arc-btn-primary arc-btn-sm" id="btn-rm-suggest">+ Sugerir ideia</button>
        </div>
      </section>

      ${roadmapItems.length === 0 ? `
        <div class="empty-state">
          <h3>Nenhum item no Roadmap ainda</h3>
          <p>Envie uma sugestão pelo botão <strong>+ Sugerir ideia</strong>! As melhores ideias são lançadas aqui para votação da comunidade.</p>
        </div>
      ` : `
        <div style="display:flex;flex-direction:column;gap:12px">
          ${roadmapItems.map((it, idx) => {
            const score = Number(it.score) || 0;
            const myVote = it.votes && myUid ? Number(it.votes[myUid] || 0) : 0;
            const stCls = it.status === 'Concluído' ? 'arc-badge-success' : it.status === 'Em desenvolvimento' ? 'arc-badge-info' : it.status === 'Planejado' ? 'arc-badge-warning' : '';
            return `
              <section class="arc-card" style="padding:16px 18px;display:flex;align-items:center;gap:16px">
                <div style="display:flex;flex-direction:column;align-items:center;gap:4px;min-width:48px;padding:6px;border-radius:12px;border:1px solid var(--border);background:var(--surface-subtle)">
                  <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm js-rm-vote" data-rm-id="${esc(it.id)}" data-dir="1" title="Votar para cima (priorizar)" style="height:24px;width:32px;padding:0;font-size:13px;color:${myVote === 1 ? 'var(--success)' : 'var(--text-secondary)'};background:${myVote === 1 ? 'var(--success-subtle)' : 'transparent'}">▲</button>
                  <strong class="tabular" style="font-size:14px;color:${score > 0 ? 'var(--success)' : score < 0 ? 'var(--danger)' : 'var(--foreground)'}">${score > 0 ? `+${score}` : score}</strong>
                  <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm js-rm-vote" data-rm-id="${esc(it.id)}" data-dir="-1" title="Votar para baixo" style="height:24px;width:32px;padding:0;font-size:13px;color:${myVote === -1 ? 'var(--danger)' : 'var(--text-secondary)'};background:${myVote === -1 ? 'var(--danger-subtle)' : 'transparent'}">▼</button>
                </div>
                <div style="display:flex;flex-direction:column;gap:5px;min-width:0;flex:1">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                    <span class="mono" style="font-size:11.5px;color:var(--text-muted)">#${idx + 1}</span>
                    <strong style="font-size:14.5px;color:var(--foreground)">${esc(it.title)}</strong>
                    <span class="arc-badge ${stCls}" style="height:20px;font-size:10.5px">${esc(it.status || 'Em votação')}</span>
                    <span class="arc-badge" style="height:20px;font-size:10.5px">${esc(it.category || 'Sugestão')}</span>
                  </div>
                  ${it.description ? `<p style="font-size:13px;color:var(--text-secondary);margin:0;line-height:1.45">${esc(it.description)}</p>` : ''}
                </div>
              </section>
            `;
          }).join('')}
        </div>
      `}
    `;

    const suggestBtn = document.getElementById('btn-rm-suggest');
    if (suggestBtn) suggestBtn.addEventListener('click', () => openNewSupportTicketModal());

    contentEl.querySelectorAll('.js-rm-vote').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          await Cloud.voteRoadmapItem(btn.dataset.rmId, Number(btn.dataset.dir));
        } catch (err) {
          console.error(err);
          UI.toast('Não foi possível registrar seu voto.', 'warning');
          btn.disabled = false;
        }
      });
    });
  }

  function openNewSupportTicketModal() {
    showModal(`
      <div class="arc-dialog-head">
        <div>
          <h3 class="arc-dialog-title">Abrir novo chamado</h3>
          <p class="arc-dialog-desc">Envie um bug, sugestão, feedback ou dúvida. Um protocolo será gerado para acompanhamento em chat.</p>
        </div>
        <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
      </div>
      <form id="m-sup-form" class="form-grid">
        <div class="arc-field">
          <label class="arc-label">Categoria</label>
          <select class="arc-select" id="m-sup-cat">
            <option value="Bug">Bug / Erro</option>
            <option value="Sugestão">Sugestão de melhoria</option>
            <option value="Feedback">Feedback geral</option>
            <option value="Dúvida">Dúvida</option>
          </select>
        </div>
        <div class="arc-field">
          <label class="arc-label">Assunto</label>
          <input class="arc-input" id="m-sup-subj" placeholder="Ex: Erro ao importar extrato..." required maxlength="140" />
        </div>
        <div class="arc-field form-span-2">
          <label class="arc-label">Descreva o que aconteceu ou sua ideia</label>
          <textarea class="arc-textarea" id="m-sup-msg" style="min-height:110px" placeholder="Conte com detalhes para podermos ajudar mais rápido..." required></textarea>
        </div>
        <div class="arc-dialog-foot form-span-2">
          <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
          <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm" id="m-sup-submit">Abrir chamado</button>
        </div>
      </form>
    `);

    document.getElementById('m-sup-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!Cloud || typeof Cloud.createSupportTicket !== 'function') {
        UI.toast('Serviço de chamados indisponível no momento.', 'warning');
        return;
      }
      const btn = document.getElementById('m-sup-submit');
      btn.disabled = true;
      btn.textContent = 'Abrindo...';
      try {
        const created = await Cloud.createSupportTicket({
          category: document.getElementById('m-sup-cat').value,
          subject: document.getElementById('m-sup-subj').value.trim(),
          message: document.getElementById('m-sup-msg').value.trim(),
          userName: (state.user && (state.user.preferredName || state.user.name)) || 'Usuário',
        });
        try {
          const notifyUrl = getOpenFinanceEndpoint().replace('/api/openfinance/sync', '/api/notify/ticket');
          fetch(notifyUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              protocol: created.protocol,
              category: created.category,
              subject: created.subject,
              message: document.getElementById('m-sup-msg').value.trim(),
              userName: (state.user && (state.user.preferredName || state.user.name)) || 'Usuário',
              userEmail: (state.user && state.user.email) || '',
            }),
          }).catch(() => {});
        } catch (_) {}
        closeModal();
        UI.toast(`Chamado ${created.protocol} aberto com sucesso!`, 'success');
        await refreshSupportTickets(created.id);
      } catch (err) {
        console.error(err);
        UI.toast(err.message || 'Erro ao abrir chamado.', 'danger');
        btn.disabled = false;
        btn.textContent = 'Abrir chamado';
      }
    });
  }

  let supportFilterStatus = 'Aberto';
  let supportTrayCollapsed = false;
  let pendingSupAttachments = [];

  function supCatCls(cat) {
    const c = String(cat || '').toLowerCase();
    if (c.includes('bug') || c.includes('erro')) return 'is-bug';
    if (c.includes('sugest')) return 'is-sug';
    if (c.includes('feed')) return 'is-feed';
    return 'is-other';
  }

  function readAttachmentFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('Arquivo inválido.'));
      if (file.type && file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Erro ao ler imagem.'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Imagem inválida.'));
          img.onload = () => {
            const maxDim = 960;
            let w = img.width;
            let h = img.height;
            if (w > maxDim || h > maxDim) {
              const ratio = Math.min(maxDim / w, maxDim / h);
              w = Math.round(w * ratio);
              h = Math.round(h * ratio);
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
            resolve({ name: file.name, type: 'image/jpeg', dataUrl });
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      } else {
        if (file.size > 180000) return reject(new Error('Arquivo não-imagem deve ter no máximo 180 KB.'));
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Erro ao ler arquivo.'));
        reader.onload = () => resolve({ name: file.name, type: file.type || 'application/octet-stream', dataUrl: reader.result });
        reader.readAsDataURL(file);
      }
    });
  }

  function openSupportMetricsModal(ticketsList) {
    const existing = document.getElementById('sup-metrics-backdrop');
    if (existing) existing.remove();

    const total = ticketsList.length;
    const norm = ticketsList.map((t) => ({ ...t, _st: normalizeSupportStatus(t.status) }));
    const openCnt = norm.filter((t) => t._st === 'Aberto').length;
    const teamCnt = norm.filter((t) => t._st === 'Com a equipe').length;
    const waitCnt = norm.filter((t) => t._st === 'Aguardando você').length;
    const doneCnt = norm.filter((t) => t._st === 'Finalizado').length;
    const rate = total > 0 ? Math.round((doneCnt / total) * 100) : 0;

    const cats = [
      { label: 'Bug / Erro', count: norm.filter((t) => supCatCls(t.category) === 'is-bug').length, cls: 'is-bug' },
      { label: 'Sugestão', count: norm.filter((t) => supCatCls(t.category) === 'is-sug').length, cls: 'is-sug' },
      { label: 'Feedback', count: norm.filter((t) => supCatCls(t.category) === 'is-feed').length, cls: 'is-feed' },
      { label: 'Dúvida / Outros', count: norm.filter((t) => supCatCls(t.category) === 'is-other').length, cls: 'is-other' },
    ].sort((a, b) => b.count - a.count);

    const bd = document.createElement('div');
    bd.id = 'sup-metrics-backdrop';
    bd.className = 'sup-metrics-backdrop';
    bd.innerHTML = `
      <aside class="sup-metrics-drawer" role="dialog" aria-label="Métricas do Suporte">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
          <div>
            <h3 style="font-size:1.05rem;font-weight:600;margin:0">Métricas do Suporte</h3>
            <p style="font-size:12px;color:var(--text-secondary);margin:3px 0 0">Resumo de chamados, taxa de resolução e ranking.</p>
          </div>
          <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" id="m-sup-metrics-close">✕</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
          <div class="kpi-card" style="padding:12px 14px">
            <div class="kpi-label"><span>Total de chamados</span></div>
            <div class="kpi-value tabular" style="font-size:1.35rem">${total}</div>
          </div>
          <div class="kpi-card" style="padding:12px 14px">
            <div class="kpi-label"><span>Taxa de resolução</span></div>
            <div class="kpi-value tabular" style="font-size:1.35rem">${rate}%</div>
            <div style="height:5px;border-radius:99px;background:var(--surface-subtle);overflow:hidden;margin-top:4px">
              <div style="width:${rate}%;height:100%;background:#16a34a"></div>
            </div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">
          <div style="padding:10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--surface-subtle);display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:12px;color:var(--text-muted)">Abertos</span>
            <strong class="tabular" style="font-size:1rem">${openCnt}</strong>
          </div>
          <div style="padding:10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--surface-subtle);display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:12px;color:var(--text-muted)">Com a equipe</span>
            <strong class="tabular" style="font-size:1rem">${teamCnt}</strong>
          </div>
          <div style="padding:10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--surface-subtle);display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:12px;color:var(--text-muted)">Aguardando você</span>
            <strong class="tabular" style="font-size:1rem">${waitCnt}</strong>
          </div>
          <div style="padding:10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--surface-subtle);display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:12px;color:var(--text-muted)">Finalizados</span>
            <strong class="tabular" style="font-size:1rem;color:#16a34a">${doneCnt}</strong>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px">
          <div style="font-size:12px;font-weight:600;color:var(--text-secondary)">Ranking por categoria</div>
          ${cats.map((c) => {
            const pct = total > 0 ? Math.round((c.count / total) * 100) : 0;
            return `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--surface-subtle)">
                <span class="sup-cat-pill ${c.cls}">${c.label}</span>
                <span class="tabular" style="font-size:12.5px;font-weight:600">${c.count} <span style="font-weight:400;color:var(--text-muted)">(${pct}%)</span></span>
              </div>
            `;
          }).join('')}
        </div>
      </aside>
    `;
    document.body.appendChild(bd);
    const closeMetrics = () => {
      document.removeEventListener('keydown', onEsc);
      bd.remove();
    };
    const onEsc = (e) => { if (e.key === 'Escape') closeMetrics(); };
    document.addEventListener('keydown', onEsc);
    bd.addEventListener('click', (e) => { if (e.target === bd) closeMetrics(); });
    const closeBtn = document.getElementById('m-sup-metrics-close');
    if (closeBtn) closeBtn.addEventListener('click', closeMetrics);
  }

  function renderSupport() {
    if (!supportTicketsLoaded && !supportLoading) {
      refreshSupportTickets();
    }

    const statusOrder = ['Aberto', 'Com a equipe', 'Aguardando você', 'Finalizado'];
    const filteredTickets = supportTickets.filter((t) => {
      if (supportFilterStatus === 'all') return true;
      return normalizeSupportStatus(t.status) === supportFilterStatus;
    });
    const activeTicket = selectedSupportTicketId
      ? (supportTickets.find((t) => t.id === selectedSupportTicketId) || null)
      : null;
    if (activeTicket) {
      markSupportTicketRead(activeTicket);
      updateSupportNavBadge();
    }
    const activeStatus = activeTicket ? normalizeSupportStatus(activeTicket.status) : 'Aberto';
    const activeIdx = Math.max(0, statusOrder.indexOf(activeStatus));
    const hasOpen = filteredTickets.some((t) => normalizeSupportStatus(t.status) !== 'Finalizado');
    const trayLabel = supportFilterStatus === 'all' ? 'Todos os chamados' : supportFilterStatus;

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <h2 style="font-size:1.25rem;font-weight:500">Suporte &amp; Reportes</h2>
          <p style="font-size:13px;color:var(--text-secondary)">Envie bugs, sugestões ou feedbacks e acompanhe cada chamado em tempo real.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.navigate('roadmap')">Roadmap</button>
          <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-sup-refresh">${supportLoading ? 'Atualizando...' : 'Atualizar'}</button>
          <button type="button" class="arc-btn arc-btn-primary arc-btn-sm" id="btn-sup-new">+ Novo chamado</button>
        </div>
      </div>

      <div class="arc-tabs" id="sup-filter-tabs" style="width:fit-content">
        <button type="button" class="arc-tab ${supportFilterStatus === 'Aberto' ? 'is-active' : ''}" data-sfilter="Aberto">Aberto</button>
        <button type="button" class="arc-tab ${supportFilterStatus === 'Com a equipe' ? 'is-active' : ''}" data-sfilter="Com a equipe">Com a equipe</button>
        <button type="button" class="arc-tab ${supportFilterStatus === 'Aguardando você' ? 'is-active' : ''}" data-sfilter="Aguardando você">Aguardando você</button>
        <button type="button" class="arc-tab ${supportFilterStatus === 'Finalizado' ? 'is-active' : ''}" data-sfilter="Finalizado">Finalizado</button>
        <button type="button" class="arc-tab ${supportFilterStatus === 'all' ? 'is-active' : ''}" data-sfilter="all">Tudo</button>
      </div>

      ${activeTicket ? `
        <section class="arc-card" style="display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-bottom:8px;border-bottom:1px solid var(--border-subtle)">
            <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" id="btn-sup-back" style="padding-left:4px">&larr; Voltar aos chamados</button>
            <span style="font-size:11.5px;color:var(--text-muted)">Aberto em ${esc(fmtDateTimeBR(activeTicket.createdAt))}</span>
          </div>

          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="sup-id-pill mono">${esc(activeTicket.protocol)}${Number(activeTicket.version) > 1 ? ` · v${Number(activeTicket.version)}` : ''}</span>
              ${Number(activeTicket.version) > 1 ? `<span class="arc-badge arc-badge-warning" style="height:20px;font-size:10.5px">Reaberto (${Number(activeTicket.version) - 1}x)</span>` : ''}
              <span class="sup-cat-pill ${supCatCls(activeTicket.category)}">${esc(activeTicket.category)}</span>
              <span class="arc-badge ${supportStatusBadgeCls(activeStatus)}">${esc(activeStatus)}</span>
            </div>
            <h3 class="card-title" style="margin-top:6px">${esc(activeTicket.subject)}</h3>
          </div>

          <div class="support-timeline" aria-label="Linha do tempo do chamado">
            ${statusOrder.map((st, idx) => `
              <div class="support-step ${idx < activeIdx ? 'is-done' : idx === activeIdx ? 'is-current' : ''}">
                <span class="support-step-dot"></span>
                <span>${st}</span>
                ${idx < statusOrder.length - 1 ? '<span style="opacity:0.4;margin:0 2px">›</span>' : ''}
              </div>
            `).join('')}
          </div>

          <div class="support-chat-box" id="sup-chat-box">
            ${(activeTicket.messages || []).map((msg) => {
              const isMe = msg.sender !== 'admin';
              const atts = Array.isArray(msg.attachments) ? msg.attachments : [];
              return `
                <div class="support-msg ${isMe ? 'is-me' : ''}">
                  <div class="support-msg-meta">
                    <strong>${esc(isMe ? (msg.senderName || 'Você') : 'Suporte Finora')}</strong>
                    <span>${esc(fmtDateTimeBR(msg.at))}</span>
                  </div>
                  ${msg.text ? `<div class="support-msg-text">${esc(msg.text)}</div>` : ''}
                  ${atts.map((a) => a.type && a.type.startsWith('image/')
                    ? `<a href="${a.dataUrl}" target="_blank" rel="noopener"><img class="sup-msg-img" src="${a.dataUrl}" alt="${esc(a.name)}" /></a>`
                    : `<a href="${a.dataUrl}" download="${esc(a.name)}" class="sup-attach-chip" style="margin-top:6px;text-decoration:none">📎 ${esc(a.name)}</a>`
                  ).join('')}
                </div>
              `;
            }).join('')}
          </div>

          ${activeStatus === 'Finalizado' ? (activeTicket.survey ? `
            <div style="padding:14px 16px;border-radius:12px;border:1px solid var(--border-subtle);background:var(--surface-subtle);display:flex;flex-direction:column;gap:6px">
              <div style="font-size:13px;font-weight:600;color:var(--foreground)">Obrigado pela sua avaliação!</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;font-size:12px">
                <span class="arc-badge arc-badge-success">Atendimento: ${activeTicket.survey.csat}/5</span>
                <span class="arc-badge arc-badge-info">Recomendação do Finora: ${activeTicket.survey.nps}/10</span>
              </div>
              ${activeTicket.survey.comment ? `<div style="font-size:12px;color:var(--text-secondary);margin-top:2px">"${esc(activeTicket.survey.comment)}"</div>` : ''}
            </div>
          ` : `
            <form id="sup-survey-form" style="padding:16px;border-radius:14px;border:1px solid var(--border);background:var(--surface-subtle);display:flex;flex-direction:column;gap:14px">
              <div>
                <div style="font-size:14px;font-weight:600;color:var(--foreground)">Chamado finalizado! Avalie em 2 etapas rápidas</div>
                <p style="font-size:12px;color:var(--text-secondary);margin:3px 0 0">São duas pesquisas separadas: a 1ª é sobre o atendimento deste chamado e a 2ª é sobre o Finora.</p>
              </div>

              <div style="display:flex;flex-direction:column;gap:6px">
                <div style="font-size:12.5px;font-weight:600;color:var(--foreground)">1. Pesquisa sobre o atendimento (1 a 5)</div>
                <div style="font-size:12px;color:var(--text-secondary)">Como você avalia o atendimento recebido neste chamado?</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap" id="sup-csat-group">
                  ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="arc-btn arc-btn-secondary arc-btn-sm sup-csat-btn" data-csat="${n}" style="min-width:40px">${n}</button>`).join('')}
                </div>
                <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--text-muted);max-width:236px">
                  <span>1 Muito insatisfeito</span>
                  <span>5 Muito satisfeito</span>
                </div>
              </div>

              <div style="display:flex;flex-direction:column;gap:6px;padding-top:8px;border-top:1px solid var(--border-subtle)">
                <div style="font-size:12.5px;font-weight:600;color:var(--foreground)">2. Pesquisa sobre o Finora (0 a 10)</div>
                <div style="font-size:12px;color:var(--text-secondary)">O quanto você recomendaria o Finora para um(a) amigo(a)?</div>
                <div style="display:flex;gap:5px;flex-wrap:wrap" id="sup-nps-group">
                  ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" class="arc-btn arc-btn-secondary arc-btn-sm sup-nps-btn" data-nps="${n}" style="min-width:34px;padding:0 8px">${n}</button>`).join('')}
                </div>
                <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--text-muted);max-width:420px">
                  <span>0 Nada provável</span>
                  <span>10 Muito provável</span>
                </div>
              </div>

              <div class="arc-field">
                <label class="arc-label" for="sup-survey-comment">Comentário opcional</label>
                <input class="arc-input" id="sup-survey-comment" placeholder="Quer deixar alguma observação?" maxlength="400" />
              </div>

              <div style="display:flex;justify-content:flex-end">
                <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm" id="sup-survey-submit">Enviar avaliação</button>
              </div>
            </form>
          `) + `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 14px;border-radius:12px;border:1px solid var(--border-subtle);background:var(--surface-subtle)">
              <span style="font-size:12.5px;color:var(--text-secondary)">Precisa continuar este assunto ou o problema voltou?</span>
              <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-sup-reopen-ticket">Reabrir chamado</button>
            </div>
          ` : `
            <form id="sup-reply-form" style="display:flex;flex-direction:column;gap:8px">
              <div id="sup-pending-attachments" class="sup-attach-strip"></div>
              <textarea class="arc-textarea" id="sup-reply-input" rows="2" placeholder="Escreva sua resposta ou anexe uma imagem..." style="min-height:58px;resize:vertical"></textarea>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <label class="arc-btn arc-btn-secondary arc-btn-sm" style="cursor:pointer">
                  <input type="file" id="sup-attach-input" accept="image/*,.pdf,.txt,.csv" multiple style="display:none" />
                  <span>📎 Anexar imagem/arquivo</span>
                </label>
                <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm" id="sup-reply-btn">Enviar resposta</button>
              </div>
            </form>
          `}
        </section>
      ` : `
        ${supportTickets.length === 0 ? `
          <div class="empty-state">
            <h3>${supportLoading ? 'Carregando seus chamados...' : 'Nenhum chamado aberto ainda'}</h3>
            <p>Tem uma sugestão, encontrou um bug ou quer deixar um feedback? Abra um chamado com protocolo e converse direto com o suporte Finora.</p>
            ${!supportLoading ? '<button type="button" class="arc-btn arc-btn-primary arc-btn-sm" id="btn-sup-new-empty">+ Abrir primeiro chamado</button>' : ''}
          </div>
        ` : `
          <section class="sup-tray">
            <div class="sup-tray-head" id="sup-tray-toggle">
              <div style="display:flex;align-items:center;gap:8px">
                <span class="sup-ring ${filteredTickets.length === 0 ? 'is-idle' : hasOpen ? '' : 'is-done'}"></span>
                <span style="font-size:13px;font-weight:600;color:var(--foreground)">${esc(trayLabel)}</span>
                <span class="tabular" style="font-size:12px;color:var(--text-muted)">${filteredTickets.length}</span>
              </div>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--text-muted);transform:rotate(${supportTrayCollapsed ? '-90deg' : '0deg'});transition:transform 0.16s ease"><path d="m6 9 6 6 6-6"/></svg>
            </div>

            ${!supportTrayCollapsed ? `
              ${filteredTickets.length === 0 ? `
                <div style="padding:18px 12px;text-align:center;font-size:12.5px;color:var(--text-muted)">Nenhum chamado em "${esc(trayLabel)}".</div>
              ` : filteredTickets.map((t) => {
                const normSt = normalizeSupportStatus(t.status);
                const msgs = Array.isArray(t.messages) ? t.messages : [];
                const lastMsg = msgs[msgs.length - 1];
                const lastPreview = lastMsg
                  ? `${lastMsg.sender === 'admin' ? 'Suporte Finora' : 'Você'}: ${lastMsg.text || (lastMsg.attachments && lastMsg.attachments.length ? 'Anexo enviado' : '')}`
                  : `Status: ${normSt}`;
                return `
                  <article class="sup-card" data-select-ticket="${t.id}">
                    <div class="sup-card-pills">
                      <span class="sup-id-pill mono">${esc(t.protocol)}</span>
                      <span class="sup-cat-pill ${supCatCls(t.category)}">${esc(t.category)}</span>
                      ${normSt === 'Finalizado' && !t.survey ? '<span class="arc-badge arc-badge-warning" style="height:20px;font-size:10px">Avaliar atendimento</span>' : ''}
                    </div>
                    <div style="font-size:14px;font-weight:600;color:var(--foreground);line-height:1.35">${esc(t.subject)}</div>
                    <div class="sup-activity">
                      <span style="opacity:0.6">&#8627;</span>
                      <span style="overflow:hidden;text-overflow:ellipsis">${esc(lastPreview)}</span>
                    </div>
                    <div class="sup-card-foot">
                      <span class="arc-badge ${supportStatusBadgeCls(normSt)}" style="height:20px;font-size:10.5px">${esc(normSt)}</span>
                      <div style="display:inline-flex;align-items:center;gap:8px">
                        <span>${esc(fmtDateTimeBR(t.updatedAt))}</span>
                        <span class="sup-chat-btn">
                          <span>Chat</span>
                          ${msgs.length > 0 ? `<span class="sup-chat-count">${msgs.length}</span>` : ''}
                        </span>
                      </div>
                    </div>
                  </article>
                `;
              }).join('')}
              <button type="button" class="sup-tray-add" id="btn-sup-new-tray">+ Novo chamado</button>
            ` : ''}
          </section>
        `}
      `}
    `;

    const backBtn = document.getElementById('btn-sup-back');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        selectedSupportTicketId = null;
        pendingSupAttachments = [];
        renderSupport();
      });
    }

    const newBtn = document.getElementById('btn-sup-new');
    if (newBtn) newBtn.addEventListener('click', openNewSupportTicketModal);
    const newTrayBtn = document.getElementById('btn-sup-new-tray');
    if (newTrayBtn) newTrayBtn.addEventListener('click', openNewSupportTicketModal);
    const newEmptyBtn = document.getElementById('btn-sup-new-empty');
    if (newEmptyBtn) newEmptyBtn.addEventListener('click', openNewSupportTicketModal);
    const refBtn = document.getElementById('btn-sup-refresh');
    if (refBtn) refBtn.addEventListener('click', () => refreshSupportTickets(selectedSupportTicketId));

    const trayToggle = document.getElementById('sup-tray-toggle');
    if (trayToggle) {
      trayToggle.addEventListener('click', () => {
        supportTrayCollapsed = !supportTrayCollapsed;
        renderSupport();
      });
    }

    contentEl.querySelectorAll('#sup-filter-tabs [data-sfilter]').forEach((tab) => {
      tab.addEventListener('click', () => {
        supportFilterStatus = tab.dataset.sfilter;
        selectedSupportTicketId = null;
        pendingSupAttachments = [];
        renderSupport();
      });
    });

    const surveyForm = document.getElementById('sup-survey-form');
    if (surveyForm && activeTicket) {
      let chosenCsat = 0;
      let chosenNps = -1;
      surveyForm.querySelectorAll('.sup-csat-btn').forEach((b) => {
        b.addEventListener('click', () => {
          chosenCsat = Number(b.dataset.csat);
          surveyForm.querySelectorAll('.sup-csat-btn').forEach((x) => {
            const on = Number(x.dataset.csat) === chosenCsat;
            x.classList.toggle('arc-btn-primary', on);
            x.classList.toggle('arc-btn-secondary', !on);
          });
        });
      });
      surveyForm.querySelectorAll('.sup-nps-btn').forEach((b) => {
        b.addEventListener('click', () => {
          chosenNps = Number(b.dataset.nps);
          surveyForm.querySelectorAll('.sup-nps-btn').forEach((x) => {
            const on = Number(x.dataset.nps) === chosenNps;
            x.classList.toggle('arc-btn-primary', on);
            x.classList.toggle('arc-btn-secondary', !on);
          });
        });
      });
      surveyForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!chosenCsat) {
          UI.toast('Selecione uma Nota do Suporte de 1 a 5.', 'warning');
          return;
        }
        if (chosenNps < 0) {
          UI.toast('Selecione uma Nota do Finora de 0 a 10.', 'warning');
          return;
        }
        const subBtn = document.getElementById('sup-survey-submit');
        subBtn.disabled = true;
        subBtn.textContent = 'Enviando...';
        try {
          await Cloud.submitTicketSurvey(activeTicket.id, {
            csat: chosenCsat,
            nps: chosenNps,
            comment: document.getElementById('sup-survey-comment')?.value || '',
          });
          UI.toast('Avaliação enviada! Muito obrigado pelo retorno.', 'success');
          await refreshSupportTickets(activeTicket.id);
        } catch (err) {
          console.error(err);
          UI.toast(err.message || 'Erro ao enviar avaliação.', 'danger');
          subBtn.disabled = false;
          subBtn.textContent = 'Enviar avaliação';
        }
      });
    }

    contentEl.querySelectorAll('[data-select-ticket]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedSupportTicketId = btn.dataset.selectTicket;
        pendingSupAttachments = [];
        renderSupport();
      });
    });

    const chatBox = document.getElementById('sup-chat-box');
    if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;

    const renderPendingAtts = () => {
      const strip = document.getElementById('sup-pending-attachments');
      if (!strip) return;
      strip.innerHTML = pendingSupAttachments.map((a, i) => `
        <span class="sup-attach-chip">
          <span>${a.type.startsWith('image/') ? '🖼️' : '📎'} ${esc(a.name)}</span>
          <button type="button" data-rm-att="${i}" style="border:none;background:transparent;color:var(--text-muted);cursor:pointer;padding:0;font-size:12px">×</button>
        </span>
      `).join('');
      strip.querySelectorAll('[data-rm-att]').forEach((b) => {
        b.addEventListener('click', () => {
          pendingSupAttachments.splice(Number(b.dataset.rmAtt), 1);
          renderPendingAtts();
        });
      });
    };
    renderPendingAtts();

    const attachInput = document.getElementById('sup-attach-input');
    if (attachInput) {
      attachInput.addEventListener('change', async () => {
        const files = Array.from(attachInput.files || []).slice(0, 3 - pendingSupAttachments.length);
        for (const f of files) {
          try {
            const parsed = await readAttachmentFile(f);
            pendingSupAttachments.push(parsed);
          } catch (err) {
            UI.toast(err.message || 'Não foi possível anexar este arquivo.', 'warning');
          }
        }
        attachInput.value = '';
        renderPendingAtts();
      });
    }

    const reopenBtn = document.getElementById('btn-sup-reopen-ticket');
    if (reopenBtn && activeTicket) {
      reopenBtn.addEventListener('click', async () => {
        await UI.withBtnLoading(reopenBtn, 'Reabrindo...', async () => {
          try {
            const byName = (state.user && (state.user.preferredName || state.user.name)) || 'Usuário';
            const updatedTkt = await Cloud.reopenTicket(activeTicket.id, byName);
            supportFilterStatus = 'Aberto';
            await refreshSupportTickets(activeTicket.id);
            UI.toast(`Chamado reaberto (v${updatedTkt.version || 2})! Você já pode enviar novas mensagens.`, 'success');
          } catch (err) {
            console.error(err);
            UI.toast('Não foi possível reabrir o chamado. Tente novamente.', 'warning');
          }
        });
      });
    }

    const replyForm = document.getElementById('sup-reply-form');
    if (replyForm && activeTicket) {
      const replyInput = document.getElementById('sup-reply-input');
      if (replyInput) {
        replyInput.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' || e.isComposing) return;
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            const start = replyInput.selectionStart;
            const end = replyInput.selectionEnd;
            replyInput.value = `${replyInput.value.slice(0, start)}\n${replyInput.value.slice(end)}`;
            replyInput.selectionStart = replyInput.selectionEnd = start + 1;
            return;
          }
          if (!e.shiftKey && !e.altKey) {
            e.preventDefault();
            replyForm.requestSubmit();
          }
        });
      }
      replyForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const inp = document.getElementById('sup-reply-input');
        const btn = document.getElementById('sup-reply-btn');
        const text = inp.value.trim();
        if (!text && pendingSupAttachments.length === 0) return;
        btn.disabled = true;
        btn.textContent = 'Enviando...';
        try {
          await Cloud.addTicketMessage(activeTicket.id, {
            sender: 'user',
            senderName: (state.user && (state.user.preferredName || state.user.name)) || 'Usuário',
            text,
            attachments: pendingSupAttachments,
          });
          inp.value = '';
          pendingSupAttachments = [];
          await refreshSupportTickets(activeTicket.id);
        } catch (err) {
          console.error(err);
          UI.toast(err.message || 'Erro ao enviar resposta.', 'danger');
          btn.disabled = false;
          btn.textContent = 'Enviar resposta';
        }
      });
    }
  }

  const DEFAULT_CATEGORIES = {
    expense: [
      'A identificar',
      'Alimentação', 'Assinaturas & Serviços', 'Cartão de Crédito', 'Compras & Vestuário',
      'Cuidados Pessoais', 'Dívidas & Empréstimos', 'Educação', 'Impostos & Taxas',
      'Investimentos & Reservas', 'Lazer & Entretenimento', 'Mercado', 'Moradia',
      'Outros', 'Presentes & Doações', 'Saúde & Farmácia', 'Telefone & Internet', 'Transporte',
    ],
    income: [
      '13º Salário & Férias', 'A identificar', 'Adiantamento (Salário)', 'Benefícios (VR / VA)',
      'Bônus & PLR', 'Cashback & Rendimentos', 'Freelance & Renda Extra', 'Outras Entradas',
      'Reembolso', 'Resgate de Investimentos', 'Salário',
    ],
  };

  function getCategoriesForType(type) {
    const key = type === 'income' ? 'income' : 'expense';
    const custom = state && state.categories && Array.isArray(state.categories[key]) ? state.categories[key] : null;
    const base = custom && custom.length > 0 ? custom.slice() : DEFAULT_CATEGORIES[key].slice();
    const hasReview = base.some((c) => String(c || '').trim().toLowerCase() === 'a identificar');
    if (!hasReview) base.push('A identificar');
    return base.sort((a, b) => String(a || '').localeCompare(String(b || ''), 'pt-BR'));
  }

  function ensureCategoryExists(type, rawName) {
    const clean = String(rawName || '').trim();
    if (!clean) return;
    const key = type === 'income' ? 'income' : 'expense';
    if (!state.categories || typeof state.categories !== 'object') {
      state.categories = {
        expense: DEFAULT_CATEGORIES.expense.slice(),
        income: DEFAULT_CATEGORIES.income.slice(),
      };
    }
    if (!Array.isArray(state.categories[key]) || state.categories[key].length === 0) {
      state.categories[key] = DEFAULT_CATEGORIES[key].slice();
    }
    const exists = state.categories[key].some((c) => c.toLowerCase() === clean.toLowerCase());
    if (!exists) {
      state.categories[key].push(clean);
    }
  }

  function getAllRegisteredCategories() {
    const exp = getCategoriesForType('expense');
    const inc = getCategoriesForType('income');
    const seen = new Set();
    const out = [];
    [...exp, ...inc].forEach((c) => {
      const clean = String(c || '').trim();
      if (!clean) return;
      const k = clean.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        out.push(clean);
      }
    });
    return out.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  function renderCategoryOptionsHtml(selectedVal, type = 'all') {
    const list = type === 'all' ? getAllRegisteredCategories() : getCategoriesForType(type);
    const cur = String(selectedVal || '').trim();
    const hasCur = cur && list.some((c) => c.toLowerCase() === cur.toLowerCase());
    const opts = [];
    if (cur && !hasCur) {
      opts.push(`<option value="${esc(cur)}" selected>${esc(cur)} (atual)</option>`);
    }
    list.forEach((c) => {
      const isSel = cur && c.toLowerCase() === cur.toLowerCase();
      opts.push(`<option value="${esc(c)}" ${isSel ? 'selected' : ''}>${esc(c)}</option>`);
    });
    return opts.join('');
  }

  function openTelegramBotModal() {
    const existing = document.getElementById('finora-tg-bot-backdrop');
    if (existing) existing.remove();
    const botHandle = '@finora_regis_bot';
    const botUrl = 'https://t.me/finora_regis_bot';
    const backdrop = document.createElement('div');
    backdrop.id = 'finora-tg-bot-backdrop';
    backdrop.className = 'arc-dialog-backdrop is-open';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.style.zIndex = '9990';
    backdrop.innerHTML = `
      <div class="arc-dialog" style="max-width:480px;width:92vw">
        <div class="arc-dialog-head">
          <div style="display:flex;align-items:center;gap:10px">
            <span style="width:36px;height:36px;border-radius:12px;background:rgba(34,158,217,0.12);color:#229ED9;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0">
              <svg viewBox="0 0 24 24" fill="currentColor" style="width:19px;height:19px"><path d="M21.94 4.66a1.15 1.15 0 0 0-1.22-.2L2.84 11.46a1.1 1.1 0 0 0 .08 2.07l4.47 1.48 1.72 5.47a1 1 0 0 0 1.66.41l2.5-2.43 4.86 3.57a1.15 1.15 0 0 0 1.8-.68l2.55-15.44a1.15 1.15 0 0 0-.54-1.25zM9.74 14.37l8.2-6.1-6.52 7.36-.34 3.06-1.34-4.32z"/></svg>
            </span>
            <div>
              <h3 class="arc-dialog-title">Bot do Finora no Telegram</h3>
              <p class="arc-dialog-sub">Registre lançamentos e consulte saldos por mensagem</p>
            </div>
          </div>
          <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" id="tg-bot-close" style="width:32px;height:32px;padding:0;justify-content:center">✕</button>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;font-size:12.5px;color:var(--text-secondary)">
          <div style="padding:10px 12px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
            <strong style="color:var(--text-primary);display:block;margin-bottom:3px">1. Lançamentos rápidos</strong>
            Envie frases naturais como <code style="font-size:11.5px">"gastei 35,90 almoço itau"</code> ou <code style="font-size:11.5px">"recebi 250 freela nubank"</code>.
          </div>
          <div style="padding:10px 12px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
            <strong style="color:var(--text-primary);display:block;margin-bottom:3px">2. Cartão parcelado e transferências</strong>
            Ex.: <code style="font-size:11.5px">"passei 300 em 3x no nubank mercado livre"</code> ou <code style="font-size:11.5px">"transferi 100 do inter pro 99pay"</code>.
          </div>
          <div style="padding:10px 12px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
            <strong style="color:var(--text-primary);display:block;margin-bottom:3px">3. Saldos, contas pendentes e check-in</strong>
            Use <code style="font-size:11.5px">saldo</code>, <code style="font-size:11.5px">/pendentes</code> para dar baixa em contas fixas e <code style="font-size:11.5px">/checkin</code> para o resumo do dia.
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:10px;border:1px solid var(--border-subtle);margin-bottom:14px">
          <div>
            <div style="font-size:11px;color:var(--text-muted)">Usuário no Telegram</div>
            <div class="mono" style="font-size:13.5px;font-weight:700;color:var(--text-primary)">${botHandle}</div>
          </div>
          <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="tg-bot-copy">Copiar usuário</button>
        </div>

        <div class="arc-dialog-foot" style="display:flex;gap:8px;justify-content:flex-end">
          <button type="button" class="arc-btn arc-btn-secondary" id="tg-bot-cancel">Fechar</button>
          <a href="${botUrl}" target="_blank" rel="noopener noreferrer" class="arc-btn arc-btn-primary" style="text-decoration:none">Abrir no Telegram</a>
        </div>
      </div>
    `;
    const close = () => backdrop.remove();
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    backdrop.querySelector('#tg-bot-close')?.addEventListener('click', close);
    backdrop.querySelector('#tg-bot-cancel')?.addEventListener('click', close);
    backdrop.querySelector('#tg-bot-copy')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(botHandle);
        UI.toast(`Usuário ${botHandle} copiado!`, 'success');
      } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = botHandle;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        UI.toast(`Usuário ${botHandle} copiado!`, 'success');
      }
    });
    document.body.appendChild(backdrop);
  }

  function openBulkCategorizeModal() {
    const existing = document.getElementById('finora-bulk-cat-backdrop');
    if (existing) existing.remove();
    let filterStatus = 'pending'; // 'pending' | 'all'
    let filterType = 'expense'; // 'expense' | 'income'
    let query = '';
    const selectedIds = new Set();

    const backdrop = document.createElement('div');
    backdrop.id = 'finora-bulk-cat-backdrop';
    backdrop.className = 'arc-dialog-backdrop is-open';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.style.zIndex = '9990';

    const getFiltered = () => {
      const q = query.trim().toLowerCase();
      return (state.transactions || [])
        .filter((t) => t.type === filterType)
        .filter((t) => {
          if (filterStatus === 'pending') {
            return !t.category || String(t.category).trim().toLowerCase() === 'a identificar';
          }
          return true;
        })
        .filter((t) => {
          if (!q) return true;
          return (
            String(t.description || '').toLowerCase().includes(q) ||
            String(t.category || '').toLowerCase().includes(q) ||
            String(t.date || '').includes(q)
          );
        })
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    };

    const render = () => {
      const rows = getFiltered();
      const visibleIds = rows.slice(0, 150).map((r) => r.id);
      const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
      const cats = getCategoriesForType(filterType);
      backdrop.innerHTML = `
        <div class="arc-dialog" style="max-width:680px;width:94vw;max-height:88vh;display:flex;flex-direction:column">
          <div class="arc-dialog-head">
            <div>
              <h3 class="arc-dialog-title">Categorizar lançamentos em massa</h3>
              <p class="arc-dialog-sub">Filtre, marque vários lançamentos e aplique a categoria correta de uma vez.</p>
            </div>
            <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" id="bulk-cat-close" style="width:32px;height:32px;padding:0;justify-content:center">✕</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px">
            <div class="arc-tabs">
              <button type="button" class="arc-tab ${filterType === 'expense' ? 'is-active' : ''}" data-btype="expense">Saídas</button>
              <button type="button" class="arc-tab ${filterType === 'income' ? 'is-active' : ''}" data-btype="income">Entradas</button>
            </div>
            <div class="arc-tabs">
              <button type="button" class="arc-tab ${filterStatus === 'pending' ? 'is-active' : ''}" data-bstatus="pending">A identificar</button>
              <button type="button" class="arc-tab ${filterStatus === 'all' ? 'is-active' : ''}" data-bstatus="all">Todos</button>
            </div>
            <input class="arc-input" id="bulk-cat-search" type="text" value="${esc(query)}" placeholder="Buscar descrição (ex: Uber, Aluguel, Mercado)..." style="flex:1;min-width:180px;height:34px;font-size:12.5px" />
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle);margin-bottom:10px;flex-wrap:wrap">
            <label style="display:inline-flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;cursor:pointer">
              <input type="checkbox" id="bulk-cat-select-all" ${allVisibleSelected ? 'checked' : ''} />
              <span>Selecionar visíveis (${visibleIds.length} de ${rows.length})</span>
            </label>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <select class="arc-select" id="bulk-cat-target" style="height:34px;font-size:12.5px;min-width:180px">
                ${cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
              </select>
              <button type="button" class="arc-btn arc-btn-primary arc-btn-sm" id="bulk-cat-apply" ${selectedIds.size === 0 ? 'disabled' : ''}>
                Aplicar (${selectedIds.size})
              </button>
            </div>
          </div>
          <div style="flex:1;overflow-y:auto;border:1px solid var(--border-subtle);border-radius:12px;min-height:220px">
            ${rows.length === 0 ? `
              <div style="padding:28px 16px;text-align:center;font-size:13px;color:var(--text-muted)">
                Nenhum lançamento encontrado com este filtro.
              </div>
            ` : rows.slice(0, 150).map((r, i) => `
              <label style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;cursor:pointer;${i > 0 ? 'border-top:1px solid var(--border-subtle);' : ''}background:${selectedIds.has(r.id) ? 'rgba(16,185,129,0.06)' : 'transparent'}">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1">
                  <input type="checkbox" class="bulk-cat-chk" data-id="${esc(r.id)}" ${selectedIds.has(r.id) ? 'checked' : ''} />
                  <div style="min-width:0">
                    <div style="font-size:13px;font-weight:600;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.description || 'Sem descrição')}</div>
                    <div style="font-size:11.5px;color:var(--text-muted)">${esc(r.date || '')} · ${esc(r.category || 'A identificar')}</div>
                  </div>
                </div>
                <div class="tabular" style="font-size:13px;font-weight:600;color:${r.type === 'income' ? '#10b981' : 'var(--text-primary)'};white-space:nowrap">
                  ${r.type === 'income' ? '+' : '-'} ${fmt(r.amount)}
                </div>
              </label>
            `).join('')}
          </div>
          ${rows.length > 150 ? `<div style="font-size:11.5px;color:var(--text-muted);margin-top:6px;text-align:center">Mostrando os 150 mais recentes de ${rows.length}. Use a busca para filtrar grupos específicos.</div>` : ''}
        </div>
      `;

      const close = () => backdrop.remove();
      backdrop.querySelector('#bulk-cat-close')?.addEventListener('click', close);
      backdrop.querySelectorAll('[data-btype]').forEach((b) => {
        b.addEventListener('click', () => {
          filterType = b.dataset.btype;
          selectedIds.clear();
          render();
        });
      });
      backdrop.querySelectorAll('[data-bstatus]').forEach((b) => {
        b.addEventListener('click', () => {
          filterStatus = b.dataset.bstatus;
          selectedIds.clear();
          render();
        });
      });
      const searchEl = backdrop.querySelector('#bulk-cat-search');
      if (searchEl) {
        searchEl.focus();
        searchEl.setSelectionRange(query.length, query.length);
        searchEl.addEventListener('input', (e) => {
          query = e.target.value;
          render();
        });
      }
      backdrop.querySelector('#bulk-cat-select-all')?.addEventListener('change', (e) => {
        if (e.target.checked) visibleIds.forEach((id) => selectedIds.add(id));
        else visibleIds.forEach((id) => selectedIds.delete(id));
        render();
      });
      backdrop.querySelectorAll('.bulk-cat-chk').forEach((chk) => {
        chk.addEventListener('change', (e) => {
          const id = chk.dataset.id;
          if (e.target.checked) selectedIds.add(id);
          else selectedIds.delete(id);
          render();
        });
      });
      backdrop.querySelector('#bulk-cat-apply')?.addEventListener('click', () => {
        const targetCat = backdrop.querySelector('#bulk-cat-target')?.value || 'A identificar';
        if (selectedIds.size === 0) return;
        let updated = 0;
        (state.transactions || []).forEach((t) => {
          if (selectedIds.has(t.id)) {
            t.category = targetCat;
            updated += 1;
          }
        });
        selectedIds.clear();
        saveAndRender();
        if (typeof UI !== 'undefined' && typeof UI.toast === 'function') {
          UI.toast(`${updated} lançamento(s) movido(s) para "${targetCat}".`, 'success');
        }
        render();
      });
    };

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    document.body.appendChild(backdrop);
    render();
  }

  function openCategoriesManagerModal(initialTab = 'expense') {
    let tab = initialTab === 'income' ? 'income' : 'expense';
    let editingIdx = -1;
    const renderCatModal = () => {
      const list = getCategoriesForType(tab);
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Categorias de Lançamentos</h3>
            <p class="arc-dialog-desc">Padronize suas categorias de Saída e Entrada. Crie, edite ou remova quando quiser.</p>
          </div>
          <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>

        <div class="arc-tabs" id="cat-mgr-tabs" style="width:fit-content;margin-bottom:12px">
          <button type="button" class="arc-tab ${tab === 'expense' ? 'is-active' : ''}" data-ctab="expense">Saídas (${getCategoriesForType('expense').length})</button>
          <button type="button" class="arc-tab ${tab === 'income' ? 'is-active' : ''}" data-ctab="income">Entradas (${getCategoriesForType('income').length})</button>
        </div>

        <form id="cat-mgr-add-form" style="display:flex;gap:8px;margin-bottom:12px">
          <input class="arc-input" id="cat-mgr-new-name" placeholder="Nova categoria de ${tab === 'income' ? 'Entrada' : 'Saída'}..." required style="flex:1" />
          <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">+ Adicionar</button>
        </form>

        <div style="display:flex;flex-direction:column;gap:6px;max-height:320px;overflow-y:auto">
          ${list.map((name, idx) => editingIdx === idx ? `
            <form class="cat-inline-edit-form" data-cat-save-idx="${idx}" style="display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:10px;border:1px solid var(--foreground);background:var(--surface)">
              <input class="arc-input cat-inline-input" value="${esc(name)}" required style="height:30px;font-size:12.5px;flex:1" />
              <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm" style="height:28px;font-size:11.5px">Salvar</button>
              <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" data-cat-cancel-edit style="height:28px;font-size:11.5px">Cancelar</button>
            </form>
          ` : `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--surface-subtle)">
              <span style="font-size:13px;font-weight:500;color:var(--foreground)">${esc(name)}</span>
              <div style="display:inline-flex;gap:4px">
                <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" data-cat-edit="${idx}" style="height:26px;font-size:11.5px">Editar</button>
                <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" data-cat-del="${idx}" style="height:26px;font-size:11.5px;color:var(--danger)" title="Remover">×</button>
              </div>
            </div>
          `).join('')}
        </div>
      `);

      modalBox.querySelectorAll('#cat-mgr-tabs [data-ctab]').forEach((b) => {
        b.addEventListener('click', () => {
          tab = b.dataset.ctab;
          editingIdx = -1;
          renderCatModal();
        });
      });

      const addForm = document.getElementById('cat-mgr-add-form');
      if (addForm) {
        addForm.addEventListener('submit', (e) => {
          e.preventDefault();
          const inp = document.getElementById('cat-mgr-new-name');
          const val = inp.value.trim();
          if (!val) return;
          ensureCategoryExists(tab, val);
          saveAndRender();
          UI.toast(`Categoria "${val}" adicionada.`, 'success');
          renderCatModal();
        });
      }

      modalBox.querySelectorAll('[data-cat-edit]').forEach((b) => {
        b.addEventListener('click', () => {
          editingIdx = Number(b.dataset.catEdit);
          renderCatModal();
          const inlineInp = modalBox.querySelector('.cat-inline-input');
          if (inlineInp) {
            inlineInp.focus();
            inlineInp.select();
          }
        });
      });

      modalBox.querySelectorAll('[data-cat-cancel-edit]').forEach((b) => {
        b.addEventListener('click', () => {
          editingIdx = -1;
          renderCatModal();
        });
      });

      modalBox.querySelectorAll('.cat-inline-edit-form').forEach((f) => {
        f.addEventListener('submit', (e) => {
          e.preventDefault();
          const idx = Number(f.dataset.catSaveIdx);
          const next = f.querySelector('.cat-inline-input')?.value.trim() || '';
          if (!next) return;
          if (!state.categories || typeof state.categories !== 'object') {
            state.categories = {
              expense: DEFAULT_CATEGORIES.expense.slice(),
              income: DEFAULT_CATEGORIES.income.slice(),
            };
          }
          if (!Array.isArray(state.categories[tab]) || state.categories[tab].length === 0) {
            state.categories[tab] = DEFAULT_CATEGORIES[tab].slice();
          }
          state.categories[tab][idx] = next;
          editingIdx = -1;
          saveAndRender();
          UI.toast(`Categoria atualizada para "${next}".`, 'success');
          renderCatModal();
        });
      });

      modalBox.querySelectorAll('[data-cat-del]').forEach((b) => {
        b.addEventListener('click', () => {
          const idx = Number(b.dataset.catDel);
          const cur = getCategoriesForType(tab)[idx];
          if (!cur) return;
          if (!state.categories || typeof state.categories !== 'object') {
            state.categories = {
              expense: DEFAULT_CATEGORIES.expense.slice(),
              income: DEFAULT_CATEGORIES.income.slice(),
            };
          }
          if (!Array.isArray(state.categories[tab]) || state.categories[tab].length === 0) {
            state.categories[tab] = DEFAULT_CATEGORIES[tab].slice();
          }
          state.categories[tab].splice(idx, 1);
          editingIdx = -1;
          saveAndRender();
          UI.toast(`Categoria "${cur}" removida.`, 'info');
          renderCatModal();
        });
      });
    };
    renderCatModal();
  }

  let catPanelMode = 'overview'; // 'overview' | 'bulk'
  let catFilterType = 'all'; // 'all' | 'unregistered' | 'registered'
  let catSearchQuery = '';
  let catSelectedCategory = '__all__';
  let catTxSearchQuery = '';
  let catSelectedTxIds = new Set();

  function renderCategories() {
    const regExp = getCategoriesForType('expense');
    const regInc = getCategoriesForType('income');
    const regExpSet = new Set(regExp.map((c) => c.toLowerCase()));
    const regIncSet = new Set(regInc.map((c) => c.toLowerCase()));

    // Map all categories across registered lists + transactions + recurringBills + card purchases
    const catMap = new Map();
    const touchCat = (rawName, isExpReg = false, isIncReg = false) => {
      const clean = String(rawName || '').trim() || 'Sem categoria';
      const key = clean.toLowerCase();
      if (!catMap.has(key)) {
        catMap.set(key, {
          key,
          name: clean,
          txCount: 0,
          txTotal: 0,
          registered: isExpReg || isIncReg || regExpSet.has(key) || regIncSet.has(key),
          inExpense: isExpReg || regExpSet.has(key),
          inIncome: isIncReg || regIncSet.has(key),
        });
      } else {
        const entry = catMap.get(key);
        if (isExpReg) { entry.inExpense = true; entry.registered = true; }
        if (isIncReg) { entry.inIncome = true; entry.registered = true; }
      }
      return catMap.get(key);
    };

    regExp.forEach((c) => touchCat(c, true, false));
    regInc.forEach((c) => touchCat(c, false, true));

    (state.transactions || []).forEach((t) => {
      const entry = touchCat(t.category);
      entry.txCount += 1;
      entry.txTotal = Store.round2(entry.txTotal + (Number(t.amount) || 0));
    });
    (state.recurringBills || []).forEach((b) => {
      if (b.category) touchCat(b.category);
    });
    (state.cards || []).forEach((card) => {
      (card.purchases || []).forEach((p) => {
        if (p.category) touchCat(p.category);
      });
    });

    const allMapped = Array.from(catMap.values()).sort((a, b) => {
      if (a.registered !== b.registered) return a.registered ? 1 : -1;
      if (b.txCount !== a.txCount) return b.txCount - a.txCount;
      return a.name.localeCompare(b.name, 'pt-BR');
    });

    const unregisteredCount = allMapped.filter((c) => !c.registered).length;
    const registeredCount = allMapped.filter((c) => c.registered).length;

    const filteredCats = allMapped.filter((c) => {
      if (catFilterType === 'unregistered' && c.registered) return false;
      if (catFilterType === 'registered' && !c.registered) return false;
      if (catSearchQuery && !c.name.toLowerCase().includes(catSearchQuery.toLowerCase())) return false;
      return true;
    });

    // Filtered transactions for bulk panel
    const filteredTxs = (state.transactions || [])
      .filter((t) => {
        const tCat = String(t.category || '').trim() || 'Sem categoria';
        if (catSelectedCategory !== '__all__' && tCat.toLowerCase() !== catSelectedCategory.toLowerCase()) return false;
        if (catTxSearchQuery) {
          const q = catTxSearchQuery.toLowerCase();
          const hay = `${t.description || ''} ${tCat} ${t.date || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

    const visibleTxIds = filteredTxs.map((t) => t.id);
    const selectedVisibleCount = visibleTxIds.filter((id) => catSelectedTxIds.has(id)).length;
    const allVisibleSelected = visibleTxIds.length > 0 && selectedVisibleCount === visibleTxIds.length;
    const allRegOptions = getAllRegisteredCategories();

    const renameCategoryGlobally = (oldName, newName) => {
      const oldClean = String(oldName || '').trim();
      const newClean = String(newName || '').trim();
      if (!oldClean || !newClean) return 0;
      const oldKey = oldClean.toLowerCase();
      let updatedTxs = 0;

      (state.transactions || []).forEach((t) => {
        const cur = String(t.category || '').trim() || 'Sem categoria';
        if (cur.toLowerCase() === oldKey) {
          t.category = newClean;
          updatedTxs += 1;
        }
      });
      (state.recurringBills || []).forEach((b) => {
        if (String(b.category || '').trim().toLowerCase() === oldKey) b.category = newClean;
      });
      (state.cards || []).forEach((card) => {
        (card.purchases || []).forEach((p) => {
          if (String(p.category || '').trim().toLowerCase() === oldKey) p.category = newClean;
        });
      });

      if (state.categories && typeof state.categories === 'object') {
        ['expense', 'income'].forEach((k) => {
          if (!Array.isArray(state.categories[k])) return;
          const idx = state.categories[k].findIndex((c) => String(c || '').trim().toLowerCase() === oldKey);
          if (idx !== -1) {
            const dupIdx = state.categories[k].findIndex((c, i) => i !== idx && String(c || '').trim().toLowerCase() === newClean.toLowerCase());
            if (dupIdx !== -1) state.categories[k].splice(idx, 1);
            else state.categories[k][idx] = newClean;
          }
        });
      }
      ensureCategoryExists('expense', newClean);
      return updatedTxs;
    };

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div>
          <h2 style="font-size:1.25rem;font-weight:500">Categorias</h2>
          <p style="font-size:13px;color:var(--text-secondary)">Mapeamento completo das categorias cadastradas e encontradas nos seus lançamentos (incluindo extratos e Open Finance).</p>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <button type="button" class="arc-btn ${catPanelMode === 'bulk' ? 'arc-btn-primary' : 'arc-btn-secondary'} arc-btn-sm" id="btn-cat-toggle-panel">
            ${catPanelMode === 'bulk' ? '‹ Voltar às categorias' : 'Painel de lançamentos'}
          </button>
          <button type="button" class="arc-btn arc-btn-primary arc-btn-sm" id="btn-cat-new">+ Nova categoria</button>
        </div>
      </div>

      <section class="kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="kpi-card">
          <div class="kpi-label"><span>Categorias mapeadas</span></div>
          <div class="kpi-value tabular">${allMapped.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Cadastradas no Finora</span><span class="arc-badge arc-badge-success">Padrão</span></div>
          <div class="kpi-value tabular">${registeredCount}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Só em lançamentos</span><span class="arc-badge ${unregisteredCount > 0 ? 'arc-badge-warning' : ''}">${unregisteredCount > 0 ? 'Ajustar' : 'OK'}</span></div>
          <div class="kpi-value tabular">${unregisteredCount}</div>
        </div>
      </section>

      ${catPanelMode === 'overview' ? `
        <section class="arc-card" style="display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
            <div class="arc-tabs">
              <button type="button" class="arc-tab ${catFilterType === 'all' ? 'is-active' : ''}" data-cat-filter="all">Todas (${allMapped.length})</button>
              <button type="button" class="arc-tab ${catFilterType === 'unregistered' ? 'is-active' : ''}" data-cat-filter="unregistered">Só em lançamentos (${unregisteredCount})</button>
              <button type="button" class="arc-tab ${catFilterType === 'registered' ? 'is-active' : ''}" data-cat-filter="registered">Cadastradas (${registeredCount})</button>
            </div>
            <input type="text" id="cat-search-input" class="arc-input" value="${esc(catSearchQuery)}" placeholder="Buscar categoria..." style="max-width:240px;height:34px;font-size:12.5px" />
          </div>

          <div class="data-list">
            ${filteredCats.map((c) => `
              <div class="data-row">
                <div class="data-row-main">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                    <span class="data-row-title">${esc(c.name)}</span>
                    ${c.registered
                      ? '<span class="arc-badge arc-badge-success" style="height:19px;font-size:10.5px">Cadastrada</span>'
                      : '<span class="arc-badge arc-badge-warning" style="height:19px;font-size:10.5px">Encontrada em lançamentos</span>'}
                  </div>
                  <span class="data-row-meta">${c.txCount} lançamento(s) · Total movimentado: ${fmt(c.txTotal)}</span>
                </div>
                <div class="data-row-right" style="flex-wrap:wrap;justify-content:flex-end">
                  ${c.txCount > 0 ? `
                    <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm cat-act-view" data-cat-name="${esc(c.name)}">Ver lançamentos (${c.txCount})</button>
                  ` : ''}
                  <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm cat-act-rename" data-cat-name="${esc(c.name)}">Renomear</button>
                  ${!c.registered ? `
                    <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm cat-act-register" data-cat-name="${esc(c.name)}">+ Cadastrar</button>
                  ` : `
                    <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm cat-act-delete" data-cat-name="${esc(c.name)}" title="Remover da lista cadastrada">✕</button>
                  `}
                </div>
              </div>
            `).join('') || `
              <div class="empty-state" style="padding:24px 14px">
                <h3>Nenhuma categoria encontrada</h3>
                <p>Altere o filtro acima ou clique em + Nova categoria.</p>
              </div>
            `}
          </div>
        </section>
      ` : `
        <section class="arc-card" style="display:flex;flex-direction:column;gap:14px">
          <div style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:10px">
            <div style="display:flex;align-items:flex-end;gap:10px;flex-wrap:wrap;flex:1">
              <div class="arc-field" style="min-width:220px;margin:0">
                <label class="arc-label">Filtrar por categoria</label>
                <select class="arc-select" id="cat-bulk-filter-sel">
                  <option value="__all__" ${catSelectedCategory === '__all__' ? 'selected' : ''}>Todas as categorias (${(state.transactions || []).length})</option>
                  ${allMapped.filter((c) => c.txCount > 0 || c.name.toLowerCase() === catSelectedCategory.toLowerCase()).map((c) => `
                    <option value="${esc(c.name)}" ${catSelectedCategory.toLowerCase() === c.name.toLowerCase() ? 'selected' : ''}>${esc(c.name)} (${c.txCount})${c.registered ? '' : ' *'}</option>
                  `).join('')}
                </select>
              </div>
              <div class="arc-field" style="min-width:200px;flex:1;margin:0">
                <label class="arc-label">Buscar lançamento</label>
                <input type="text" id="cat-bulk-tx-search" class="arc-input" value="${esc(catTxSearchQuery)}" placeholder="Descrição ou data..." />
              </div>
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:10px 12px;border-radius:10px;background:var(--surface-muted);border:1px solid var(--border-subtle)">
            <label style="display:inline-flex;align-items:center;gap:8px;font-size:12.5px;font-weight:500;cursor:pointer;margin:0">
              <input type="checkbox" id="cat-bulk-select-all" ${allVisibleSelected ? 'checked' : ''} style="cursor:pointer" />
              <span>Selecionar todos (${filteredTxs.length})</span>
            </label>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span style="font-size:12px;color:var(--text-secondary)">Alterar selecionados para:</span>
              <select class="arc-select" id="cat-bulk-target-sel" style="height:32px;font-size:12.5px;min-width:170px">
                ${allRegOptions.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
              </select>
              <button type="button" class="arc-btn arc-btn-primary arc-btn-sm" id="btn-cat-bulk-apply" ${selectedVisibleCount === 0 ? 'disabled' : ''}>
                Aplicar em massa (${selectedVisibleCount})
              </button>
            </div>
          </div>

          <div class="data-list">
            ${filteredTxs.map((t) => {
              const isInc = t.type === 'income';
              const isTr = t.type === 'transfer';
              const acc = (state.accounts || []).find((a) => a.id === t.accountId);
              return `
                <div class="data-row" style="justify-content:flex-start">
                  <input type="checkbox" class="cat-tx-chk" data-tx-id="${esc(t.id)}" ${catSelectedTxIds.has(t.id) ? 'checked' : ''} style="margin-right:6px;cursor:pointer;flex-shrink:0" />
                  <div class="data-row-main" style="flex:1;min-width:0">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                      <span class="data-row-title">${esc(t.description || 'Sem descrição')}</span>
                      <span class="arc-badge" style="height:19px;font-size:10.5px">${esc(t.category || 'Sem categoria')}</span>
                    </div>
                    <span class="data-row-meta">${esc(fmtIsoDateBr(t.date) || t.date || '')}${acc ? ` · ${esc(formatAccountOption(acc))}` : ''}</span>
                  </div>
                  <div class="data-row-right">
                    <span class="tabular ${isInc ? 'amount-pos' : isTr ? 'amount-neu' : 'amount-neg'}" style="font-weight:600">
                      ${isInc ? '+' : isTr ? '⇄' : '-'} ${fmt(t.amount)}
                    </span>
                  </div>
                </div>
              `;
            }).join('') || `
              <div class="empty-state" style="padding:24px 14px">
                <h3>Nenhum lançamento encontrado</h3>
                <p>Selecione outra categoria no filtro acima para visualizar e editar lançamentos.</p>
              </div>
            `}
          </div>
        </section>
      `}
    `;

    const togglePanelBtn = document.getElementById('btn-cat-toggle-panel');
    if (togglePanelBtn) {
      togglePanelBtn.addEventListener('click', () => {
        catPanelMode = catPanelMode === 'bulk' ? 'overview' : 'bulk';
        catSelectedTxIds.clear();
        renderCategories();
      });
    }

    const newCatBtn = document.getElementById('btn-cat-new');
    if (newCatBtn) {
      newCatBtn.addEventListener('click', () => {
        showModal(`
          <div class="arc-dialog-head">
            <div>
              <h3 class="arc-dialog-title">Nova categoria</h3>
              <p class="arc-dialog-desc">Ficará disponível no menu suspenso de todos os lançamentos.</p>
            </div>
            <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
          </div>
          <form id="m-new-cat-form" class="form-grid">
            <div class="arc-field form-span-2">
              <label class="arc-label">Nome da categoria</label>
              <input class="arc-input" id="m-nc-name" placeholder="Ex: Alimentação, Transporte, Assinaturas..." required />
            </div>
            <div class="arc-field form-span-2">
              <label class="arc-label">Tipo</label>
              <select class="arc-select" id="m-nc-type">
                <option value="expense">Saída</option>
                <option value="income">Entrada</option>
              </select>
            </div>
            <div class="arc-dialog-foot form-span-2">
              <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
              <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar categoria</button>
            </div>
          </form>
        `);
        document.getElementById('m-new-cat-form').addEventListener('submit', (ev) => {
          ev.preventDefault();
          const name = document.getElementById('m-nc-name').value.trim();
          const tp = document.getElementById('m-nc-type').value;
          if (!name) return;
          ensureCategoryExists(tp, name);
          closeModal();
          saveAndRender();
          UI.toast(`Categoria "${name}" cadastrada!`, 'success');
        });
      });
    }

    document.querySelectorAll('[data-cat-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        catFilterType = btn.dataset.catFilter;
        renderCategories();
      });
    });

    const searchInp = document.getElementById('cat-search-input');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        catSearchQuery = searchInp.value;
        renderCategories();
        const el = document.getElementById('cat-search-input');
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      });
    }

    document.querySelectorAll('.cat-act-view').forEach((btn) => {
      btn.addEventListener('click', () => {
        catSelectedCategory = btn.dataset.catName;
        catTxSearchQuery = '';
        catSelectedTxIds.clear();
        catPanelMode = 'bulk';
        renderCategories();
      });
    });

    document.querySelectorAll('.cat-act-register').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.catName;
        ensureCategoryExists('expense', name);
        saveAndRender();
        UI.toast(`Categoria "${name}" cadastrada no Finora!`, 'success');
      });
    });

    document.querySelectorAll('.cat-act-delete').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.catName;
        const key = name.toLowerCase();
        if (!state.categories || typeof state.categories !== 'object') {
          state.categories = {
            expense: DEFAULT_CATEGORIES.expense.slice(),
            income: DEFAULT_CATEGORIES.income.slice(),
          };
        }
        ['expense', 'income'].forEach((k) => {
          if (Array.isArray(state.categories[k])) {
            state.categories[k] = state.categories[k].filter((c) => String(c || '').trim().toLowerCase() !== key);
          }
        });
        saveAndRender();
        UI.toast(`Categoria "${name}" removida da lista cadastrada.`, 'info');
      });
    });

    document.querySelectorAll('.cat-act-rename').forEach((btn) => {
      btn.addEventListener('click', () => {
        const oldName = btn.dataset.catName;
        showModal(`
          <div class="arc-dialog-head">
            <div>
              <h3 class="arc-dialog-title">Renomear categoria</h3>
              <p class="arc-dialog-desc">Atualiza "${esc(oldName)}" em todos os lançamentos, contas fixas e cartões.</p>
            </div>
            <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
          </div>
          <form id="m-ren-cat-form" class="form-grid">
            <div class="arc-field form-span-2">
              <label class="arc-label">Novo nome da categoria</label>
              <input class="arc-input" id="m-rc-new" value="${esc(oldName)}" required />
            </div>
            <div class="arc-dialog-foot form-span-2">
              <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
              <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Renomear em tudo</button>
            </div>
          </form>
        `);
        document.getElementById('m-ren-cat-form').addEventListener('submit', (ev) => {
          ev.preventDefault();
          const nextName = document.getElementById('m-rc-new').value.trim();
          if (!nextName || nextName.toLowerCase() === oldName.toLowerCase()) {
            closeModal();
            return;
          }
          const count = renameCategoryGlobally(oldName, nextName);
          closeModal();
          saveAndRender();
          UI.toast(`Categoria renomeada para "${nextName}" (${count} lançamento(s) atualizado(s)).`, 'success');
        });
      });
    });

    const bulkFilterSel = document.getElementById('cat-bulk-filter-sel');
    if (bulkFilterSel) {
      bulkFilterSel.addEventListener('change', () => {
        catSelectedCategory = bulkFilterSel.value;
        catSelectedTxIds.clear();
        renderCategories();
      });
    }

    const bulkSearchInp = document.getElementById('cat-bulk-tx-search');
    if (bulkSearchInp) {
      bulkSearchInp.addEventListener('input', () => {
        catTxSearchQuery = bulkSearchInp.value;
        renderCategories();
        const el = document.getElementById('cat-bulk-tx-search');
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      });
    }

    const selectAllChk = document.getElementById('cat-bulk-select-all');
    if (selectAllChk) {
      selectAllChk.addEventListener('change', () => {
        if (selectAllChk.checked) visibleTxIds.forEach((id) => catSelectedTxIds.add(id));
        else visibleTxIds.forEach((id) => catSelectedTxIds.delete(id));
        renderCategories();
      });
    }

    document.querySelectorAll('.cat-tx-chk').forEach((chk) => {
      chk.addEventListener('change', () => {
        if (chk.checked) catSelectedTxIds.add(chk.dataset.txId);
        else catSelectedTxIds.delete(chk.dataset.txId);
        renderCategories();
      });
    });

    const bulkApplyBtn = document.getElementById('btn-cat-bulk-apply');
    if (bulkApplyBtn) {
      bulkApplyBtn.addEventListener('click', () => {
        const targetCat = document.getElementById('cat-bulk-target-sel')?.value;
        if (!targetCat) return;
        const ids = visibleTxIds.filter((id) => catSelectedTxIds.has(id));
        if (ids.length === 0) return;
        const idSet = new Set(ids);
        let changed = 0;
        (state.transactions || []).forEach((t) => {
          if (idSet.has(t.id)) {
            t.category = targetCat;
            changed += 1;
          }
        });
        catSelectedTxIds.clear();
        saveAndRender();
        UI.toast(`${changed} lançamento(s) atualizado(s) para "${targetCat}".`, 'success');
      });
    }
  }

  function renderSettings() {
    contentEl.innerHTML = `
      <div class="grid-2">
        <section class="arc-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Ponto de partida das previsões</h3>
              <p class="card-sub">Defina a partir de qual data exata o Finora deve gerar previsões automáticas de renda e contas fixas</p>
            </div>
          </div>
          <form id="settings-start-form" style="display:flex;flex-direction:column;gap:12px">
            <div class="arc-field">
              <label class="arc-label" for="set-start-month">Começar previsões automáticas em</label>
              <input class="arc-input" id="set-start-month" type="date" value="${esc(state.user.startMonth && state.user.startMonth.length === 7 ? `${state.user.startMonth}-01` : state.user.startMonth || '')}" />
              <span class="arc-helper">Datas anteriores ficam livres apenas para lançamentos avulsos e faturas.</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar data</button>
              <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-start-jan-2027">Usar 01/01/2027</button>
              ${state.user.startMonth ? `<button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" id="btn-start-clear">Remover limite</button>` : ''}
            </div>
          </form>
        </section>

        <section class="arc-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Notificações</h3>
              <p class="card-sub">Escolha onde os avisos do Finora aparecem ou oculte todos eles</p>
            </div>
            <button class="arc-btn arc-btn-ghost arc-btn-sm" type="button" id="btn-test-toast">Testar aviso</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px">
            <div class="arc-tabs" id="toast-pref-tabs" role="radiogroup" aria-label="Posição das notificações" style="flex-wrap:wrap">
              <button class="arc-tab ${UI.getToastPref() === 'bottom-right' ? 'is-active' : ''}" data-toast-pref="bottom-right" type="button">Inferior direito</button>
              <button class="arc-tab ${UI.getToastPref() === 'top-right' ? 'is-active' : ''}" data-toast-pref="top-right" type="button">Superior direito</button>
              <button class="arc-tab ${UI.getToastPref() === 'hidden' ? 'is-active' : ''}" data-toast-pref="hidden" type="button">Ocultar</button>
            </div>
            <span id="toast-pref-status" style="font-size:12.5px;color:var(--text-muted)">
              ${UI.getToastPref() === 'hidden' ? 'Notificações ocultas.' : UI.getToastPref() === 'top-right' ? 'Exibindo no canto superior direito.' : 'Exibindo no canto inferior direito.'}
            </span>
            <div style="border-top:1px solid var(--border-subtle);padding-top:12px;margin-top:4px;display:flex;flex-direction:column;gap:8px">
              <div style="font-size:13px;font-weight:600;color:var(--foreground)">Mascote Finora (olhinhos)</div>
              <div class="arc-tabs" id="mascot-follow-tabs" role="radiogroup" aria-label="Movimento do mascote" style="flex-wrap:wrap">
                <button class="arc-tab ${state.user.mascotFollowMouse !== false ? 'is-active' : ''}" data-mascot-follow="on" type="button">Seguir o mouse</button>
                <button class="arc-tab ${state.user.mascotFollowMouse === false ? 'is-active' : ''}" data-mascot-follow="off" type="button">Movimento padrão</button>
              </div>
              <span id="mascot-follow-status" style="font-size:12px;color:var(--text-muted)">
                ${state.user.mascotFollowMouse === false ? 'Não segue o mouse: fica olhando de um lado para o outro e piscando.' : 'Acompanha o cursor do mouse e faz movimentos suaves em repouso.'}
              </span>
            </div>
          </div>
        </section>
      </div>

      <div class="grid-2">
        <section class="arc-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Efeito de carregamento nos botões</h3>
              <p class="card-sub">Animação de barra de progresso ao entrar, consultar bancos ou atualizar chamados</p>
            </div>
            <button class="arc-btn arc-btn-primary arc-btn-sm" type="button" id="btn-test-loading-effect">Testar efeito</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px">
            <div class="arc-tabs" id="btn-loading-pref-tabs" role="radiogroup" aria-label="Efeito de carregamento nos botões" style="width:fit-content">
              <button class="arc-tab ${UI.getBtnLoadingPref() ? 'is-active' : ''}" data-btn-loading-pref="on" type="button">Ativado</button>
              <button class="arc-tab ${!UI.getBtnLoadingPref() ? 'is-active' : ''}" data-btn-loading-pref="off" type="button">Desativado</button>
            </div>
            <span id="btn-loading-pref-status" style="font-size:12.5px;color:var(--text-muted)">
              ${UI.getBtnLoadingPref() ? 'Ativado: os botões exibem a barra de progresso animada durante ações assíncronas.' : 'Desativado: os botões ficam sem a animação de barra de progresso.'}
            </span>
          </div>
        </section>

        <section class="arc-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Aparência &amp; Dados</h3>
              <p class="card-sub">Alternar tema ou zerar os dados da sua conta</p>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
            <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.ArcUI.toggleTheme()">Alternar Claro / Escuro</button>
            <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.navigate('profile')">Editar Meu Perfil</button>
            <button class="arc-btn arc-btn-danger arc-btn-sm" id="btn-reset-demo">Zerar meus dados</button>
          </div>
        </section>
      </div>
    `;

    const testLoadingBtn = document.getElementById('btn-test-loading-effect');
    if (testLoadingBtn) {
      testLoadingBtn.addEventListener('click', async () => {
        await UI.withBtnLoading(testLoadingBtn, 'Carregando...', () => new Promise((r) => setTimeout(r, 2400)));
      });
    }

    const loadingPrefTabs = document.getElementById('btn-loading-pref-tabs');
    const loadingPrefStatus = document.getElementById('btn-loading-pref-status');
    if (loadingPrefTabs) {
      loadingPrefTabs.querySelectorAll('[data-btn-loading-pref]').forEach((tab) => {
        tab.addEventListener('click', () => {
          const enabled = tab.dataset.btnLoadingPref === 'on';
          UI.setBtnLoadingPref(enabled);
          state.user.btnLoadingEffect = enabled;
          saveAndRender();
          UI.toast(enabled ? 'Efeito de carregamento ativado.' : 'Efeito de carregamento desativado.', 'success');
        });
      });
    }

    const startForm = document.getElementById('settings-start-form');
    const startInput = document.getElementById('set-start-month');
    const fmtDateBR = (iso) => {
      const p = String(iso || '').split('-');
      return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
    };
    startForm.addEventListener('submit', (e) => {
      e.preventDefault();
      state.user.startMonth = startInput.value.trim();
      saveAndRender();
      UI.toast(
        state.user.startMonth
          ? `Previsões automáticas configuradas a partir de ${fmtDateBR(state.user.startMonth)}.`
          : 'Ponto de partida removido.',
        'success'
      );
    });
    document.getElementById('btn-start-jan-2027').addEventListener('click', () => {
      state.user.startMonth = '2027-01-01';
      saveAndRender();
      UI.toast('Ponto de partida definido para 01/01/2027.', 'success');
    });
    const clearStartBtn = document.getElementById('btn-start-clear');
    if (clearStartBtn) {
      clearStartBtn.addEventListener('click', () => {
        state.user.startMonth = '';
        saveAndRender();
        UI.toast('Ponto de partida removido.');
      });
    }

    const toastStatusEl = document.getElementById('toast-pref-status');
    document.querySelectorAll('#toast-pref-tabs [data-toast-pref]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pref = UI.setToastPref(btn.dataset.toastPref);
        document.querySelectorAll('#toast-pref-tabs [data-toast-pref]').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.toastPref === pref);
        });
        if (toastStatusEl) {
          toastStatusEl.textContent =
            pref === 'hidden'
              ? 'Notificações ocultas.'
              : pref === 'top-right'
              ? 'Exibindo no canto superior direito.'
              : 'Exibindo no canto inferior direito.';
        }
        if (pref !== 'hidden') {
          UI.toast('Posição das notificações atualizada.', 'success');
        }
      });
    });

    const mascotStatusEl = document.getElementById('mascot-follow-status');
    document.querySelectorAll('#mascot-follow-tabs [data-mascot-follow]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const follow = btn.dataset.mascotFollow === 'on';
        state.user.mascotFollowMouse = follow;
        document.querySelectorAll('#mascot-follow-tabs [data-mascot-follow]').forEach((b) => {
          b.classList.toggle('is-active', (b.dataset.mascotFollow === 'on') === follow);
        });
        if (mascotStatusEl) {
          mascotStatusEl.textContent = follow
            ? 'Acompanha o cursor do mouse e faz movimentos suaves em repouso.'
            : 'Não segue o mouse: fica olhando de um lado para o outro e piscando.';
        }
        saveAndRender();
        UI.toast(follow ? 'Mascote seguindo o mouse.' : 'Mascote em movimento padrão.', 'success');
      });
    });

    const testToastBtn = document.getElementById('btn-test-toast');
    if (testToastBtn) {
      testToastBtn.addEventListener('click', () => {
        if (UI.getToastPref() === 'hidden') {
          if (toastStatusEl) toastStatusEl.textContent = 'Notificações estão ocultas. Escolha uma posição para visualizar.';
          return;
        }
        UI.toast('Exemplo de notificação do Finora.', 'success');
      });
    }

    document.getElementById('btn-reset-demo').addEventListener('click', () => {
      state.accounts = [];
      state.incomes = [];
      state.holerites = [];
      state.absences = [];
      state.recurringBills = [];
      state.transactions = [];
      state.confirmedPredictions = {};
      state.receivedSchedules = {};
      state.cards = [];
      state.debts = [];
      saveAndRender();
      UI.toast('Conta zerada com sucesso na nuvem.', 'success');
    });
  }

  // 9. RECONCILIATION (OFX / CSV / PDF + Optional Open Finance in hidden right drawer)
  const OF_SYNC_CACHE_KEY = 'finora_of_last_sync_v1';
  const OF_MODE_KEY = 'finora_of_mode_v1';
  const OF_DATES_KEY = 'finora_of_dates_v1';
  let ofDrawerOpen = false;
  let ofDrawerTab = 'files'; // 'files' | 'guide' | 'config'
  let ofFilter = 'pending'; // 'pending' | 'reconciled' | 'ignored' | 'all'
  let ofMode = (() => {
    try {
      return localStorage.getItem(OF_MODE_KEY) === 'openfinance' ? 'openfinance' : 'ofx';
    } catch (e) {
      return 'ofx';
    }
  })();
  let ofTypeFilter = 'all'; // 'all' | 'bank' | 'credit'
  let ofSelectedIds = new Set();
  let ofSyncingItemId = null;
  let ofSyncing = false;
  let ofParsingFile = false;
  let ofBanksOffset = 0;
  let ofSelectedBankId = 'all'; // 'all' | Pluggy itemId
  let ofFromDate = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(OF_DATES_KEY) || '{}');
      if (saved.from && /^\d{4}-\d{2}-\d{2}$/.test(saved.from)) return saved.from;
    } catch (e) {}
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  let ofToDate = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(OF_DATES_KEY) || '{}');
      if (saved.to && /^\d{4}-\d{2}-\d{2}$/.test(saved.to)) return saved.to;
    } catch (e) {}
    return todayISO();
  })();
  let ofSyncResult = (() => {
    try {
      const cached = JSON.parse(localStorage.getItem(OF_SYNC_CACHE_KEY) || 'null');
      if (cached && Array.isArray(cached.transactions)) return cached;
    } catch (e) {}
    return { accounts: [], transactions: [], warnings: [], syncedAt: null, source: '' };
  })();

  function saveOfSyncCache(result) {
    ofSyncResult = result;
    try {
      localStorage.setItem(OF_SYNC_CACHE_KEY, JSON.stringify(result));
    } catch (e) {}
  }

  function saveOfDates(from, to) {
    if (from) ofFromDate = from;
    if (to) ofToDate = to;
    try {
      localStorage.setItem(OF_DATES_KEY, JSON.stringify({ from: ofFromDate, to: ofToDate }));
    } catch (e) {}
  }

  function getOfTxFingerprint(t) {
    const desc = String(t?.description || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const amt = Store.round2(Number(t?.amount) || 0).toFixed(2);
    return `fp:${t?.date || ''}|${t?.type || ''}|${amt}|${desc}`;
  }

  function isOfTxIgnored(t, cfg) {
    if (!t || !cfg || !cfg.ignoredIds) return false;
    return Boolean(cfg.ignoredIds[t.id] || cfg.ignoredIds[getOfTxFingerprint(t)]);
  }

  function markOfTxIgnored(t, cfg) {
    cfg.ignoredIds = cfg.ignoredIds || {};
    cfg.ignoredIds[t.id] = true;
    cfg.ignoredIds[getOfTxFingerprint(t)] = true;
    if (cfg.reconciledIds) delete cfg.reconciledIds[t.id];
  }

  function unmarkOfTxIgnored(t, cfg) {
    if (cfg.ignoredIds) {
      delete cfg.ignoredIds[t.id];
      if (t) delete cfg.ignoredIds[getOfTxFingerprint(t)];
    }
  }

  function loadPdfJsGlobal() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      script.onload = () => {
        if (window.pdfjsLib) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
          resolve(window.pdfjsLib);
        } else {
          reject(new Error('PDF.js não inicializou.'));
        }
      };
      script.onerror = () => reject(new Error('Falha ao carregar leitor de PDF.'));
      document.head.appendChild(script);
    });
  }

  async function extractPdfTextGlobal(file) {
    const pdfjsLib = await loadPdfJsGlobal();
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      let lastY = null;
      let line = '';
      const lines = [];
      content.items.forEach((it) => {
        const y = it.transform ? Math.round(it.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          lines.push(line.trim());
          line = it.str || '';
        } else {
          line += (line ? ' ' : '') + (it.str || '');
        }
        lastY = y;
      });
      if (line.trim()) lines.push(line.trim());
      pages.push(lines.join('\n'));
    }
    return pages.join('\n');
  }

  function getOfStorageKey() {
    const uid = (state && state.user && state.user.uid) || 'local';
    return `finora_openfinance_v1_${uid}`;
  }

  function loadOfConfig() {
    const cloudCfg = state && state.openFinance && typeof state.openFinance === 'object' ? state.openFinance : null;
    const hasCloudData = Boolean(
      cloudCfg && (cloudCfg.clientId || cloudCfg.clientSecret || (Array.isArray(cloudCfg.items) && cloudCfg.items.some((i) => i && i.itemId)))
    );
    let source = hasCloudData ? cloudCfg : null;
    if (!source) {
      try {
        const raw = localStorage.getItem(getOfStorageKey());
        source = raw ? JSON.parse(raw) : {};
      } catch (e) {
        source = {};
      }
    }
    const normalized = {
      clientId: String(source.clientId || ''),
      clientSecret: String(source.clientSecret || ''),
      items: Array.isArray(source.items) && source.items.length > 0
        ? source.items
        : [{ id: Store.uid('ofi'), label: 'Banco principal', itemId: '' }],
      accountMap: source.accountMap && typeof source.accountMap === 'object' ? source.accountMap : {},
      reconciledIds: source.reconciledIds && typeof source.reconciledIds === 'object' ? source.reconciledIds : {},
      ignoredIds: source.ignoredIds && typeof source.ignoredIds === 'object' ? source.ignoredIds : {},
    };
    if (!hasCloudData && (normalized.clientId || normalized.clientSecret) && state && Cloud && currentFbUser) {
      state.openFinance = normalized;
      Cloud.saveWorkspace(state).catch((err) => console.error(err));
    }
    return normalized;
  }

  function saveOfConfig(cfg) {
    if (state) {
      state.openFinance = cfg;
      if (Cloud && currentFbUser) {
        Cloud.saveWorkspace(state).catch((err) => {
          console.error(err);
          UI.toast('Não foi possível sincronizar Conciliação com a nuvem.', 'warning');
        });
      }
    }
    try {
      localStorage.setItem(getOfStorageKey(), JSON.stringify(cfg));
    } catch (e) {}
  }

  function getOpenFinanceEndpoint() {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.run.app')) {
      return '/api/openfinance/sync';
    }
    return 'https://finora-868436472824.us-east1.run.app/api/openfinance/sync';
  }

  function daysBetweenISO(a, b) {
    if (!a || !b) return 999;
    const da = new Date(`${a}T12:00:00`);
    const db = new Date(`${b}T12:00:00`);
    if (Number.isNaN(da.getTime()) || Number.isNaN(db.getTime())) return 999;
    return Math.abs(Math.round((da - db) / 86400000));
  }

  function findReconciliationMatch(bankTx, cfg) {
    const mappedAccId = cfg.accountMap[bankTx.accountId] || '';
    const amount = Number(bankTx.amount) || 0;

    // 1. Check already recorded Finora transactions (including transfers & redemptions!)
    const txMatch = state.transactions.find((t) => {
      const sameAmount = Math.abs((Number(t.amount) || 0) - amount) <= 0.05;
      if (!sameAmount) return false;
      const closeDate = daysBetweenISO(t.date, bankTx.date) <= 4;
      if (!closeDate) return false;
      if (t.type === 'transfer') {
        if (!mappedAccId) return true;
        return t.accountId === mappedAccId || t.toAccountId === mappedAccId;
      }
      if (t.type !== bankTx.type) return false;
      if (mappedAccId && t.accountId && t.accountId !== mappedAccId) return false;
      return true;
    });
    if (txMatch) return { kind: 'tx', item: txMatch };

    // 2. Check predicted items (current month & bankTx's month)
    const txYm = bankTx.date && bankTx.date.length >= 7 ? bankTx.date.slice(0, 7) : null;
    const preds = Store.getPredictedItems(state, txYm);
    const predMatch = preds.find((p) => {
      const sameAmount = Math.abs((Number(p.amount) || 0) - amount) <= 0.05;
      if (!sameAmount) return false;
      if (p.type !== bankTx.type) return false;
      return daysBetweenISO(p.date, bankTx.date) <= 5;
    });
    if (predMatch) return { kind: 'pred', item: predMatch, ym: txYm };

    return null;
  }

  function parseOfxContent(text, fileName) {
    const blocks = text.split(/<STMTTRN>/i).slice(1);
    const txs = [];
    blocks.forEach((blk, idx) => {
      const getTag = (tag) => {
        const m = blk.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i'));
        return m ? m[1].trim() : '';
      };
      const rawDt = getTag('DTPOSTED').replace(/\D/g, '');
      const date = rawDt.length >= 8 ? `${rawDt.slice(0, 4)}-${rawDt.slice(4, 6)}-${rawDt.slice(6, 8)}` : todayISO();
      const rawAmt = Number(getTag('TRNAMT').replace(',', '.')) || 0;
      const memo = getTag('MEMO') || getTag('NAME') || 'Movimentação OFX';
      const fitid = getTag('FITID') || `ofx_${date}_${idx}_${Math.abs(rawAmt)}`;
      if (rawAmt !== 0) {
        txs.push({
          id: fitid,
          accountId: `file_${fileName}`,
          accountName: fileName,
          accountType: 'BANK',
          date,
          description: memo,
          amount: Math.abs(rawAmt),
          type: rawAmt > 0 ? 'income' : 'expense',
          category: 'Extrato OFX',
          status: 'POSTED',
        });
      }
    });
    return txs;
  }

  function parseCsvContent(text, fileName) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return [];
    const sep = lines[0].includes(';') ? ';' : ',';
    const splitRow = (line) => line.split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
    const header = splitRow(lines[0]).map((h) => h.toLowerCase());
    const dateIdx = header.findIndex((h) => /data|date|dt/.test(h));
    const descIdx = header.findIndex((h) => /desc|hist|title|memo|lan[cç]amento|estabelecimento/.test(h));
    const amtIdx = header.findIndex((h) => /valor|amount|quantia|total/.test(h));
    const dI = dateIdx >= 0 ? dateIdx : 0;
    const descI = descIdx >= 0 ? descIdx : 1;
    const aI = amtIdx >= 0 ? amtIdx : header.length - 1;

    const txs = [];
    lines.slice(1).forEach((line, idx) => {
      const cols = splitRow(line);
      if (cols.length < 2) return;
      const rawDate = cols[dI] || '';
      let date = todayISO();
      const brM = rawDate.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
      const isoM = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (brM) date = `${brM[3]}-${brM[2]}-${brM[1]}`;
      else if (isoM) date = `${isoM[1]}-${isoM[2]}-${isoM[3]}`;

      const rawValStr = String(cols[aI] || '').replace(/[R$\s]/g, '');
      let num = 0;
      if (rawValStr.includes(',') && rawValStr.includes('.')) {
        num = Number(rawValStr.replace(/\./g, '').replace(',', '.'));
      } else if (rawValStr.includes(',')) {
        num = Number(rawValStr.replace(',', '.'));
      } else {
        num = Number(rawValStr);
      }
      if (!Number.isFinite(num) || num === 0) return;

      const desc = cols[descI] || 'Movimentação CSV';
      txs.push({
        id: `csv_${date}_${idx}_${Math.abs(num)}`,
        accountId: `file_${fileName}`,
        accountName: fileName,
        accountType: 'BANK',
        date,
        description: desc,
        amount: Math.abs(num),
        type: num > 0 ? 'income' : 'expense',
        category: 'Extrato CSV',
        status: 'POSTED',
      });
    });
    return txs;
  }

  function parseBankPdfContent(text, fileName) {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const yearMatch = String(text || '').match(/\b(202\d)\b/);
    const fallbackYear = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
    const ptShort = {
      jan: '01', fev: '02', mar: '03', abr: '04', mai: '05', jun: '06',
      jul: '07', ago: '08', set: '09', out: '10', nov: '11', dez: '12',
    };

    const skipRx = /^(saldo\s*(anterior|atual|final|dispon[ií]vel|total|em\s+conta|bloqueado)|total\s*(de\s*)?(entradas|sa[ií]das|fatura|geral|cr[eé]ditos|d[eé]bitos)|limite\s*(total|dispon[ií]vel)|resumo\s+da\s+fatura|pagamento\s+m[ií]nimo|vencimento|emiss[aã]o)/i;
    const creditHintRx = /(pix\s*recebid|transfer[eê]ncia\s*recebid|ted\s*recebid|doc\s*recebid|cr[eé]dito\s+em\s+conta|sal[aá]rio|resgate|rendimento|estorno|reembolso|dep[oó]sito|cashback|recebimento)/i;
    const debitHintRx = /(pix\s*enviad|transfer[eê]ncia\s*enviad|pagamento|compra|saque|d[eé]bito|tarifa|boleto|fatura|iof|juros|anuidade|recarga)/i;

    const parseDateToken = (str) => {
      const mFull = str.match(/\b(\d{2})\/(\d{2})\/(\d{2,4})\b/);
      if (mFull) {
        const y = mFull[3].length === 2 ? `20${mFull[3]}` : mFull[3];
        return { date: `${y}-${mFull[2]}-${mFull[1]}`, raw: mFull[0] };
      }
      const mShort = str.match(/\b(\d{2})\s+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)(?:\s+(\d{4}))?\b/i);
      if (mShort) {
        const mm = ptShort[mShort[2].toLowerCase()];
        const yy = mShort[3] || fallbackYear;
        if (mm) return { date: `${yy}-${mm}-${mShort[1]}`, raw: mShort[0] };
      }
      return null;
    };

    const txs = [];
    let currentDate = todayISO();

    lines.forEach((line, idx) => {
      if (skipRx.test(line)) return;
      const dtInfo = parseDateToken(line);
      if (dtInfo) currentDate = dtInfo.date;

      // Match monetary value at the end or inside the line: optional +/-, optional R$, digits with comma decimals, optional C/D
      const amtMatches = [...line.matchAll(/([+-])?\s*(?:R\$\s*)?([+-])?\s*(\d{1,3}(?:\.\d{3})*,\d{2})\s*([CD])?(?!\d)/g)];
      if (amtMatches.length === 0) return;
      // Usually the transaction amount is the first amount when followed by running balance, or the last if only 1
      const chosen = amtMatches.length >= 2 && /saldo/i.test(lines[0] || '') ? amtMatches[0] : amtMatches[amtMatches.length - 1];
      const sign = chosen[1] || chosen[2] || '';
      const rawNum = chosen[3];
      const dc = (chosen[4] || '').toUpperCase();
      const amount = Number(rawNum.replace(/\./g, '').replace(',', '.'));
      if (!Number.isFinite(amount) || amount <= 0) return;

      let desc = line;
      if (dtInfo) desc = desc.replace(dtInfo.raw, '');
      desc = desc.replace(chosen[0], '').replace(/\s+/g, ' ').replace(/^[\s\-\u2013\u2014·]+|[\s\-\u2013\u2014·]+$/g, '').trim();
      if (!desc || desc.length < 2 || skipRx.test(desc)) return;

      let type = 'expense';
      if (sign === '+' || dc === 'C') type = 'income';
      else if (sign === '-' || dc === 'D') type = 'expense';
      else if (creditHintRx.test(desc) && !debitHintRx.test(desc)) type = 'income';
      else type = 'expense';

      txs.push({
        id: `pdf_${currentDate}_${idx}_${amount}`,
        accountId: `file_${fileName}`,
        accountName: fileName,
        accountType: 'BANK',
        date: currentDate,
        description: desc.slice(0, 120),
        amount,
        type,
        category: 'Extrato PDF',
        status: 'POSTED',
      });
    });

    return txs;
  }

  function renderReconciliation() {
    const cfg = loadOfConfig();
    const hasCreds = Boolean(cfg.clientId && cfg.clientSecret && cfg.items.some((i) => i.itemId && i.itemId.trim()));

    const defaultTo = ofToDate || todayISO();
    const defaultFrom = ofFromDate || (() => {
      const fromD = new Date();
      fromD.setDate(fromD.getDate() - 30);
      return `${fromD.getFullYear()}-${String(fromD.getMonth() + 1).padStart(2, '0')}-${String(fromD.getDate()).padStart(2, '0')}`;
    })();

    const rawRows = ofSyncResult.transactions || [];
    const accIdToItemId = {};
    (ofSyncResult.accounts || []).forEach((a) => {
      if (a && a.id && a.itemId) accIdToItemId[String(a.id)] = String(a.itemId).trim();
    });
    const getTxItemId = (t) => String(t.itemId || accIdToItemId[String(t.accountId || '')] || '').trim();

    const dateFilteredRows = ofSyncResult.source === 'pluggy'
      ? rawRows.filter((t) => {
          if (!t.date) return true;
          if (defaultFrom && t.date < defaultFrom) return false;
          if (defaultTo && t.date > defaultTo) return false;
          return true;
        })
      : rawRows;

    const validItems = (cfg.items || []).filter((i) => i.itemId && i.itemId.trim());
    if (ofSelectedBankId !== 'all' && !validItems.some((i) => String(i.itemId).trim() === ofSelectedBankId)) {
      ofSelectedBankId = 'all';
    }

    const pendingByBank = {};
    let totalOpenFinancePending = 0;
    dateFilteredRows.forEach((t) => {
      const isPending = !cfg.reconciledIds[t.id] && !isOfTxIgnored(t, cfg);
      if (!isPending) return;
      totalOpenFinancePending += 1;
      const iid = getTxItemId(t);
      if (iid) pendingByBank[iid] = (pendingByBank[iid] || 0) + 1;
    });

    const allRows = ofMode === 'openfinance' && ofSelectedBankId !== 'all' && ofSyncResult.source === 'pluggy'
      ? dateFilteredRows.filter((t) => getTxItemId(t) === ofSelectedBankId)
      : dateFilteredRows;

    const bankCount = allRows.filter((t) => String(t.accountType || '').toUpperCase() !== 'CREDIT').length;
    const creditCount = allRows.filter((t) => String(t.accountType || '').toUpperCase() === 'CREDIT').length;
    if (creditCount === 0 && ofTypeFilter === 'credit') ofTypeFilter = 'all';

    const typeFilteredRows = allRows.filter((t) => {
      const isCredit = String(t.accountType || '').toUpperCase() === 'CREDIT';
      if (ofTypeFilter === 'bank') return !isCredit;
      if (ofTypeFilter === 'credit') return isCredit;
      return true;
    });
    const pendingCount = typeFilteredRows.filter((t) => !cfg.reconciledIds[t.id] && !isOfTxIgnored(t, cfg)).length;
    const reconciledCount = typeFilteredRows.filter((t) => Boolean(cfg.reconciledIds[t.id])).length;
    const ignoredCount = typeFilteredRows.filter((t) => isOfTxIgnored(t, cfg)).length;

    const visibleRows = typeFilteredRows.filter((t) => {
      const isRec = Boolean(cfg.reconciledIds[t.id]);
      const isIgn = isOfTxIgnored(t, cfg);
      if (ofFilter === 'pending') return !isRec && !isIgn;
      if (ofFilter === 'reconciled') return isRec;
      if (ofFilter === 'ignored') return isIgn;
      return true;
    });

    const selectableVisibleIds = visibleRows
      .filter((t) => !cfg.reconciledIds[t.id] && !isOfTxIgnored(t, cfg))
      .map((t) => t.id);
    const selectedVisibleCount = selectableVisibleIds.filter((id) => ofSelectedIds.has(id)).length;
    const allVisibleSelected = selectableVisibleIds.length > 0 && selectedVisibleCount === selectableVisibleIds.length;

    const mainAndSubAccs = state.accounts;
    const activeBankItem = ofMode === 'openfinance' && ofSelectedBankId !== 'all'
      ? validItems.find((i) => String(i.itemId).trim() === ofSelectedBankId)
      : null;
    const activeBankAcc = activeBankItem && activeBankItem.finoraAccountId
      ? state.accounts.find((a) => a.id === activeBankItem.finoraAccountId)
      : null;
    const activeViewTitle = ofMode === 'ofx'
      ? 'Extrato importado (OFX / CSV / PDF)'
      : (activeBankItem ? (activeBankAcc ? formatAccountOption(activeBankAcc) : (activeBankItem.label || 'Banco conectado')) : 'Todos os bancos');

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <h2 style="font-size:1.25rem;font-weight:500;margin:0">Conciliação bancária</h2>
        <div style="display:flex;align-items:center;gap:6px">
          <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" id="btn-open-of-guide" title="Passo a passo de conciliação">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            <span>Ajuda</span>
          </button>
          <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-open-of-config" title="Configurar Open Finance">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            <span>Configurar</span>
          </button>
        </div>
      </div>

      <div class="rec-shell">
        <!-- LEFT COLUMN: Vertical Banks & Extract Import -->
        <aside class="arc-card rec-sidebar" aria-label="Fontes de conciliação">
          <div class="rec-sidebar-label">Open Finance</div>
          <div class="rec-bank-item ${ofMode === 'openfinance' && ofSelectedBankId === 'all' ? 'is-active' : ''}" data-rec-bank="all" role="button" tabindex="0">
            <div class="rec-bank-main">
              <div style="width:28px;height:28px;border-radius:8px;background:var(--surface-muted);display:flex;align-items:center;justify-content:center;flex-shrink:0">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M3 10h18"/><path d="M5 6l7-3 7 3"/><path d="M4 10v11"/><path d="M20 10v11"/><path d="M8 14v3"/><path d="M12 14v3"/><path d="M16 14v3"/></svg>
              </div>
              <div style="min-width:0">
                <div class="rec-bank-name">Todos os bancos</div>
                <div class="rec-bank-sub">${validItems.length} conectado${validItems.length === 1 ? '' : 's'}</div>
              </div>
            </div>
            ${totalOpenFinancePending > 0 ? `<span class="rec-bank-count">${totalOpenFinancePending}</span>` : ''}
          </div>

          ${!hasCreds ? `
            <div style="padding:10px 8px;font-size:12px;color:var(--text-muted);line-height:1.4">
              Nenhum banco conectado. Clique em <strong>Configurar</strong> no topo para vincular.
            </div>
          ` : validItems.map((it) => {
            const iid = String(it.itemId).trim();
            const finAcc = it.finoraAccountId ? state.accounts.find((a) => a.id === it.finoraAccountId) : null;
            const displayName = finAcc ? formatAccountOption(finAcc) : (it.label || 'Banco conectado');
            const lastTxBr = it.lastTxDate ? fmtIsoDateBr(it.lastTxDate) : '';
            const isThisSyncing = ofSyncing && ofSyncingItemId === iid;
            const isSelected = ofMode === 'openfinance' && ofSelectedBankId === iid;
            const bankPend = pendingByBank[iid] || 0;
            return `
              <div class="rec-bank-item ${isSelected ? 'is-active' : ''} ${isThisSyncing ? 'is-syncing' : ''}" data-rec-bank="${esc(iid)}" role="button" tabindex="0" title="${esc(displayName)}${it.lastSyncedAt ? ' · Consultado em ' + esc(fmtDateTimeBR(it.lastSyncedAt)) : ''}">
                <div class="rec-bank-main">
                  ${finAcc ? Store.renderBankLogo(finAcc.bankId || finAcc.bank, 28) : `<div style="width:28px;height:28px;border-radius:8px;background:var(--surface-muted);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;flex-shrink:0">${esc(displayName.slice(0, 2).toUpperCase())}</div>`}
                  <div style="min-width:0">
                    <div class="rec-bank-name">${esc(displayName)}</div>
                    <div class="rec-bank-sub">${isThisSyncing ? 'Consultando...' : (lastTxBr ? `Última: ${lastTxBr}` : 'Não consultado')}</div>
                  </div>
                </div>
                <div class="rec-bank-actions">
                  <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm arc-btn-icon of-sync-one ${isThisSyncing ? 'btn-loading' : ''}" data-item-id="${esc(iid)}" ${ofSyncing ? 'disabled' : ''} title="Consultar este banco" aria-label="Consultar banco" style="width:26px;height:26px;padding:0">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
                  </button>
                  <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm arc-btn-icon of-bank-cfg-btn" data-item-id="${esc(iid)}" title="Vincular conta e cartão" aria-label="Configurar vínculos" style="width:26px;height:26px;padding:0">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                  </button>
                </div>
                ${bankPend > 0 ? `<span class="rec-bank-count">${bankPend}</span>` : ''}
              </div>
            `;
          }).join('')}

          <div class="rec-sidebar-divider"></div>
          <div class="rec-sidebar-label">Arquivo manual</div>
          <div class="rec-bank-item ${ofMode === 'ofx' ? 'is-active' : ''}" data-of-mode="ofx" role="button" tabindex="0">
            <div class="rec-bank-main">
              <div style="width:28px;height:28px;border-radius:8px;background:var(--surface-muted);display:flex;align-items:center;justify-content:center;flex-shrink:0">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              </div>
              <div style="min-width:0">
                <div class="rec-bank-name">Importar extrato</div>
                <div class="rec-bank-sub">OFX, CSV ou PDF</div>
              </div>
            </div>
          </div>
        </aside>

        <!-- RIGHT COLUMN: Focused Transactions -->
        <div class="rec-main">
          ${ofMode === 'ofx' && ofSyncResult.accounts.length > 0 ? `
            <section class="arc-card" style="padding:12px 14px">
              <div style="display:flex;flex-direction:column;gap:8px">
                ${ofSyncResult.accounts.map((acc) => {
                  const mappedId = cfg.accountMap[acc.id] || '';
                  const finAcc = mainAndSubAccs.find((a) => a.id === mappedId);
                  const isCredit = String(acc.type || '').toUpperCase() === 'CREDIT';
                  return `
                    <div class="of-map-row">
                      <div>
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                          <strong style="font-size:13px">${esc(acc.name)}</strong>
                          ${isCredit ? '<span class="arc-badge arc-badge-warning" style="height:19px;font-size:10.5px">Cartão</span>' : ''}
                        </div>
                        <div style="font-size:11.5px;color:var(--text-muted)">${finAcc ? `Saldo: ${fmt(finAcc.balance)}` : 'Selecione a conta correspondente'}</div>
                      </div>
                      <div>
                        <select class="arc-select of-acc-map-sel" data-pluggy-acc="${esc(acc.id)}" style="height:32px;font-size:12.5px">
                          <option value="">${isCredit ? 'Vincular ao cartão...' : 'Vincular à conta...'}</option>
                          ${isCredit
                            ? (state.cards || []).map((c) => `<option value="card:${c.id}" ${mappedId === `card:${c.id}` ? 'selected' : ''}>${esc(c.name)} (•••• ${esc(c.last4)})</option>`).join('')
                            : mainAndSubAccs.map((fa) => `<option value="${fa.id}" ${mappedId === fa.id ? 'selected' : ''}>${esc(formatAccountOption(fa))}${fa.isSubaccount ? ' (Subconta)' : ''}</option>`).join('')}
                        </select>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </section>
          ` : ''}

          <section class="arc-card" style="display:flex;flex-direction:column;gap:12px">
            <div class="rec-toolbar">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <strong style="font-size:14.5px;color:var(--foreground)">${esc(activeViewTitle)}</strong>
                ${ofMode === 'openfinance' ? `
                  <input type="hidden" id="of-from" value="${defaultFrom}" />
                  <input type="hidden" id="of-to" value="${defaultTo}" />
                  <button type="button" class="finora-drp-trigger" id="of-period-trigger" title="Selecionar período" style="height:32px;padding:0 10px">
                    <span class="mono" id="of-period-text" style="font-size:12px">${fmtIsoDateBr(defaultFrom)} até ${fmtIsoDateBr(defaultTo)}</span>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.65;flex-shrink:0"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                  </button>
                  <button type="button" class="arc-btn arc-btn-primary arc-btn-sm ${ofSyncing ? 'btn-loading' : ''}" id="btn-of-sync-now" ${ofSyncing || !hasCreds ? 'disabled' : ''}>
                    <span>${ofSyncing ? 'Atualizando...' : (ofSelectedBankId === 'all' ? 'Atualizar todos' : 'Atualizar banco')}</span>
                  </button>
                ` : `
                  <label class="arc-btn arc-btn-primary arc-btn-sm" style="cursor:pointer;margin:0">
                    <span>${ofParsingFile ? 'Lendo arquivo...' : '+ Importar OFX / CSV / PDF'}</span>
                    <input type="file" id="of-file-input" accept=".ofx,.qfx,.csv,.pdf,.txt,application/pdf" style="display:none" ${ofParsingFile ? 'disabled' : ''} />
                  </label>
                `}
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                ${creditCount > 0 ? `
                  <div class="arc-tabs" id="of-type-tabs">
                    <button type="button" class="arc-tab ${ofTypeFilter === 'all' ? 'is-active' : ''}" data-of-type="all">Tudo</button>
                    <button type="button" class="arc-tab ${ofTypeFilter === 'bank' ? 'is-active' : ''}" data-of-type="bank">Conta</button>
                    <button type="button" class="arc-tab ${ofTypeFilter === 'credit' ? 'is-active' : ''}" data-of-type="credit">Cartão</button>
                  </div>
                ` : ''}
                <div class="arc-tabs" id="of-filter-tabs">
                  <button type="button" class="arc-tab ${ofFilter === 'pending' ? 'is-active' : ''}" data-of-filter="pending">Pendentes (${pendingCount})</button>
                  <button type="button" class="arc-tab ${ofFilter === 'reconciled' ? 'is-active' : ''}" data-of-filter="reconciled">Conciliados (${reconciledCount})</button>
                  <button type="button" class="arc-tab ${ofFilter === 'ignored' ? 'is-active' : ''}" data-of-filter="ignored">Ignorados (${ignoredCount})</button>
                </div>
              </div>
            </div>

            ${ofSyncResult.warnings && ofSyncResult.warnings.length > 0 ? `
              <div style="padding:9px 12px;border-radius:10px;background:var(--warning-subtle, oklch(95% 0.05 85));color:var(--warning, oklch(45% 0.14 75));font-size:12px">
                ${ofSyncResult.warnings.map((w) => `<div>${esc(w)}</div>`).join('')}
              </div>
            ` : ''}

            ${selectableVisibleIds.length > 0 ? `
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:8px 12px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
                <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:500;cursor:pointer">
                  <input type="checkbox" id="of-select-all" ${allVisibleSelected ? 'checked' : ''} />
                  <span>Selecionar todas (${selectedVisibleCount}/${selectableVisibleIds.length})</span>
                </label>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <button type="button" class="arc-btn arc-btn-primary arc-btn-sm" id="btn-of-bulk-import" ${selectedVisibleCount === 0 ? 'disabled' : ''}>Importar (${selectedVisibleCount})</button>
                  <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-of-bulk-ignore" ${selectedVisibleCount === 0 ? 'disabled' : ''}>Ignorar (${selectedVisibleCount})</button>
                </div>
              </div>
            ` : ''}

            <div class="data-list">
              ${visibleRows.map((t) => {
                const recVal = cfg.reconciledIds[t.id];
                const isRec = Boolean(recVal);
                const isIgn = isOfTxIgnored(t, cfg);
                const match = !isIgn ? findReconciliationMatch(t, cfg) : null;
                const isInc = t.type === 'income';
                const isCredit = String(t.accountType || '').toUpperCase() === 'CREDIT';
                const activeSrcKind = ofSyncResult.source === 'pluggy' ? 'openfinance' : (ofSyncResult.source || 'ofx');
                const recSrcList = [];
                if (isRec) {
                  if (typeof recVal === 'string') recSrcList.push(recVal);
                  else recSrcList.push(activeSrcKind);
                }
                if (match && match.kind === 'tx' && Array.isArray(match.item.reconciledSources)) {
                  match.item.reconciledSources.forEach((s) => {
                    if (!recSrcList.includes(s)) recSrcList.push(s);
                  });
                }
                const srcBadgeMap = {
                  openfinance: { label: '✓ Open Finance', cls: 'arc-badge-info' },
                  ofx: { label: '✓ Extrato OFX', cls: 'arc-badge-success' },
                  csv: { label: '✓ Extrato CSV', cls: 'arc-badge-success' },
                  pdf: { label: '✓ Extrato PDF', cls: 'arc-badge-success' },
                };
                const recBadgesHtml = recSrcList
                  .map((s) => {
                    const meta = srcBadgeMap[s] || { label: '✓ Conciliado', cls: 'arc-badge-success' };
                    return `<span class="arc-badge ${meta.cls}">${meta.label}</span>`;
                  })
                  .join('');
                const sameExactDate = Boolean(
                  t.date &&
                  match &&
                  match.item &&
                  match.item.date &&
                  String(t.date).slice(0, 10) === String(match.item.date).slice(0, 10)
                );
                const alreadyReconciledInOF = Boolean(
                  !isRec &&
                  !isIgn &&
                  match &&
                  match.kind === 'tx' &&
                  sameExactDate &&
                  Array.isArray(match.item.reconciledSources) &&
                  match.item.reconciledSources.includes('openfinance')
                );
                return `
                  <div class="data-row" style="justify-content:flex-start;text-align:left">
                    ${!isRec && !isIgn ? `
                      <input type="checkbox" class="of-row-chk" data-tx-id="${esc(t.id)}" ${ofSelectedIds.has(t.id) ? 'checked' : ''} style="margin-right:4px;cursor:pointer;flex-shrink:0" aria-label="Selecionar transação" />
                    ` : ''}
                    <div class="data-row-main" style="text-align:left;align-items:flex-start;flex:1;min-width:0">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-start">
                        <span class="data-row-title" style="text-align:left">${esc(t.description)}</span>
                        ${isCredit ? '<span class="arc-badge arc-badge-warning" style="height:19px;font-size:10.5px">Cartão</span>' : ''}
                        ${recBadgesHtml}
                        ${isIgn ? '<span class="arc-badge">Ignorado</span>' : ''}
                        ${alreadyReconciledInOF ? `<span class="arc-badge arc-badge-warning" style="height:19px;font-size:10.5px">Já conciliado</span>` : ''}
                        ${!isRec && !alreadyReconciledInOF && match && match.kind === 'tx' ? `<span class="arc-badge arc-badge-info">Casou: ${esc(match.item.description)}</span>` : ''}
                        ${!isRec && match && match.kind === 'pred' ? `<span class="arc-badge arc-badge-warning">Previsto: ${esc(match.item.description)}</span>` : ''}
                        ${!isRec && match && match.item ? `
                          <button type="button" class="of-match-info-btn" data-match-kind="${esc(match.kind)}" data-match-id="${esc(match.item.id)}" data-match-ym="${esc(match.ym || '')}" title="Ver detalhes do lançamento casado no Finora" aria-label="Ver detalhes do lançamento casado" style="width:18px;height:18px;border-radius:999px;border:1px solid var(--border-strong, var(--border-subtle));background:var(--surface-muted);color:var(--text-secondary);font-size:10.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;line-height:1;flex-shrink:0">?</button>
                        ` : ''}
                      </div>
                      <span class="data-row-meta" style="text-align:left">${esc(fmtIsoDateBr(t.date) || t.date)} · ${esc(t.accountName)}</span>
                    </div>
                    <div class="data-row-right" style="gap:8px;margin-left:auto;flex-shrink:0">
                      <span class="tabular ${isInc ? 'amount-pos' : 'amount-neg'}" style="font-weight:600">${isInc ? '+' : '-'} ${fmt(t.amount)}</span>
                      ${!isRec && !isIgn ? `
                        ${alreadyReconciledInOF ? `
                          <button type="button" class="arc-btn arc-btn-primary arc-btn-sm of-act-ignore" data-tx-id="${esc(t.id)}">Ignorar</button>
                        ` : match && match.kind === 'tx' ? `
                          <button type="button" class="arc-btn arc-btn-primary arc-btn-sm of-act-reconcile" data-tx-id="${esc(t.id)}" data-match-tx-id="${esc(match.item.id)}">Conciliar</button>
                        ` : match && match.kind === 'pred' ? `
                          <button type="button" class="arc-btn arc-btn-primary arc-btn-sm of-act-pred" data-tx-id="${esc(t.id)}" data-pred-id="${esc(match.item.id)}" data-pred-ym="${esc(match.ym || '')}">Confirmar</button>
                        ` : `
                          <button type="button" class="arc-btn arc-btn-primary arc-btn-sm of-act-import" data-tx-id="${esc(t.id)}">Importar</button>
                        `}
                        <div class="rec-more-wrap">
                          <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm arc-btn-icon rec-more-btn" title="Mais ações" aria-label="Mais ações" style="width:30px;height:30px;padding:0">⋯</button>
                          <div class="rec-more-menu">
                            ${(alreadyReconciledInOF || (match && (match.kind === 'tx' || match.kind === 'pred'))) ? `
                              <button type="button" class="of-act-import" data-tx-id="${esc(t.id)}">Importar como novo</button>
                            ` : ''}
                            ${alreadyReconciledInOF && match && match.item ? `
                              <button type="button" class="of-act-reconcile" data-tx-id="${esc(t.id)}" data-match-tx-id="${esc(match.item.id)}">Conciliar mesmo assim</button>
                            ` : ''}
                            <button type="button" class="of-act-launch" data-tx-id="${esc(t.id)}">Lançar / Editar</button>
                            <button type="button" class="of-act-transfer" data-tx-id="${esc(t.id)}">⇄ Transferência</button>
                            ${!alreadyReconciledInOF ? `
                              <button type="button" class="of-act-ignore" data-tx-id="${esc(t.id)}" style="color:var(--danger, #dc2626)">Ignorar</button>
                            ` : ''}
                          </div>
                        </div>
                      ` : `
                        <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm of-act-undo" data-tx-id="${esc(t.id)}">Desfazer</button>
                      `}
                    </div>
                  </div>
                `;
              }).join('') || `
                <div class="empty-state" style="padding:28px 16px">
                  <h3>${allRows.length === 0 ? 'Nenhum lançamento carregado' : 'Nenhum item neste filtro'}</h3>
                  <p>${allRows.length === 0 ? (ofMode === 'ofx' ? 'Clique em "+ Importar OFX / CSV / PDF" acima para subir seu extrato.' : 'Clique em "Atualizar" acima para buscar as movimentações do banco.') : 'Alterne os filtros acima para visualizar os outros itens.'}</p>
                </div>
              `}
            </div>
          </section>
        </div>
      </div>

      <!-- HIDDEN RIGHT-SIDE SLIDE-OVER DRAWER: Passo a Passo / Configuração Open Finance -->
      <div class="of-drawer-backdrop ${ofDrawerOpen ? 'is-open' : ''}" id="of-drawer-backdrop"></div>
      <aside class="of-drawer ${ofDrawerOpen ? 'is-open' : ''}" id="of-drawer" aria-label="${ofDrawerTab === 'config' ? 'Configuração Open Finance' : 'Passo a passo de Conciliação'}">
        <div class="of-drawer-head">
          <div>
            <h3 style="font-size:1rem;font-weight:600;margin:0">${ofDrawerTab === 'config' ? 'Configuração Open Finance' : 'Passo a passo'}</h3>
            <p style="font-size:12px;color:var(--text-secondary);margin-top:2px">${ofDrawerTab === 'config' ? 'Credenciais Pluggy e vínculo de cada banco no Finora' : 'Como importar extratos OFX/CSV/PDF ou conectar Open Finance'}</p>
          </div>
          <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" id="btn-close-of-drawer" aria-label="Fechar">✕</button>
        </div>

        <div class="of-drawer-body">
          ${ofDrawerTab !== 'config' ? `
            <div class="arc-tabs" id="of-drawer-tabs" style="width:100%">
              <button type="button" class="arc-tab ${ofDrawerTab === 'files' ? 'is-active' : ''}" data-drawer-tab="files" style="flex:1">OFX / CSV / PDF</button>
              <button type="button" class="arc-tab ${ofDrawerTab === 'guide' ? 'is-active' : ''}" data-drawer-tab="guide" style="flex:1">Open Finance</button>
            </div>
          ` : ''}

          ${ofDrawerTab === 'files' ? `
            <div class="of-steps-list">
              <div class="of-step-card">
                <div class="of-step-num">1</div>
                <div class="of-step-body">
                  <div class="of-step-title">Baixe o extrato no app ou site do seu banco</div>
                  <div class="of-step-desc">
                    Prefira <strong>OFX</strong> ou <strong>CSV</strong> (leitura 100% precisa) ou <strong>PDF</strong> do extrato mensal:
                    <br />• <strong>Nubank:</strong> Conta → Pedir extrato → OFX, CSV ou PDF.
                    <br />• <strong>Inter:</strong> Extrato → Exportar → OFX, CSV ou PDF.
                    <br />• <strong>Mercado Pago:</strong> Atividades → Relatórios → CSV ou PDF.
                    <br />• <strong>Itaú / Bradesco / BB / Santander:</strong> Extrato → Salvar em OFX ou PDF.
                  </div>
                </div>
              </div>

              <div class="of-step-card">
                <div class="of-step-num">2</div>
                <div class="of-step-body">
                  <div class="of-step-title">Clique em "+ Importar OFX / CSV / PDF"</div>
                  <div class="of-step-desc">
                    Selecione o arquivo baixado. O Finora lê tudo localmente no seu navegador (sem enviar seu arquivo para terceiros) e lista todas as movimentações.
                  </div>
                </div>
              </div>

              <div class="of-step-card">
                <div class="of-step-num">3</div>
                <div class="of-step-body">
                  <div class="of-step-title">Vincule à conta bancária do Finora</div>
                  <div class="of-step-desc">
                    Escolha no seletor qual conta cadastrada no Finora corresponde àquele extrato. Assim o Finora compara automaticamente transferências, resgates, saques e pagamentos daquela conta.
                  </div>
                </div>
              </div>

              <div class="of-step-card">
                <div class="of-step-num">4</div>
                <div class="of-step-body">
                  <div class="of-step-title">Concilie com 1 clique</div>
                  <div class="of-step-desc">
                    • <strong>Casou com lançamento:</strong> clique em <em>Conciliar</em> para confirmar.<br />
                    • <strong>Casou com previsto:</strong> clique em <em>Confirmar previsto</em>.<br />
                    • <strong>Novo no extrato:</strong> clique em <em>Importar</em> para criar já na conta vinculada.<br />
                    • <strong>Ignorar:</strong> descarta itens duplicados ou irrelevantes.
                  </div>
                </div>
              </div>
            </div>
          ` : ''}

          ${ofDrawerTab === 'guide' ? `
            <div class="of-steps-list">
              <div class="of-step-card">
                <div class="of-step-num">1</div>
                <div class="of-step-body">
                  <div class="of-step-title">Crie conta grátis no Pluggy Passport</div>
                  <div class="of-step-desc">Acesse <a href="https://meu.pluggy.ai" target="_blank" rel="noopener noreferrer">meu.pluggy.ai</a> e cadastre seu e-mail e senha (grátis para uso pessoal).</div>
                </div>
              </div>
              <div class="of-step-card">
                <div class="of-step-num">2</div>
                <div class="of-step-body">
                  <div class="of-step-title">Conecte seus bancos pelo Open Finance</div>
                  <div class="of-step-desc">No Passport, clique em <strong>Conectar conta</strong> e autorize no app do seu banco (dica: faça pelo navegador do celular onde o app do banco está instalado).</div>
                </div>
              </div>
              <div class="of-step-card">
                <div class="of-step-num">3</div>
                <div class="of-step-body">
                  <div class="of-step-title">Ative o "Acesso à API"</div>
                  <div class="of-step-desc">Abra <strong>Acesso à API</strong> no Passport, ative o acesso pessoal e marque quais bancos conectados deseja liberar.</div>
                </div>
              </div>
              <div class="of-step-card">
                <div class="of-step-num">4</div>
                <div class="of-step-body">
                  <div class="of-step-title">Copie Client ID, Client Secret e Item ID</div>
                  <div class="of-step-desc">Salve o <strong>Client Secret</strong> assim que aparecer e copie o <strong>Item ID</strong> de cada banco conectado.</div>
                </div>
              </div>
              <div class="of-step-card">
                <div class="of-step-num">5</div>
                <div class="of-step-body">
                  <div class="of-step-title">Salve na aba "Chaves API" ao lado</div>
                  <div class="of-step-desc">Cole as credenciais na aba <strong>Chaves API</strong> deste menu. Elas ficam salvas na sua conta na nuvem para acessar de qualquer dispositivo.</div>
                </div>
              </div>
            </div>
          ` : ''}

          ${ofDrawerTab === 'config' ? (() => {
            const hasKeys = Boolean(cfg.clientId && cfg.clientSecret);
            const validItemsCount = (cfg.items || []).filter((it) => it && String(it.itemId || '').trim()).length;
            const mappedCount = (cfg.items || []).filter((it) => it && String(it.itemId || '').trim() && it.finoraAccountId).length;
            const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
            const testInfo = window.__ofLastTestInfo || null;
            return `
            <form id="of-config-form" style="display:flex;flex-direction:column;gap:12px">
              <!-- Compact guided progress strip -->
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;padding:9px 11px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle);font-size:11.5px">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <span style="padding:2px 8px;border-radius:999px;font-weight:600;background:${hasKeys ? 'rgba(16,185,129,0.14)' : 'var(--bg-surface, var(--surface))'};color:${hasKeys ? '#059669' : 'var(--text-secondary)'};border:1px solid ${hasKeys ? 'rgba(16,185,129,0.35)' : 'var(--border-subtle)'}">${hasKeys ? '✓' : '1'} Chaves</span>
                  <span style="padding:2px 8px;border-radius:999px;font-weight:600;background:${validItemsCount > 0 ? 'rgba(16,185,129,0.14)' : 'var(--bg-surface, var(--surface))'};color:${validItemsCount > 0 ? '#059669' : 'var(--text-secondary)'};border:1px solid ${validItemsCount > 0 ? 'rgba(16,185,129,0.35)' : 'var(--border-subtle)'}">${validItemsCount > 0 ? '✓' : '2'} Bancos (${mappedCount}/${Math.max(1, validItemsCount)})</span>
                </div>
                <a href="https://meu.pluggy.ai" target="_blank" rel="noopener noreferrer" style="font-size:11.5px;font-weight:600;color:var(--foreground);text-decoration:none">meu.pluggy.ai ↗</a>
              </div>

              <div class="arc-field">
                <label class="arc-label" for="of-client-id">Client ID</label>
                <input class="arc-input mono" id="of-client-id" value="${esc(cfg.clientId)}" placeholder="Ex: 12345678-abcd-..." required />
              </div>
              <div class="arc-field">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <label class="arc-label" for="of-client-secret" style="margin:0">Client Secret</label>
                  <button type="button" id="btn-of-toggle-secret" style="border:none;background:transparent;font-size:11px;font-weight:600;color:var(--text-secondary);cursor:pointer;padding:0">Mostrar</button>
                </div>
                <input class="arc-input mono" id="of-client-secret" type="password" value="${esc(cfg.clientSecret)}" placeholder="Cole seu Client Secret" required />
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-of-test-conn" style="border-radius:999px">Testar conexão e identificar bancos</button>
                ${testInfo && testInfo.ok ? '<span style="font-size:11.5px;font-weight:600;color:#059669">✓ Conexão Pluggy válida</span>' : ''}
              </div>

              <div style="display:flex;flex-direction:column;gap:8px">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                  <label class="arc-label" style="margin:0">Bancos vinculados (Item ID → Finora) · ${cfg.items.length}/5</label>
                  <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-of-add-item" ${cfg.items.length >= 5 ? 'disabled' : ''}>+ Banco</button>
                </div>
                <div id="of-items-list" style="display:flex;flex-direction:column;gap:8px">
                  ${cfg.items.map((it, idx) => {
                    const mainAccs = state.accounts.filter((a) => !a.isSubaccount);
                    const selectedAccId = it.finoraAccountId || '';
                    const trimmedId = String(it.itemId || '').trim();
                    const isUuid = trimmedId ? uuidRe.test(trimmedId) : false;
                    const detected = testInfo && Array.isArray(testInfo.items) ? testInfo.items.find((x) => x.itemId === trimmedId) : null;
                    return `
                      <div class="of-item-row" style="display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:12px;border:1px solid ${detected && detected.ok ? 'rgba(16,185,129,0.4)' : 'var(--border-subtle)'};background:var(--surface-subtle)">
                        <div style="display:flex;gap:6px;align-items:center">
                          <select class="arc-select of-item-account" style="height:32px;font-size:12.5px;flex:1">
                            <option value="">Selecionar banco no Finora...</option>
                            ${mainAccs.map((a) => `<option value="${a.id}" ${selectedAccId === a.id ? 'selected' : ''}>${esc(formatAccountOption(a))}</option>`).join('')}
                          </select>
                          ${idx > 0 ? `<button type="button" class="arc-btn arc-btn-ghost arc-btn-sm of-remove-item" title="Remover">×</button>` : ''}
                        </div>
                        <div style="display:flex;align-items:center;gap:6px">
                          <input class="arc-input mono of-item-id" value="${esc(trimmedId)}" placeholder="Cole o Item ID deste banco" style="height:32px;font-size:12px;flex:1" />
                          ${detected && detected.ok
                            ? `<span class="arc-badge arc-badge-success" style="height:22px;font-size:10.5px;white-space:nowrap">✓ ${esc(detected.bankName)}</span>`
                            : detected && !detected.ok
                              ? `<span class="arc-badge arc-badge-danger" style="height:22px;font-size:10.5px;white-space:nowrap" title="${esc(detected.error || 'Erro')}">Erro</span>`
                              : trimmedId
                                ? `<span style="font-size:10.5px;font-weight:600;color:${isUuid ? '#059669' : '#d97706'};white-space:nowrap">${isUuid ? '✓ UUID' : 'Inválido'}</span>`
                                : ''}
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>

              <details style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
                <summary style="cursor:pointer;font-size:12px;font-weight:600;color:var(--text-secondary);user-select:none">Opções avançadas (auto-consulta e atualização)</summary>
                <div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
                  <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12.5px;color:var(--foreground);font-weight:500">
                    <input type="checkbox" id="of-force-refresh" ${localStorage.getItem('finora_of_force_refresh_v1') === 'true' ? 'checked' : ''} />
                    <span>Forçar atualização direto no banco (API paga Pluggy)</span>
                  </label>
                  <div style="font-size:11px;color:var(--text-muted);line-height:1.4">
                    No MeuPluggy gratuito (Passport), deixe desmarcado para evitar avisos e sincronize pelo portal MeuPluggy quando precisar de saldo na hora.
                  </div>
                  <div class="arc-field" style="gap:4px">
                    <label class="arc-label" for="of-auto-sync-min" style="margin:0">Auto-consulta automática</label>
                    <select class="arc-select" id="of-auto-sync-min" style="height:32px;font-size:12.5px">
                      ${[
                        { v: '0', l: 'Desativado' },
                        { v: '30', l: 'A cada 30 min' },
                        { v: '60', l: 'A cada 1 hora' },
                        { v: '120', l: 'A cada 2 horas' },
                        { v: '360', l: 'A cada 6 horas' },
                        { v: '720', l: 'A cada 12 horas' },
                      ].map((opt) => `<option value="${opt.v}" ${(localStorage.getItem('finora_of_auto_sync_min_v1') || '0') === opt.v ? 'selected' : ''}>${opt.l}</option>`).join('')}
                    </select>
                  </div>
                </div>
              </details>

              <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:4px">
                <button type="submit" class="arc-btn arc-btn-secondary arc-btn-sm">Salvar na nuvem</button>
                <button type="button" class="arc-btn arc-btn-primary arc-btn-sm" id="btn-of-save-and-sync">Salvar e consultar agora</button>
              </div>
            </form>
          `;
          })() : ''}
        </div>
      </aside>
    `;

    // Right-side drawer open/close
    const openGuideBtn = document.getElementById('btn-open-of-guide');
    if (openGuideBtn) {
      openGuideBtn.addEventListener('click', () => {
        if (ofDrawerTab === 'config') ofDrawerTab = 'files';
        ofDrawerOpen = true;
        renderReconciliation();
      });
    }
    const openConfigBtn = document.getElementById('btn-open-of-config');
    if (openConfigBtn) {
      openConfigBtn.addEventListener('click', () => {
        ofDrawerTab = 'config';
        ofDrawerOpen = true;
        renderReconciliation();
      });
    }
    const closeDrawer = () => {
      ofDrawerOpen = false;
      renderReconciliation();
    };
    const closeDrawerBtn = document.getElementById('btn-close-of-drawer');
    if (closeDrawerBtn) closeDrawerBtn.addEventListener('click', closeDrawer);
    const drawerBackdrop = document.getElementById('of-drawer-backdrop');
    if (drawerBackdrop) drawerBackdrop.addEventListener('click', closeDrawer);

    document.querySelectorAll('#of-drawer-tabs [data-drawer-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ofDrawerTab = btn.dataset.drawerTab;
        renderReconciliation();
      });
    });

    // Config form inside drawer
    const cfgForm = document.getElementById('of-config-form');
    if (cfgForm) {
      const readConfigFromForm = (keepEmpty = false) => {
        const rows = Array.from(document.querySelectorAll('#of-items-list .of-item-row'));
        const mapped = rows.map((row) => {
          const accSel = row.querySelector('.of-item-account');
          const finoraAccountId = accSel ? accSel.value : '';
          const finAcc = state.accounts.find((a) => a.id === finoraAccountId);
          return {
            id: Store.uid('ofi'),
            finoraAccountId,
            label: finAcc ? formatAccountOption(finAcc) : 'Banco',
            itemId: row.querySelector('.of-item-id').value.trim(),
          };
        });
        const items = keepEmpty ? mapped : mapped.filter((x) => x.itemId || x.finoraAccountId || rows.length === 1);
        return {
          ...cfg,
          clientId: document.getElementById('of-client-id').value.trim(),
          clientSecret: document.getElementById('of-client-secret').value.trim(),
          items: (items.length > 0 ? items : [{ id: Store.uid('ofi'), finoraAccountId: '', label: 'Banco principal', itemId: '' }]).slice(0, 5),
        };
      };

      const addItemBtn = document.getElementById('btn-of-add-item');
      if (addItemBtn) {
        addItemBtn.addEventListener('click', () => {
          const next = readConfigFromForm(true);
          if (next.items.length >= 5) {
            UI.toast('Limite de 5 bancos do Pluggy atingido.', 'warning');
            return;
          }
          next.items.push({ id: Store.uid('ofi'), finoraAccountId: '', label: `Banco ${next.items.length + 1}`, itemId: '' });
          saveOfConfig(next);
          renderReconciliation();
        });
      }

      document.querySelectorAll('.of-remove-item').forEach((btn, idx) => {
        btn.addEventListener('click', () => {
          const next = readConfigFromForm(true);
          next.items.splice(idx + 1, 1);
          saveOfConfig(next);
          renderReconciliation();
        });
      });

      cfgForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const next = readConfigFromForm();
        saveOfConfig(next);
        UI.toast('Credenciais e vínculos dos bancos salvos na nuvem.', 'success');
      });

      const toggleSecretBtn = document.getElementById('btn-of-toggle-secret');
      const secretInput = document.getElementById('of-client-secret');
      if (toggleSecretBtn && secretInput) {
        toggleSecretBtn.addEventListener('click', () => {
          const isHidden = secretInput.type === 'password';
          secretInput.type = isHidden ? 'text' : 'password';
          toggleSecretBtn.textContent = isHidden ? 'Ocultar' : 'Mostrar';
        });
      }

      const testConnBtn = document.getElementById('btn-of-test-conn');
      if (testConnBtn) {
        testConnBtn.addEventListener('click', async () => {
          const next = readConfigFromForm(true);
          if (!next.clientId || !next.clientSecret) {
            UI.toast('Informe o Client ID e o Client Secret antes de testar.', 'warning');
            return;
          }
          const origTxt = testConnBtn.textContent;
          testConnBtn.disabled = true;
          testConnBtn.textContent = 'Testando...';
          try {
            const testUrl = getOpenFinanceEndpoint().replace('/api/openfinance/sync', '/api/openfinance/test');
            const itemIds = next.items.map((x) => x.itemId).filter(Boolean);
            const resp = await fetch(testUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                clientId: next.clientId,
                clientSecret: next.clientSecret,
                itemIds,
              }),
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok || !data.ok) {
              window.__ofLastTestInfo = null;
              throw new Error(data.error || `Erro HTTP ${resp.status}`);
            }
            window.__ofLastTestInfo = data;
            // Auto-match unmapped Finora bank accounts by detected bank name
            const mainAccs = state.accounts.filter((a) => !a.isSubaccount);
            const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            let autoMatched = 0;
            if (Array.isArray(data.items)) {
              next.items.forEach((it) => {
                if (it.finoraAccountId || !it.itemId) return;
                const det = data.items.find((x) => x.itemId === it.itemId && x.ok && x.bankName);
                if (!det) return;
                const bn = norm(det.bankName);
                const matchAcc = mainAccs.find((a) => {
                  const an = norm(`${a.name || ''} ${a.bank || ''}`);
                  return an.includes(bn) || bn.includes(norm(a.name || '')) || (bn.includes('nubank') && an.includes('nu')) || (bn.includes('mercado pago') && an.includes('mercado'));
                });
                if (matchAcc) {
                  it.finoraAccountId = matchAcc.id;
                  it.label = formatAccountOption(matchAcc);
                  autoMatched += 1;
                }
              });
            }
            saveOfConfig(next);
            const okCount = Array.isArray(data.items) ? data.items.filter((x) => x.ok).length : 0;
            UI.toast(
              autoMatched > 0
                ? `Conexão Pluggy válida! ${okCount} banco(s) identificado(s) e ${autoMatched} vinculado(s) automaticamente.`
                : okCount > 0
                  ? `Conexão Pluggy válida! ${okCount} banco(s) identificado(s).`
                  : 'Conexão Pluggy válida! Agora cole os Item IDs dos seus bancos.',
              'success'
            );
            renderReconciliation();
          } catch (err) {
            console.error(err);
            UI.toast(err.message || 'Falha ao testar conexão com a Pluggy.', 'warning');
            testConnBtn.disabled = false;
            testConnBtn.textContent = origTxt;
          }
        });
      }

      const saveAndSyncBtn = document.getElementById('btn-of-save-and-sync');
      if (saveAndSyncBtn) {
        saveAndSyncBtn.addEventListener('click', async () => {
          const next = readConfigFromForm();
          if (!next.clientId || !next.clientSecret || !next.items.some((i) => i.itemId)) {
            UI.toast('Preencha Client ID, Client Secret e pelo menos um Item ID.', 'warning');
            return;
          }
          saveOfConfig(next);
          ofDrawerOpen = false;
          await runOpenFinanceSync(defaultFrom, defaultTo);
        });
      }
    }

    // Vertical bank selection (Open Finance sidebar)
    document.querySelectorAll('[data-rec-bank]').forEach((itemEl) => {
      itemEl.addEventListener('click', (e) => {
        if (e.target.closest('.of-sync-one') || e.target.closest('.of-bank-cfg-btn')) return;
        ofSelectedBankId = itemEl.dataset.recBank || 'all';
        ofMode = 'openfinance';
        try {
          localStorage.setItem(OF_MODE_KEY, ofMode);
        } catch (err) {}
        renderReconciliation();
      });
    });

    // Row secondary actions menu (⋯)
    document.querySelectorAll('.rec-more-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const wrap = btn.closest('.rec-more-wrap');
        const wasOpen = wrap && wrap.classList.contains('is-open');
        document.querySelectorAll('.rec-more-wrap.is-open').forEach((el) => el.classList.remove('is-open'));
        if (wrap && !wasOpen) wrap.classList.add('is-open');
      });
    });
    if (!window._finoraRecMenuDocBound) {
      window._finoraRecMenuDocBound = true;
      document.addEventListener('click', () => {
        document.querySelectorAll('.rec-more-wrap.is-open').forEach((el) => el.classList.remove('is-open'));
      });
    }

    // Open Finance sync button (selected bank or all)
    const syncBtn = document.getElementById('btn-of-sync-now');
    if (syncBtn) {
      syncBtn.addEventListener('click', async () => {
        const fromVal = document.getElementById('of-from').value;
        const toVal = document.getElementById('of-to').value;
        const targetId = ofSelectedBankId !== 'all' ? ofSelectedBankId : null;
        await runOpenFinanceSync(fromVal, toVal, targetId);
      });
    }

    // OFX / CSV / PDF file import
    const fileInput = document.getElementById('of-file-input');
    if (fileInput) {
      fileInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
        if (isPdf) {
          ofParsingFile = true;
          renderReconciliation();
          try {
            const pdfText = await extractPdfTextGlobal(file);
            const parsed = parseBankPdfContent(pdfText, file.name);
            if (parsed.length === 0) {
              UI.toast('Não encontramos linhas com data e valor neste PDF. Tente exportar em OFX ou CSV no app do banco.', 'warning');
            } else {
              ofSyncResult = {
                accounts: [{ id: `file_${file.name}`, name: `Extrato PDF: ${file.name}`, type: 'PDF', number: '', balance: 0 }],
                transactions: parsed,
                warnings: [],
                syncedAt: new Date().toISOString(),
                source: 'pdf',
              };
              ofFilter = 'pending';
              UI.toast(`${parsed.length} movimentação(ões) lida(s) do PDF para conciliação!`, 'success');
            }
          } catch (err) {
            console.error(err);
            UI.toast('Não foi possível ler este PDF (pode ser imagem escaneada). Tente OFX ou CSV.', 'warning');
          } finally {
            ofParsingFile = false;
            renderReconciliation();
          }
          return;
        }

        const reader = new FileReader();
        reader.onload = () => {
          const content = String(reader.result || '');
          const isOfx = /\.ofx$|\.qfx$/i.test(file.name) || /<OFX>|<STMTTRN>/i.test(content);
          const parsed = isOfx ? parseOfxContent(content, file.name) : parseCsvContent(content, file.name);
          if (parsed.length === 0) {
            UI.toast('Não foi possível ler lançamentos deste arquivo. Verifique se é OFX ou CSV válido.', 'warning');
            return;
          }
          ofSyncResult = {
            accounts: [{ id: `file_${file.name}`, name: `Extrato: ${file.name}`, type: isOfx ? 'OFX' : 'CSV', number: '', balance: 0 }],
            transactions: parsed,
            warnings: [],
            syncedAt: new Date().toISOString(),
            source: isOfx ? 'ofx' : 'csv',
          };
          ofFilter = 'pending';
          renderReconciliation();
          UI.toast(`${parsed.length} lançamento(s) carregado(s) do arquivo para conciliação.`, 'success');
        };
        reader.readAsText(file);
      });
    }

    document.querySelectorAll('.of-acc-map-sel').forEach((sel) => {
      sel.addEventListener('change', () => {
        const next = loadOfConfig();
        next.accountMap[sel.dataset.pluggyAcc] = sel.value;
        saveOfConfig(next);
        renderReconciliation();
      });
    });

    // Mode switch (OFX vs Open Finance)
    document.querySelectorAll('[data-of-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ofMode = btn.dataset.ofMode;
        try {
          localStorage.setItem(OF_MODE_KEY, ofMode);
        } catch (e) {}
        renderReconciliation();
      });
    });

    // Unified Período range calendar popover with vertical shortcuts
    const periodTrigger = document.getElementById('of-period-trigger');
    if (periodTrigger) {
      periodTrigger.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const existing = document.getElementById('finora-of-drp');
        if (existing) {
          existing.remove();
          return;
        }

        const toIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const parseIso = (s) => {
          const [y, m, d] = String(s || '').split('-').map(Number);
          return (y && m && d) ? new Date(y, m - 1, d) : new Date();
        };
        const monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
        const todayIso = toIso(new Date());

        const getPresetRange = (id) => {
          const now = new Date();
          if (id === 'today') return [toIso(now), toIso(now)];
          if (id === 'yesterday') {
            const y = new Date(now); y.setDate(y.getDate() - 1);
            return [toIso(y), toIso(y)];
          }
          if (id === 'this_week') {
            const s = new Date(now); s.setDate(now.getDate() - now.getDay());
            return [toIso(s), toIso(now)];
          }
          if (id === 'last_week') {
            const e = new Date(now); e.setDate(now.getDate() - now.getDay() - 1);
            const s = new Date(e); s.setDate(e.getDate() - 6);
            return [toIso(s), toIso(e)];
          }
          if (id === 'this_month') return [toIso(new Date(now.getFullYear(), now.getMonth(), 1)), toIso(now)];
          if (id === 'last_month') return [toIso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), toIso(new Date(now.getFullYear(), now.getMonth(), 0))];
          if (id === 'this_year') return [`${now.getFullYear()}-01-01`, toIso(now)];
          return [toIso(now), toIso(now)];
        };

        const presets = [
          { id: 'today', label: 'Hoje' },
          { id: 'yesterday', label: 'Ontem' },
          { id: 'this_week', label: 'Essa semana' },
          { id: 'last_week', label: 'Semana passada' },
          { id: 'this_month', label: 'Mês atual' },
          { id: 'last_month', label: 'Mês passado' },
          { id: 'this_year', label: 'Este ano' },
        ];

        const initFrom = document.getElementById('of-from')?.value || defaultFrom;
        const initTo = document.getElementById('of-to')?.value || defaultTo;
        let draftFrom = initFrom;
        let draftTo = initTo;
        let selectingEnd = false;
        let hoverIso = '';
        let dirty = false;
        const viewRef = parseIso(draftTo);
        let viewYear = viewRef.getFullYear();
        let viewMonth = viewRef.getMonth();

        const pop = document.createElement('div');
        pop.id = 'finora-of-drp';
        pop.className = 'finora-drp-popover';

        const syncTriggerAndSave = () => {
          const fEl = document.getElementById('of-from');
          const tEl = document.getElementById('of-to');
          const txtEl = document.getElementById('of-period-text');
          if (fEl) fEl.value = draftFrom;
          if (tEl) tEl.value = draftTo;
          if (txtEl) txtEl.textContent = `${fmtIsoDateBr(draftFrom)} até ${fmtIsoDateBr(draftTo)}`;
          saveOfDates(draftFrom, draftTo);
          dirty = true;
        };

        const closeAndApply = () => {
          document.removeEventListener('mousedown', onOutside);
          document.removeEventListener('keydown', onEsc);
          pop.remove();
          if (dirty) renderReconciliation();
        };

        const onOutside = (e) => {
          if (!pop.contains(e.target) && !periodTrigger.contains(e.target)) closeAndApply();
        };
        const onEsc = (e) => {
          if (e.key === 'Escape') closeAndApply();
        };

        const renderPop = () => {
          const rangeA = selectingEnd && hoverIso ? (hoverIso < draftFrom ? hoverIso : draftFrom) : draftFrom;
          const rangeB = selectingEnd && hoverIso ? (hoverIso < draftFrom ? draftFrom : hoverIso) : draftTo;

          const firstDay = new Date(viewYear, viewMonth, 1);
          const startWeekday = firstDay.getDay();
          const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
          const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

          const cells = [];
          for (let i = startWeekday - 1; i >= 0; i--) {
            const d = new Date(viewYear, viewMonth - 1, prevMonthDays - i);
            cells.push({ iso: toIso(d), day: d.getDate(), out: true });
          }
          for (let d = 1; d <= daysInMonth; d++) {
            const dt = new Date(viewYear, viewMonth, d);
            cells.push({ iso: toIso(dt), day: d, out: false });
          }
          while (cells.length % 7 !== 0) {
            const nextDay = cells.length - (startWeekday + daysInMonth) + 1;
            const d = new Date(viewYear, viewMonth + 1, nextDay);
            cells.push({ iso: toIso(d), day: d.getDate(), out: true });
          }

          const curYr = new Date().getFullYear();
          const minYr = Math.min(2018, viewYear - 2);
          const maxYr = Math.max(curYr + 1, viewYear + 1);
          const yrOpts = [];
          for (let y = maxYr; y >= minYr; y -= 1) yrOpts.push(y);

          pop.innerHTML = `
            <div class="finora-drp-sidebar">
              ${presets.map((p) => {
                const [pf, pt] = getPresetRange(p.id);
                const isActive = !selectingEnd && draftFrom === pf && draftTo === pt;
                return `<button type="button" class="finora-drp-preset ${isActive ? 'is-active' : ''}" data-preset="${p.id}">${p.label}</button>`;
              }).join('')}
            </div>
            <div class="finora-drp-cal">
              <div style="display:flex;align-items:center;gap:6px;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border-subtle)">
                <span style="font-size:11px;color:var(--text-muted);font-weight:500">De</span>
                <input type="text" id="finora-drp-manual-from" class="arc-input mono" value="${fmtIsoDateBr(draftFrom)}" placeholder="DD/MM/AAAA" maxlength="10" inputmode="numeric" style="height:28px;padding:0 7px;font-size:11.5px;width:94px;text-align:center" />
                <span style="font-size:11px;color:var(--text-muted);font-weight:500">a</span>
                <input type="text" id="finora-drp-manual-to" class="arc-input mono" value="${fmtIsoDateBr(draftTo)}" placeholder="DD/MM/AAAA" maxlength="10" inputmode="numeric" style="height:28px;padding:0 7px;font-size:11.5px;width:94px;text-align:center" />
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:8px">
                <button type="button" class="finora-dp-nav" data-nav="-1" aria-label="Mês anterior">&lsaquo;</button>
                <div style="display:flex;align-items:center;gap:4px">
                  <select id="finora-drp-month-sel" style="height:26px;padding:0 6px;font-size:12.5px;font-weight:600;color:var(--foreground);background:var(--surface-muted);border:1px solid var(--border-subtle);border-radius:7px;cursor:pointer">
                    ${monthNames.map((mn, idx) => `<option value="${idx}" ${idx === viewMonth ? 'selected' : ''}>${mn}</option>`).join('')}
                  </select>
                  <select id="finora-drp-year-sel" class="mono" style="height:26px;padding:0 6px;font-size:12px;font-weight:600;color:var(--foreground);background:var(--surface-muted);border:1px solid var(--border-subtle);border-radius:7px;cursor:pointer">
                    ${yrOpts.map((y) => `<option value="${y}" ${y === viewYear ? 'selected' : ''}>${y}</option>`).join('')}
                  </select>
                </div>
                <button type="button" class="finora-dp-nav" data-nav="1" aria-label="Próximo mês">&rsaquo;</button>
              </div>
              <div class="finora-dp-weekdays">
                <span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span>
              </div>
              <div class="finora-dp-grid">
                ${cells.map((c) => {
                  const isStart = c.iso === rangeA;
                  const isEnd = c.iso === rangeB;
                  const inRange = c.iso > rangeA && c.iso < rangeB;
                  const cls = [
                    'finora-dp-day',
                    c.out ? 'is-out' : '',
                    c.iso === todayIso ? 'is-today' : '',
                    inRange ? 'is-in-range' : '',
                    isStart ? 'is-range-start' : '',
                    isEnd ? 'is-range-end' : '',
                  ].filter(Boolean).join(' ');
                  return `<button type="button" class="${cls}" data-iso="${c.iso}">${c.day}</button>`;
                }).join('')}
              </div>
              <div class="finora-dp-foot">
                <span style="font-size:11px;color:var(--text-muted)">${selectingEnd ? 'Selecione a data final' : `${fmtIsoDateBr(draftFrom)} até ${fmtIsoDateBr(draftTo)}`}</span>
                <button type="button" class="finora-dp-foot-btn" id="finora-drp-apply" style="background:var(--foreground);color:var(--background);border-color:var(--foreground)">Aplicar</button>
              </div>
            </div>
          `;

          const maskBrDate = (raw) => {
            const digits = String(raw || '').replace(/\D/g, '').slice(0, 8);
            if (digits.length <= 2) return digits;
            if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
            return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
          };
          const parseBrToIso = (brStr) => {
            const m = String(brStr || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
            if (!m) return null;
            const d = Number(m[1]);
            const mo = Number(m[2]);
            const y = Number(m[3]);
            if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
            const dt = new Date(y, mo - 1, d);
            if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
            return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          };

          const mFromEl = pop.querySelector('#finora-drp-manual-from');
          const mToEl = pop.querySelector('#finora-drp-manual-to');
          const applyManualInput = (isFrom, el) => {
            const iso = parseBrToIso(el.value);
            if (!iso) return;
            if (isFrom) {
              draftFrom = iso;
              if (draftTo && draftFrom > draftTo) draftTo = draftFrom;
            } else {
              draftTo = iso;
              if (draftFrom && draftTo < draftFrom) draftFrom = draftTo;
            }
            selectingEnd = false;
            hoverIso = '';
            const ref = parseIso(iso);
            viewYear = ref.getFullYear();
            viewMonth = ref.getMonth();
            syncTriggerAndSave();
            renderPop();
          };
          if (mFromEl) {
            mFromEl.addEventListener('input', () => {
              mFromEl.value = maskBrDate(mFromEl.value);
              if (mFromEl.value.length === 10) applyManualInput(true, mFromEl);
            });
            mFromEl.addEventListener('keydown', (ev) => {
              if (ev.key === 'Enter') { ev.preventDefault(); applyManualInput(true, mFromEl); }
            });
          }
          if (mToEl) {
            mToEl.addEventListener('input', () => {
              mToEl.value = maskBrDate(mToEl.value);
              if (mToEl.value.length === 10) applyManualInput(false, mToEl);
            });
            mToEl.addEventListener('keydown', (ev) => {
              if (ev.key === 'Enter') { ev.preventDefault(); applyManualInput(false, mToEl); }
            });
          }

          const monthSelEl = pop.querySelector('#finora-drp-month-sel');
          const yearSelEl = pop.querySelector('#finora-drp-year-sel');
          if (monthSelEl) {
            monthSelEl.addEventListener('change', () => {
              viewMonth = Number(monthSelEl.value);
              renderPop();
            });
          }
          if (yearSelEl) {
            yearSelEl.addEventListener('change', () => {
              viewYear = Number(yearSelEl.value);
              renderPop();
            });
          }

          pop.querySelectorAll('.finora-drp-preset').forEach((btn) => {
            btn.addEventListener('click', () => {
              const [pf, pt] = getPresetRange(btn.dataset.preset);
              draftFrom = pf;
              draftTo = pt;
              selectingEnd = false;
              hoverIso = '';
              const ref = parseIso(pt);
              viewYear = ref.getFullYear();
              viewMonth = ref.getMonth();
              syncTriggerAndSave();
              renderPop();
            });
          });

          pop.querySelectorAll('.finora-dp-nav').forEach((btn) => {
            btn.addEventListener('click', () => {
              viewMonth += Number(btn.dataset.nav || 0);
              if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
              if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
              renderPop();
            });
          });

          pop.querySelectorAll('.finora-dp-day').forEach((btn) => {
            btn.addEventListener('click', () => {
              const iso = btn.dataset.iso;
              if (!selectingEnd) {
                draftFrom = iso;
                draftTo = iso;
                selectingEnd = true;
                hoverIso = iso;
                syncTriggerAndSave();
                renderPop();
              } else {
                if (iso < draftFrom) {
                  draftTo = draftFrom;
                  draftFrom = iso;
                } else {
                  draftTo = iso;
                }
                selectingEnd = false;
                hoverIso = '';
                syncTriggerAndSave();
                renderPop();
              }
            });
            btn.addEventListener('mouseenter', () => {
              if (!selectingEnd) return;
              hoverIso = btn.dataset.iso;
              const a = hoverIso < draftFrom ? hoverIso : draftFrom;
              const b = hoverIso < draftFrom ? draftFrom : hoverIso;
              pop.querySelectorAll('.finora-dp-day').forEach((dBtn) => {
                const dIso = dBtn.dataset.iso;
                dBtn.classList.toggle('is-range-start', dIso === a);
                dBtn.classList.toggle('is-range-end', dIso === b);
                dBtn.classList.toggle('is-in-range', dIso > a && dIso < b);
              });
            });
          });

          const applyBtn = pop.querySelector('#finora-drp-apply');
          if (applyBtn) applyBtn.addEventListener('click', closeAndApply);
        };

        document.body.appendChild(pop);
        renderPop();

        const rect = periodTrigger.getBoundingClientRect();
        const popW = pop.offsetWidth || 412;
        const popH = pop.offsetHeight || 310;
        let left = rect.right - popW;
        if (left < 12) left = 12;
        if (left + popW > window.innerWidth - 12) left = Math.max(12, window.innerWidth - popW - 12);
        let top = rect.bottom + 8;
        if (top + popH > window.innerHeight - 12) top = Math.max(12, rect.top - popH - 8);
        pop.style.left = `${left}px`;
        pop.style.top = `${top}px`;

        setTimeout(() => {
          document.addEventListener('mousedown', onOutside);
          document.addEventListener('keydown', onEsc);
        }, 0);
      });
    }

    const forceRefreshEl = document.getElementById('of-force-refresh');
    if (forceRefreshEl) {
      forceRefreshEl.addEventListener('change', () => {
        try { localStorage.setItem('finora_of_force_refresh_v1', forceRefreshEl.checked ? 'true' : 'false'); } catch (_) {}
      });
    }

    const autoSyncEl = document.getElementById('of-auto-sync-min');
    if (autoSyncEl) {
      autoSyncEl.addEventListener('change', () => {
        try { localStorage.setItem('finora_of_auto_sync_min_v1', autoSyncEl.value); } catch (_) {}
        const mins = Number(autoSyncEl.value) || 0;
        UI.toast(mins > 0 ? `Auto-consulta configurada para cada ${mins >= 60 ? `${mins / 60}h` : `${mins} min`}.` : 'Auto-consulta desativada.', 'info');
      });
    }

    // Per-bank Open Finance sync
    document.querySelectorAll('.of-sync-one').forEach((btn) => {
      btn.addEventListener('click', () => {
        const from = document.getElementById('of-from')?.value || defaultFrom;
        const to = document.getElementById('of-to')?.value || defaultTo;
        runOpenFinanceSync(from, to, btn.dataset.itemId);
      });
    });

    // Per-bank gear icon: Vincular conta/cartão do extrato ao Finora
    document.querySelectorAll('.of-bank-cfg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const iid = btn.dataset.itemId;
        const curCfg = loadOfConfig();
        const itemObj = (curCfg.items || []).find((i) => String(i.itemId || '').trim() === iid);
        const finAcc = itemObj && itemObj.finoraAccountId ? state.accounts.find((a) => a.id === itemObj.finoraAccountId) : null;
        const bankTitle = finAcc ? formatAccountOption(finAcc) : (itemObj?.label || 'Banco Open Finance');
        const itemAccs = (ofSyncResult.accounts || []).filter((a) => String(a.itemId || '').trim() === iid);
        const linkedCards = finAcc ? (state.cards || []).filter((c) => c.linkedAccountId === finAcc.id) : [];

        showModal(`
          <div class="arc-dialog-head">
            <div>
              <h3 class="arc-dialog-title">Vincular contas: ${esc(bankTitle)}</h3>
              <p class="arc-dialog-desc">Associe a conta corrente e o cartão de crédito retornados pelo Open Finance ao Finora.</p>
            </div>
            <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
          </div>
          <form id="m-of-bank-map-form" style="display:flex;flex-direction:column;gap:12px">
            ${itemAccs.length === 0 ? `
              <div style="font-size:13px;color:var(--text-secondary);padding:12px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
                Consulte este banco primeiro clicando em <strong>Consultar banco</strong> para carregar a conta corrente e o cartão de crédito dele.
              </div>
            ` : itemAccs.map((acc) => {
              const isCredit = String(acc.type || '').toUpperCase() === 'CREDIT';
              const savedVal = curCfg.accountMap[acc.id] || (isCredit && linkedCards[0] ? `card:${linkedCards[0].id}` : !isCredit && finAcc ? finAcc.id : '');
              return `
                <div style="padding:10px 12px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--surface-subtle);display:flex;flex-direction:column;gap:8px">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                    <div>
                      <strong style="font-size:13px">${esc(acc.name)}</strong>
                      <span class="arc-badge ${isCredit ? 'arc-badge-warning' : 'arc-badge-info'}" style="height:19px;font-size:10.5px;margin-left:6px">${isCredit ? 'Cartão de Crédito' : 'Conta Corrente'}</span>
                    </div>
                    <span class="tabular" style="font-size:12.5px;font-weight:600">${fmt(acc.balance)}</span>
                  </div>
                  <select class="arc-select m-of-bm-sel" data-pluggy-acc="${esc(acc.id)}" style="height:34px;font-size:12.5px">
                    <option value="">${isCredit ? 'Selecionar cartão de crédito no Finora...' : 'Selecionar conta no Finora...'}</option>
                    ${isCredit
                      ? (state.cards || []).map((c) => `<option value="card:${c.id}" ${savedVal === `card:${c.id}` ? 'selected' : ''}>${esc(c.name)} (•••• ${esc(c.last4)})${c.linkedAccountId === finAcc?.id ? ' · Vinculado' : ''}</option>`).join('')
                      : state.accounts.map((fa) => `<option value="${fa.id}" ${savedVal === fa.id ? 'selected' : ''}>${esc(formatAccountOption(fa))}${fa.isSubaccount ? ' (Subconta)' : ''}</option>`).join('')}
                  </select>
                </div>
              `;
            }).join('')}
            <div class="arc-dialog-foot">
              <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Fechar</button>
              ${itemAccs.length > 0 ? '<button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar vínculos</button>' : ''}
            </div>
          </form>
        `);

        const formEl = document.getElementById('m-of-bank-map-form');
        if (formEl && itemAccs.length > 0) {
          formEl.addEventListener('submit', (ev) => {
            ev.preventDefault();
            const nextCfg = loadOfConfig();
            formEl.querySelectorAll('.m-of-bm-sel').forEach((sel) => {
              nextCfg.accountMap[sel.dataset.pluggyAcc] = sel.value;
            });
            saveOfConfig(nextCfg);
            closeModal();
            renderReconciliation();
            UI.toast('Vínculos do banco salvos com sucesso!', 'success');
          });
        }
      });
    });

    // Bank vs Credit type filter
    document.querySelectorAll('#of-type-tabs [data-of-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ofTypeFilter = btn.dataset.ofType;
        renderReconciliation();
      });
    });

    document.querySelectorAll('#of-filter-tabs [data-of-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ofFilter = btn.dataset.ofFilter;
        renderReconciliation();
      });
    });

    // Multi-select checkboxes & bulk actions
    const selectAllChk = document.getElementById('of-select-all');
    if (selectAllChk) {
      selectAllChk.addEventListener('change', () => {
        if (selectAllChk.checked) {
          selectableVisibleIds.forEach((id) => ofSelectedIds.add(id));
        } else {
          selectableVisibleIds.forEach((id) => ofSelectedIds.delete(id));
        }
        renderReconciliation();
      });
    }

    document.querySelectorAll('.of-row-chk').forEach((chk) => {
      chk.addEventListener('change', () => {
        if (chk.checked) ofSelectedIds.add(chk.dataset.txId);
        else ofSelectedIds.delete(chk.dataset.txId);
        renderReconciliation();
      });
    });

    const currentRecSource = ofSyncResult.source === 'pluggy' ? 'openfinance' : (ofSyncResult.source || 'ofx');
    const currentRecLabel =
      currentRecSource === 'openfinance'
        ? 'Open Finance'
        : `Extrato ${currentRecSource.toUpperCase()}`;

    const isBeforeStartDate = (isoDate) => {
      const rawStart = String((state.user && state.user.startMonth) || '').trim();
      if (!rawStart || !isoDate) return false;
      const startIso = rawStart.length === 7 ? `${rawStart}-01` : rawStart.slice(0, 10);
      const txIso = String(isoDate).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startIso) || !/^\d{4}-\d{2}-\d{2}$/.test(txIso)) return false;
      return txIso < startIso;
    };

    const bulkImportBtn = document.getElementById('btn-of-bulk-import');
    if (bulkImportBtn) {
      bulkImportBtn.addEventListener('click', () => {
        const ids = selectableVisibleIds.filter((id) => ofSelectedIds.has(id));
        if (ids.length === 0) return;
        const nextCfg = loadOfConfig();
        let count = 0;
        let historicalCount = 0;
        ids.forEach((id) => {
          const row = (ofSyncResult.transactions || []).find((x) => x.id === id);
          if (!row) return;
          const mappedAccId = nextCfg.accountMap[row.accountId] || (state.accounts.find((a) => !a.isSubaccount)?.id || null);
          const beforeStart = isBeforeStartDate(row.date);
          if (beforeStart) {
            historicalCount += 1;
          } else if (mappedAccId) {
            const acc = state.accounts.find((a) => a.id === mappedAccId);
            if (acc) {
              acc.balance = Store.round2((Number(acc.balance) || 0) + (row.type === 'income' ? row.amount : -row.amount));
            }
          }
          const newTx = {
            id: Store.uid('tx'),
            type: row.type,
            description: row.description,
            category: row.category || 'Extrato Bancário',
            amount: row.amount,
            date: row.date,
            accountId: mappedAccId,
            reconciledSources: [currentRecSource],
          };
          if (beforeStart) newTx.excludedFromBalance = true;
          state.transactions.unshift(newTx);
          nextCfg.reconciledIds[row.id] = currentRecSource;
          ofSelectedIds.delete(id);
          count += 1;
        });
        saveOfConfig(nextCfg);
        saveAndRender();
        if (historicalCount > 0) {
          UI.toast(`${count} transação(ões) importada(s) (${historicalCount} anterior(es) à data de início salva(s) apenas no histórico, sem alterar o saldo atual).`, 'info');
        } else {
          UI.toast(`${count} transação(ões) importada(s) e conciliada(s) via ${currentRecLabel}.`, 'success');
        }
      });
    }

    const bulkIgnoreBtn = document.getElementById('btn-of-bulk-ignore');
    if (bulkIgnoreBtn) {
      bulkIgnoreBtn.addEventListener('click', () => {
        const ids = selectableVisibleIds.filter((id) => ofSelectedIds.has(id));
        if (ids.length === 0) return;
        const nextCfg = loadOfConfig();
        ids.forEach((id) => {
          const row = (ofSyncResult.transactions || []).find((x) => x.id === id);
          if (row) markOfTxIgnored(row, nextCfg);
          else {
            nextCfg.ignoredIds[id] = true;
            delete nextCfg.reconciledIds[id];
          }
          ofSelectedIds.delete(id);
        });
        saveOfConfig(nextCfg);
        renderReconciliation();
        UI.toast(`${ids.length} transação(ões) ignorada(s) permanentemente.`, 'info');
      });
    }

    // Launch popup: Lançar manualmente OR Conciliar com lançamento existente
    document.querySelectorAll('.of-act-launch').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = (ofSyncResult.transactions || []).find((x) => x.id === btn.dataset.txId);
        if (!row) return;
        const nextCfg = loadOfConfig();
        const rawMapped = nextCfg.accountMap[row.accountId] || '';
        const mappedAccId = rawMapped && !rawMapped.startsWith('card:') ? rawMapped : (state.accounts.find((a) => !a.isSubaccount)?.id || '');
        const existingCandidates = (state.transactions || [])
          .filter((t) => t.type !== 'transfer')
          .slice()
          .sort((a, b) => {
            const diffA = Math.abs((Number(a.amount) || 0) - row.amount);
            const diffB = Math.abs((Number(b.amount) || 0) - row.amount);
            return diffA - diffB;
          })
          .slice(0, 40);

        showModal(`
          <div class="arc-dialog-head">
            <div>
              <h3 class="arc-dialog-title">Lançar ou conciliar transação</h3>
              <p class="arc-dialog-desc">${esc(row.description)} · ${fmt(row.amount)} (${esc(fmtIsoDateBr(row.date) || row.date)})</p>
            </div>
            <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
          </div>
          <div class="arc-tabs" id="m-of-l-tabs" style="width:100%;margin-bottom:12px">
            <button type="button" class="arc-tab is-active" data-lmode="manual" style="flex:1">Lançar manualmente</button>
            <button type="button" class="arc-tab" data-lmode="match" style="flex:1">Conciliar com existente</button>
          </div>

          <form id="m-of-l-manual" class="form-grid">
            <div class="arc-field">
              <label class="arc-label">Tipo</label>
              <select class="arc-select" id="m-of-l-type">
                <option value="expense" ${row.type !== 'income' ? 'selected' : ''}>Saída</option>
                <option value="income" ${row.type === 'income' ? 'selected' : ''}>Entrada</option>
              </select>
            </div>
            <div class="arc-field">
              <label class="arc-label">Valor (R$)</label>
              <input class="arc-input mono arc-money" id="m-of-l-val" type="text" inputmode="numeric" value="${row.amount}" required />
            </div>
            <div class="arc-field form-span-2">
              <label class="arc-label">Descrição</label>
              <input class="arc-input" id="m-of-l-desc" value="${esc(row.description)}" required />
            </div>
            <div class="arc-field">
              <label class="arc-label">Categoria</label>
              <select class="arc-select" id="m-of-l-cat" required>
                ${renderCategoryOptionsHtml(row.category || 'Geral', row.type === 'income' ? 'income' : 'expense')}
              </select>
            </div>
            <div class="arc-field">
              <label class="arc-label">Data</label>
              <input class="arc-input" id="m-of-l-date" type="date" value="${esc(row.date || todayISO())}" required />
            </div>
            <div class="arc-field form-span-2">
              <label class="arc-label">Conta / Caixinha no Finora</label>
              <select class="arc-select" id="m-of-l-acc">
                ${state.accounts.map((a) => `<option value="${a.id}" ${a.id === mappedAccId ? 'selected' : ''}>${esc(formatAccountOption(a))}${a.isSubaccount ? ' (Subconta)' : ''}</option>`).join('') || '<option value="">Sem conta cadastrada</option>'}
              </select>
            </div>
            <div class="arc-dialog-foot form-span-2">
              <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
              <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Lançar e conciliar</button>
            </div>
          </form>

          <form id="m-of-l-match" style="display:none;flex-direction:column;gap:12px">
            <div class="arc-field">
              <label class="arc-label">Escolha o lançamento já registrado no Finora</label>
              <select class="arc-select" id="m-of-l-existing" required>
                ${existingCandidates.length === 0
                  ? '<option value="">Nenhum lançamento cadastrado no Finora</option>'
                  : existingCandidates.map((t) => `<option value="${t.id}">${esc(fmtIsoDateBr(t.date) || t.date)} · ${esc(t.description)} (${t.type === 'income' ? '+' : '-'} ${fmt(t.amount)})</option>`).join('')}
              </select>
            </div>
            <div class="arc-dialog-foot">
              <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
              <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm" ${existingCandidates.length === 0 ? 'disabled' : ''}>Conciliar com selecionado</button>
            </div>
          </form>
        `);

        const manualForm = document.getElementById('m-of-l-manual');
        const matchForm = document.getElementById('m-of-l-match');
        document.querySelectorAll('#m-of-l-tabs [data-lmode]').forEach((tab) => {
          tab.addEventListener('click', () => {
            const isManual = tab.dataset.lmode === 'manual';
            document.querySelectorAll('#m-of-l-tabs [data-lmode]').forEach((t) => t.classList.toggle('is-active', t === tab));
            manualForm.style.display = isManual ? '' : 'none';
            matchForm.style.display = isManual ? 'none' : 'flex';
          });
        });

        manualForm.addEventListener('submit', (ev) => {
          ev.preventDefault();
          const txType = document.getElementById('m-of-l-type').value;
          const val = UI.parseMoney(document.getElementById('m-of-l-val').value) || 0;
          const desc = document.getElementById('m-of-l-desc').value.trim();
          const cat = document.getElementById('m-of-l-cat').value.trim() || 'Geral';
          const dt = document.getElementById('m-of-l-date').value || todayISO();
          const accId = document.getElementById('m-of-l-acc').value || null;
          const beforeStart = isBeforeStartDate(dt);
          if (!beforeStart && accId) {
            const acc = state.accounts.find((a) => a.id === accId);
            if (acc) acc.balance = Store.round2((Number(acc.balance) || 0) + (txType === 'income' ? val : -val));
          }
          const newTx = {
            id: Store.uid('tx'),
            type: txType,
            description: desc,
            category: cat,
            amount: val,
            date: dt,
            accountId: accId,
            reconciledSources: [currentRecSource],
          };
          if (beforeStart) newTx.excludedFromBalance = true;
          state.transactions.unshift(newTx);
          nextCfg.reconciledIds[row.id] = currentRecSource;
          ofSelectedIds.delete(row.id);
          saveOfConfig(nextCfg);
          closeModal();
          saveAndRender();
          if (beforeStart) {
            UI.toast('Lançamento anterior à data de início salvo no histórico (não altera o saldo atual).', 'info');
          } else {
            UI.toast(`Lançado manualmente e conciliado via ${currentRecLabel}.`, 'success');
          }
        });

        matchForm.addEventListener('submit', (ev) => {
          ev.preventDefault();
          const targetId = document.getElementById('m-of-l-existing').value;
          const targetTx = state.transactions.find((x) => x.id === targetId);
          if (!targetTx) return;
          targetTx.reconciledSources = Array.from(new Set([...(targetTx.reconciledSources || []), currentRecSource]));
          nextCfg.reconciledIds[row.id] = currentRecSource;
          ofSelectedIds.delete(row.id);
          saveOfConfig(nextCfg);
          closeModal();
          saveAndRender();
          UI.toast(`Conciliado com "${targetTx.description}" via ${currentRecLabel}.`, 'success');
        });
      });
    });

    // Launch as Transfer modal (auto-detects source/destination bank)
    document.querySelectorAll('.of-act-transfer').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = (ofSyncResult.transactions || []).find((x) => x.id === btn.dataset.txId);
        if (!row) return;
        const nextCfg = loadOfConfig();
        const currentAccId = nextCfg.accountMap[row.accountId] || (state.accounts.find((a) => !a.isSubaccount)?.id || '');
        const descLower = String(row.description || '').toLowerCase();
        const otherAcc = state.accounts.find((a) => {
          if (a.id === currentAccId) return false;
          const nm = String(a.name || '').toLowerCase();
          const bk = String(a.bank || '').toLowerCase();
          return (nm && nm.length >= 3 && descLower.includes(nm)) || (bk && bk.length >= 3 && descLower.includes(bk));
        }) || state.accounts.find((a) => a.id !== currentAccId) || null;

        const isOut = row.type !== 'income';
        const defaultFromId = isOut ? currentAccId : (otherAcc ? otherAcc.id : '');
        const defaultToId = isOut ? (otherAcc ? otherAcc.id : '') : currentAccId;

        showModal(`
          <div class="arc-dialog-head">
            <div>
              <h3 class="arc-dialog-title">Lançar como transferência</h3>
              <p class="arc-dialog-desc">${esc(row.description)} · ${fmt(row.amount)} (${esc(fmtIsoDateBr(row.date) || row.date)})</p>
            </div>
            <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
          </div>
          <form id="m-of-tr-form" class="form-grid">
            <div class="arc-field">
              <label class="arc-label">Banco de origem (De)</label>
              <select class="arc-select" id="m-of-tr-from" required>
                ${state.accounts.map((a) => `<option value="${a.id}" ${a.id === defaultFromId ? 'selected' : ''}>${esc(formatAccountOption(a))}${a.isSubaccount ? ' (Subconta)' : ''}</option>`).join('')}
              </select>
            </div>
            <div class="arc-field">
              <label class="arc-label">Banco de destino (Para)</label>
              <select class="arc-select" id="m-of-tr-to" required>
                ${state.accounts.map((a) => `<option value="${a.id}" ${a.id === defaultToId ? 'selected' : ''}>${esc(formatAccountOption(a))}${a.isSubaccount ? ' (Subconta)' : ''}</option>`).join('')}
              </select>
            </div>
            <div class="arc-dialog-foot form-span-2">
              <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
              <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Confirmar transferência</button>
            </div>
          </form>
        `);

        document.getElementById('m-of-tr-form').addEventListener('submit', (ev) => {
          ev.preventDefault();
          const fromId = document.getElementById('m-of-tr-from').value;
          const toId = document.getElementById('m-of-tr-to').value;
          if (!fromId || !toId || fromId === toId) {
            UI.toast('Escolha contas diferentes para origem e destino.', 'warning');
            return;
          }
          const beforeStart = isBeforeStartDate(row.date);
          if (!beforeStart) {
            const fromAcc = state.accounts.find((a) => a.id === fromId);
            const toAcc = state.accounts.find((a) => a.id === toId);
            if (fromAcc) fromAcc.balance = Store.round2((Number(fromAcc.balance) || 0) - row.amount);
            if (toAcc) toAcc.balance = Store.round2((Number(toAcc.balance) || 0) + row.amount);
          }
          const newTr = {
            id: Store.uid('tx'),
            type: 'transfer',
            description: row.description,
            category: 'Transferência',
            amount: row.amount,
            date: row.date,
            accountId: fromId,
            toAccountId: toId,
            reconciledSources: [currentRecSource],
          };
          if (beforeStart) newTr.excludedFromBalance = true;
          state.transactions.unshift(newTr);
          nextCfg.reconciledIds[row.id] = currentRecSource;
          ofSelectedIds.delete(row.id);
          saveOfConfig(nextCfg);
          closeModal();
          saveAndRender();
          if (beforeStart) {
            UI.toast('Transferência anterior à data de início salva no histórico (não altera o saldo atual).', 'info');
          } else {
            UI.toast(`Transferência lançada e conciliada via ${currentRecLabel}.`, 'success');
          }
        });
      });
    });

    document.querySelectorAll('.of-match-info-btn').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const kind = btn.dataset.matchKind;
        const matchId = btn.dataset.matchId;
        const matchYm = btn.dataset.matchYm || null;
        let item = null;
        if (kind === 'tx') {
          item = (state.transactions || []).find((x) => x.id === matchId) || null;
        } else if (kind === 'pred') {
          item = (Store.getPredictedItems(state, matchYm) || []).find((x) => x.id === matchId) || null;
        }
        if (!item) {
          UI.toast('Não foi possível localizar os detalhes deste lançamento.', 'warning');
          return;
        }
        const isInc = item.type === 'income';
        const isTr = item.type === 'transfer';
        const typeLabel = kind === 'pred'
          ? (isInc ? 'Previsto (Entrada)' : 'Previsto (Saída)')
          : (isInc ? 'Entrada' : isTr ? 'Transferência' : 'Saída');
        const fromAcc = item.accountId ? (state.accounts || []).find((a) => a.id === item.accountId) : null;
        const toAcc = item.toAccountId ? (state.accounts || []).find((a) => a.id === item.toAccountId) : null;
        const accLabel = isTr
          ? `${fromAcc ? formatAccountOption(fromAcc) : 'Origem'} → ${toAcc ? formatAccountOption(toAcc) : 'Destino'}`
          : (fromAcc ? formatAccountOption(fromAcc) : 'Sem conta vinculada');
        const srcLabels = {
          openfinance: 'Open Finance',
          ofx: 'Extrato OFX',
          csv: 'Extrato CSV',
          pdf: 'Extrato PDF',
        };
        const recText = Array.isArray(item.reconciledSources) && item.reconciledSources.length > 0
          ? item.reconciledSources.map((s) => srcLabels[s] || s).join(', ')
          : 'Ainda não conciliado';

        showModal(`
          <div class="arc-dialog-head">
            <div>
              <h3 class="arc-dialog-title">Detalhes do lançamento casado</h3>
              <p class="arc-dialog-desc">${kind === 'pred' ? 'Lançamento previsto no Finora' : 'Lançamento já registrado no Finora'}</p>
            </div>
            <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;padding:4px 0 8px">
            <div style="padding:12px 14px;border-radius:12px;background:var(--surface-muted);border:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:space-between;gap:12px">
              <div style="min-width:0">
                <div style="font-size:11.5px;color:var(--text-muted);margin-bottom:2px">Descrição</div>
                <div style="font-size:14px;font-weight:600;color:var(--foreground);word-break:break-word">${esc(item.description || 'Sem descrição')}</div>
              </div>
              <div class="tabular ${isInc ? 'amount-pos' : isTr ? 'amount-neu' : 'amount-neg'}" style="font-size:1.05rem;font-weight:700;white-space:nowrap">
                ${isInc ? '+' : isTr ? '⇄' : '-'} ${fmt(item.amount)}
              </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
              <div style="padding:10px 12px;border-radius:10px;border:1px solid var(--border-subtle)">
                <div style="font-size:11px;color:var(--text-muted)">Data</div>
                <div class="mono" style="font-size:13px;font-weight:600;margin-top:2px">${esc(fmtIsoDateBr(item.date) || item.date || 'Sem data')}</div>
              </div>
              <div style="padding:10px 12px;border-radius:10px;border:1px solid var(--border-subtle)">
                <div style="font-size:11px;color:var(--text-muted)">Tipo</div>
                <div style="font-size:13px;font-weight:600;margin-top:2px">${esc(typeLabel)}</div>
              </div>
              <div style="padding:10px 12px;border-radius:10px;border:1px solid var(--border-subtle)">
                <div style="font-size:11px;color:var(--text-muted)">Categoria</div>
                <div style="font-size:13px;font-weight:500;margin-top:2px">${esc(item.category || 'Geral')}</div>
              </div>
              <div style="padding:10px 12px;border-radius:10px;border:1px solid var(--border-subtle)">
                <div style="font-size:11px;color:var(--text-muted)">Conta</div>
                <div style="font-size:13px;font-weight:500;margin-top:2px">${esc(accLabel)}</div>
              </div>
            </div>
            <div style="padding:10px 12px;border-radius:10px;border:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <span style="font-size:11.5px;color:var(--text-muted)">Conciliação</span>
              <span style="font-size:12.5px;font-weight:600;color:var(--foreground)">${esc(recText)}</span>
            </div>
            ${item.excludedFromBalance ? `
              <div style="padding:8px 12px;border-radius:10px;background:var(--surface-muted);font-size:12px;color:var(--text-secondary)">
                Salvo apenas no histórico (anterior à data de início, não altera o saldo atual).
              </div>
            ` : ''}
          </div>
          <div class="arc-dialog-foot">
            <button type="button" class="arc-btn arc-btn-primary arc-btn-sm" data-close-modal>Fechar</button>
          </div>
        `);
      });
    });

    document.querySelectorAll('.of-act-reconcile').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = loadOfConfig();
        next.reconciledIds[btn.dataset.txId] = currentRecSource;
        delete next.ignoredIds[btn.dataset.txId];
        const matchTxId = btn.dataset.matchTxId;
        if (matchTxId) {
          const matchedTx = state.transactions.find((x) => x.id === matchTxId);
          if (matchedTx) {
            matchedTx.reconciledSources = Array.from(
              new Set([...(matchedTx.reconciledSources || []), currentRecSource])
            );
          }
        }
        saveOfConfig(next);
        saveAndRender();
        UI.toast(`Lançamento conciliado via ${currentRecLabel}.`, 'success');
      });
    });

    document.querySelectorAll('.of-act-pred').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = loadOfConfig();
        next.reconciledIds[btn.dataset.txId] = currentRecSource;
        saveOfConfig(next);
        confirmPredicted(btn.dataset.predId, btn.dataset.predYm || null);
      });
    });

    document.querySelectorAll('.of-act-import').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = (ofSyncResult.transactions || []).find((x) => x.id === btn.dataset.txId);
        if (!row) return;
        const nextCfg = loadOfConfig();
        const mappedAccId = nextCfg.accountMap[row.accountId] || (state.accounts.find((a) => !a.isSubaccount)?.id || null);
        const beforeStart = isBeforeStartDate(row.date);
        if (!beforeStart && mappedAccId) {
          const acc = state.accounts.find((a) => a.id === mappedAccId);
          if (acc) {
            acc.balance = Store.round2((Number(acc.balance) || 0) + (row.type === 'income' ? row.amount : -row.amount));
          }
        }
        const newTx = {
          id: Store.uid('tx'),
          type: row.type,
          description: row.description,
          category: row.category || 'Extrato Bancário',
          amount: row.amount,
          date: row.date,
          accountId: mappedAccId,
          reconciledSources: [currentRecSource],
        };
        if (beforeStart) newTx.excludedFromBalance = true;
        state.transactions.unshift(newTx);
        nextCfg.reconciledIds[row.id] = currentRecSource;
        saveOfConfig(nextCfg);
        saveAndRender();
        if (beforeStart) {
          UI.toast('Lançamento anterior à data de início salvo no histórico (não altera o saldo atual).', 'info');
        } else {
          UI.toast(`Lançamento importado e conciliado via ${currentRecLabel}.`, 'success');
        }
      });
    });

    document.querySelectorAll('.of-act-ignore').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = loadOfConfig();
        const row = (ofSyncResult.transactions || []).find((x) => x.id === btn.dataset.txId);
        if (row) markOfTxIgnored(row, next);
        else {
          next.ignoredIds[btn.dataset.txId] = true;
          delete next.reconciledIds[btn.dataset.txId];
        }
        ofSelectedIds.delete(btn.dataset.txId);
        saveOfConfig(next);
        renderReconciliation();
      });
    });

    document.querySelectorAll('.of-act-undo').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = loadOfConfig();
        const row = (ofSyncResult.transactions || []).find((x) => x.id === btn.dataset.txId);
        delete next.reconciledIds[btn.dataset.txId];
        if (row) unmarkOfTxIgnored(row, next);
        else delete next.ignoredIds[btn.dataset.txId];
        saveOfConfig(next);
        renderReconciliation();
      });
    });
  }

  async function runOpenFinanceSync(from, to, targetItemId = null) {
    const cfg = loadOfConfig();
    const allItemIds = (cfg.items || []).map((i) => String(i.itemId || '').trim()).filter(Boolean);
    const itemIds = targetItemId ? [String(targetItemId).trim()] : allItemIds;
    if (!cfg.clientId || !cfg.clientSecret || itemIds.length === 0) {
      ofDrawerOpen = true;
      ofDrawerTab = 'config';
      renderReconciliation();
      UI.toast('Configure seu Client ID, Client Secret e pelo menos um Item ID primeiro.', 'warning');
      return;
    }

    ofSyncing = true;
    ofSyncingItemId = targetItemId || 'all';
    renderReconciliation();

    try {
      const forceRefresh = localStorage.getItem('finora_of_force_refresh_v1') === 'true';
      const resp = await fetch(getOpenFinanceEndpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: cfg.clientId,
          clientSecret: cfg.clientSecret,
          itemIds,
          from,
          to,
          forceRefresh,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        UI.toast(data.error || 'Erro ao consultar o Open Finance.', 'warning');
      } else {
        const returnedAccs = Array.isArray(data.accounts) ? data.accounts : [];
        const returnedTxs = Array.isArray(data.transactions) ? data.transactions : [];
        const nowIso = data.syncedAt || new Date().toISOString();

        returnedAccs.forEach((acc) => {
          if (!cfg.accountMap[acc.id]) {
            const linkedItem = (cfg.items || []).find(
              (it) => it && it.itemId && String(it.itemId).trim() === String(acc.itemId || '').trim() && it.finoraAccountId
            );
            if (linkedItem) {
              cfg.accountMap[acc.id] = linkedItem.finoraAccountId;
            }
          }
        });

        // Update per-bank lastSyncedAt & latest transaction date
        const accByItem = {};
        returnedAccs.forEach((acc) => {
          const key = String(acc.itemId || '').trim();
          if (!accByItem[key]) accByItem[key] = [];
          accByItem[key].push(acc.id);
        });
        (cfg.items || []).forEach((it) => {
          const iid = String(it.itemId || '').trim();
          if (!iid || !itemIds.includes(iid)) return;
          it.lastSyncedAt = nowIso;
          const accIds = accByItem[iid] || [];
          const itemTxs = returnedTxs.filter((tx) => accIds.includes(tx.accountId) && tx.date);
          if (itemTxs.length > 0) {
            const latest = itemTxs.map((tx) => tx.date).sort().slice(-1)[0];
            it.lastTxDate = latest;
          }
          it.lastTxCount = itemTxs.length;
        });
        saveOfConfig(cfg);

        saveOfDates(from, to);
        saveOfSyncCache({
          accounts: returnedAccs,
          transactions: returnedTxs,
          warnings: Array.isArray(data.warnings) ? data.warnings : [],
          syncedAt: nowIso,
          source: 'pluggy',
        });
        ofSelectedIds.clear();
        ofFilter = 'pending';
        UI.toast(
          `${ofSyncResult.accounts.length} conta(s) e ${ofSyncResult.transactions.length} movimentação(ões) carregadas do Open Finance.`,
          'success'
        );
      }
    } catch (err) {
      console.error(err);
      UI.toast('Não foi possível conectar ao servidor Open Finance. Tente novamente.', 'warning');
    } finally {
      ofSyncing = false;
      ofSyncingItemId = null;
      renderReconciliation();
    }
  }

  // =========================================================================
  // MODALS (Create & Full Edit Flows)
  // =========================================================================
  function openModal(type, targetId = null, extra = null) {
    const mainAccounts = state.accounts.filter((a) => !a.isSubaccount);

    // CREATE OR EDIT TRANSACTION
    if (type === 'tx' || type === 'editTx') {
      const existing = type === 'editTx' ? state.transactions.find((t) => t.id === targetId) : null;
      const subAccounts = state.accounts.filter((a) => a.isSubaccount);
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">${existing ? 'Editar lançamento' : 'Novo lançamento'}</h3>
            <p class="arc-dialog-desc">Informe 2 ou mais parcelas para abrir o detalhamento editável com valor e data de cada parcela.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-tx-form" class="form-grid">
          <div class="arc-field">
            <label class="arc-label">Tipo</label>
            <select class="arc-select" id="m-tx-type" ${existing?.type === 'transfer' ? 'disabled' : ''}>
              ${existing?.type === 'transfer'
                ? '<option value="transfer" selected>Transferência</option>'
                : `
                  <option value="expense" ${existing?.type === 'expense' ? 'selected' : ''}>Saída</option>
                  <option value="income" ${existing?.type === 'income' ? 'selected' : ''}>Entrada</option>
                `}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor ${existing ? '(R$)' : 'da parcela / total (R$)'}</label>
            <input class="arc-input mono arc-money" id="m-tx-amount" type="text" inputmode="numeric" value="${existing ? existing.amount : ''}" required placeholder="R$ 0,00" />
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Descrição</label>
            <div style="display:flex;gap:6px;align-items:center">
              <input class="arc-input" id="m-tx-desc" value="${esc(existing?.description || '')}" placeholder="Ex: Mercado, Aluguel, Curso..." required style="flex:1" />
              <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-tx-desc-suggest" title="Ver modelos de padronização" style="flex-shrink:0;height:36px">Sugestões</button>
            </div>
            <div id="m-tx-desc-suggestions" style="display:none;margin-top:6px;padding:8px;border-radius:10px;border:1px solid var(--border);background:var(--surface-subtle);flex-direction:column;gap:4px"></div>
          </div>
          <div class="arc-field">
            <label class="arc-label">Categoria</label>
            <select class="arc-select" id="m-tx-cat" required>
              ${renderCategoryOptionsHtml(existing?.category || 'A identificar', existing?.type === 'income' ? 'income' : 'expense')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Conta / Caixinha de origem</label>
            <select class="arc-select" id="m-tx-acc">
              <optgroup label="Contas correntes">
                ${mainAccounts.map((a) => `<option value="${a.id}" ${existing?.accountId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('') || '<option value="">Sem conta cadastrada</option>'}
              </optgroup>
              ${subAccounts.length > 0 ? `
                <optgroup label="Subcontas / Caixinhas">
                  ${subAccounts.map((s) => `<option value="${s.id}" ${existing?.accountId === s.id ? 'selected' : ''}>${esc(s.name)} (${esc(s.bank)})</option>`).join('')}
                </optgroup>
              ` : ''}
            </select>
          </div>
          ${existing ? `
            <div class="arc-field form-span-2">
              <label class="arc-label">Data</label>
              <input class="arc-input" id="m-tx-date" type="date" value="${esc(existing.date || todayISO())}" required />
            </div>
          ` : `
            <div class="arc-field">
              <label class="arc-label">É recorrente?</label>
              <div class="finora-glass-switch" id="m-tx-rec-switch" role="switch" aria-checked="false" tabindex="0">
                <span class="finora-glass-thumb"></span>
                <span class="finora-glass-opt" data-side="off">Não</span>
                <span class="finora-glass-opt" data-side="on">Sim</span>
              </div>
            </div>
            <div class="arc-field" id="m-tx-status-wrap">
              <label class="arc-label" id="m-tx-status-label">Situação</label>
              <div class="finora-glass-switch" id="m-tx-sched-switch" role="switch" aria-checked="false" tabindex="0">
                <span class="finora-glass-thumb"></span>
                <span class="finora-glass-opt" data-side="off" id="m-tx-paid-lbl">Já pago</span>
                <span class="finora-glass-opt" data-side="on">Agendado</span>
              </div>
            </div>
            <div class="arc-field form-span-2" id="m-tx-sched-date-wrap" style="display:none">
              <label class="arc-label">Data agendada</label>
              <input class="arc-input" id="m-tx-sched-date" type="date" value="${todayISO()}" />
            </div>
            <div class="arc-field form-span-2" id="m-tx-rec-date-wrap">
              <label class="arc-label" id="m-tx-date-label">Data</label>
              <input class="arc-input" id="m-tx-date" type="date" value="${todayISO()}" required />
            </div>
            <div class="arc-field form-span-2" id="m-tx-rec-mode-wrap" style="display:none">
              <label class="arc-label">Tipo de recorrência</label>
              <div class="arc-tabs" id="m-tx-rec-mode-tabs" style="width:fit-content">
                <button type="button" class="arc-tab is-active" data-rec-mode="endless">Conta fixa (sem fim)</button>
                <button type="button" class="arc-tab" data-rec-mode="installments">Parcelado (com fim)</button>
              </div>
            </div>
            <div class="arc-field" id="m-tx-rec-count-wrap" style="display:none">
              <label class="arc-label">Parcelas / Repetições</label>
              <input class="arc-input tabular" id="m-tx-inst-count" type="number" min="1" max="60" step="1" value="2" />
            </div>
            <div class="arc-field form-span-2" id="m-tx-inst-wrap" style="display:none">
              <div class="inst-breakdown-box">
                <div class="inst-breakdown-head">
                  <span style="font-size:12.5px;font-weight:600;color:var(--foreground)">Detalhamento das parcelas</span>
                  <span style="font-size:11.5px;color:var(--text-muted)">Edite descrição, valor ou data individualmente</span>
                </div>
                <div class="inst-breakdown-list" id="m-tx-inst-list"></div>
              </div>
            </div>
          `}
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">${existing ? 'Salvar alterações' : 'Salvar lançamento'}</button>
          </div>
        </form>
      `, !existing);

      const txInstCountEl = document.getElementById('m-tx-inst-count');
      const txInstWrap = document.getElementById('m-tx-inst-wrap');
      const txInstList = document.getElementById('m-tx-inst-list');
      const txDescEl = document.getElementById('m-tx-desc');
      const txAmountEl = document.getElementById('m-tx-amount');
      const txDateEl = document.getElementById('m-tx-date');

      // Standardized description suggestions popover
      const suggestBtn = document.getElementById('btn-tx-desc-suggest');
      const suggestBox = document.getElementById('m-tx-desc-suggestions');
      if (suggestBtn && suggestBox && txDescEl) {
        const titleCaseName = (raw) => String(raw || '')
          .trim()
          .toLowerCase()
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');

        const buildSuggestions = () => {
          const userFirst = firstNameOf((state.user && state.user.preferredName) || 'Eu');
          const accSelId = document.getElementById('m-tx-acc')?.value || existing?.accountId || '';
          const origAcc = state.accounts.find((a) => a.id === accSelId);
          const origBank = origAcc ? (origAcc.bank || origAcc.name) : 'Conta';
          const destAcc = existing?.toAccountId ? state.accounts.find((a) => a.id === existing.toAccountId) : null;
          const otherBanks = mainAccounts.filter((a) => a.id !== accSelId).map((a) => a.bank || a.name);

          // Try to extract counterparty name from raw Open Finance string (e.g. "...|FULANO DE TAL")
          const rawDesc = String(txDescEl.value || '').trim();
          let extracted = '';
          if (rawDesc.includes('|')) {
            extracted = titleCaseName(rawDesc.split('|').slice(1).join(' '));
          }
          const isSelfName = extracted && extracted.toLowerCase().includes(userFirst.toLowerCase());
          const otherPerson = (!isSelfName && extracted) ? extracted : 'Fulano';

          const list = [];
          if (destAcc) {
            const dbank = destAcc.bank || destAcc.name;
            list.push({
              tag: 'Entre suas contas',
              text: `Transferência (${userFirst} - ${origBank}) > ${userFirst} (${dbank})`,
            });
          } else if (otherBanks.length > 0) {
            otherBanks.slice(0, 3).forEach((ob) => {
              list.push({
                tag: 'Entre suas contas',
                text: `Transferência (${userFirst} - ${origBank}) > ${userFirst} (${ob})`,
              });
            });
          } else {
            list.push({
              tag: 'Entre suas contas',
              text: `Transferência (${userFirst} - ${origBank}) > ${userFirst} (Outro banco)`,
            });
          }

          list.push(
            { tag: 'Outra pessoa', text: `Transferência ${userFirst} : ${otherPerson}` },
            { tag: 'Recebido', text: `Pix recebido : ${otherPerson}` },
            { tag: 'Pagamento', text: `Pagamento · ${otherPerson}` },
            { tag: 'Cartão', text: `Fatura Cartão · ${origBank}` },
            { tag: 'Subconta', text: `Resgate Caixinha · ${origBank}` },
          );
          return list;
        };

        suggestBtn.addEventListener('click', () => {
          const isOpen = suggestBox.style.display === 'flex';
          if (isOpen) {
            suggestBox.style.display = 'none';
            return;
          }
          const items = buildSuggestions();
          suggestBox.innerHTML = `
            <div style="font-size:11px;font-weight:600;color:var(--text-muted);padding:2px 4px">Modelos de padronização (clique para aplicar):</div>
            ${items.map((it, idx) => `
              <button type="button" data-sug-idx="${idx}" style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;text-align:left;padding:6px 8px;border-radius:8px;border:1px solid transparent;background:var(--surface);color:var(--foreground);font-family:inherit;font-size:12px;cursor:pointer">
                <span style="font-weight:500">${esc(it.text)}</span>
                <span class="arc-badge" style="height:18px;font-size:10px;flex-shrink:0">${esc(it.tag)}</span>
              </button>
            `).join('')}
          `;
          suggestBox.style.display = 'flex';
          suggestBox.querySelectorAll('[data-sug-idx]').forEach((b) => {
            b.addEventListener('click', () => {
              const chosen = items[Number(b.dataset.sugIdx)];
              if (chosen) {
                txDescEl.value = chosen.text;
                txDescEl.focus();
                txDescEl.dispatchEvent(new Event('input'));
              }
              suggestBox.style.display = 'none';
            });
          });
        });
      }

      let txIsRecurring = false;
      let txIsScheduled = false;

      const bindGlassSwitch = (el, onChange) => {
        if (!el) return;
        const thumb = el.querySelector('.finora-glass-thumb');
        let isOn = el.classList.contains('is-on');
        let dragging = false;
        let moved = false;
        let startX = 0;
        let trackW = 1;

        const setState = (val) => {
          isOn = Boolean(val);
          el.classList.toggle('is-on', isOn);
          el.setAttribute('aria-checked', String(isOn));
          if (thumb) thumb.style.transform = '';
          onChange(isOn);
        };

        el.addEventListener('pointerdown', (e) => {
          dragging = true;
          moved = false;
          startX = e.clientX;
          trackW = Math.max(1, el.getBoundingClientRect().width / 2);
          el.classList.add('is-dragging');
          el.setPointerCapture(e.pointerId);
        });

        el.addEventListener('pointermove', (e) => {
          if (!dragging || !thumb) return;
          const dx = e.clientX - startX;
          if (Math.abs(dx) > 4) moved = true;
          const base = isOn ? trackW : 0;
          const clamped = Math.max(0, Math.min(trackW, base + dx));
          thumb.style.transform = `translateX(${clamped}px)`;
        });

        el.addEventListener('pointerup', (e) => {
          if (!dragging) return;
          dragging = false;
          el.classList.remove('is-dragging');
          try { el.releasePointerCapture(e.pointerId); } catch (_) {}
          if (moved) {
            const dx = e.clientX - startX;
            const base = isOn ? trackW : 0;
            setState((base + dx) >= trackW / 2);
          } else {
            const rect = el.getBoundingClientRect();
            const clickedRight = (e.clientX - rect.left) >= rect.width / 2;
            setState(clickedRight);
          }
        });

        el.addEventListener('keydown', (e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            setState(!isOn);
          }
        });
      };

      const renderTxInstallments = () => {
        if (!txInstCountEl || !txInstWrap || !txInstList) return;
        if (!txIsRecurring) {
          txInstWrap.style.display = 'none';
          txInstList.innerHTML = '';
          return;
        }
        const count = Math.max(1, Math.min(60, parseInt(txInstCountEl.value, 10) || 1));
        if (count <= 1) {
          txInstWrap.style.display = 'none';
          txInstList.innerHTML = '';
          return;
        }
        txInstWrap.style.display = '';
        const baseDesc = txDescEl.value.trim() || 'Lançamento';
        const baseAmt = UI.parseMoney(txAmountEl.value) || 0;
        const baseDate = txDateEl.value || todayISO();
        const rows = [];
        for (let i = 1; i <= count; i += 1) {
          const info = addMonthsToIsoDate(baseDate, i - 1);
          rows.push(`
            <div class="inst-breakdown-row" data-idx="${i}">
              <input class="arc-input inst-row-desc" type="text" value="${esc(`(${i}/${count}) ${baseDesc}`)}" aria-label="Descrição parcela ${i}" />
              <input class="arc-input mono arc-money inst-row-val" type="text" inputmode="numeric" value="${UI.formatMoneyInput(baseAmt)}" aria-label="Valor parcela ${i}" />
              <input class="arc-input inst-row-date" type="date" value="${esc(info.iso || baseDate)}" aria-label="Data parcela ${i}" />
            </div>
          `);
        }
        txInstList.innerHTML = rows.join('');
      };

      let txRecMode = 'endless';
      const syncTxToggleVisibility = () => {
        const statusWrap = document.getElementById('m-tx-status-wrap');
        const schedDateWrap = document.getElementById('m-tx-sched-date-wrap');
        const recDateWrap = document.getElementById('m-tx-rec-date-wrap');
        const dateLbl = document.getElementById('m-tx-date-label');
        const recModeWrap = document.getElementById('m-tx-rec-mode-wrap');
        const recCountWrap = document.getElementById('m-tx-rec-count-wrap');
        const isInstallments = txIsRecurring && txRecMode === 'installments';
        if (statusWrap) statusWrap.style.display = txIsRecurring ? 'none' : '';
        if (schedDateWrap) schedDateWrap.style.display = (!txIsRecurring && txIsScheduled) ? '' : 'none';
        if (recDateWrap) {
          recDateWrap.style.display = (txIsRecurring || !txIsScheduled) ? '' : 'none';
          recDateWrap.classList.toggle('form-span-2', !isInstallments);
        }
        if (dateLbl) dateLbl.textContent = txIsRecurring ? (isInstallments ? 'Data da 1ª parcela' : 'Data de vencimento (dia todo mês)') : 'Data';
        if (recModeWrap) recModeWrap.style.display = txIsRecurring ? '' : 'none';
        if (recCountWrap) recCountWrap.style.display = isInstallments ? '' : 'none';
        if (isInstallments) {
          renderTxInstallments();
        } else if (txInstWrap) {
          txInstWrap.style.display = 'none';
        }
      };

      document.querySelectorAll('#m-tx-rec-mode-tabs [data-rec-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          txRecMode = btn.dataset.recMode || 'endless';
          document.querySelectorAll('#m-tx-rec-mode-tabs [data-rec-mode]').forEach((b) => {
            b.classList.toggle('is-active', b === btn);
          });
          syncTxToggleVisibility();
        });
      });

      const txTypeSel = document.getElementById('m-tx-type');
      const paidLblEl = document.getElementById('m-tx-paid-lbl');
      if (txTypeSel && paidLblEl) {
        const syncPaidLbl = () => {
          paidLblEl.textContent = txTypeSel.value === 'income' ? 'Já recebido' : 'Já pago';
        };
        txTypeSel.addEventListener('change', syncPaidLbl);
        syncPaidLbl();
      }

      bindGlassSwitch(document.getElementById('m-tx-rec-switch'), (on) => {
        txIsRecurring = on;
        syncTxToggleVisibility();
      });
      bindGlassSwitch(document.getElementById('m-tx-sched-switch'), (on) => {
        txIsScheduled = on;
        syncTxToggleVisibility();
      });

      if (txInstCountEl) {
        txInstCountEl.addEventListener('input', renderTxInstallments);
        txDescEl.addEventListener('input', renderTxInstallments);
        txAmountEl.addEventListener('input', renderTxInstallments);
        if (txDateEl) txDateEl.addEventListener('change', renderTxInstallments);
      }

      const txCatEl = document.getElementById('m-tx-cat');
      const txCatMenu = document.getElementById('m-tx-cat-menu');
      if (txCatEl && txCatMenu) {
        const renderCatMenu = () => {
          const curType = document.getElementById('m-tx-type')?.value === 'income' ? 'income' : 'expense';
          const allCats = getCategoriesForType(curType);
          const q = txCatEl.value.trim();
          const ql = q.toLowerCase();
          const matches = q ? allCats.filter((c) => c.toLowerCase().includes(ql)) : allCats;
          const exactMatch = allCats.some((c) => c.toLowerCase() === ql);

          txCatMenu.innerHTML = `
            ${matches.map((c) => `
              <button type="button" data-pick-cat="${esc(c)}" style="width:100%;text-align:left;padding:6px 8px;border-radius:7px;border:none;background:transparent;color:var(--foreground);font-family:inherit;font-size:12.5px;cursor:pointer">${esc(c)}</button>
            `).join('')}
            ${q && !exactMatch ? `
              <button type="button" data-create-cat="${esc(q)}" style="width:100%;text-align:left;padding:6px 8px;border-radius:7px;border:none;background:var(--surface-subtle);color:var(--foreground);font-family:inherit;font-size:12.5px;font-weight:600;cursor:pointer;margin-top:2px">+ Criar categoria "${esc(q)}"</button>
            ` : ''}
          `;
          txCatMenu.style.display = (matches.length > 0 || (q && !exactMatch)) ? 'flex' : 'none';

          txCatMenu.querySelectorAll('[data-pick-cat]').forEach((b) => {
            b.addEventListener('mousedown', (ev) => {
              ev.preventDefault();
              txCatEl.value = b.dataset.pickCat;
              txCatMenu.style.display = 'none';
            });
          });
          txCatMenu.querySelectorAll('[data-create-cat]').forEach((b) => {
            b.addEventListener('mousedown', (ev) => {
              ev.preventDefault();
              const newName = b.dataset.createCat;
              ensureCategoryExists(curType, newName);
              txCatEl.value = newName;
              txCatMenu.style.display = 'none';
              UI.toast(`Categoria "${newName}" criada!`, 'success');
            });
          });
        };

        txCatEl.addEventListener('focus', renderCatMenu);
        txCatEl.addEventListener('input', renderCatMenu);
        txCatEl.addEventListener('blur', () => {
          setTimeout(() => { txCatMenu.style.display = 'none'; }, 140);
        });
      }

      document.getElementById('m-tx-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const txType = document.getElementById('m-tx-type').value;
        const amount = UI.parseMoney(txAmountEl.value);
        const accId = document.getElementById('m-tx-acc').value || null;
        const cat = document.getElementById('m-tx-cat').value.trim() || 'Geral';
        ensureCategoryExists(txType === 'income' ? 'income' : 'expense', cat);
        const count = !existing && txIsRecurring && txInstCountEl
          ? Math.max(1, Math.min(60, parseInt(txInstCountEl.value, 10) || 1))
          : 1;

        if (existing) {
          if (existing.type === 'transfer') {
            const oldFrom = state.accounts.find((a) => a.id === existing.accountId);
            const oldTo = state.accounts.find((a) => a.id === existing.toAccountId);
            if (oldFrom) oldFrom.balance = Store.round2(oldFrom.balance + existing.amount);
            if (oldTo) oldTo.balance = Store.round2(oldTo.balance - existing.amount);
            existing.amount = amount;
            existing.description = txDescEl.value.trim();
            existing.category = cat;
            existing.accountId = accId;
            existing.date = txDateEl.value;
            const newFrom = state.accounts.find((a) => a.id === accId);
            if (newFrom) newFrom.balance = Store.round2(newFrom.balance - amount);
            if (oldTo) oldTo.balance = Store.round2(oldTo.balance + amount);
          } else {
            const oldAcc = state.accounts.find((a) => a.id === existing.accountId);
            if (oldAcc) oldAcc.balance = Store.round2(oldAcc.balance - (existing.type === 'income' ? existing.amount : -existing.amount));
            existing.type = txType;
            existing.amount = amount;
            existing.description = txDescEl.value.trim();
            existing.category = cat;
            existing.accountId = accId;
            existing.date = txDateEl.value;
            const newAcc = state.accounts.find((a) => a.id === accId);
            if (newAcc) newAcc.balance = Store.round2(newAcc.balance + (txType === 'income' ? amount : -amount));
          }
        } else if (!txIsRecurring && txIsScheduled) {
          const schedDate = document.getElementById('m-tx-sched-date')?.value || todayISO();
          const dayNum = Number(schedDate.slice(8, 10)) || 1;
          state.recurringBills.push({
            id: Store.uid('bill'),
            name: txDescEl.value.trim(),
            amount,
            dueDay: dayNum,
            category: cat,
            accountId: accId,
            type: txType,
            oneTime: true,
            targetDate: schedDate,
          });
        } else if (txIsRecurring && txRecMode === 'endless') {
          const baseDate = txDateEl.value || todayISO();
          const dayNum = Number(baseDate.slice(8, 10)) || 10;
          state.recurringBills.push({
            id: Store.uid('bill'),
            name: txDescEl.value.trim(),
            amount,
            dueDay: dayNum,
            category: cat,
            accountId: accId,
            type: txType,
            businessDaysOnly: false,
            paid: false,
          });
          UI.toast('Conta fixa recorrente (sem fim) salva!', 'success');
        } else if (txIsRecurring && count > 1 && txInstList) {
          const today = todayISO();
          let realizedCount = 0;
          let predictedCount = 0;
          const acc = state.accounts.find((a) => a.id === accId);
          txInstList.querySelectorAll('.inst-breakdown-row').forEach((row) => {
            const rowDesc = row.querySelector('.inst-row-desc')?.value.trim() || txDescEl.value.trim();
            const rowAmt = UI.parseMoney(row.querySelector('.inst-row-val')?.value) || 0;
            const rowDate = row.querySelector('.inst-row-date')?.value || today;
            if (rowAmt <= 0) return;
            if (rowDate <= today) {
              if (acc) acc.balance = Store.round2(acc.balance + (txType === 'income' ? rowAmt : -rowAmt));
              state.transactions.unshift({
                id: Store.uid('tx'),
                type: txType,
                description: rowDesc,
                category: cat,
                amount: rowAmt,
                date: rowDate,
                accountId: accId,
              });
              realizedCount += 1;
            } else {
              state.recurringBills = state.recurringBills || [];
              state.recurringBills.push({
                id: Store.uid('bill'),
                name: rowDesc,
                category: cat,
                amount: rowAmt,
                dueDay: parseInt(rowDate.slice(8, 10), 10) || 10,
                businessDaysOnly: false,
                accountId: accId,
                paymentMethod: acc && acc.isSubaccount ? 'redeem_direct' : 'direct',
                subAccountId: acc && acc.isSubaccount ? acc.id : null,
                oneOffDate: rowDate,
                txType,
                paid: false,
              });
              predictedCount += 1;
            }
          });
          closeModal();
          saveAndRender();
          UI.toast(
            `${realizedCount + predictedCount} parcelas criadas (${realizedCount} lançada(s), ${predictedCount} prevista(s) nos próximos meses).`,
            'success'
          );
          return;
        } else {
          const acc = state.accounts.find((a) => a.id === accId);
          if (acc) acc.balance = Store.round2(acc.balance + (txType === 'income' ? amount : -amount));
          state.transactions.unshift({
            id: Store.uid('tx'),
            type: txType,
            description: txDescEl.value.trim(),
            category: cat,
            amount,
            date: txDateEl.value,
            accountId: accId,
          });
        }
        closeModal();
        saveAndRender();
        UI.toast(existing ? 'Lançamento atualizado.' : 'Lançamento registrado.', 'success');
      });
    }

    // TRANSFER
    else if (type === 'transfer') {
      if (state.accounts.length < 2) {
        UI.toast('Cadastre pelo menos 2 contas/subcontas para transferir.', 'warning');
        return;
      }
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Transferência entre contas</h3>
            <p class="arc-dialog-desc">Transfira entre contas principais ou para suas caixinhas e subcontas.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-tr-form" class="form-grid">
          <div class="arc-field">
            <label class="arc-label">De</label>
            <select class="arc-select" id="m-tr-from">
              ${state.accounts.map((a) => `<option value="${a.id}">${esc(a.name)} ${a.isSubaccount ? '(Subconta)' : ''}</option>`).join('')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Para</label>
            <select class="arc-select" id="m-tr-to">
              ${state.accounts.map((a, idx) => `<option value="${a.id}" ${idx === 1 ? 'selected' : ''}>${esc(a.name)} ${a.isSubaccount ? '(Subconta)' : ''}</option>`).join('')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor (R$)</label>
            <input class="arc-input mono arc-money" id="m-tr-amount" type="text" inputmode="numeric" required placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Data</label>
            <input class="arc-input" id="m-tr-date" type="date" value="${todayISO()}" required />
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Descrição (automática)</label>
            <input class="arc-input" id="m-tr-desc" readonly style="background:var(--surface-subtle);color:var(--text-secondary)" />
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Transferir</button>
          </div>
        </form>
      `);
      const buildAutoTransferDesc = (fromId, toId) => {
        const fAcc = state.accounts.find((a) => a.id === fromId);
        const tAcc = state.accounts.find((a) => a.id === toId);
        const accLbl = (a) => {
          if (!a) return 'Conta';
          if (a.isSubaccount) {
            const p = state.accounts.find((x) => !x.isSubaccount && (x.id === a.parentId || x.bank === a.bank));
            return p ? `${p.name} (${a.name})` : a.name;
          }
          return a.name;
        };
        const prefix = fAcc && tAcc && !fAcc.isSubaccount && tAcc.isSubaccount
          ? 'Guardar'
          : fAcc && tAcc && fAcc.isSubaccount && !tAcc.isSubaccount
            ? 'Resgate'
            : 'Transferência';
        return `${prefix}: ${accLbl(fAcc)} → ${accLbl(tAcc)}`;
      };
      const syncTransferDesc = () => {
        const descEl = document.getElementById('m-tr-desc');
        const fId = document.getElementById('m-tr-from')?.value;
        const tId = document.getElementById('m-tr-to')?.value;
        if (descEl) descEl.value = buildAutoTransferDesc(fId, tId);
      };
      document.getElementById('m-tr-from')?.addEventListener('change', syncTransferDesc);
      document.getElementById('m-tr-to')?.addEventListener('change', syncTransferDesc);
      syncTransferDesc();

      document.getElementById('m-tr-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const fromId = document.getElementById('m-tr-from').value;
        const toId = document.getElementById('m-tr-to').value;
        if (fromId === toId) {
          UI.toast('Escolha contas diferentes.', 'warning');
          return;
        }
        syncTransferDesc();
        const amount = UI.parseMoney(document.getElementById('m-tr-amount').value);
        const fromAcc = state.accounts.find((a) => a.id === fromId);
        const toAcc = state.accounts.find((a) => a.id === toId);
        if (fromAcc) {
          const oldBal = Number(fromAcc.balance) || 0;
          fromAcc.balance = Store.round2(oldBal - amount);
          if (fromAcc.isSubaccount) {
            const oldInv = fromAcc.investedAmount !== undefined && fromAcc.investedAmount !== null ? Number(fromAcc.investedAmount) : oldBal;
            fromAcc.investedAmount = fromAcc.balance <= 0 ? 0 : Store.round2(Math.max(0, oldInv * (fromAcc.balance / (oldBal || 1))));
          }
        }
        if (toAcc) {
          const oldBal = Number(toAcc.balance) || 0;
          toAcc.balance = Store.round2(oldBal + amount);
          if (toAcc.isSubaccount) {
            const oldInv = toAcc.investedAmount !== undefined && toAcc.investedAmount !== null ? Number(toAcc.investedAmount) : oldBal;
            toAcc.investedAmount = Store.round2(oldInv + amount);
          }
        }
        state.transactions.unshift({
          id: Store.uid('tx'),
          type: 'transfer',
          description: document.getElementById('m-tr-desc').value.trim(),
          category: 'Transferência',
          amount,
          date: document.getElementById('m-tr-date').value,
          accountId: fromId,
          toAccountId: toId,
        });
        closeModal();
        saveAndRender();
        UI.toast('Transferência concluída.', 'success');
      });
    }

    // CREATE OR EDIT FIXED BILL
    else if (type === 'bill' || type === 'editBill') {
      const existing = type === 'editBill' ? state.recurringBills.find((b) => b.id === targetId) : null;
      const initialTxType = existing?.txType === 'income' ? 'income' : 'expense';
      showModal(`
        <div class="arc-dialog-head">
          <div><h3 class="arc-dialog-title">${existing ? 'Editar conta fixa' : 'Nova conta fixa / recorrente'}</h3></div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-bill-form" class="form-grid">
          <div class="arc-field form-span-2">
            <label class="arc-label">Tipo</label>
            <input type="hidden" id="m-bill-type" value="${initialTxType}" />
            <div class="arc-tabs" id="m-bill-type-toggle" style="width:100%">
              <button type="button" class="arc-tab ${initialTxType === 'expense' ? 'is-active' : ''}" data-val="expense" style="flex:1">Saída (Despesa)</button>
              <button type="button" class="arc-tab ${initialTxType === 'income' ? 'is-active' : ''}" data-val="income" style="flex:1">Entrada (Receita)</button>
            </div>
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Nome da conta</label>
            <input class="arc-input" id="m-bill-name" value="${esc(existing?.name || '')}" placeholder="Ex: Aluguel, Internet..." required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor (R$)</label>
            <input class="arc-input mono arc-money" id="m-bill-val" type="text" inputmode="numeric" value="${existing ? existing.amount : ''}" required placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Dia de vencimento</label>
            <input class="arc-input" id="m-bill-day" type="number" min="1" max="31" value="${existing ? existing.dueDay : 10}" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Categoria</label>
            <select class="arc-select" id="m-bill-cat" required>
              ${renderCategoryOptionsHtml(existing?.category || 'A identificar', existing?.txType === 'income' ? 'income' : 'expense')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Conta de origem (Conta X)</label>
            <select class="arc-select" id="m-bill-acc">
              ${mainAccounts.map((a) => `<option value="${a.id}" ${existing?.accountId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('') || '<option value="">Definir ao pagar</option>'}
            </select>
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Forma de pagamento</label>
            <select class="arc-select" id="m-bill-method">
              <option value="direct" ${!existing || !existing.paymentMethod || existing.paymentMethod === 'direct' ? 'selected' : ''}>Débito direto da conta</option>
              <option value="redeem_direct" ${existing?.paymentMethod === 'redeem_direct' ? 'selected' : ''}>Resgatar subconta → Pagar pela conta original</option>
              <option value="transfer_cash" ${existing?.paymentMethod === 'transfer_cash' ? 'selected' : ''}>Transferir (Conta X → Conta Y) + Saque em espécie</option>
              <option value="redeem_transfer_cash" ${existing?.paymentMethod === 'redeem_transfer_cash' ? 'selected' : ''}>Resgatar subconta → Conta X → Transferir p/ Conta Y → Saque em espécie</option>
            </select>
          </div>
          <div class="arc-field form-span-2" id="m-bill-sub-wrap" style="${existing?.paymentMethod === 'redeem_direct' || existing?.paymentMethod === 'redeem_transfer_cash' ? '' : 'display:none'}">
            <label class="arc-label">Subconta de origem do resgate (Porquinho / Caixinha)</label>
            <select class="arc-select" id="m-bill-sub-acc">
              ${state.accounts.filter((a) => a.isSubaccount).map((s) => `<option value="${s.id}" ${existing?.subAccountId === s.id ? 'selected' : ''}>${esc(s.name)} (${esc(s.bank)} · ${fmt(s.balance)})</option>`).join('') || '<option value="">Nenhuma subconta cadastrada</option>'}
            </select>
          </div>
          <div class="arc-field form-span-2" id="m-bill-cash-wrap" style="${existing?.paymentMethod === 'transfer_cash' || existing?.paymentMethod === 'redeem_transfer_cash' ? '' : 'display:none'}">
            <label class="arc-label">Conta intermediária do saque em espécie (Conta Y)</label>
            <select class="arc-select" id="m-bill-cash-acc">
              ${mainAccounts.map((a) => `<option value="${a.id}" ${existing?.cashAccountId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('') || '<option value="">Definir ao pagar</option>'}
            </select>
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Considerar apenas dias úteis? (antecipa para o dia útil anterior se cair no fim de semana)</label>
            <input type="hidden" id="m-bill-bdays" value="${existing && existing.businessDaysOnly === true ? 'yes' : 'no'}" />
            <div class="arc-tabs" id="m-bill-bdays-toggle" style="width:fit-content">
              <button type="button" class="arc-tab ${existing && existing.businessDaysOnly === true ? 'is-active' : ''}" data-val="yes">Sim</button>
              <button type="button" class="arc-tab ${!existing || existing.businessDaysOnly !== true ? 'is-active' : ''}" data-val="no">Não</button>
            </div>
          </div>
          <div class="arc-dialog-foot form-span-2">
            ${existing ? `<button type="button" class="arc-btn arc-btn-danger arc-btn-sm" id="m-bill-del" style="margin-right:auto">Excluir</button>` : ''}
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar</button>
          </div>
        </form>
      `);
      document.querySelectorAll('#m-bill-type-toggle .arc-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.getElementById('m-bill-type').value = btn.dataset.val;
          document.querySelectorAll('#m-bill-type-toggle .arc-tab').forEach((b) => b.classList.toggle('is-active', b === btn));
        });
      });
      const billMethodEl = document.getElementById('m-bill-method');
      const billSubEl = document.getElementById('m-bill-sub-acc');
      const billAccEl = document.getElementById('m-bill-acc');
      const syncBillMethodUI = () => {
        const m = billMethodEl.value;
        const needsSub = m === 'redeem_direct' || m === 'redeem_transfer_cash';
        const needsCash = m === 'transfer_cash' || m === 'redeem_transfer_cash';
        document.getElementById('m-bill-sub-wrap').style.display = needsSub ? '' : 'none';
        document.getElementById('m-bill-cash-wrap').style.display = needsCash ? '' : 'none';
        if (needsSub && billSubEl && billSubEl.value) {
          const sub = state.accounts.find((a) => a.id === billSubEl.value);
          if (sub && sub.parentId && billAccEl) billAccEl.value = sub.parentId;
        }
      };
      billMethodEl.addEventListener('change', syncBillMethodUI);
      if (billSubEl) {
        billSubEl.addEventListener('change', () => {
          const sub = state.accounts.find((a) => a.id === billSubEl.value);
          if (sub && sub.parentId && billAccEl) billAccEl.value = sub.parentId;
        });
      }
      document.querySelectorAll('#m-bill-bdays-toggle .arc-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.getElementById('m-bill-bdays').value = btn.dataset.val;
          document.querySelectorAll('#m-bill-bdays-toggle .arc-tab').forEach((b) => b.classList.toggle('is-active', b === btn));
        });
      });
      if (existing) {
        document.getElementById('m-bill-del').addEventListener('click', () => {
          state.recurringBills = state.recurringBills.filter((b) => b.id !== existing.id);
          closeModal();
          saveAndRender();
          UI.toast('Conta fixa excluída.');
        });
      }
      document.getElementById('m-bill-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const paymentMethod = billMethodEl.value;
        const needsSub = paymentMethod === 'redeem_direct' || paymentMethod === 'redeem_transfer_cash';
        const needsCash = paymentMethod === 'transfer_cash' || paymentMethod === 'redeem_transfer_cash';
        const data = {
          txType: document.getElementById('m-bill-type').value === 'income' ? 'income' : 'expense',
          name: document.getElementById('m-bill-name').value.trim(),
          category: document.getElementById('m-bill-cat').value.trim(),
          amount: UI.parseMoney(document.getElementById('m-bill-val').value),
          dueDay: Number(document.getElementById('m-bill-day').value),
          accountId: billAccEl.value || null,
          paymentMethod,
          subAccountId: needsSub && billSubEl ? billSubEl.value || null : null,
          cashAccountId: needsCash ? document.getElementById('m-bill-cash-acc').value || null : null,
          businessDaysOnly: document.getElementById('m-bill-bdays').value !== 'no',
        };
        if (existing) {
          Object.assign(existing, data);
        } else {
          state.recurringBills.push({ id: Store.uid('bill'), ...data, paid: false });
        }
        closeModal();
        saveAndRender();
        UI.toast(existing ? 'Conta fixa atualizada.' : 'Conta fixa cadastrada.', 'success');
      });
    }

    // CREATE OR EDIT INCOME SOURCE
    else if (type === 'income' || type === 'editIncome') {
      const existing = type === 'editIncome' ? state.incomes.find((i) => i.id === targetId) : null;
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">${existing ? 'Editar fonte de renda' : 'Nova fonte de renda'}</h3>
            <p class="arc-dialog-desc">Ao salvar, o adiantamento e o salário líquido aparecem automaticamente como previstos em Lançamentos.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-inc-form" class="form-grid">
          <div class="arc-field">
            <label class="arc-label">Tipo</label>
            <select class="arc-select" id="m-inc-type">
              ${['CLT', 'Estágio', 'Freelancer', 'PJ'].map((t) => `<option value="${t}" ${existing?.type === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor Bruto Mensal (R$)</label>
            <input class="arc-input mono arc-money" id="m-inc-gross" type="text" inputmode="numeric" value="${existing ? existing.grossAmount : ''}" required placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Cargo / Título</label>
            <input class="arc-input" id="m-inc-name" value="${esc(existing?.name || '')}" placeholder="Ex: Analista, Dev..." required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Empresa</label>
            <input class="arc-input" id="m-inc-comp" value="${esc(existing?.company || '')}" placeholder="Ex: Empresa Ltda" required />
          </div>
          <div class="arc-field m-clt-only" id="m-inc-adv-wrap" style="${existing && existing.type !== 'CLT' ? 'display:none' : ''}">
            <label class="arc-label">Recebe adiantamento?</label>
            <input type="hidden" id="m-inc-adv" value="${!existing || existing.hasAdvance ? 'yes' : 'no'}" />
            <div class="arc-tabs" id="m-inc-adv-toggle" style="width:100%;display:grid;grid-template-columns:1fr 1fr">
              <button type="button" class="arc-tab ${!existing || existing.hasAdvance ? 'is-active' : ''}" data-val="yes">Sim</button>
              <button type="button" class="arc-tab ${existing && !existing.hasAdvance ? 'is-active' : ''}" data-val="no">Não</button>
            </div>
          </div>
          <div class="arc-field m-clt-only" id="m-inc-adv-details" style="${(existing && existing.type !== 'CLT') || (existing && !existing.hasAdvance) ? 'display:none' : ''}">
            <label class="arc-label">% Adiantamento / Dia</label>
            <div style="display:flex;gap:8px">
              <input class="arc-input" id="m-inc-adv-pct" type="number" value="${existing ? existing.advancePercent : 40}" placeholder="%" />
              <input class="arc-input" id="m-inc-adv-day" type="number" value="${existing ? existing.advanceDay : 15}" placeholder="Dia" />
            </div>
          </div>
          <div class="arc-field">
            <label class="arc-label">Dia do pagamento final</label>
            <input class="arc-input" id="m-inc-payday" type="number" value="${existing ? existing.payDay : 30}" min="1" max="31" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Conta onde cai o pagamento</label>
            <select class="arc-select" id="m-inc-acc">
              <option value="">Escolher ao marcar recebido</option>
              ${mainAccounts.map((a) => `<option value="${a.id}" ${existing?.accountId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
            </select>
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Antecipar recebimento para dia útil anterior se cair no fim de semana?</label>
            <input type="hidden" id="m-inc-bdays" value="${existing && existing.businessDaysOnly === true ? 'yes' : 'no'}" />
            <div class="arc-tabs" id="m-inc-bdays-toggle" style="width:fit-content">
              <button type="button" class="arc-tab ${existing && existing.businessDaysOnly === true ? 'is-active' : ''}" data-val="yes">Sim</button>
              <button type="button" class="arc-tab ${!existing || existing.businessDaysOnly !== true ? 'is-active' : ''}" data-val="no">Não</button>
            </div>
          </div>
          <div class="arc-field m-clt-only" id="m-inc-vt-wrap" style="${existing && existing.type !== 'CLT' ? 'display:none' : ''}">
            <label class="arc-label">Desconta Vale Transporte?</label>
            <input type="hidden" id="m-inc-vt" value="${existing?.hasVT ? 'yes' : 'no'}" />
            <div class="arc-tabs" id="m-inc-vt-toggle" style="width:100%;display:grid;grid-template-columns:1fr 1fr">
              <button type="button" class="arc-tab ${existing?.hasVT ? 'is-active' : ''}" data-val="yes">Sim</button>
              <button type="button" class="arc-tab ${!existing?.hasVT ? 'is-active' : ''}" data-val="no">Não</button>
            </div>
          </div>
          <div class="arc-field m-clt-only" id="m-inc-vt-details" style="${(existing && existing.type !== 'CLT') || !existing?.hasVT ? 'display:none' : ''}">
            <label class="arc-label">Teto VT (R$)</label>
            <input class="arc-input mono arc-money" id="m-inc-vtcap" type="text" inputmode="numeric" value="${existing ? existing.vtCap || 220 : 220}" placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Escala de trabalho</label>
            <select class="arc-select" id="m-inc-sched">
              ${['5x2', '6x1', '12x36', 'Flexível'].map((s) => `<option value="${s}" ${existing?.scheduleType === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Horário (Início e Fim)</label>
            <div style="display:flex;gap:8px">
              <input class="arc-input" id="m-inc-start" type="time" value="${esc(existing?.shiftStart || '09:00')}" />
              <input class="arc-input" id="m-inc-end" type="time" value="${esc(existing?.shiftEnd || '18:00')}" />
            </div>
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Regime de folgas</label>
            <select class="arc-select" id="m-inc-dayoff">
              <option value="fixa" ${!existing || existing.dayOffMode === 'fixa' ? 'selected' : ''}>Folgas fixas (preenche automático no calendário)</option>
              <option value="aleatoria" ${existing?.dayOffMode === 'aleatoria' ? 'selected' : ''}>Folgas alternadas (você clica nas folgas no calendário do mês)</option>
            </select>
          </div>
          <div class="arc-field form-span-2" id="m-inc-fixed-wrap" style="${existing?.dayOffMode === 'aleatoria' ? 'display:none' : ''}">
            <label class="arc-label">Dias da semana de folga fixa</label>
            <div class="weekday-chips">
              ${WEEKDAY_SHORT.map((lbl, idx) => {
                const defaultFixed = existing?.fixedWeekdays
                  ? existing.fixedWeekdays.includes(idx)
                  : existing?.daysOff?.length
                  ? existing.daysOff.some((d) => d.toLowerCase().startsWith(lbl.toLowerCase().slice(0, 3)))
                  : idx === 0 || idx === 6;
                return `<label class="weekday-chip"><input type="checkbox" class="m-inc-wd" value="${idx}" ${defaultFixed ? 'checked' : ''} />${lbl}</label>`;
              }).join('')}
            </div>
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">${existing ? 'Salvar alterações' : 'Adicionar renda'}</button>
          </div>
        </form>
      `, true);

      function syncCltFields() {
        const isClt = document.getElementById('m-inc-type').value === 'CLT';
        const advYes = document.getElementById('m-inc-adv').value === 'yes';
        const vtYes = document.getElementById('m-inc-vt').value === 'yes';
        document.getElementById('m-inc-adv-wrap').style.display = isClt ? '' : 'none';
        document.getElementById('m-inc-adv-details').style.display = isClt && advYes ? '' : 'none';
        document.getElementById('m-inc-vt-wrap').style.display = isClt ? '' : 'none';
        document.getElementById('m-inc-vt-details').style.display = isClt && vtYes ? '' : 'none';
      }

      function bindYesNoToggle(toggleId, inputId) {
        const wrap = document.getElementById(toggleId);
        const hidden = document.getElementById(inputId);
        wrap.querySelectorAll('.arc-tab').forEach((btn) => {
          btn.addEventListener('click', () => {
            hidden.value = btn.dataset.val;
            wrap.querySelectorAll('.arc-tab').forEach((b) => b.classList.toggle('is-active', b === btn));
            syncCltFields();
          });
        });
      }
      bindYesNoToggle('m-inc-adv-toggle', 'm-inc-adv');
      bindYesNoToggle('m-inc-vt-toggle', 'm-inc-vt');
      bindYesNoToggle('m-inc-bdays-toggle', 'm-inc-bdays');
      document.getElementById('m-inc-type').addEventListener('change', syncCltFields);
      syncCltFields();

      document.getElementById('m-inc-dayoff').addEventListener('change', (e) => {
        document.getElementById('m-inc-fixed-wrap').style.display = e.target.value === 'fixa' ? '' : 'none';
      });
      document.getElementById('m-inc-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const dayOffMode = document.getElementById('m-inc-dayoff').value;
        const checkedWds = Array.from(document.querySelectorAll('.m-inc-wd:checked')).map((el) => Number(el.value));
        const hasAdv = document.getElementById('m-inc-adv').value === 'yes';
        const hasVT = document.getElementById('m-inc-vt').value === 'yes';
        const payload = {
          type: document.getElementById('m-inc-type').value,
          name: document.getElementById('m-inc-name').value.trim(),
          company: document.getElementById('m-inc-comp').value.trim(),
          grossAmount: UI.parseMoney(document.getElementById('m-inc-gross').value),
          hasAdvance: hasAdv,
          advancePercent: hasAdv ? Number(document.getElementById('m-inc-adv-pct').value) || 40 : 0,
          advanceDay: hasAdv ? Number(document.getElementById('m-inc-adv-day').value) || 15 : 15,
          payDay: Number(document.getElementById('m-inc-payday').value) || 30,
          accountId: document.getElementById('m-inc-acc').value || null,
          businessDaysOnly: document.getElementById('m-inc-bdays').value !== 'no',
          hasVT,
          vtCap: hasVT ? UI.parseMoney(document.getElementById('m-inc-vtcap').value) || 0 : 0,
          scheduleType: document.getElementById('m-inc-sched').value,
          dayOffMode,
          fixedWeekdays: dayOffMode === 'fixa' ? checkedWds : [],
          daysOff: dayOffMode === 'fixa' ? checkedWds.map((i) => WEEKDAY_NAMES[i]) : [],
          shiftStart: document.getElementById('m-inc-start').value,
          shiftEnd: document.getElementById('m-inc-end').value,
        };
        if (existing) {
          Object.assign(existing, payload);
        } else {
          state.incomes.push({ id: Store.uid('inc'), ...payload, customDaysOffByMonth: {}, fixedOverridesByMonth: {} });
        }
        closeModal();
        saveAndRender();
        UI.toast(existing ? 'Fonte de renda atualizada e previsões recalculadas.' : 'Fonte de renda adicionada e previsões criadas em Lançamentos.', 'success');
      });
    }

    // EDIT SCHEDULE
    else if (type === 'schedule') {
      const inc = state.incomes.find((i) => i.id === targetId) || state.incomes[0];
      if (!inc) return;
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Escala de trabalho: ${esc(inc.company || inc.name)}</h3>
            <p class="arc-dialog-desc">Configure escala, horário e se as folgas são fixas ou alternadas.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-sched-form" class="form-grid">
          <div class="arc-field">
            <label class="arc-label">Modelo de escala</label>
            <select class="arc-select" id="m-sc-type">
              ${['5x2', '6x1', '12x36', 'Flexível'].map((x) => `<option ${inc.scheduleType === x ? 'selected' : ''}>${x}</option>`).join('')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Regime de folgas</label>
            <select class="arc-select" id="m-sc-mode">
              <option value="fixa" ${inc.dayOffMode === 'fixa' ? 'selected' : ''}>Folgas fixas</option>
              <option value="aleatoria" ${inc.dayOffMode === 'aleatoria' ? 'selected' : ''}>Folgas alternadas (marcar no calendário)</option>
            </select>
          </div>
          <div class="arc-field form-span-2" id="m-sc-fixed-wrap" style="${inc.dayOffMode === 'aleatoria' ? 'display:none' : ''}">
            <label class="arc-label">Dias da semana de folga fixa</label>
            <div class="weekday-chips">
              ${WEEKDAY_SHORT.map((lbl, idx) => {
                const isChecked = Array.isArray(inc.fixedWeekdays) && inc.fixedWeekdays.length
                  ? inc.fixedWeekdays.includes(idx)
                  : (inc.daysOff || []).some((d) => d.toLowerCase().startsWith(lbl.toLowerCase().slice(0, 3)));
                return `<label class="weekday-chip"><input type="checkbox" class="m-sc-wd" value="${idx}" ${isChecked ? 'checked' : ''} />${lbl}</label>`;
              }).join('')}
            </div>
          </div>
          <div class="arc-field">
            <label class="arc-label">Início</label>
            <input class="arc-input" id="m-sc-start" type="time" value="${esc(inc.shiftStart || '09:00')}" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Fim</label>
            <input class="arc-input" id="m-sc-end" type="time" value="${esc(inc.shiftEnd || '18:00')}" />
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar escala</button>
          </div>
        </form>
      `);
      document.getElementById('m-sc-mode').addEventListener('change', (e) => {
        document.getElementById('m-sc-fixed-wrap').style.display = e.target.value === 'fixa' ? '' : 'none';
      });
      document.getElementById('m-sched-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const mode = document.getElementById('m-sc-mode').value;
        const checkedWds = Array.from(document.querySelectorAll('.m-sc-wd:checked')).map((el) => Number(el.value));
        inc.scheduleType = document.getElementById('m-sc-type').value;
        inc.dayOffMode = mode;
        inc.fixedWeekdays = mode === 'fixa' ? checkedWds : [];
        inc.daysOff = mode === 'fixa' ? checkedWds.map((i) => WEEKDAY_NAMES[i]) : [];
        inc.shiftStart = document.getElementById('m-sc-start').value;
        inc.shiftEnd = document.getElementById('m-sc-end').value;
        closeModal();
        saveAndRender();
        UI.toast('Escala atualizada.', 'success');
      });
    }

    // REGISTER VACATION & COMPANY ADMISSION SETTINGS (Full modal opened from 🌴 Férias button)
    else if (type === 'vacation') {
      const firstInc = state.incomes[0] || {};
      const cnxIncModal = (state.incomes || []).find((i) => /concentrix/i.test(String(i.company || i.name || '')));
      const targetInc = (state.incomes || []).find((i) => i.admissionDate) || cnxIncModal || firstInc;
      let nextVac = null;
      if (targetInc && targetInc.admissionDate) {
        const adm = new Date(`${targetInc.admissionDate}T12:00:00`);
        if (!Number.isNaN(adm.getTime())) {
          const vacsForInc = (state.vacations || []).filter((v) => !v.incomeId || v.incomeId === targetInc.id);
          const latestEndYear = vacsForInc.reduce((maxY, v) => Math.max(maxY, Number(String(v.endDate || '').slice(0, 4)) || 0), adm.getFullYear() + 1);
          const nextYear = Math.max(new Date().getFullYear(), latestEndYear + 1);
          const acqStartY = nextYear - 2;
          const acqEndY = nextYear - 1;
          const admM = String(adm.getMonth() + 1).padStart(2, '0');
          const admD = String(adm.getDate()).padStart(2, '0');
          const lastVac = vacsForInc.slice().sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)))[0];
          const predStart = lastVac && lastVac.startDate ? `${nextYear}-${lastVac.startDate.slice(5)}` : `${nextYear}-04-28`;
          const predEnd = lastVac && lastVac.endDate ? `${nextYear}-${lastVac.endDate.slice(5)}` : `${nextYear}-05-27`;
          const predReturn = lastVac && lastVac.returnDate ? `${nextYear}-${lastVac.returnDate.slice(5)}` : `${nextYear}-05-28`;
          const acqEndD = new Date(acqEndY, adm.getMonth(), adm.getDate() - 1);
          nextVac = {
            company: targetInc.company || targetInc.name,
            admissionDate: targetInc.admissionDate,
            compulsory: targetInc.vacationMode !== 'flexible',
            acqLabel: `${admD}/${admM}/${acqStartY} a ${String(acqEndD.getDate()).padStart(2, '0')}/${String(acqEndD.getMonth() + 1).padStart(2, '0')}/${acqEndY}`,
            predStart,
            predEnd,
            predReturn,
          };
        }
      }
      const vacsSorted = (state.vacations || []).slice().sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')));
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">🌴 Férias &amp; Próxima Previsão</h3>
            <p class="arc-dialog-sub">Histórico de férias, previsão automática e dados da empresa.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-icon" data-close-modal aria-label="Fechar">✕</button>
        </div>
        ${nextVac ? `
          <div style="padding:12px 14px;border-radius:12px;background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.28);margin-bottom:14px">
            <div style="font-size:12px;font-weight:600;color:#b45309;display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span>🌴 Próximas férias previstas (${esc(nextVac.company)})</span>
              ${nextVac.compulsory ? '<span class="arc-badge" style="height:19px;font-size:10px;border-radius:999px;background:rgba(245,158,11,0.16);color:#b45309">Compulsórias</span>' : ''}
            </div>
            <div style="font-size:13.5px;font-weight:700;color:var(--foreground);margin-top:3px">
              ${fmtIsoDateBr(nextVac.predStart)} a ${fmtIsoDateBr(nextVac.predEnd)}
              ${nextVac.predReturn ? `<span style="font-size:11.5px;font-weight:500;color:var(--text-secondary)"> · Retorno: ${fmtIsoDateBr(nextVac.predReturn)}</span>` : ''}
            </div>
            <div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px">
              Admissão: ${fmtIsoDateBr(nextVac.admissionDate)} · Período aquisitivo: ${esc(nextVac.acqLabel)}
            </div>
          </div>
        ` : ''}
        ${vacsSorted.length ? `
          <div style="margin-bottom:16px">
            <div style="font-size:11.5px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.04em;margin-bottom:8px">Histórico de férias</div>
            <div style="display:flex;flex-direction:column;gap:8px;max-height:190px;overflow-y:auto">
              ${vacsSorted.map((v) => `
                <div style="padding:10px 12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:space-between;gap:10px">
                  <div>
                    <div style="font-size:12.5px;font-weight:600;color:var(--foreground);display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                      <span>🌴 ${fmtIsoDateBr(v.startDate)} a ${fmtIsoDateBr(v.endDate)}</span>
                      <span class="arc-badge" style="height:19px;font-size:10px;border-radius:999px">${v.days || 30} dias</span>
                      ${v.compulsory ? '<span class="arc-badge" style="height:19px;font-size:10px;border-radius:999px">Compulsórias</span>' : ''}
                    </div>
                    <div style="font-size:11px;color:var(--text-secondary);margin-top:2px">
                      ${esc(v.company || 'Empresa')}${v.acqStart && v.acqEnd ? ` · Aquisição: ${fmtIsoDateBr(v.acqStart)} a ${fmtIsoDateBr(v.acqEnd)}` : ''}${v.returnDate ? ` · Retorno: ${fmtIsoDateBr(v.returnDate)}` : ''}
                    </div>
                  </div>
                  <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm btn-modal-del-vac" data-vac-id="${esc(v.id)}" style="height:26px;font-size:11.5px;color:var(--text-muted)" title="Remover férias">✕</button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
        <div style="font-size:11.5px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.04em;margin-bottom:8px">Registrar novas férias</div>
        <form id="m-vac-form" class="form-grid">
          <div class="arc-field">
            <label class="arc-label">Empresa / Fonte de Renda</label>
            <select class="arc-select" id="m-vac-inc" required>
              ${state.incomes.map((i) => `<option value="${i.id}">${esc(i.company || i.name)}</option>`).join('')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Data de admissão na empresa</label>
            <input class="arc-input" id="m-vac-adm" type="date" value="${esc(firstInc.admissionDate || '2023-06-01')}" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Início das férias</label>
            <input class="arc-input" id="m-vac-start" type="date" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Fim das férias</label>
            <input class="arc-input" id="m-vac-end" type="date" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Retorno ao trabalho (opcional)</label>
            <input class="arc-input" id="m-vac-ret" type="date" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Regime de férias</label>
            <select class="arc-select" id="m-vac-mode">
              <option value="compulsory" ${firstInc.vacationMode !== 'flexible' ? 'selected' : ''}>Compulsórias (limite concessivo)</option>
              <option value="flexible" ${firstInc.vacationMode === 'flexible' ? 'selected' : ''}>Flexíveis / Agendadas</option>
            </select>
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Fechar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar férias</button>
          </div>
        </form>
      `);
      document.querySelectorAll('.btn-modal-del-vac').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.vacations = (state.vacations || []).filter((x) => x.id !== btn.dataset.vacId);
          saveAndRender();
          openModal('vacation');
          UI.toast('Registro de férias removido.', 'info');
        });
      });
      const incSel = document.getElementById('m-vac-inc');
      const admEl = document.getElementById('m-vac-adm');
      const modeEl = document.getElementById('m-vac-mode');
      incSel.addEventListener('change', () => {
        const chosen = state.incomes.find((x) => x.id === incSel.value);
        if (chosen) {
          admEl.value = chosen.admissionDate || '';
          modeEl.value = chosen.vacationMode === 'flexible' ? 'flexible' : 'compulsory';
        }
      });
      document.getElementById('m-vac-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const incId = incSel.value;
        const inc = state.incomes.find((x) => x.id === incId);
        const startDate = document.getElementById('m-vac-start').value;
        const endDate = document.getElementById('m-vac-end').value;
        const returnDate = document.getElementById('m-vac-ret').value || '';
        const mode = modeEl.value;
        if (inc) {
          if (admEl.value) inc.admissionDate = admEl.value;
          inc.vacationMode = mode;
        }
        const d1 = new Date(`${startDate}T12:00:00`);
        const d2 = new Date(`${endDate}T12:00:00`);
        const days = Math.max(1, Math.round((d2 - d1) / 86400000) + 1);
        state.vacations = Array.isArray(state.vacations) ? state.vacations : [];
        state.vacations.push({
          id: Store.uid('vac'),
          incomeId: incId,
          company: inc ? (inc.company || inc.name) : 'Empresa',
          startDate,
          endDate,
          returnDate,
          days,
          compulsory: mode === 'compulsory',
        });
        closeModal();
        saveAndRender();
        UI.toast('Férias registradas e previsão atualizada!', 'success');
      });
    }

    // ACCOUNT MONTHLY STATEMENT (opens full-page view)
    else if (type === 'accountStatement') {
      openAccountStatement(targetId);
    }

    // CLT CONSIGNADO RECONCILIATION WITH HOLERITES
    else if (type === 'cltReconcile') {
      const cltDebts = (state.debts || [])
        .filter((d) => d.isCltLoan)
        .slice()
        .sort((a, b) => {
          const da = a.startDate || a.firstInstallmentDate || '9999-99-99';
          const db = b.startDate || b.firstInstallmentDate || '9999-99-99';
          return da.localeCompare(db);
        });
      const holsWithLoan = (state.holerites || []).filter((h) => (Number(h.cltLoan) || 0) > 0 && h.month);

      // Group holerite consignado discounts by YYYY-MM (oldest first)
      const monthMap = new Map();
      holsWithLoan.forEach((h) => {
        const ym = String(h.month);
        if (!monthMap.has(ym)) {
          monthMap.set(ym, { month: ym, company: h.company || 'Empresa CLT', totalLoan: 0, holeriteIds: [] });
        }
        const entry = monthMap.get(ym);
        entry.totalLoan = Store.round2(entry.totalLoan + (Number(h.cltLoan) || 0));
        entry.holeriteIds.push(h.id);
      });
      const monthsList = Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month));

      function getReconciledForMonth(ym) {
        let sum = 0;
        cltDebts.forEach((d) => {
          const rec = d.reconciledInstallments || {};
          Object.keys(rec).forEach((k) => {
            if (rec[k] && rec[k].month === ym) {
              sum = Store.round2(sum + (Number(rec[k].amount) || Number(d.monthlyInstallment) || 0));
            }
          });
        });
        return sum;
      }

      // Default to oldest month that still has pending reconciliation (or oldest month overall)
      const firstPendingMonth = monthsList.find((mObj) => Store.round2(mObj.totalLoan - getReconciledForMonth(mObj.month)) > 0.05);
      let selectedYm = (targetId && monthMap.has(targetId))
        ? targetId
        : (firstPendingMonth ? firstPendingMonth.month : (monthsList[0] ? monthsList[0].month : ''));

      const manualInstSelection = {};

      function getUnreconciledInsts(debt) {
        const totalInst = Math.max(1, Number(debt.totalInstallments) || 1);
        const rec = debt.reconciledInstallments || {};
        const list = [];
        for (let i = 1; i <= totalInst; i += 1) {
          if (!rec[i]) list.push(i);
        }
        return list;
      }

      function getChosenPendingInst(debt) {
        const unrec = getUnreconciledInsts(debt);
        if (unrec.length === 0) return null;
        const manualPick = manualInstSelection[debt.id];
        if (manualPick && unrec.includes(manualPick)) return manualPick;
        return unrec[0];
      }

      function applyDebtRecalc(debt, paidSet) {
        const totalInst = Math.max(1, Number(debt.totalInstallments) || 1);
        const instVal = Number(debt.monthlyInstallment) || 0;
        const paidNums = Array.from(paidSet).sort((a, b) => a - b);
        const totalContract = instVal > 0 ? Store.round2(instVal * totalInst) : (Number(debt.originalAmount) || 0);
        debt.paidInstallmentNumbers = paidNums;
        debt.paidInstallments = paidNums.length;
        debt.originalAmount = totalContract;
        debt.currentAmount = instVal > 0 ? Store.round2(Math.max(0, totalContract - instVal * paidNums.length)) : (Number(debt.currentAmount) || 0);
        debt.status = paidNums.length >= totalInst ? 'Quitada' : 'Em dia (desconto em folha)';
      }

      function toggleReconcileInstallment(debtId, instNum, ym, forceUndo = false) {
        const debt = (state.debts || []).find((d) => d.id === debtId && d.isCltLoan);
        if (!debt || !ym) return;
        debt.reconciledInstallments = debt.reconciledInstallments && typeof debt.reconciledInstallments === 'object' ? debt.reconciledInstallments : {};
        const instVal = Number(debt.monthlyInstallment) || 0;
        const paidSet = getCltPaidSet(debt);

        const existing = debt.reconciledInstallments[instNum];
        if (forceUndo || (existing && existing.month === ym)) {
          delete debt.reconciledInstallments[instNum];
          paidSet.delete(instNum);
        } else {
          debt.reconciledInstallments[instNum] = {
            month: ym,
            amount: instVal,
            reconciledAt: todayISO(),
          };
          paidSet.add(instNum);
        }

        delete manualInstSelection[debtId];
        applyDebtRecalc(debt, paidSet);
        saveAndRender();
        renderCltReconcileModal();
      }

      function undoAllForMonth(ym) {
        if (!ym) return;
        cltDebts.forEach((debt) => {
          const rec = debt.reconciledInstallments;
          if (!rec || typeof rec !== 'object') return;
          const paidSet = getCltPaidSet(debt);
          let changed = false;
          Object.keys(rec).forEach((k) => {
            if (rec[k] && rec[k].month === ym) {
              delete rec[k];
              paidSet.delete(Number(k));
              changed = true;
            }
          });
          if (changed) applyDebtRecalc(debt, paidSet);
        });
        saveAndRender();
        renderCltReconcileModal();
        UI.toast(`Conciliação de ${formatYMName(ym)} desfeita.`, 'info');
      }

      let recTabMode = 'pending'; // 'pending' | 'reconciled'

      function getPendingMonths() {
        return monthsList.filter((mObj) => Store.round2(mObj.totalLoan - getReconciledForMonth(mObj.month)) > 0.05);
      }
      function getReconciledMonths() {
        return monthsList.filter((mObj) => getReconciledForMonth(mObj.month) > 0.05);
      }

      function renderCltReconcileModal() {
        const pendingMonths = getPendingMonths();
        const reconciledMonths = getReconciledMonths();
        const activeMonths = recTabMode === 'reconciled' ? reconciledMonths : pendingMonths;

        if (!activeMonths.some((mObj) => mObj.month === selectedYm)) {
          selectedYm = activeMonths[0] ? activeMonths[0].month : '';
        }

        const curMonthObj = selectedYm ? monthMap.get(selectedYm) : null;
        const holLoanTotal = curMonthObj ? curMonthObj.totalLoan : 0;
        const recTotal = selectedYm ? getReconciledForMonth(selectedYm) : 0;
        const pendingVal = Store.round2(Math.max(0, holLoanTotal - recTotal));
        const pctDone = holLoanTotal > 0 ? Math.min(100, Math.round((recTotal / holLoanTotal) * 100)) : 0;

        // On Pendentes: always show ALL consignados that still have unreconciled installments (ordered by start date)
        const pendingLoans = cltDebts.filter((d) => getUnreconciledInsts(d).length > 0);
        // On Conciliados: show every individual installment reconciled in selectedYm
        const reconciledRows = [];
        if (selectedYm) {
          cltDebts.forEach((d) => {
            const recMap = d.reconciledInstallments || {};
            Object.keys(recMap)
              .map((k) => Number(k))
              .sort((a, b) => a - b)
              .forEach((instNum) => {
                if (recMap[instNum] && recMap[instNum].month === selectedYm) {
                  reconciledRows.push({
                    debt: d,
                    instNum,
                    amount: Number(recMap[instNum].amount) || Number(d.monthlyInstallment) || 0,
                  });
                }
              });
          });
        }

        showModal(`
          <div class="arc-dialog-head" style="margin-bottom:12px">
            <div>
              <h3 class="arc-dialog-title">Conciliação de Consignado CLT</h3>
              <p class="arc-dialog-sub">Concilie os meses mais antigos primeiro. Parcelas e meses conciliados saem automaticamente da fila de pendentes.</p>
            </div>
            <button class="arc-btn arc-btn-ghost arc-btn-icon" data-close-modal aria-label="Fechar">✕</button>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px">
            <div class="arc-tabs" style="width:fit-content">
              <button type="button" class="arc-tab ${recTabMode === 'pending' ? 'is-active' : ''}" data-rec-tab="pending">Pendentes (${pendingMonths.length})</button>
              <button type="button" class="arc-tab ${recTabMode === 'reconciled' ? 'is-active' : ''}" data-rec-tab="reconciled">Conciliados (${reconciledMonths.length})</button>
            </div>
            ${recTotal > 0 && curMonthObj ? `<button type="button" id="btn-clt-undo-month" class="arc-btn arc-btn-ghost arc-btn-sm" style="height:30px;font-size:12px;color:#ef4444;border:1px solid rgba(239,68,68,0.28);border-radius:999px">Desfazer mês (${esc(formatYMName(selectedYm))})</button>` : ''}
          </div>

          ${activeMonths.length === 0 ? `
            <div style="padding:36px 16px;text-align:center;color:var(--text-muted);font-size:13px;border:1px dashed var(--border-subtle);border-radius:14px">
              ${recTabMode === 'pending'
                ? '🎉 Todos os meses com desconto de consignado já foram conciliados! Acesse a aba <strong>Conciliados</strong> para consultar ou desfazer.'
                : 'Nenhum lançamento conciliado ainda.'}
            </div>
          ` : `
            <!-- Full-width summary bar so left (Consignados) and right (Meses) align horizontally -->
            <div style="padding:14px 16px;border-radius:16px;background:var(--surface-subtle);border:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:10px;margin-bottom:16px">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                <div>
                  <div style="font-size:10.5px;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.04em">Competência selecionada</div>
                  <div style="font-size:15.5px;font-weight:700;color:var(--foreground);margin-top:2px">${esc(formatYMName(selectedYm))} · ${esc(curMonthObj.company)}</div>
                </div>
                <div style="display:flex;gap:12px;flex-wrap:wrap">
                  <div style="padding:7px 12px;border-radius:10px;background:var(--bg-surface, var(--surface));border:1px solid var(--border-subtle)">
                    <div style="font-size:10px;color:var(--text-muted)">Holerite</div>
                    <div class="tabular" style="font-size:14px;font-weight:700">${fmt(holLoanTotal)}</div>
                  </div>
                  <div style="padding:7px 12px;border-radius:10px;background:var(--bg-surface, var(--surface));border:1px solid var(--border-subtle)">
                    <div style="font-size:10px;color:var(--text-muted)">Conciliado</div>
                    <div class="tabular amount-pos" style="font-size:14px;font-weight:700">${fmt(recTotal)}</div>
                  </div>
                  <div style="padding:7px 12px;border-radius:10px;background:var(--bg-surface, var(--surface));border:1px solid var(--border-subtle)">
                    <div style="font-size:10px;color:var(--text-muted)">Pendente</div>
                    <div class="tabular" style="font-size:14px;font-weight:700;color:${pendingVal <= 0.05 ? '#10b981' : '#d97706'}">${fmt(pendingVal)}</div>
                  </div>
                </div>
              </div>
              <div style="height:5px;border-radius:999px;background:var(--border-subtle);overflow:hidden">
                <div style="height:100%;width:${pctDone}%;background:#10b981;border-radius:999px;transition:width 0.2s ease"></div>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:minmax(0,1.5fr) minmax(250px,0.9fr);gap:18px;align-items:start">
              <!-- LEFT: Consignados aligned at top with Meses -->
              <div style="display:flex;flex-direction:column;gap:8px">
                <div style="font-size:11px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.04em">${recTabMode === 'reconciled' ? 'Parcelas conciliadas neste mês' : 'Consignados com parcelas pendentes'}</div>
                ${recTabMode === 'reconciled' ? (
                  reconciledRows.length === 0 ? `
                    <div style="padding:20px 14px;text-align:center;color:var(--text-muted);font-size:12.5px;border:1px dashed var(--border-subtle);border-radius:12px">
                      Nenhuma parcela conciliada neste mês.
                    </div>
                  ` : reconciledRows.map(({ debt: d, instNum, amount }) => {
                    const totalInst = Math.max(1, Number(d.totalInstallments) || 1);
                    return `
                      <div style="padding:12px 14px;border-radius:14px;background:var(--bg-surface, var(--surface));border:1px solid rgba(16,185,129,0.45);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                        <div style="min-width:0;flex:1">
                          <div style="font-size:13.5px;font-weight:600;color:var(--foreground);display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                            <span>${esc(d.name)}</span>
                            <span class="arc-badge" style="height:19px;font-size:10px;border-radius:999px;background:rgba(16,185,129,0.14);color:#059669">✓ Parcela #${instNum}/${totalInst}</span>
                          </div>
                          <div style="font-size:12px;color:var(--text-secondary);margin-top:2px">
                            ${esc(d.creditor)} · <strong class="tabular" style="color:var(--foreground)">${fmt(amount)}</strong>
                          </div>
                        </div>
                        <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm clt-rec-undo-btn" data-debt-id="${d.id}" data-inst="${instNum}" style="height:32px;border-radius:999px;font-size:12px;color:#ef4444;border:1px solid rgba(239,68,68,0.3)">Desfazer</button>
                      </div>
                    `;
                  }).join('')
                ) : (
                  pendingLoans.length === 0 ? `
                    <div style="padding:20px 14px;text-align:center;color:var(--text-muted);font-size:12.5px;border:1px dashed var(--border-subtle);border-radius:12px">
                      Todas as parcelas de todos os consignados já foram conciliadas.
                    </div>
                  ` : pendingLoans.map((d) => {
                    const totalInst = Math.max(1, Number(d.totalInstallments) || 1);
                    const instVal = Number(d.monthlyInstallment) || 0;
                    const unrecInsts = getUnreconciledInsts(d);
                    const chosenInst = getChosenPendingInst(d);
                    const opts = unrecInsts.map((i) => {
                      const info = addMonthsToIsoDate(d.firstInstallmentDate, i - 1);
                      return `<option value="${i}" ${i === chosenInst ? 'selected' : ''}>Parcela #${i}/${totalInst}${info.label ? ` · ${info.label}` : ''}</option>`;
                    });
                    return `
                      <div style="padding:12px 14px;border-radius:14px;background:var(--bg-surface, var(--surface));border:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                        <div style="min-width:0;flex:1">
                          <div style="font-size:13.5px;font-weight:600;color:var(--foreground);display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                            <span>${esc(d.name)}</span>
                            <span style="font-size:11px;font-weight:500;color:var(--text-muted)">${unrecInsts.length} pendente${unrecInsts.length === 1 ? '' : 's'}</span>
                          </div>
                          <div style="font-size:12px;color:var(--text-secondary);margin-top:2px">
                            ${esc(d.creditor)} · <strong class="tabular" style="color:var(--foreground)">${fmt(instVal)}</strong>
                          </div>
                        </div>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                          <select class="arc-select clt-rec-inst-sel" data-debt-id="${d.id}" style="width:auto;min-width:155px;height:32px;font-size:12px;border-radius:999px;padding:0 26px 0 11px">
                            ${opts.join('')}
                          </select>
                          <button type="button" class="arc-btn arc-btn-primary arc-btn-sm clt-rec-toggle-btn" data-debt-id="${d.id}" style="height:32px;border-radius:999px;font-size:12px">Conciliar</button>
                        </div>
                      </div>
                    `;
                  }).join('')
                )}
              </div>

              <!-- RIGHT: Months aligned at top with Consignados -->
              <div style="display:flex;flex-direction:column;gap:8px">
                <div style="font-size:11px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.04em">${recTabMode === 'reconciled' ? 'Meses conciliados' : 'Meses pendentes (mais antigos)'}</div>
                ${activeMonths.map((mObj) => {
                  const rSum = getReconciledForMonth(mObj.month);
                  const pend = Store.round2(Math.max(0, mObj.totalLoan - rSum));
                  const isDone = pend <= 0.05;
                  const isActive = mObj.month === selectedYm;
                  return `
                    <button type="button" class="clt-rec-month-btn" data-ym="${esc(mObj.month)}" style="width:100%;text-align:left;padding:11px 13px;border-radius:13px;cursor:pointer;display:flex;flex-direction:column;gap:4px;transition:all 0.15s ease;border:1.5px solid ${isActive ? 'var(--foreground)' : 'var(--border-subtle)'};background:${isActive ? 'var(--surface-subtle)' : 'var(--bg-surface, var(--surface))'}">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                        <strong style="font-size:13px;color:var(--foreground)">${esc(formatYMName(mObj.month))}</strong>
                        ${isDone ? '<span style="font-size:10.5px;font-weight:600;color:#059669;background:rgba(16,185,129,0.14);padding:2px 8px;border-radius:999px">✓ Conciliado</span>' : `<span style="font-size:10.5px;font-weight:600;color:#d97706">Pendente ${fmt(pend)}</span>`}
                      </div>
                      <div style="font-size:11.5px;color:var(--text-secondary)">
                        Total consignado: <strong class="tabular" style="color:var(--foreground)">${fmt(mObj.totalLoan)}</strong>
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          `}
          <div class="arc-dialog-foot" style="margin-top:16px">
            <button type="button" class="arc-btn arc-btn-primary arc-btn-sm" data-close-modal>Concluir</button>
          </div>
        `, { wide: true });

        const dlg = document.querySelector('.arc-dialog');
        if (dlg) {
          dlg.style.maxWidth = '1040px';
          dlg.style.width = '94vw';
        }

        document.querySelectorAll('[data-rec-tab]').forEach((tab) => {
          tab.addEventListener('click', () => {
            recTabMode = tab.dataset.recTab;
            renderCltReconcileModal();
          });
        });
        const undoMonthBtn = document.getElementById('btn-clt-undo-month');
        if (undoMonthBtn) {
          undoMonthBtn.addEventListener('click', () => undoAllForMonth(selectedYm));
        }
        document.querySelectorAll('.clt-rec-inst-sel').forEach((sel) => {
          sel.addEventListener('change', () => {
            const did = sel.dataset.debtId;
            if (did) manualInstSelection[did] = parseInt(sel.value, 10) || 1;
          });
        });
        document.querySelectorAll('.clt-rec-month-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedYm = btn.dataset.ym;
            renderCltReconcileModal();
          });
        });
        document.querySelectorAll('.clt-rec-toggle-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const did = btn.dataset.debtId;
            const sel = document.querySelector(`.clt-rec-inst-sel[data-debt-id="${did}"]`);
            const instNum = parseInt(sel ? sel.value : '1', 10) || 1;
            toggleReconcileInstallment(did, instNum, selectedYm, false);
          });
        });
        document.querySelectorAll('.clt-rec-undo-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const did = btn.dataset.debtId;
            const instNum = parseInt(btn.dataset.inst || '1', 10) || 1;
            toggleReconcileInstallment(did, instNum, selectedYm, true);
          });
        });
      }

      renderCltReconcileModal();
    }

    // ABSENCE (DSR)
    else if (type === 'absence') {
      if (state.incomes.length === 0) {
        UI.toast('Cadastre uma fonte de renda primeiro.', 'warning');
        return;
      }
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Registrar falta (DSR automático)</h3>
            <p class="arc-dialog-desc">Falta não justificada desconta 1 dia + 1 DSR automaticamente da previsão do holerite e dos lançamentos previstos.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-abs-form" class="form-grid">
          <div class="arc-field form-span-2">
            <label class="arc-label">Fonte de renda</label>
            <select class="arc-select" id="m-abs-inc">
              ${state.incomes.map((i) => `<option value="${i.id}" ${i.id === targetId ? 'selected' : ''}>${esc(i.name)} (${esc(i.company)})</option>`).join('')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Data da falta</label>
            <input class="arc-input" id="m-abs-date" type="date" value="${todayISO()}" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Tipo</label>
            <select class="arc-select" id="m-abs-type">
              <option value="unjustified">Não justificada (Dia + DSR)</option>
              <option value="half">Meio período (0,5 dia)</option>
              <option value="justified">Justificada / Atestado (R$ 0)</option>
            </select>
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Observação</label>
            <input class="arc-input" id="m-abs-note" placeholder="Ex: Imprevisto, atestado..." />
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Registrar falta</button>
          </div>
        </form>
      `);
      document.getElementById('m-abs-form').addEventListener('submit', (e) => {
        e.preventDefault();
        state.absences.push({
          id: Store.uid('abs'),
          incomeId: document.getElementById('m-abs-inc').value,
          date: document.getElementById('m-abs-date').value,
          type: document.getElementById('m-abs-type').value,
          note: document.getElementById('m-abs-note').value.trim(),
        });
        closeModal();
        saveAndRender();
        UI.toast('Falta registrada e previsão salarial atualizada.', 'success');
      });
    }

    // HOLERITE PARSER (PDF upload via PDF.js + text paste + automatic prediction adjustment)
    else if (type === 'holerite') {
      const defaultYM = `${holYear}-${String(holMonth + 1).padStart(2, '0')}`;
      const preselectedIncId = targetId && state.incomes.some((i) => i.id === targetId)
        ? targetId
        : (state.incomes[0] ? state.incomes[0].id : '');
      const preselectedInc = state.incomes.find((i) => i.id === preselectedIncId);
      const rawStart = String((state.user && state.user.startMonth) || '').trim();
      const startIso = rawStart.length === 7 ? `${rawStart}-01` : rawStart.length === 10 ? rawStart : '';
      const startYm = startIso ? startIso.slice(0, 7) : '';

      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Registrar &amp; Interpretar Holerite</h3>
            <p class="arc-dialog-desc">Anexe o PDF do holerite (ou cole o texto) para reconhecer os valores e ajustar automaticamente a previsão de recebimento.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>

        <div class="arc-field" style="margin-bottom:12px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px">
            <label class="arc-btn arc-btn-primary arc-btn-sm" style="cursor:pointer;margin:0">
              <span id="m-hol-pdf-label">Anexar PDF(s) do holerite</span>
              <input type="file" id="m-hol-pdf" accept=".pdf,application/pdf" multiple style="display:none" />
            </label>
            <div style="display:flex;gap:6px;align-items:center">
              <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-parse-hol">Interpretar texto</button>
              <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" id="btn-sample-hol">Exemplo</button>
            </div>
          </div>
          <div id="m-hol-pdf-status" style="font-size:12px;color:var(--text-secondary);margin-bottom:6px;display:none"></div>
          <textarea class="arc-textarea mono" id="m-hol-raw" style="min-height:76px" placeholder="Anexe o PDF acima ou cole aqui o texto do holerite..."></textarea>
        </div>

        <form id="m-hol-form" class="form-grid">
          <div class="arc-field">
            <label class="arc-label">Trabalho / Fonte de Renda</label>
            <select class="arc-select" id="h-income">
              <option value="">Sem vínculo (apenas histórico)</option>
              ${state.incomes.map((inc) => `<option value="${inc.id}" ${inc.id === preselectedIncId ? 'selected' : ''}>${esc(inc.company || inc.name)} (${esc(inc.type)})</option>`).join('')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Tipo de holerite</label>
            <select class="arc-select" id="h-kind">
              <option value="salary">Salário Mensal (Pagamento)</option>
              <option value="advance">Adiantamento Salarial</option>
              <option value="13">13º Salário</option>
              <option value="13_advance">Adiantamento do 13º Salário</option>
              <option value="plr">PLR / Participação de Lucros</option>
              <option value="ferias">Férias</option>
              <option value="complementar">Folha Complementar</option>
              <option value="other">Outro (digitar manualmente)</option>
            </select>
          </div>
          <div class="arc-field" id="h-kind-custom-wrap" style="display:none;grid-column:1 / -1">
            <label class="arc-label">Nome personalizado da folha</label>
            <input class="arc-input" id="h-kind-custom" placeholder="Ex.: Bônus Anual, Prêmio, Abono..." />
          </div>
          <div class="arc-field">
            <label class="arc-label">Empresa</label>
            <input class="arc-input" id="h-company" value="${esc(preselectedInc ? (preselectedInc.company || preselectedInc.name) : '')}" placeholder="Nome da empresa" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Mês de competência</label>
            <input class="arc-input" id="h-month" type="month" value="${defaultYM}" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Salário Base / Proventos (R$)</label>
            <input class="arc-input mono arc-money h-num" id="h-gross" type="text" inputmode="numeric" value="0" placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Adicionais / Extras (R$)</label>
            <input class="arc-input mono arc-money h-num" id="h-bonus" type="text" inputmode="numeric" value="0" placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Desc. Adiantamento (R$)</label>
            <input class="arc-input mono arc-money h-num" id="h-adv" type="text" inputmode="numeric" value="0" placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">INSS (R$)</label>
            <input class="arc-input mono arc-money h-num" id="h-inss" type="text" inputmode="numeric" value="0" placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">IRRF (R$)</label>
            <input class="arc-input mono arc-money h-num" id="h-irrf" type="text" inputmode="numeric" value="0" placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Vale Transporte (R$)</label>
            <input class="arc-input mono arc-money h-num" id="h-vt" type="text" inputmode="numeric" value="0" placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Empréstimo Consignado CLT (R$)</label>
            <input class="arc-input mono arc-money h-num" id="h-loan" type="text" inputmode="numeric" value="0" placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Faltas / DSR (R$)</label>
            <input class="arc-input mono arc-money h-num" id="h-abs" type="text" inputmode="numeric" value="0" placeholder="R$ 0,00" />
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Outros descontos (R$)</label>
            <input class="arc-input mono arc-money h-num" id="h-other" type="text" inputmode="numeric" value="0" placeholder="R$ 0,00" />
          </div>
          <div class="arc-field form-span-2">
            <div class="payroll-breakdown">
              <div class="payroll-line is-total" style="margin-top:0;padding-top:0;border-top:none">
                <span>Líquido final revisado</span>
                <span class="tabular amount-pos" id="h-net-preview">R$ 0,00</span>
              </div>
            </div>
          </div>
          <div class="arc-field form-span-2" id="h-pred-box">
            <div id="h-pred-banner" style="font-size:12.5px;color:var(--text-secondary);padding:10px 12px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle)"></div>
            <label id="h-apply-wrap" style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--foreground);margin-top:8px;cursor:pointer">
              <input type="checkbox" id="h-apply-pred" checked />
              <span>Ajustar automaticamente o lançamento previsto deste trabalho em Lançamentos</span>
            </label>
          </div>
          <div class="arc-field form-span-2" id="h-clt-loan-box" style="display:none"></div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Confirmar holerite</button>
          </div>
        </form>
      `, true);

      let attachedPdfName = '';

      function loadPdfJsLib() {
        if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
        return new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
          script.onload = () => {
            if (window.pdfjsLib) {
              window.pdfjsLib.GlobalWorkerOptions.workerSrc =
                'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
              resolve(window.pdfjsLib);
            } else {
              reject(new Error('PDF.js não inicializou.'));
            }
          };
          script.onerror = () => reject(new Error('Falha ao carregar leitor de PDF.'));
          document.head.appendChild(script);
        });
      }

      async function loadTesseractLib() {
        if (window.Tesseract) return window.Tesseract;
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
          s.async = true;
          s.onload = resolve;
          s.onerror = () => reject(new Error('Falha ao carregar motor de OCR.'));
          document.head.appendChild(s);
        });
        return window.Tesseract;
      }

      async function ocrPdfPage(page) {
        const Tesseract = await loadTesseractLib();
        const viewport = page.getViewport({ scale: 2.0 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport }).promise;
        const result = await Tesseract.recognize(canvas, 'por');
        return (result && result.data && result.data.text ? result.data.text : '').trim();
      }

      async function extractPdfText(file, onProgress) {
        const pdfjsLib = await loadPdfJsLib();
        const buf = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
        const pages = [];
        for (let i = 1; i <= pdf.numPages; i += 1) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          let lastY = null;
          let line = '';
          const lines = [];
          content.items.forEach((it) => {
            const y = it.transform ? Math.round(it.transform[5]) : null;
            if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
              lines.push(line.trim());
              line = it.str || '';
            } else {
              line += (line ? ' ' : '') + (it.str || '');
            }
            lastY = y;
          });
          if (line.trim()) lines.push(line.trim());
          let pageText = lines.join('\n').trim();
          // Fallback to OCR if the PDF page is an image without embedded text
          if (pageText.length < 40) {
            if (typeof onProgress === 'function') {
              onProgress(`PDF em imagem detectado (${file.name}, pág. ${i}/${pdf.numPages}). Lendo via OCR...`);
            }
            try {
              const ocrText = await ocrPdfPage(page);
              if (ocrText.length > pageText.length) pageText = ocrText;
            } catch (ocrErr) {
              console.warn('OCR fallback falhou:', ocrErr);
            }
          }
          pages.push(pageText);
        }
        return pages.join('\n\n');
      }

      const hIncSel = document.getElementById('h-income');
      const hKindSel = document.getElementById('h-kind');
      const hMonthEl = document.getElementById('h-month');
      const hCompEl = document.getElementById('h-company');
      const hBannerEl = document.getElementById('h-pred-banner');
      const hApplyWrap = document.getElementById('h-apply-wrap');
      const hApplyChk = document.getElementById('h-apply-pred');

      function updatePredComparison(netVal) {
        const incId = hIncSel.value;
        const kind = hKindSel.value;
        const ym = hMonthEl.value || defaultYM;
        const isBeforeStart = Boolean(startYm && ym < startYm);

        if (isBeforeStart) {
          hApplyChk.checked = false;
          hApplyWrap.style.display = 'none';
          hBannerEl.textContent = `Competência (${formatYMName(ym)}) anterior ao seu ponto de partida (${formatYMName(startYm)}): o holerite será salvo apenas no Detalhamento, sem alterar saldo nem previsões.`;
          return;
        }

        if (!incId) {
          hApplyChk.checked = false;
          hApplyWrap.style.display = 'none';
          hBannerEl.textContent = 'Sem trabalho vinculado: o holerite será salvo apenas no Detalhamento mensal.';
          return;
        }

        hApplyWrap.style.display = 'flex';
        const inc = state.incomes.find((i) => i.id === incId);
        if (!inc) return;
        const calc = Store.calculateIncomePayroll(inc, state.debts, state.absences);
        const origPred = kind === 'advance'
          ? (inc.type === 'CLT' && inc.hasAdvance ? calc.advanceAmount : 0)
          : (inc.type === 'CLT' && inc.hasAdvance ? calc.endOfMonthNet : calc.netMonthly);
        const diff = Store.round2(netVal - origPred);
        const diffStr = diff === 0 ? 'sem diferença' : `${diff > 0 ? '+' : '-'} ${fmt(Math.abs(diff))}`;
        hBannerEl.innerHTML = `Previsto originalmente (${esc(inc.company || inc.name)} · ${kind === 'advance' ? 'Adiantamento' : 'Salário'}): <strong class="tabular">${fmt(origPred)}</strong> → Com este holerite: <strong class="tabular">${fmt(netVal)}</strong> (${diffStr}).`;
      }

      const hCltLoanBox = document.getElementById('h-clt-loan-box');
      let lastParsedLoanLines = [];
      let cltSettleSelections = {}; // debtId -> { checked: boolean, instNum: number, userTouched: boolean }

      function findDefaultInstallmentForMonth(debt, ym) {
        const totalInst = Math.max(1, Number(debt.totalInstallments) || 1);
        const paidSet = getCltPaidSet(debt);
        if (debt.firstInstallmentDate && ym) {
          for (let i = 1; i <= totalInst; i += 1) {
            const info = addMonthsToIsoDate(debt.firstInstallmentDate, i - 1);
            if (info.iso && info.iso.slice(0, 7) === ym) {
              return { instNum: i, matchedByMonth: true };
            }
          }
        }
        for (let i = 1; i <= totalInst; i += 1) {
          if (!paidSet.has(i)) return { instNum: i, matchedByMonth: false };
        }
        return { instNum: totalInst, matchedByMonth: false };
      }

      function updateCltLoanSettleBox(loanVal, resetSelections = false) {
        if (!hCltLoanBox) return;
        const incId = hIncSel.value;
        const ym = hMonthEl.value || defaultYM;
        const allCltDebts = (state.debts || []).filter((d) => d.isCltLoan);

        if (loanVal <= 0 || allCltDebts.length === 0) {
          hCltLoanBox.style.display = 'none';
          hCltLoanBox.innerHTML = '';
          return;
        }

        const linkedDebts = incId ? allCltDebts.filter((d) => d.incomeId === incId) : [];
        const candidates = linkedDebts.length > 0 ? linkedDebts : allCltDebts;
        const activeSum = Store.round2(
          candidates.filter((d) => d.status !== 'Quitada').reduce((s, d) => s + (Number(d.monthlyInstallment) || 0), 0)
        );
        const sumMatchesLoan = activeSum > 0 && Math.abs(activeSum - loanVal) <= Math.max(10, activeSum * 0.03);

        if (resetSelections) cltSettleSelections = {};

        const rowsHtml = candidates.map((d) => {
          const totalInst = Math.max(1, Number(d.totalInstallments) || 1);
          const instVal = Number(d.monthlyInstallment) || 0;
          const paidSet = getCltPaidSet(d);
          const { instNum: suggestedInst, matchedByMonth } = findDefaultInstallmentForMonth(d, ym);

          const lineMatches = lastParsedLoanLines.some(
            (ln) => instVal > 0 && Math.abs(ln.amount - instVal) <= Math.max(5, instVal * 0.03)
          );
          const directMatches = instVal > 0 && Math.abs(loanVal - instVal) <= Math.max(5, instVal * 0.03);
          const autoMatched = candidates.length === 1 || directMatches || lineMatches || (sumMatchesLoan && d.status !== 'Quitada');

          let sel = cltSettleSelections[d.id];
          if (!sel || !sel.userTouched) {
            const alreadyPaidSuggested = paidSet.has(suggestedInst);
            sel = {
              checked: autoMatched && !alreadyPaidSuggested,
              instNum: suggestedInst,
              userTouched: false,
            };
            cltSettleSelections[d.id] = sel;
          }

          const chosenInst = Math.max(1, Math.min(totalInst, Number(sel.instNum) || suggestedInst));
          const isChosenAlreadyPaid = paidSet.has(chosenInst);
          const willBePaidCount = sel.checked && !isChosenAlreadyPaid ? paidSet.size + 1 : paidSet.size;
          const totalContract = instVal > 0 ? Store.round2(instVal * totalInst) : (Number(d.originalAmount) || 0);
          const remBefore = instVal > 0 ? Store.round2(Math.max(0, totalContract - instVal * paidSet.size)) : (Number(d.currentAmount) || 0);
          const remAfter = instVal > 0 ? Store.round2(Math.max(0, totalContract - instVal * willBePaidCount)) : remBefore;

          const optionsHtml = [];
          for (let i = 1; i <= totalInst; i += 1) {
            const info = addMonthsToIsoDate(d.firstInstallmentDate, i - 1);
            const paidTag = paidSet.has(i) ? ' (já paga)' : '';
            optionsHtml.push(
              `<option value="${i}" ${i === chosenInst ? 'selected' : ''}>Parcela #${i}/${totalInst}${info.label ? ` · ${info.label}` : ''}${paidTag}</option>`
            );
          }

          return `
            <div class="h-clt-settle-row" data-debt-id="${d.id}" style="padding:12px 14px;border-radius:14px;background:var(--bg-surface, var(--surface));border:1px solid ${sel.checked ? 'rgba(16,185,129,0.42)' : 'var(--border-subtle)'};box-shadow:${sel.checked ? '0 2px 10px rgba(16,185,129,0.06)' : 'none'};display:flex;flex-direction:column;gap:10px;transition:all 0.16s ease">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                <label style="display:flex;align-items:center;gap:11px;cursor:pointer;min-width:0;flex:1">
                  <input type="checkbox" class="h-clt-chk" data-debt-id="${d.id}" ${sel.checked ? 'checked' : ''} style="position:absolute;opacity:0;width:1px;height:1px;pointer-events:none" />
                  <span style="width:20px;height:20px;border-radius:50%;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border:1.5px solid ${sel.checked ? '#10b981' : 'var(--border-default, var(--border))'};background:${sel.checked ? '#10b981' : 'transparent'};color:#fff;transition:all 0.15s ease">
                    ${sel.checked ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="width:11px;height:11px"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
                  </span>
                  <div style="min-width:0">
                    <div style="font-size:13px;font-weight:600;color:var(--foreground);display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                      <span>${esc(d.name)}</span>
                      ${isChosenAlreadyPaid ? '<span class="arc-badge arc-badge-success" style="height:20px;font-size:10.5px;border-radius:999px">Parcela já paga</span>' : matchedByMonth ? '<span class="arc-badge" style="height:20px;font-size:10.5px;border-radius:999px;background:rgba(16,185,129,0.12);color:#059669;border:1px solid rgba(16,185,129,0.25)">Mês compatível</span>' : ''}
                    </div>
                    <div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px">
                      ${esc(d.creditor)}${d.company ? ` · ${esc(d.company)}` : ''} · Parcela: <strong class="tabular" style="color:var(--foreground)">${fmt(instVal)}</strong>
                    </div>
                  </div>
                </label>
                <select class="arc-select h-clt-inst-sel" data-debt-id="${d.id}" style="width:auto;min-width:175px;height:32px;font-size:12px;border-radius:999px;padding:0 28px 0 12px">
                  ${optionsHtml.join('')}
                </select>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;font-size:12px;color:var(--text-secondary);padding-top:8px;border-top:1px solid var(--border-subtle)">
                <span>Pagas: <strong class="tabular">${paidSet.size}/${totalInst}</strong> ${sel.checked && !isChosenAlreadyPaid ? `→ <strong class="tabular" style="color:#10b981">${willBePaidCount}/${totalInst}${willBePaidCount >= totalInst ? ' (Quitada!)' : ''}</strong>` : ''}</span>
                <span>Restante: <strong class="tabular">${fmt(remBefore)}</strong> ${sel.checked && !isChosenAlreadyPaid ? `→ <strong class="tabular" style="color:#10b981">${fmt(remAfter)}</strong>` : ''}</span>
              </div>
            </div>
          `;
        });

        hCltLoanBox.style.display = 'block';
        hCltLoanBox.innerHTML = `
          <div style="padding:14px;border-radius:16px;background:var(--surface-subtle);border:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <div>
                <div style="font-size:13px;font-weight:600;color:var(--foreground)">Baixa automática de Consignado CLT</div>
                <div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px">Desconto de <strong class="tabular" style="color:var(--foreground)">${fmt(loanVal)}</strong> reconhecido no holerite. Revise antes de confirmar:</div>
              </div>
              <span class="arc-badge" style="height:22px;font-size:11px;border-radius:999px;background:rgba(16,185,129,0.12);color:#059669;border:1px solid rgba(16,185,129,0.25)">Prévia da baixa</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${rowsHtml.join('')}
            </div>
          </div>
        `;

        hCltLoanBox.querySelectorAll('.h-clt-chk').forEach((chk) => {
          chk.addEventListener('change', () => {
            const did = chk.dataset.debtId;
            if (!cltSettleSelections[did]) cltSettleSelections[did] = { checked: chk.checked, instNum: 1, userTouched: true };
            cltSettleSelections[did].checked = chk.checked;
            cltSettleSelections[did].userTouched = true;
            updateCltLoanSettleBox(UI.parseMoney(document.getElementById('h-loan').value) || 0, false);
          });
        });

        hCltLoanBox.querySelectorAll('.h-clt-inst-sel').forEach((selEl) => {
          selEl.addEventListener('change', () => {
            const did = selEl.dataset.debtId;
            const num = parseInt(selEl.value, 10) || 1;
            if (!cltSettleSelections[did]) cltSettleSelections[did] = { checked: true, instNum: num, userTouched: true };
            cltSettleSelections[did].instNum = num;
            cltSettleSelections[did].userTouched = true;
            updateCltLoanSettleBox(UI.parseMoney(document.getElementById('h-loan').value) || 0, false);
          });
        });
      }

      function recalcHolNet(resetLoanSelections = false) {
        const g = UI.parseMoney(document.getElementById('h-gross').value) || 0;
        const b = UI.parseMoney(document.getElementById('h-bonus').value) || 0;
        const adv = UI.parseMoney(document.getElementById('h-adv').value) || 0;
        const inss = UI.parseMoney(document.getElementById('h-inss').value) || 0;
        const irrf = UI.parseMoney(document.getElementById('h-irrf').value) || 0;
        const vt = UI.parseMoney(document.getElementById('h-vt').value) || 0;
        const loan = UI.parseMoney(document.getElementById('h-loan').value) || 0;
        const abs = UI.parseMoney(document.getElementById('h-abs').value) || 0;
        const other = UI.parseMoney(document.getElementById('h-other').value) || 0;
        const net = Store.round2(Math.max(0, g + b - adv - inss - irrf - vt - loan - abs - other));
        document.getElementById('h-net-preview').textContent = fmt(net);
        updatePredComparison(net);
        updateCltLoanSettleBox(loan, resetLoanSelections);
        return net;
      }

      function applyParsedHolerite(rawText) {
        const parsed = Store.parseHoleriteText(rawText, state.incomes);
        lastParsedLoanLines = Array.isArray(parsed.cltLoanLines) ? parsed.cltLoanLines : [];
        if (parsed.incomeId && hIncSel) {
          hIncSel.value = parsed.incomeId;
        }
        if (parsed.kind && hKindSel) {
          hKindSel.value = parsed.kind;
        }
        if (parsed.company) {
          hCompEl.value = parsed.company;
        } else if (hIncSel.value) {
          const inc = state.incomes.find((i) => i.id === hIncSel.value);
          if (inc) hCompEl.value = inc.company || inc.name;
        }
        if (parsed.month) {
          hMonthEl.value = parsed.month;
        }
        document.getElementById('h-gross').value = UI.formatMoneyInput(parsed.gross);
        document.getElementById('h-bonus').value = UI.formatMoneyInput(parsed.bonus);
        document.getElementById('h-adv').value = UI.formatMoneyInput(parsed.advance);
        document.getElementById('h-inss').value = UI.formatMoneyInput(parsed.inss);
        document.getElementById('h-irrf').value = UI.formatMoneyInput(parsed.irrf);
        document.getElementById('h-vt').value = UI.formatMoneyInput(parsed.vt);
        document.getElementById('h-loan').value = UI.formatMoneyInput(parsed.cltLoan);
        document.getElementById('h-abs').value = UI.formatMoneyInput(parsed.absences);
        document.getElementById('h-other').value = UI.formatMoneyInput(parsed.otherDiscounts || 0);
        recalcHolNet(true);
      }

      document.querySelectorAll('.h-num').forEach((el) =>
        el.addEventListener('input', () => recalcHolNet(el.id === 'h-loan'))
      );
      hIncSel.addEventListener('change', () => {
        const inc = state.incomes.find((i) => i.id === hIncSel.value);
        if (inc && !hCompEl.value.trim()) hCompEl.value = inc.company || inc.name;
        recalcHolNet(true);
      });
      const hKindCustomWrap = document.getElementById('h-kind-custom-wrap');
      const hKindCustomEl = document.getElementById('h-kind-custom');
      function syncKindCustomVis() {
        if (hKindCustomWrap) {
          hKindCustomWrap.style.display = hKindSel.value === 'other' ? 'flex' : 'none';
        }
      }
      hKindSel.addEventListener('change', () => {
        syncKindCustomVis();
        recalcHolNet(false);
      });
      syncKindCustomVis();
      hMonthEl.addEventListener('change', () => recalcHolNet(true));
      recalcHolNet(true);

      let attachedPdfBatches = []; // [{ pdfId, fileName, base64, size, sheets }]

      function fileToBase64(file) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const res = String(reader.result || '');
            const idx = res.indexOf(',');
            resolve(idx >= 0 ? res.slice(idx + 1) : res);
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }

      document.getElementById('m-hol-pdf').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        const lbl = document.getElementById('m-hol-pdf-label');
        const statusEl = document.getElementById('m-hol-pdf-status');
        lbl.textContent = files.length > 1 ? `Lendo ${files.length} PDFs...` : 'Lendo PDF...';
        statusEl.style.display = 'block';
        statusEl.textContent = `Extraindo texto de ${files.length} arquivo(s)...`;
        try {
          attachedPdfBatches = [];
          const allTexts = [];
          let totalSheets = 0;
          const sheetLabels = [];
          for (const file of files) {
            const text = await extractPdfText(file, (msg) => {
              statusEl.textContent = msg;
            });
            allTexts.push(text);
            const sheets = typeof Store.parseAllHoleritePages === 'function'
              ? Store.parseAllHoleritePages(text, state.incomes)
              : [Store.parseHoleriteText(text, state.incomes)];
            let base64 = '';
            if (file.size <= 700 * 1024) {
              try {
                base64 = await fileToBase64(file);
              } catch (_) {}
            }
            const pdfId = Store.uid('hpdf');
            attachedPdfBatches.push({ pdfId, fileName: file.name, base64, size: file.size, sheets });
            totalSheets += sheets.length;
            sheets.forEach((s) => sheetLabels.push(`${s.folhaLabel || 'Mensal'} (${s.month || ''})`));
          }
          attachedPdfName = files.map((f) => f.name).join(', ');
          const combinedText = allTexts.join('\n\n');
          document.getElementById('m-hol-raw').value = combinedText;
          applyParsedHolerite(combinedText);
          statusEl.textContent = `${files.length} arquivo(s) lido(s) · ${totalSheets} folha(s) detectada(s): ${sheetLabels.join(', ')}. Revise e confirme para salvar tudo na nuvem.`;
          UI.toast(`${totalSheets} folha(s) de holerite interpretada(s)!`, 'success');
        } catch (err) {
          console.error(err);
          statusEl.textContent = 'Não foi possível extrair texto deste PDF (pode ser imagem escaneada). Cole o texto ou preencha os campos manualmente.';
          UI.toast('Não foi possível ler o PDF automaticamente.', 'warning');
        } finally {
          lbl.textContent = 'Trocar PDF(s) do holerite';
        }
      });

      document.getElementById('btn-sample-hol').addEventListener('click', () => {
        document.getElementById('m-hol-raw').value =
          'Empresa: Empresa Exemplo Ltda\nCompetência: 01/2027\nSalário Base: 3.500,00\nHoras Extras: 150,00\nAdiantamento: 1.400,00\nINSS: 318,82\nIRRF: 45,10\nVale Transporte: 180,00\nEmpréstimo Consignado: 250,00\nFaltas/DSR: 0,00';
        applyParsedHolerite(document.getElementById('m-hol-raw').value);
      });

      document.getElementById('btn-parse-hol').addEventListener('click', () => {
        applyParsedHolerite(document.getElementById('m-hol-raw').value);
        UI.toast('Holerite interpretado. Revise antes de confirmar.', 'success');
      });

      document.getElementById('m-hol-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const net = recalcHolNet(false);
        const ym = hMonthEl.value || defaultYM;
        const isBeforeStart = Boolean(startYm && ym < startYm);
        const incId = hIncSel.value || null;
        const applyToPrediction = !isBeforeStart && Boolean(incId && hApplyChk.checked);
        const kind = hKindSel.value;
        const loanVal = UI.parseMoney(document.getElementById('h-loan').value) || 0;

        // Upload attached PDFs to cloud (non-blocking if offline or >700KB)
        const Cloud = window.FinoraCloud;
        const uploadedPdfIds = new Map();
        if (Cloud && typeof Cloud.saveHoleritePdf === 'function' && attachedPdfBatches.length) {
          for (const batch of attachedPdfBatches) {
            if (batch.base64) {
              try {
                await Cloud.saveHoleritePdf(batch.pdfId, {
                  fileName: batch.fileName,
                  month: ym,
                  base64: batch.base64,
                  size: batch.size,
                });
                uploadedPdfIds.set(batch.pdfId, true);
              } catch (pdfErr) {
                console.warn('Falha ao salvar PDF na nuvem:', pdfErr);
              }
            }
          }
        }

        // Apply confirmed CLT consignado installment settlements
        const settledCltLoans = [];
        if (loanVal > 0 && hCltLoanBox) {
          hCltLoanBox.querySelectorAll('.h-clt-settle-row').forEach((row) => {
            const debtId = row.dataset.debtId;
            const chk = row.querySelector('.h-clt-chk');
            const selEl = row.querySelector('.h-clt-inst-sel');
            if (!chk || !chk.checked || !debtId) return;
            const debt = state.debts.find((d) => d.id === debtId && d.isCltLoan);
            if (!debt) return;

            const totalInst = Math.max(1, Number(debt.totalInstallments) || 1);
            const instNum = Math.max(1, Math.min(totalInst, parseInt(selEl?.value, 10) || 1));
            const paidSet = getCltPaidSet(debt);
            const alreadyPaid = paidSet.has(instNum);
            paidSet.add(instNum);

            const paidNums = Array.from(paidSet).sort((a, b) => a - b);
            const instVal = Number(debt.monthlyInstallment) || loanVal;
            const totalVal = instVal > 0 ? Store.round2(instVal * totalInst) : (Number(debt.originalAmount) || 0);
            const remVal = instVal > 0 ? Store.round2(Math.max(0, totalVal - instVal * paidNums.length)) : (Number(debt.currentAmount) || 0);

            debt.paidInstallmentNumbers = paidNums;
            debt.paidInstallments = paidNums.length;
            debt.originalAmount = totalVal;
            debt.currentAmount = remVal;
            debt.status = paidNums.length >= totalInst ? 'Quitada' : 'Em dia (desconto em folha)';

            if (!alreadyPaid) {
              const info = addMonthsToIsoDate(debt.firstInstallmentDate, instNum - 1);
              debt.payments = debt.payments || [];
              debt.payments.push({
                id: Store.uid('dp'),
                date: info.iso || `${ym}-01`,
                amount: instVal,
                method: 'payroll',
                excludedFromBalance: isBeforeStart,
                installmentNumber: instNum,
                note: `Baixa automática via holerite (${formatYMName(ym)})`,
              });
            }

            settledCltLoans.push({
              debtId: debt.id,
              name: debt.name,
              installmentNumber: instNum,
              totalInstallments: totalInst,
              amount: instVal,
            });
          });
        }

        state.holerites = state.holerites || [];
        const primaryGross = UI.parseMoney(document.getElementById('h-gross').value) || 0;
        const primaryBonus = UI.parseMoney(document.getElementById('h-bonus').value) || 0;
        const primaryAdv = UI.parseMoney(document.getElementById('h-adv').value) || 0;
        const primaryInss = UI.parseMoney(document.getElementById('h-inss').value) || 0;
        const primaryIrrf = UI.parseMoney(document.getElementById('h-irrf').value) || 0;
        const primaryVt = UI.parseMoney(document.getElementById('h-vt').value) || 0;
        const primaryAbs = UI.parseMoney(document.getElementById('h-abs').value) || 0;
        const primaryOther = UI.parseMoney(document.getElementById('h-other').value) || 0;
        const KIND_LABEL_MAP = {
          salary: 'Mensal',
          advance: 'Adiantamento',
          '13': '13º Salário',
          '13_advance': 'Adiantamento 13º',
          plr: 'PLR / Participação de Lucros',
          ferias: 'Férias',
          complementar: 'Complementar',
        };
        const customKindName = hKindCustomEl ? hKindCustomEl.value.trim() : '';
        const primaryFolhaType = kind === 'salary' ? 'mensal' : kind;
        const primaryFolhaLabel = kind === 'other' ? (customKindName || 'Outro') : (KIND_LABEL_MAP[kind] || 'Mensal');
        const primaryBatch = attachedPdfBatches[0] || null;
        const primaryPdfId = primaryBatch && uploadedPdfIds.has(primaryBatch.pdfId) ? primaryBatch.pdfId : '';

        state.holerites.unshift({
          id: Store.uid('hol'),
          incomeId: incId,
          kind,
          folhaType: primaryFolhaType,
          folhaLabel: primaryFolhaLabel,
          month: ym,
          company: hCompEl.value.trim(),
          competence: formatYMName(ym),
          fileName: primaryBatch ? primaryBatch.fileName : (attachedPdfName || ''),
          pdfId: primaryPdfId,
          gross: primaryGross,
          bonus: primaryBonus,
          totalProventos: Store.round2(primaryGross + primaryBonus),
          advance: primaryAdv,
          inss: primaryInss,
          irrf: primaryIrrf,
          vt: primaryVt,
          cltLoan: loanVal,
          absences: primaryAbs,
          otherDiscounts: primaryOther,
          totalDiscounts: Store.round2(primaryAdv + primaryInss + primaryIrrf + primaryVt + loanVal + primaryAbs + primaryOther),
          net,
          beforeStartDate: isBeforeStart,
          applyToPrediction,
          settledCltLoans,
          createdAt: todayISO(),
        });

        // Also save all extra sheets from multi-page or multi-file PDFs (e.g., 13o Salario, Adiantamento)
        let extraSaved = 0;
        for (const batch of attachedPdfBatches) {
          const bPdfId = uploadedPdfIds.has(batch.pdfId) ? batch.pdfId : '';
          for (const sh of (batch.sheets || [])) {
            const shYm = sh.month || ym;
            const isSameAsPrimary = shYm === ym && (sh.folhaType || 'mensal') === primaryFolhaType;
            if (isSameAsPrimary) continue;
            const shBeforeStart = Boolean(startYm && shYm < startYm);
            state.holerites.unshift({
              id: Store.uid('hol'),
              incomeId: sh.incomeId || incId,
              kind: sh.kind || 'salary',
              folhaType: sh.folhaType || 'outro',
              folhaLabel: sh.folhaLabel || 'Folha',
              month: shYm,
              company: sh.company || hCompEl.value.trim(),
              competence: formatYMName(shYm),
              fileName: batch.fileName,
              pdfId: bPdfId,
              gross: sh.gross || 0,
              bonus: sh.bonus || 0,
              totalProventos: sh.totalProventos || Store.round2((sh.gross || 0) + (sh.bonus || 0)),
              advance: sh.advance || 0,
              inss: sh.inss || 0,
              irrf: sh.irrf || 0,
              vt: sh.vt || 0,
              cltLoan: sh.cltLoan || 0,
              absences: sh.absences || 0,
              otherDiscounts: sh.otherDiscounts || 0,
              totalDiscounts: sh.totalDiscounts || 0,
              net: sh.net || 0,
              beforeStartDate: shBeforeStart || sh.folhaType !== 'mensal',
              applyToPrediction: false,
              settledCltLoans: [],
              createdAt: todayISO(),
            });
            extraSaved += 1;
          }
        }

        const [hy, hm] = ym.split('-').map(Number);
        if (hy && hm) {
          holYear = hy;
          holMonth = hm - 1;
        }
        closeModal();
        saveAndRender();
        const settledMsg =
          settledCltLoans.length > 0
            ? ` Baixa registrada: ${settledCltLoans.map((s) => `${s.name} (#${s.installmentNumber}/${s.totalInstallments})`).join(', ')}.`
            : '';
        const extraMsg = extraSaved > 0 ? ` (+${extraSaved} folha(s) adicional(is) salva(s) no histórico)` : '';
        UI.toast(
          (isBeforeStart
            ? 'Holerite salvo no histórico mensal (fora do saldo atual).'
            : applyToPrediction
            ? 'Holerite salvo e previsão de recebimento ajustada automaticamente!'
            : 'Holerite salvo no histórico mensal.') + extraMsg + settledMsg,
          'success'
        );
      });
    }

    // CREATE OR EDIT ACCOUNT / SUBACCOUNT
    else if (type === 'account' || type === 'editAccount') {
      const existing = type === 'editAccount' ? state.accounts.find((a) => a.id === targetId) : null;
      const isSub = existing?.isSubaccount;
      const initialBankMeta = existing ? Store.getBankMeta(existing.bankId || existing.bank) : Store.BANK_PRESETS[0];
      const isCustomBank = initialBankMeta.id === 'outro' || initialBankMeta.id === 'custom';

      showModal(`
        <div class="arc-dialog-head">
          <div><h3 class="arc-dialog-title">${existing ? (isSub ? 'Editar subconta' : 'Editar conta') : 'Nova conta bancária'}</h3></div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-acc-form" class="form-grid">
          ${!isSub ? `
            <div class="arc-field form-span-2">
              <label class="arc-label">Tipo de conta</label>
              <select class="arc-select" id="m-acc-type">
                ${['Conta Corrente', 'Conta Digital', 'Conta Poupança', 'Conta Salário', 'Vale Refeição (VR)', 'Vale Alimentação (VA)', 'Benefício (VR/VA)', 'Carteira']
                  .map((t) => `<option ${existing?.type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
              </select>
            </div>
            <div class="arc-field form-span-2" id="m-acc-exclude-payment-wrap" style="padding:10px 12px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle)">
              <label style="display:flex;align-items:flex-start;gap:9px;cursor:pointer;font-size:12.5px;color:var(--text-primary);line-height:1.35">
                <input type="checkbox" id="m-acc-exclude-payment" ${existing?.excludeFromPaymentBalance ? 'checked' : ''} style="margin-top:2px" />
                <span>
                  <strong>Não considerar no Saldo p/ pagamentos</strong>
                  <span style="display:block;font-size:11.5px;color:var(--text-muted);margin-top:2px">Ideal para contas de VA / VR exclusivas para alimentação.</span>
                </span>
              </label>
            </div>
            <div class="arc-field form-span-2">
              <label class="arc-label" id="m-acc-picker-label">Escolha o banco</label>
              <input type="hidden" id="m-acc-bank-id" value="${esc(initialBankMeta.id)}" />
              <div class="bank-picker-grid" id="m-acc-bank-picker">
                ${Store.BANK_PRESETS.map((b) => `
                  <button type="button" class="bank-chip ${initialBankMeta.id === b.id ? 'is-selected' : ''}" data-bank-id="${b.id}" data-bank-name="${esc(b.name)}" data-is-benefit="${b.isBenefit ? '1' : '0'}">
                    ${Store.renderBankLogo(b.id, 24)}
                    <span>${esc(b.name)}</span>
                  </button>
                `).join('')}
              </div>
            </div>
            <div class="arc-field form-span-2" id="m-acc-custom-bank-wrap" style="${isCustomBank ? '' : 'display:none'}">
              <label class="arc-label">Nome da instituição</label>
              <input class="arc-input" id="m-acc-bank-custom" value="${esc(existing?.bank || '')}" placeholder="Ex: Banco Original, Carteira..." />
            </div>
            <div class="arc-field form-span-2">
              <label class="arc-label">Logo personalizada (opcional)</label>
              <input type="hidden" id="m-acc-custom-logo" value="${esc(existing?.customLogo || '')}" />
              <div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--surface-subtle)">
                <div id="m-acc-logo-preview" style="display:inline-flex;align-items:center;justify-content:center;flex-shrink:0">
                  ${Store.renderBankLogo(initialBankMeta.id, 34, existing?.customLogo || '')}
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex:1">
                  <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-m-acc-upload-logo">Anexar imagem</button>
                  <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" id="btn-m-acc-clear-logo" style="${existing?.customLogo ? '' : 'display:none'}">Remover</button>
                </div>
              </div>
            </div>
          ` : ''}
          <div class="arc-field ${!isSub ? 'form-span-2' : ''}">
            <label class="arc-label">${isSub ? 'Nome da subconta' : 'Apelido da conta (opcional)'}</label>
            <input class="arc-input" id="m-acc-name" value="${esc(existing?.name || '')}" placeholder="${isSub ? 'Ex: Caixinha Reserva' : 'Ex: Conta Salário (ou deixe vazio)'}" ${isSub ? 'required' : ''} />
          </div>
          ${isSub ? `
            <div class="arc-field">
              <label class="arc-label">Tipo</label>
              <select class="arc-select" id="m-acc-type">
                ${Array.from(new Set([...Store.getSubaccountModelsForBank(existing.bankId || existing.bank), existing.type].filter(Boolean)))
                  .map((t) => `<option ${existing?.type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
              </select>
            </div>
          ` : ''}
          ${isSub ? `
            <div class="arc-field">
              <label class="arc-label">Saldo bruto no banco (R$)</label>
              <input class="arc-input mono arc-money" id="m-acc-invested" type="text" inputmode="numeric" value="${existing.investedAmount !== undefined && existing.investedAmount !== null ? existing.investedAmount : existing.balance}" placeholder="R$ 0,00" />
            </div>
            <div class="arc-field">
              <label class="arc-label">Disponível para resgate / saldo atual (R$)</label>
              <input class="arc-input mono arc-money" id="m-acc-bal" type="text" inputmode="numeric" value="${existing.balance}" placeholder="R$ 0,00" />
            </div>
            <div class="cal-hint form-span-2" id="m-acc-yield-preview"></div>
            <div class="arc-field form-span-2">
              <label class="arc-label">Meta opcional (R$)</label>
              <input class="arc-input mono arc-money" id="m-acc-goal" type="text" inputmode="numeric" value="${existing.goal || 0}" placeholder="R$ 0,00" />
            </div>
            <div class="arc-field form-span-2">
              <label class="arc-label">Entra como limite de crédito em um cartão?</label>
              <div class="arc-tabs" id="m-acc-limit-toggle" style="width:fit-content">
                <button type="button" class="arc-tab ${!existing.countsAsCardLimit ? 'is-active' : ''}" data-val="no">Não</button>
                <button type="button" class="arc-tab ${existing.countsAsCardLimit ? 'is-active' : ''}" data-val="yes">Sim</button>
              </div>
              <input type="hidden" id="m-acc-counts-limit" value="${existing.countsAsCardLimit ? 'yes' : 'no'}" />
            </div>
            <div class="arc-field form-span-2" id="m-acc-card-wrap" style="${existing.countsAsCardLimit ? '' : 'display:none'}">
              <label class="arc-label" for="m-acc-card">Cartão que recebe este limite</label>
              ${state.cards.length > 0 ? `
                <select class="arc-select" id="m-acc-card">
                  ${state.cards.map((c) => `<option value="${c.id}" ${existing.linkedCardId === c.id ? 'selected' : ''}>${esc(c.name)} (${esc(c.bank)})</option>`).join('')}
                </select>
              ` : `<p style="font-size:12.5px;color:var(--text-muted)">Cadastre primeiro um cartão na aba Cartões para vincular o limite.</p>`}
            </div>
          ` : `
            <div class="arc-field form-span-2">
              <label class="arc-label">Saldo atual (R$)</label>
              <input class="arc-input mono arc-money" id="m-acc-bal" type="text" inputmode="numeric" value="${existing ? existing.balance : 0}" placeholder="R$ 0,00" />
            </div>
          `}
          <div class="arc-dialog-foot form-span-2">
            ${existing ? `<button type="button" class="arc-btn arc-btn-danger arc-btn-sm" id="m-acc-del" style="margin-right:auto">Excluir</button>` : ''}
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">${existing ? 'Salvar' : 'Criar conta'}</button>
          </div>
        </form>
      `, !isSub);

      if (isSub) {
        const invEl = document.getElementById('m-acc-invested');
        const balEl = document.getElementById('m-acc-bal');
        const yieldPreview = document.getElementById('m-acc-yield-preview');
        const syncYieldPreview = () => {
          const gross = UI.parseMoney(invEl.value) || 0;
          const avail = UI.parseMoney(balEl.value) || 0;
          const taxDiff = Store.round2(gross - avail);
          if (taxDiff > 0) {
            yieldPreview.innerHTML = `Juros / taxas descontados no resgate: <strong class="amount-neg tabular">${fmt(taxDiff)}</strong> (somem automaticamente ao resgatar, sem gerar lançamento).`;
          } else if (taxDiff < 0) {
            yieldPreview.innerHTML = `Rendimento líquido disponível para resgate: <strong class="amount-pos tabular">+ ${fmt(Math.abs(taxDiff))}</strong>`;
          } else {
            yieldPreview.textContent = 'Saldo disponível para resgate igual ao saldo bruto (sem taxas retidas).';
          }
        };
        invEl.addEventListener('input', syncYieldPreview);
        balEl.addEventListener('input', syncYieldPreview);
        syncYieldPreview();

        const limHidden = document.getElementById('m-acc-counts-limit');
        const cardWrap = document.getElementById('m-acc-card-wrap');
        document.querySelectorAll('#m-acc-limit-toggle .arc-tab').forEach((btn) => {
          btn.addEventListener('click', () => {
            const val = btn.dataset.val;
            limHidden.value = val;
            document.querySelectorAll('#m-acc-limit-toggle .arc-tab').forEach((b) => b.classList.toggle('is-active', b === btn));
            if (cardWrap) cardWrap.style.display = val === 'yes' ? '' : 'none';
          });
        });
      }

      if (!isSub) {
        const picker = document.getElementById('m-acc-bank-picker');
        const bankIdInput = document.getElementById('m-acc-bank-id');
        const customWrap = document.getElementById('m-acc-custom-bank-wrap');
        const typeSelect = document.getElementById('m-acc-type');
        const pickerLabel = document.getElementById('m-acc-picker-label');
        const isBenefitType = (t) => /(vale|benefício|beneficio|vr|va)/i.test(String(t || ''));

        const syncBankPickerByType = () => {
          const wantBenefit = isBenefitType(typeSelect ? typeSelect.value : '');
          if (pickerLabel) pickerLabel.textContent = wantBenefit ? 'Escolha a bandeira do benefício' : 'Escolha o banco';
          let firstVisible = null;
          let selectedStillVisible = false;
          picker.querySelectorAll('.bank-chip').forEach((chip) => {
            const bid = chip.dataset.bankId;
            const isBen = chip.dataset.isBenefit === '1';
            const show = bid === 'outro' ? true : (wantBenefit ? isBen : !isBen);
            chip.style.display = show ? '' : 'none';
            if (show && !firstVisible) firstVisible = chip;
            if (show && bid === bankIdInput.value) selectedStillVisible = true;
          });
          if (!selectedStillVisible && firstVisible) {
            const bid = firstVisible.dataset.bankId;
            bankIdInput.value = bid;
            picker.querySelectorAll('.bank-chip').forEach((c) => c.classList.toggle('is-selected', c === firstVisible));
            customWrap.style.display = bid === 'outro' ? '' : 'none';
          }
        };

        picker.querySelectorAll('.bank-chip').forEach((chip) => {
          chip.addEventListener('click', () => {
            const bid = chip.dataset.bankId;
            bankIdInput.value = bid;
            picker.querySelectorAll('.bank-chip').forEach((c) => c.classList.toggle('is-selected', c === chip));
            customWrap.style.display = bid === 'outro' ? '' : 'none';
          });
        });

        if (typeSelect) {
          typeSelect.addEventListener('change', syncBankPickerByType);
        }
        syncBankPickerByType();
      }

      if (existing) {
        document.getElementById('m-acc-del').addEventListener('click', () => {
          state.accounts = state.accounts.filter((a) => a.id !== existing.id && a.parentId !== existing.id);
          closeModal();
          saveAndRender();
          UI.toast('Conta removida.');
        });
      }

      document.getElementById('m-acc-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const nickname = document.getElementById('m-acc-name').value.trim();
        let bankId = existing?.bankId || 'outro';
        let bankName = existing?.bank || '';

        if (!isSub) {
          bankId = document.getElementById('m-acc-bank-id').value;
          const preset = Store.BANK_PRESETS.find((b) => b.id === bankId);
          if (bankId === 'outro' || !preset) {
            bankName = document.getElementById('m-acc-bank-custom').value.trim() || nickname || 'Carteira';
          } else {
            bankName = preset.name;
          }
        }

        const data = {
          name: nickname || bankName,
          bank: bankName,
          bankId,
          type: document.getElementById('m-acc-type').value,
          balance: UI.parseMoney(document.getElementById('m-acc-bal').value) || 0,
          excludeFromPaymentBalance: !isSub && Boolean(document.getElementById('m-acc-exclude-payment')?.checked),
          ...(!isSub ? { customLogo: document.getElementById('m-acc-custom-logo')?.value || '' } : {}),
        };
        if (existing) {
          Object.assign(existing, data);
          if (isSub) {
            existing.investedAmount = UI.parseMoney(document.getElementById('m-acc-invested').value) || 0;
            existing.goal = UI.parseMoney(document.getElementById('m-acc-goal').value) || 0;
            const countsLimit = document.getElementById('m-acc-counts-limit').value === 'yes';
            const cardSel = document.getElementById('m-acc-card');
            existing.linkedCardId = countsLimit && cardSel ? cardSel.value : null;
            existing.countsAsCardLimit = Boolean(countsLimit && existing.linkedCardId);
          }
        } else {
          state.accounts.push({ id: Store.uid('acc'), ...data, isSubaccount: false, parentId: null });
        }
        closeModal();
        saveAndRender();
        UI.toast(existing ? 'Conta atualizada.' : 'Conta criada.', 'success');
      });
    }

    // REDEEM SUBACCOUNT -> TRANSFER BACK TO ORIGINAL ACCOUNT
    else if (type === 'redeemSub') {
      const sub = state.accounts.find((a) => a.id === targetId && a.isSubaccount);
      if (!sub) return;
      const parentAcc = state.accounts.find((a) => a.id === sub.parentId) || mainAccounts[0];
      const availableBal = Number(sub.balance) || 0;
      const invested = sub.investedAmount !== undefined && sub.investedAmount !== null ? Number(sub.investedAmount) : availableBal;
      const yieldAmt = Store.round2(availableBal - invested);

      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Resgatar saldo: ${esc(sub.name)}</h3>
            <p class="arc-dialog-desc">Transfere o valor diretamente para a conta principal e registra em Lançamentos.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-redeem-form" class="form-grid">
          <div class="cal-hint form-span-2" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
            <span>Disponível para retirar: <strong class="tabular">${fmt(availableBal)}</strong>${yieldAmt > 0 ? ` (<span class="amount-pos">+ ${fmt(yieldAmt)} juros</span>)` : ''}</span>
            <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" id="m-redeem-all">Resgatar tudo</button>
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor do resgate (R$)</label>
            <input class="arc-input mono arc-money" id="m-redeem-val" type="text" inputmode="numeric" value="${availableBal}" required placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Data</label>
            <input class="arc-input" id="m-redeem-date" type="date" value="${todayISO()}" required />
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Transferir para a conta</label>
            <select class="arc-select" id="m-redeem-dest">
              ${mainAccounts.map((a) => `<option value="${a.id}" ${parentAcc && a.id === parentAcc.id ? 'selected' : ''}>${esc(formatAccountOption(a))}${parentAcc && a.id === parentAcc.id ? ' (Conta original)' : ''}</option>`).join('')}
            </select>
          </div>
          ${sub.countsAsCardLimit && sub.linkedCardId ? `
            <div class="cal-hint form-span-2">
              Esta subconta está vinculada ao limite do cartão <strong>${esc(cardName(sub.linkedCardId))}</strong>. O limite será recalculado automaticamente após o resgate.
            </div>
          ` : ''}
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Confirmar resgate</button>
          </div>
        </form>
      `);

      document.getElementById('m-redeem-all').addEventListener('click', () => {
        document.getElementById('m-redeem-val').value = UI.formatMoneyInput(availableBal);
      });

      document.getElementById('m-redeem-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const amount = UI.parseMoney(document.getElementById('m-redeem-val').value);
        if (amount <= 0) {
          UI.toast('Informe um valor maior que zero.', 'warning');
          return;
        }
        if (amount > availableBal + 0.001) {
          UI.toast(`O valor excede o disponível para retirar (${fmt(availableBal)}).`, 'warning');
          return;
        }
        const destId = document.getElementById('m-redeem-dest').value;
        const destAcc = state.accounts.find((a) => a.id === destId);
        if (!destAcc) return;

        const oldBal = availableBal;
        const newBal = Store.round2(Math.max(0, oldBal - amount));
        sub.balance = newBal;
        sub.investedAmount = newBal <= 0 ? 0 : Store.round2(Math.max(0, invested * (newBal / (oldBal || 1))));
        destAcc.balance = Store.round2((Number(destAcc.balance) || 0) + amount);

        state.transactions.unshift({
          id: Store.uid('tx'),
          type: 'transfer',
          description: `Resgate: ${sub.name}`,
          category: 'Resgate de Subconta',
          amount,
          date: document.getElementById('m-redeem-date').value || todayISO(),
          accountId: sub.id,
          toAccountId: destAcc.id,
        });

        closeModal();
        saveAndRender();
        UI.toast(`Resgate de ${fmt(amount)} transferido para ${destAcc.name}.`, 'success');
      });
    }

    // CREATE SUBACCOUNT
    else if (type === 'subaccount') {
      if (mainAccounts.length === 0) {
        UI.toast('Crie primeiro uma conta principal para vincular uma subconta.', 'warning');
        return;
      }
      const initialParent = mainAccounts.find((a) => a.id === targetId) || mainAccounts[0];
      const initialModels = Store.getSubaccountModelsForBank(initialParent.bankId || initialParent.bank);
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Nova Subconta</h3>
            <p class="arc-dialog-desc">Fica vinculada ao banco escolhido, isolada do saldo para pagamentos, e pode somar como limite no cartão.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-sub-form" class="form-grid">
          <div class="arc-field form-span-2">
            <label class="arc-label">Banco original</label>
            <select class="arc-select" id="m-sub-parent">
              ${mainAccounts.map((a) => `<option value="${a.id}" ${a.id === initialParent.id ? 'selected' : ''}>${esc(formatAccountOption(a))}</option>`).join('')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Nome</label>
            <input class="arc-input" id="m-sub-name" placeholder="Ex: Reserva, Mais Limite..." required />
          </div>
          <div class="arc-field">
            <label class="arc-label" id="m-sub-type-label">Modelo (${esc(initialParent.bank)})</label>
            <select class="arc-select" id="m-sub-type">
              ${initialModels.map((m) => `<option value="${esc(m)}">${esc(m)}</option>`).join('')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Saldo inicial (R$)</label>
            <input class="arc-input mono arc-money" id="m-sub-bal" type="text" inputmode="numeric" value="0" placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Meta opcional (R$)</label>
            <input class="arc-input mono arc-money" id="m-sub-goal" type="text" inputmode="numeric" placeholder="R$ 0,00" />
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Entra como limite de crédito em um cartão?</label>
            <div class="arc-tabs" id="m-sub-limit-toggle" style="width:fit-content">
              <button type="button" class="arc-tab is-active" data-val="no">Não</button>
              <button type="button" class="arc-tab" data-val="yes">Sim</button>
            </div>
            <input type="hidden" id="m-sub-counts-limit" value="no" />
          </div>
          <div class="arc-field form-span-2" id="m-sub-card-wrap" style="display:none">
            <label class="arc-label" for="m-sub-card">Cartão que recebe este limite</label>
            ${state.cards.length > 0 ? `
              <select class="arc-select" id="m-sub-card">
                ${state.cards.map((c) => `<option value="${c.id}">${esc(c.name)} (${esc(c.bank)})</option>`).join('')}
              </select>
            ` : `<p style="font-size:12.5px;color:var(--text-muted)">Cadastre primeiro um cartão na aba Cartões para vincular o limite.</p>`}
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Criar subconta</button>
          </div>
        </form>
      `);

      const subParentSel = document.getElementById('m-sub-parent');
      const subTypeSel = document.getElementById('m-sub-type');
      const subTypeLbl = document.getElementById('m-sub-type-label');
      const subLimHidden = document.getElementById('m-sub-counts-limit');
      const subCardWrap = document.getElementById('m-sub-card-wrap');

      const setModalLimitYesNo = (val) => {
        subLimHidden.value = val;
        document.querySelectorAll('#m-sub-limit-toggle .arc-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.val === val));
        if (subCardWrap) subCardWrap.style.display = val === 'yes' ? '' : 'none';
      };

      const syncModalSubModels = () => {
        const parent = state.accounts.find((a) => a.id === subParentSel.value);
        const models = Store.getSubaccountModelsForBank(parent ? parent.bankId || parent.bank : 'outro');
        subTypeSel.innerHTML = models.map((m) => `<option value="${esc(m)}">${esc(m)}</option>`).join('');
        if (subTypeLbl && parent) subTypeLbl.textContent = `Modelo (${parent.bank})`;
      };

      subParentSel.addEventListener('change', syncModalSubModels);
      subTypeSel.addEventListener('change', () => {
        if (/limite|cartão/i.test(subTypeSel.value)) setModalLimitYesNo('yes');
      });

      document.querySelectorAll('#m-sub-limit-toggle .arc-tab').forEach((btn) => {
        btn.addEventListener('click', () => setModalLimitYesNo(btn.dataset.val));
      });

      document.getElementById('m-sub-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const pid = subParentSel.value;
        const parent = state.accounts.find((a) => a.id === pid);
        const countsLimit = subLimHidden.value === 'yes';
        const cardSel = document.getElementById('m-sub-card');
        const linkedCardId = countsLimit && cardSel ? cardSel.value : null;
        const initBal = UI.parseMoney(document.getElementById('m-sub-bal').value) || 0;
        state.accounts.push({
          id: Store.uid('sub'),
          name: document.getElementById('m-sub-name').value.trim(),
          bank: parent ? parent.bank : 'Banco',
          bankId: parent ? parent.bankId : 'outro',
          type: subTypeSel.value,
          balance: initBal,
          investedAmount: initBal,
          goal: UI.parseMoney(document.getElementById('m-sub-goal').value) || 0,
          isSubaccount: true,
          parentId: pid,
          countsAsCardLimit: Boolean(countsLimit && linkedCardId),
          linkedCardId,
        });
        closeModal();
        saveAndRender();
        UI.toast(
          countsLimit && linkedCardId
            ? 'Subconta criada e somada ao limite do cartão.'
            : 'Subconta criada.',
          'success'
        );
      });
    }

    // CREATE OR EDIT CREDIT CARD
    else if (type === 'card' || type === 'editCard') {
      const existing = type === 'editCard' ? state.cards.find((c) => c.id === targetId) : null;
      const initialCardBank = existing ? Store.getBankMeta(existing.bankId || existing.bank) : Store.BANK_PRESETS[0];
      const isCustomCardBank = initialCardBank.id === 'outro' || initialCardBank.id === 'custom';

      showModal(`
        <div class="arc-dialog-head">
          <div><h3 class="arc-dialog-title">${existing ? 'Editar cartão de crédito' : 'Novo cartão de crédito'}</h3></div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-card-form" class="form-grid">
          <div class="arc-field form-span-2">
            <label class="arc-label">Banco / Emissor</label>
            <input type="hidden" id="m-c-bank-id" value="${esc(initialCardBank.id)}" />
            <div class="bank-picker-grid" id="m-c-bank-picker">
              ${Store.BANK_PRESETS.map((b) => `
                <button type="button" class="bank-chip ${initialCardBank.id === b.id ? 'is-selected' : ''}" data-bank-id="${b.id}" data-bank-name="${esc(b.name)}">
                  ${Store.renderBankLogo(b.id, 24)}
                  <span>${esc(b.name)}</span>
                </button>
              `).join('')}
            </div>
          </div>
          <div class="arc-field form-span-2" id="m-c-custom-bank-wrap" style="${isCustomCardBank ? '' : 'display:none'}">
            <label class="arc-label">Nome do banco / emissor</label>
            <input class="arc-input" id="m-c-bank-custom" value="${esc(existing?.bank || '')}" placeholder="Ex: Will Bank, Neon..." />
          </div>
          <div class="arc-field">
            <label class="arc-label">Nome / Apelido do cartão (opcional)</label>
            <input class="arc-input" id="m-c-name" value="${esc(existing?.name || '')}" placeholder="Ex: Ultravioleta (ou deixe vazio)" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Últimos 4 dígitos</label>
            <input class="arc-input mono" id="m-c-last4" maxlength="4" value="${esc(existing?.last4 || '0000')}" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Limite total (R$)</label>
            <input class="arc-input mono arc-money" id="m-c-limit" type="text" inputmode="numeric" value="${existing ? existing.limit : ''}" required placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Fechamento / Vencimento (dias)</label>
            <div style="display:flex;gap:8px">
              <input class="arc-input" id="m-c-close" type="number" min="1" max="31" value="${existing ? existing.closingDay : 15}" required placeholder="Fech." />
              <input class="arc-input" id="m-c-due" type="number" min="1" max="31" value="${existing ? existing.dueDay : 22}" required placeholder="Venc." />
            </div>
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Vínculo com banco no Finora</label>
            <select class="arc-select" id="m-c-linked-acc">
              <option value="" ${!existing?.linkedAccountId ? 'selected' : ''}>Cartão avulso (sem vínculo a banco)</option>
              ${mainAccounts.map((a) => `<option value="${a.id}" ${existing?.linkedAccountId === a.id ? 'selected' : ''}>Vinculado a: ${esc(formatAccountOption(a))}</option>`).join('')}
            </select>
            <span class="arc-helper">Quando vinculado, o Open Finance reconhece este cartão automaticamente no card do banco.</span>
          </div>
          <div class="arc-dialog-foot form-span-2">
            ${existing ? `<button type="button" class="arc-btn arc-btn-danger arc-btn-sm" id="m-card-del" style="margin-right:auto">Excluir cartão</button>` : ''}
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">${existing ? 'Salvar configurações' : 'Adicionar cartão'}</button>
          </div>
        </form>
      `, true);

      if (existing) {
        document.getElementById('m-card-del').addEventListener('click', () => {
          state.cards = state.cards.filter((c) => c.id !== existing.id);
          closeModal();
          saveAndRender();
          UI.toast('Cartão removido.');
        });
      }

      const cPicker = document.getElementById('m-c-bank-picker');
      const cBankIdInput = document.getElementById('m-c-bank-id');
      const cCustomWrap = document.getElementById('m-c-custom-bank-wrap');
      cPicker.querySelectorAll('.bank-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          const bid = chip.dataset.bankId;
          cBankIdInput.value = bid;
          cPicker.querySelectorAll('.bank-chip').forEach((c) => c.classList.toggle('is-selected', c === chip));
          cCustomWrap.style.display = bid === 'outro' ? '' : 'none';
        });
      });

      document.getElementById('m-card-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const bankId = cBankIdInput.value;
        const preset = Store.BANK_PRESETS.find((b) => b.id === bankId);
        const bankName =
          bankId === 'outro' || !preset
            ? document.getElementById('m-c-bank-custom').value.trim() || 'Cartão'
            : preset.name;
        const cardNick = document.getElementById('m-c-name').value.trim();
        const linkedAccountId = document.getElementById('m-c-linked-acc')?.value || '';
        const data = {
          name: cardNick || bankName,
          bank: bankName,
          bankId,
          linkedAccountId: linkedAccountId || null,
          last4: document.getElementById('m-c-last4').value.trim(),
          limit: UI.parseMoney(document.getElementById('m-c-limit').value),
          closingDay: Number(document.getElementById('m-c-close').value),
          dueDay: Number(document.getElementById('m-c-due').value),
        };
        if (existing) Object.assign(existing, data);
        else state.cards.push({ id: Store.uid('card'), ...data, purchases: [] });
        closeModal();
        saveAndRender();
        UI.toast(existing ? 'Configurações do cartão atualizadas.' : 'Cartão adicionado.', 'success');
      });
    }

    // CARD PURCHASE (with purchase date -> automatic billing invoice month OR explicit target invoice)
    else if (type === 'cardPurchase') {
      const card = state.cards.find((c) => c.id === targetId);
      if (!card) return;
      const defaultDate = todayISO();
      const hasForcedYM = Boolean(extra && /^\d{4}-\d{2}$/.test(String(extra)));
      const initialYM = hasForcedYM ? String(extra) : Store.getPurchaseBillingYM(defaultDate, card.closingDay, card.dueDay);
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Lançar na fatura: ${esc(card.name)}</h3>
            <p class="arc-dialog-desc">Fechamento dia ${card.closingDay} · Vencimento dia ${card.dueDay}</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-cp-form" class="form-grid">
          <div class="arc-field form-span-2">
            <label class="arc-label">Descrição</label>
            <input class="arc-input" id="m-cp-desc" placeholder="Ex: Spotify, Mercado, Monitor..." required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor da parcela / mês (R$)</label>
            <input class="arc-input mono arc-money" id="m-cp-val" type="text" inputmode="numeric" required placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Fatura de destino</label>
            <input class="arc-input" id="m-cp-billing-ym" type="month" value="${initialYM}" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Data da compra / cobrança</label>
            <input class="arc-input" id="m-cp-date" type="date" value="${defaultDate}" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Modalidade</label>
            <select class="arc-select" id="m-cp-mode">
              <option value="single">À vista</option>
              <option value="installments">Parcelada</option>
              <option value="recurring">Compra recorrente (assinatura)</option>
              <option value="full_invoice">Valor cheio da fatura (avulso)</option>
            </select>
          </div>
          <div class="arc-field" id="m-cp-inst-wrap" style="display:none">
            <label class="arc-label">Número de parcelas</label>
            <input class="arc-input" id="m-cp-inst" type="number" min="2" max="48" value="3" placeholder="Ex: 6" />
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Categoria</label>
            <select class="arc-select" id="m-cp-cat">
              ${renderCategoryOptionsHtml('Compras', 'expense')}
            </select>
          </div>
          <div class="arc-field form-span-2" id="m-cp-inst-breakdown-wrap" style="display:none">
            <div class="inst-breakdown-box">
              <div class="inst-breakdown-head">
                <span style="font-size:12.5px;font-weight:600;color:var(--foreground)">Detalhamento das parcelas na fatura</span>
                <span style="font-size:11.5px;color:var(--text-muted)">Edite descrição, valor ou mês da fatura</span>
              </div>
              <div class="inst-breakdown-list" id="m-cp-inst-list"></div>
            </div>
          </div>
          <div class="cal-hint form-span-2" id="m-cp-billing-preview">
            Este lançamento entra diretamente na fatura de <strong>${formatYMName(initialYM)}</strong>.
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Lançar na fatura</button>
          </div>
        </form>
      `, true);

      const cpDateEl = document.getElementById('m-cp-date');
      const cpBillingYmEl = document.getElementById('m-cp-billing-ym');
      const cpModeEl = document.getElementById('m-cp-mode');
      const cpDescEl = document.getElementById('m-cp-desc');
      const cpValEl = document.getElementById('m-cp-val');
      const cpInstEl = document.getElementById('m-cp-inst');
      const cpInstWrap = document.getElementById('m-cp-inst-wrap');
      const cpInstBreakWrap = document.getElementById('m-cp-inst-breakdown-wrap');
      const cpInstList = document.getElementById('m-cp-inst-list');
      const cpPreview = document.getElementById('m-cp-billing-preview');
      let manualBillingYM = hasForcedYM;

      const renderCpInstallments = () => {
        if (!cpInstBreakWrap || !cpInstList) return;
        const mode = cpModeEl.value;
        if (mode !== 'installments') {
          cpInstBreakWrap.style.display = 'none';
          cpInstList.innerHTML = '';
          return;
        }
        const n = Math.max(2, Math.min(48, parseInt(cpInstEl.value, 10) || 2));
        cpInstBreakWrap.style.display = '';
        const baseDesc = cpDescEl.value.trim() || 'Compra';
        const baseAmt = UI.parseMoney(cpValEl.value) || 0;
        const baseYm = cpBillingYmEl.value || initialYM;
        const [by, bm] = baseYm.split('-').map(Number);
        const rows = [];
        for (let i = 1; i <= n; i += 1) {
          const totalM = (by * 12 + (bm - 1)) + (i - 1);
          const ty = Math.floor(totalM / 12);
          const tm = ((totalM % 12) + 12) % 12;
          const rowYm = `${ty}-${String(tm + 1).padStart(2, '0')}`;
          rows.push(`
            <div class="inst-breakdown-row" data-idx="${i}">
              <input class="arc-input cp-row-desc" type="text" value="${esc(`(${i}/${n}) ${baseDesc}`)}" aria-label="Descrição parcela ${i}" />
              <input class="arc-input mono arc-money cp-row-val" type="text" inputmode="numeric" value="${UI.formatMoneyInput(baseAmt)}" aria-label="Valor parcela ${i}" />
              <input class="arc-input cp-row-ym" type="month" value="${rowYm}" aria-label="Fatura parcela ${i}" />
            </div>
          `);
        }
        cpInstList.innerHTML = rows.join('');
      };

      const updateBillingPreview = (fromDateChange = false) => {
        if (fromDateChange && !manualBillingYM) {
          cpBillingYmEl.value = Store.getPurchaseBillingYM(cpDateEl.value, card.closingDay, card.dueDay);
        }
        const ym = cpBillingYmEl.value || Store.getPurchaseBillingYM(cpDateEl.value, card.closingDay, card.dueDay);
        const mode = cpModeEl.value;
        cpInstWrap.style.display = mode === 'installments' ? '' : 'none';
        if (mode === 'full_invoice' && !cpDescEl.value.trim()) {
          cpDescEl.value = `Valor cheio da fatura (${formatYMName(ym)})`;
        }
        if (mode === 'recurring') {
          cpPreview.innerHTML = `Esta assinatura começa na fatura de <strong>${formatYMName(ym)}</strong> e se repete todo mês.`;
        } else if (mode === 'installments') {
          const n = Math.max(2, Number(cpInstEl.value) || 2);
          cpPreview.innerHTML = `A 1ª de ${n} parcelas entra na fatura de <strong>${formatYMName(ym)}</strong> (você pode ajustar cada parcela acima).`;
        } else if (mode === 'full_invoice') {
          cpPreview.innerHTML = `Lançamento avulso do valor cheio na fatura de <strong>${formatYMName(ym)}</strong>.`;
        } else {
          cpPreview.innerHTML = `Este lançamento entra na fatura de <strong>${formatYMName(ym)}</strong>.`;
        }
        renderCpInstallments();
      };

      cpDateEl.addEventListener('change', () => updateBillingPreview(true));
      cpBillingYmEl.addEventListener('change', () => {
        manualBillingYM = true;
        updateBillingPreview(false);
      });
      cpModeEl.addEventListener('change', () => updateBillingPreview(false));
      cpInstEl.addEventListener('input', () => updateBillingPreview(false));
      cpDescEl.addEventListener('input', renderCpInstallments);
      cpValEl.addEventListener('input', renderCpInstallments);

      document.getElementById('m-cp-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const mode = cpModeEl.value;
        const purchaseDate = cpDateEl.value || todayISO();
        const billingMonth = cpBillingYmEl.value || Store.getPurchaseBillingYM(purchaseDate, card.closingDay, card.dueDay);
        const cat = document.getElementById('m-cp-cat').value.trim() || 'Compras';
        card.purchases = card.purchases || [];

        if (mode === 'installments' && cpInstList) {
          const rows = Array.from(cpInstList.querySelectorAll('.inst-breakdown-row'));
          const totalN = rows.length || Math.max(2, Number(cpInstEl.value) || 2);
          rows.forEach((row, idx) => {
            const rowDesc = row.querySelector('.cp-row-desc')?.value.trim() || `(${idx + 1}/${totalN}) ${cpDescEl.value.trim()}`;
            const rowVal = UI.parseMoney(row.querySelector('.cp-row-val')?.value) || 0;
            const rowYm = row.querySelector('.cp-row-ym')?.value || billingMonth;
            if (rowVal <= 0) return;
            card.purchases.unshift({
              id: Store.uid('cp'),
              description: rowDesc,
              amount: rowVal,
              date: purchaseDate,
              billingMonth: rowYm,
              recurring: false,
              totalInstallments: 1,
              installments: `${idx + 1}/${totalN}`,
              category: cat,
            });
          });
        } else {
          card.purchases.unshift({
            id: Store.uid('cp'),
            description: cpDescEl.value.trim() || `Fatura ${formatYMName(billingMonth)}`,
            amount: UI.parseMoney(cpValEl.value),
            date: purchaseDate,
            billingMonth,
            recurring: mode === 'recurring',
            totalInstallments: 1,
            installments: mode === 'recurring' ? 'Recorrente' : mode === 'full_invoice' ? 'Fatura cheia' : 'À vista',
            category: cat,
          });
        }
        const [by, bm] = billingMonth.split('-').map(Number);
        if (by && bm) {
          cardYear = by;
          cardMonth = bm - 1;
        }
        closeModal();
        saveAndRender();
        UI.toast(
          mode === 'installments'
            ? `Parcelas lançadas a partir da fatura de ${formatYMName(billingMonth)}.`
            : `Lançamento adicionado à fatura de ${formatYMName(billingMonth)}.`,
          'success'
        );
      });
    }

    // CREATE OR EDIT DEBT
    else if (type === 'debt' || type === 'editDebt') {
      const existing = type === 'editDebt' ? state.debts.find((d) => d.id === targetId) : null;
      const cltIncomes = state.incomes.filter((i) => i.type === 'CLT');
      const initialMode = existing?.isCltLoan
        ? 'clt'
        : existing?.isInstallmentDebt || (!existing)
          ? 'installment'
          : 'ext';
      const initialTotalInst = Math.max(1, Math.min(120, Number(existing?.totalInstallments) || 12));
      const initialPaidSet = existing && (existing.isCltLoan || existing.isInstallmentDebt)
        ? (existing.isCltLoan ? getCltPaidSet(existing) : new Set(Array.isArray(existing.paidInstallmentNumbers) ? existing.paidInstallmentNumbers : []))
        : new Set();
      const rawStart = String((state.user && state.user.startMonth) || '').trim();
      const startIsoDate = rawStart ? (rawStart.length === 7 ? `${rawStart}-01` : rawStart.slice(0, 10)) : '';

      const findMatchingTxForInstallment = (ym, instVal, debtId) => {
        if (!ym || !instVal || instVal <= 0) return null;
        return (state.transactions || []).find((tx) => {
          if (!tx || tx.type !== 'expense' || !tx.date) return false;
          if (!String(tx.date).startsWith(ym)) return false;
          if (Math.abs((Number(tx.amount) || 0) - instVal) >= 0.01) return false;
          if (debtId && tx.debtId === debtId) return true;
          if (tx.debtId && tx.debtId !== debtId) return false;
          return true;
        }) || null;
      };

      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">${existing ? 'Editar dívida / consignado' : 'Nova Dívida ou Empréstimo'}</h3>
            <p class="arc-dialog-desc">Informe valor da parcela, quantidade e data da 1ª parcela para calcular tudo e marcar as já pagas.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-debt-form" class="form-grid">
          <div class="arc-field form-span-2">
            <label class="arc-label">Tipo</label>
            <select class="arc-select" id="m-d-type">
              <option value="installment" ${initialMode === 'installment' ? 'selected' : ''}>Dívida parcelada (empréstimo, acordo, financiamento)</option>
              <option value="ext" ${initialMode === 'ext' ? 'selected' : ''}>Dívida avulsa / sem parcelas fixas (Serasa, aberto)</option>
              <option value="clt" ${initialMode === 'clt' ? 'selected' : ''}>Empréstimo CLT (desconto em folha)</option>
            </select>
          </div>

          <div class="arc-field">
            <label class="arc-label">Nome</label>
            <input class="arc-input" id="m-d-name" value="${esc(existing?.name || '')}" placeholder="Ex: Empréstimo / Acordo / Consignado" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Credor / Banco</label>
            <input class="arc-input" id="m-d-cred" value="${esc(existing?.creditor || '')}" placeholder="Ex: Santander, Pan, Inter..." required />
          </div>

          <!-- Shared installment fields (both Dívida parcelada and Empréstimo CLT) -->
          <div class="arc-field m-d-inst-shared" style="${initialMode === 'ext' ? 'display:none' : ''}">
            <label class="arc-label">Valor da parcela (R$)</label>
            <input class="arc-input mono arc-money" id="m-d-inst" type="text" inputmode="numeric" value="${existing ? existing.monthlyInstallment || '' : ''}" placeholder="R$ 0,00" ${initialMode !== 'ext' ? 'required' : ''} />
          </div>
          <div class="arc-field m-d-inst-shared" style="${initialMode === 'ext' ? 'display:none' : ''}">
            <label class="arc-label">Quantidade de parcelas</label>
            <input class="arc-input tabular" id="m-d-total-inst" type="number" min="1" max="120" step="1" value="${initialTotalInst}" ${initialMode !== 'ext' ? 'required' : ''} />
          </div>
          <div class="arc-field m-d-clt-only" style="${initialMode === 'clt' ? '' : 'display:none'}">
            <label class="arc-label">Início do contrato</label>
            <input class="arc-input" id="m-d-contract-start" type="date" value="${esc(existing?.contractStartDate || todayISO())}" />
          </div>
          <div class="arc-field m-d-inst-shared" style="${initialMode === 'ext' ? 'display:none' : ''}">
            <label class="arc-label">Vencimento da 1ª parcela</label>
            <input class="arc-input" id="m-d-first-date" type="date" value="${esc(existing?.firstInstallmentDate || todayISO())}" />
          </div>
          <div class="arc-field m-d-parcel-only" style="${initialMode === 'installment' ? '' : 'display:none'}">
            <label class="arc-label">Conta de pagamento</label>
            <select class="arc-select" id="m-d-parcel-acc">
              <option value="">Escolher ao pagar</option>
              ${state.accounts.filter((a) => !a.isSubaccount).map((a) => `<option value="${a.id}" ${existing?.sourceAccountId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
            </select>
          </div>
          <div class="arc-field form-span-2 m-d-clt-only" style="${initialMode === 'clt' ? '' : 'display:none'}">
            <label class="arc-label">Empresa CLT (desconto em folha)</label>
            <select class="arc-select" id="m-d-inc">
              ${cltIncomes.map((i) => `<option value="${i.id}" data-comp="${esc(i.company)}" ${existing?.incomeId === i.id ? 'selected' : ''}>${esc(i.company)}</option>`).join('') || '<option value="">Nenhuma CLT cadastrada</option>'}
            </select>
          </div>

          <div class="arc-field form-span-2 m-d-inst-shared" style="${initialMode === 'ext' ? 'display:none' : ''}">
            <div class="clt-summary-bar" id="m-d-clt-summary">
              <div class="clt-summary-item">
                <span class="clt-summary-label">Total calculado</span>
                <span class="clt-summary-val tabular" id="m-d-sum-total">R$ 0,00</span>
              </div>
              <div class="clt-summary-item">
                <span class="clt-summary-label">Já pago</span>
                <span class="clt-summary-val tabular" id="m-d-sum-paid" style="color:var(--success)">0/12 · R$ 0,00</span>
              </div>
              <div class="clt-summary-item">
                <span class="clt-summary-label">Restante</span>
                <span class="clt-summary-val tabular" id="m-d-sum-rem">R$ 0,00</span>
              </div>
            </div>
          </div>

          <div class="arc-field form-span-2 m-d-inst-shared" style="${initialMode === 'ext' ? 'display:none' : ''}">
            <div class="clt-timeline-box">
              <div class="clt-timeline-head">
                <span style="font-size:12px;font-weight:500;color:var(--foreground)">Parcelas <span style="color:var(--text-muted);font-weight:400">(marque as já pagas)</span></span>
                <div style="display:flex;gap:6px">
                  <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" id="m-d-mark-past" style="height:24px;font-size:11.5px;padding:0 8px">Marcar até hoje</button>
                  <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" id="m-d-clear-paid" style="height:24px;font-size:11.5px;padding:0 8px">Limpar</button>
                </div>
              </div>
              <div id="m-d-clt-timeline" style="max-height:220px;overflow-y:auto;display:flex;flex-direction:column;gap:4px"></div>
            </div>
          </div>

          <!-- External debt fields (avulsa) -->
          <div class="arc-field m-d-ext-only" style="${initialMode === 'ext' ? '' : 'display:none'}">
            <label class="arc-label">Valor original (R$)</label>
            <input class="arc-input mono arc-money" id="m-d-orig" type="text" inputmode="numeric" value="${existing ? existing.originalAmount : ''}" ${initialMode === 'ext' ? 'required' : ''} placeholder="R$ 0,00" />
          </div>
          <div class="arc-field m-d-ext-only" style="${initialMode === 'ext' ? '' : 'display:none'}">
            <label class="arc-label">Valor atual (R$)</label>
            <input class="arc-input mono arc-money" id="m-d-curr" type="text" inputmode="numeric" value="${existing ? existing.currentAmount : ''}" ${initialMode === 'ext' ? 'required' : ''} placeholder="R$ 0,00" />
          </div>
          <div class="arc-field form-span-2 m-d-ext-only" style="${initialMode === 'ext' ? '' : 'display:none'}">
            <label class="arc-label">Situação / Decisão atual</label>
            <select class="arc-select" id="m-d-status">
              ${['Em dia', 'Pensando', 'Vou renegociar', 'Futuramente renegocio', 'Em dia (desconto em folha)', 'Quitada'].map((st) => `<option ${existing?.status === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>

          <div class="arc-field form-span-2 m-d-ext-only" style="${initialMode === 'ext' ? '' : 'display:none'}">
            <div style="padding:12px;border-radius:12px;background:var(--surface-subtle);border:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:10px">
              <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:500;color:var(--foreground);cursor:pointer">
                <input type="checkbox" id="m-d-ext-predict" ${existing?.autoPredict ? 'checked' : ''} />
                <span>Gerar previsão mensal de pagamento/transferência em Lançamentos</span>
              </label>
              <div id="m-d-ext-predict-fields" class="form-grid" style="${existing?.autoPredict ? '' : 'display:none'}">
                <div class="arc-field">
                  <label class="arc-label">Valor da parcela mensal (R$)</label>
                  <input class="arc-input mono arc-money" id="m-d-ext-inst" type="text" inputmode="numeric" value="${existing && !existing.isCltLoan ? existing.monthlyInstallment || '' : ''}" placeholder="R$ 0,00" />
                </div>
                <div class="arc-field">
                  <label class="arc-label">Dia de vencimento</label>
                  <input class="arc-input tabular" id="m-d-ext-due" type="number" min="1" max="31" value="${existing?.dueDay || 10}" />
                </div>
                <div class="arc-field form-span-2">
                  <label class="arc-label">Forma de pagamento prevista</label>
                  <select class="arc-select" id="m-d-ext-method">
                    <option value="transfer_pay" ${(existing?.paymentMethod || 'transfer_pay') === 'transfer_pay' ? 'selected' : ''}>Transferência de outra conta (Conta X → Conta Y / Banco)</option>
                    <option value="direct" ${existing?.paymentMethod === 'direct' ? 'selected' : ''}>Débito direto em conta (Conta X)</option>
                  </select>
                </div>
                <div class="arc-field">
                  <label class="arc-label" id="m-d-ext-src-label">Conta de origem (Conta X)</label>
                  <select class="arc-select" id="m-d-ext-src">
                    <option value="">Escolher ao confirmar</option>
                    ${state.accounts.filter((a) => !a.isSubaccount).map((a) => `<option value="${a.id}" ${existing?.sourceAccountId === a.id ? 'selected' : ''}>${esc(a.name)} (${fmt(a.balance)})</option>`).join('')}
                  </select>
                </div>
                <div class="arc-field" id="m-d-ext-dst-wrap" style="${(existing?.paymentMethod || 'transfer_pay') === 'transfer_pay' ? '' : 'display:none'}">
                  <label class="arc-label">Conta destino (Conta Y)</label>
                  <select class="arc-select" id="m-d-ext-dst">
                    <option value="">Outro banco externo / Pix</option>
                    ${state.accounts.filter((a) => !a.isSubaccount).map((a) => `<option value="${a.id}" ${existing?.destAccountId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
                  </select>
                </div>
                <div class="arc-field form-span-2">
                  <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--text-secondary);cursor:pointer">
                    <input type="checkbox" id="m-d-ext-biz" ${existing?.businessDaysOnly ? 'checked' : ''} />
                    <span>Considerar apenas dias úteis (antecipa para o dia útil anterior se cair no fim de semana)</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div class="arc-dialog-foot form-span-2">
            ${existing ? `<button type="button" class="arc-btn arc-btn-danger arc-btn-sm" id="m-debt-del" style="margin-right:auto">Excluir</button>` : ''}
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar</button>
          </div>
        </form>
      `);

      const typeEl = document.getElementById('m-d-type');
      const instEl = document.getElementById('m-d-inst');
      const totalInstEl = document.getElementById('m-d-total-inst');
      const firstDateEl = document.getElementById('m-d-first-date');
      const origEl = document.getElementById('m-d-orig');
      const currEl = document.getElementById('m-d-curr');
      const extPredictChk = document.getElementById('m-d-ext-predict');
      const extPredictFields = document.getElementById('m-d-ext-predict-fields');
      const extMethodEl = document.getElementById('m-d-ext-method');
      const extDstWrap = document.getElementById('m-d-ext-dst-wrap');
      const timelineEl = document.getElementById('m-d-clt-timeline');
      const sumTotalEl = document.getElementById('m-d-sum-total');
      const sumPaidEl = document.getElementById('m-d-sum-paid');
      const sumRemEl = document.getElementById('m-d-sum-rem');
      const paidSet = new Set(initialPaidSet);

      const syncExtPredictUi = () => {
        if (!extPredictChk || !extPredictFields) return;
        extPredictFields.style.display = extPredictChk.checked ? '' : 'none';
        if (extDstWrap && extMethodEl) {
          extDstWrap.style.display = extMethodEl.value === 'transfer_pay' ? '' : 'none';
        }
      };
      if (extPredictChk) extPredictChk.addEventListener('change', syncExtPredictUi);
      if (extMethodEl) extMethodEl.addEventListener('change', syncExtPredictUi);
      syncExtPredictUi();

      const getModalTotalInst = () => {
        const n = parseInt(totalInstEl.value, 10);
        return Number.isFinite(n) ? Math.max(1, Math.min(120, n)) : 1;
      };

      const renderModalCltTimeline = () => {
        const totalInst = getModalTotalInst();
        const instVal = UI.parseMoney(instEl.value) || 0;
        const firstIso = firstDateEl.value || '';
        const mode = typeEl.value;

        for (const n of Array.from(paidSet)) {
          if (n < 1 || n > totalInst) paidSet.delete(n);
        }

        const totalVal = Store.round2(instVal * totalInst);
        const paidCount = paidSet.size;
        const paidVal = Store.round2(instVal * paidCount);
        const remVal = Store.round2(Math.max(0, totalVal - paidVal));

        if (sumTotalEl) sumTotalEl.textContent = fmt(totalVal);
        if (sumPaidEl) sumPaidEl.textContent = `${paidCount}/${totalInst} · ${fmt(paidVal)}`;
        if (sumRemEl) sumRemEl.textContent = fmt(remVal);

        if (!timelineEl) return;
        const rows = [];
        for (let i = 1; i <= totalInst; i += 1) {
          const info = addMonthsToIsoDate(firstIso, i - 1);
          const isPaid = paidSet.has(i);
          const ym = info.iso ? info.iso.slice(0, 7) : '';
          const isHistorical = Boolean(mode === 'installment' && startIsoDate && info.iso && info.iso < startIsoDate);
          const matchedTx = mode === 'installment' ? findMatchingTxForInstallment(ym, instVal, existing?.id) : null;
          rows.push(`
            <label class="clt-inst-row" data-inst-num="${i}" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:8px;border:1px solid ${isPaid ? 'var(--border-strong, var(--border-subtle))' : 'var(--border-subtle)'};background:${isPaid ? 'var(--surface-subtle)' : 'var(--surface)'};cursor:pointer;font-size:12.5px">
              <div style="display:flex;align-items:center;gap:8px;min-width:0">
                <input type="checkbox" class="clt-inst-chk" data-inst-num="${i}" ${isPaid ? 'checked' : ''} style="cursor:pointer;flex-shrink:0" />
                <strong class="tabular" style="white-space:nowrap">(${i}/${totalInst})</strong>
                <span style="color:var(--text-secondary);white-space:nowrap">${esc(info.fullBr || info.label || `Parcela ${i}`)}</span>
                ${matchedTx ? '<span class="arc-badge arc-badge-info" style="height:18px;font-size:10px">Concilia existente</span>' : (isHistorical ? '<span class="arc-badge" style="height:18px;font-size:10px">Histórico</span>' : '')}
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
                <span class="tabular" style="font-weight:600">${instVal > 0 ? fmt(instVal) : 'R$ 0,00'}</span>
                <span style="font-size:11px;font-weight:600;color:${isPaid ? 'var(--success)' : 'var(--text-muted)'}">${isPaid ? 'Paga' : 'Em aberto'}</span>
              </div>
            </label>
          `);
        }
        timelineEl.innerHTML = rows.join('');
      };

      const syncDebtTypeUi = () => {
        const mode = typeEl.value;
        const isClt = mode === 'clt';
        const isInstallment = mode === 'installment';
        const isExt = mode === 'ext';
        document.querySelectorAll('.m-d-inst-shared').forEach((el) => {
          el.style.display = isExt ? 'none' : '';
        });
        document.querySelectorAll('.m-d-clt-only').forEach((el) => {
          el.style.display = isClt ? '' : 'none';
        });
        document.querySelectorAll('.m-d-parcel-only').forEach((el) => {
          el.style.display = isInstallment ? '' : 'none';
        });
        document.querySelectorAll('.m-d-ext-only').forEach((el) => {
          el.style.display = isExt ? '' : 'none';
        });
        instEl.required = !isExt;
        totalInstEl.required = !isExt;
        origEl.required = isExt;
        currEl.required = isExt;
        if (!isExt) renderModalCltTimeline();
      };

      typeEl.addEventListener('change', syncDebtTypeUi);
      instEl.addEventListener('input', renderModalCltTimeline);
      totalInstEl.addEventListener('input', renderModalCltTimeline);
      firstDateEl.addEventListener('change', renderModalCltTimeline);

      if (timelineEl) {
        timelineEl.addEventListener('change', (ev) => {
          const chk = ev.target.closest('.clt-inst-chk');
          if (!chk) return;
          const num = parseInt(chk.dataset.instNum, 10);
          if (!Number.isFinite(num)) return;
          if (chk.checked) paidSet.add(num);
          else paidSet.delete(num);
          renderModalCltTimeline();
        });
      }

      document.getElementById('m-d-mark-past').addEventListener('click', () => {
        const totalInst = getModalTotalInst();
        const firstIso = firstDateEl.value || '';
        const today = todayISO();
        if (!firstIso) {
          UI.toast('Informe a data da 1ª parcela primeiro.', 'warning');
          return;
        }
        for (let i = 1; i <= totalInst; i += 1) {
          const info = addMonthsToIsoDate(firstIso, i - 1);
          if (info.iso && info.iso <= today) paidSet.add(i);
        }
        renderModalCltTimeline();
      });

      document.getElementById('m-d-clear-paid').addEventListener('click', () => {
        paidSet.clear();
        renderModalCltTimeline();
      });

      syncDebtTypeUi();

      if (existing) {
        document.getElementById('m-debt-del').addEventListener('click', () => {
          state.debts = state.debts.filter((d) => d.id !== existing.id);
          closeModal();
          saveAndRender();
          UI.toast('Dívida removida.');
        });
      }

      document.getElementById('m-debt-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const mode = typeEl.value;
        const isClt = mode === 'clt';
        const isInstallment = mode === 'installment';
        const incSel = document.getElementById('m-d-inc');
        const comp = incSel.selectedOptions[0] ? incSel.selectedOptions[0].dataset.comp || '' : '';

        let data;
        let debtId = existing ? existing.id : Store.uid('debt');
        let reconciledCount = 0;
        let historicalCount = 0;

        if (isClt) {
          const instVal = UI.parseMoney(instEl.value) || 0;
          const totalInst = getModalTotalInst();
          const paidNums = Array.from(paidSet).filter((n) => n >= 1 && n <= totalInst).sort((a, b) => a - b);
          const paidCount = paidNums.length;
          const totalVal = Store.round2(instVal * totalInst);
          const remVal = Store.round2(Math.max(0, totalVal - instVal * paidCount));
          data = {
            name: document.getElementById('m-d-name').value.trim(),
            creditor: document.getElementById('m-d-cred').value.trim(),
            isCltLoan: true,
            isInstallmentDebt: false,
            incomeId: incSel.value || null,
            company: comp,
            monthlyInstallment: instVal,
            totalInstallments: totalInst,
            paidInstallments: paidCount,
            paidInstallmentNumbers: paidNums,
            contractStartDate: document.getElementById('m-d-contract-start').value || '',
            firstInstallmentDate: firstDateEl.value || '',
            originalAmount: totalVal,
            currentAmount: remVal,
            autoPredict: false,
            status: paidCount >= totalInst ? 'Quitada' : 'Em dia (desconto em folha)',
          };
        } else if (isInstallment) {
          const instVal = UI.parseMoney(instEl.value) || 0;
          const totalInst = getModalTotalInst();
          const firstIso = firstDateEl.value || todayISO();
          const dueDay = Math.max(1, Math.min(31, parseInt(String(firstIso).slice(8, 10), 10) || 10));
          const paidNums = Array.from(paidSet).filter((n) => n >= 1 && n <= totalInst).sort((a, b) => a - b);
          const paidCount = paidNums.length;
          const totalVal = Store.round2(instVal * totalInst);
          const remVal = Store.round2(Math.max(0, totalVal - instVal * paidCount));
          const sourceAccId = document.getElementById('m-d-parcel-acc')?.value || null;
          const debtName = document.getElementById('m-d-name').value.trim();
          const debtCred = document.getElementById('m-d-cred').value.trim();

          data = {
            name: debtName,
            creditor: debtCred,
            isCltLoan: false,
            isInstallmentDebt: true,
            incomeId: null,
            company: '',
            monthlyInstallment: instVal,
            totalInstallments: totalInst,
            paidInstallments: paidCount,
            paidInstallmentNumbers: paidNums,
            firstInstallmentDate: firstIso,
            dueDay,
            originalAmount: totalVal,
            currentAmount: remVal,
            autoPredict: true,
            businessDaysOnly: false,
            paymentMethod: 'direct',
            sourceAccountId: sourceAccId,
            destAccountId: null,
            status: paidCount >= totalInst ? 'Quitada' : 'Em dia',
          };

          // Process paid installments: reconcile existing OR record (historical without touching balance)
          state.received = state.received || {};
          const accObj = sourceAccId ? state.accounts.find((a) => a.id === sourceAccId) : null;
          paidNums.forEach((num) => {
            const info = addMonthsToIsoDate(firstIso, num - 1);
            const iso = info.iso || todayISO();
            const ym = iso.slice(0, 7);
            const fullDesc = `(${num}/${totalInst}) - ${debtName}${debtCred ? ` (${debtCred})` : ''}`;
            state.received[`debt_pred_${debtId}_${ym}`] = true;

            // Check if already recorded for this exact debt & installment
            const alreadyLinked = (state.transactions || []).find((tx) => tx.debtId === debtId && Number(tx.debtInstallment) === num);
            if (alreadyLinked) {
              alreadyLinked.description = fullDesc;
              return;
            }

            // Try to reconcile with an existing transaction in the same month & same amount
            const matchedTx = findMatchingTxForInstallment(ym, instVal, debtId);
            if (matchedTx) {
              matchedTx.description = fullDesc;
              matchedTx.debtId = debtId;
              matchedTx.debtInstallment = num;
              reconciledCount += 1;
              return;
            }

            // Otherwise register transaction; if before Finora start date, do NOT alter current account balance
            const isHistorical = Boolean(startIsoDate && iso < startIsoDate);
            state.transactions.unshift({
              id: Store.uid('tx'),
              type: 'expense',
              description: fullDesc,
              category: 'Dívida / Empréstimo',
              amount: instVal,
              date: iso,
              accountId: sourceAccId,
              debtId,
              debtInstallment: num,
              historical: isHistorical,
            });
            if (isHistorical) {
              historicalCount += 1;
            } else if (accObj) {
              accObj.balance = Store.round2((Number(accObj.balance) || 0) - instVal);
            }
          });
        } else {
          const autoPredict = Boolean(extPredictChk && extPredictChk.checked);
          const extInst = autoPredict ? (UI.parseMoney(document.getElementById('m-d-ext-inst').value) || 0) : 0;
          const extDue = autoPredict ? Math.max(1, Math.min(31, parseInt(document.getElementById('m-d-ext-due').value, 10) || 10)) : 0;
          const extMethod = autoPredict && extMethodEl ? extMethodEl.value : 'direct';
          data = {
            name: document.getElementById('m-d-name').value.trim(),
            creditor: document.getElementById('m-d-cred').value.trim(),
            isCltLoan: false,
            isInstallmentDebt: false,
            incomeId: null,
            company: '',
            originalAmount: UI.parseMoney(origEl.value),
            currentAmount: UI.parseMoney(currEl.value),
            monthlyInstallment: extInst,
            totalInstallments: 0,
            paidInstallments: 0,
            paidInstallmentNumbers: [],
            autoPredict,
            dueDay: extDue,
            businessDaysOnly: autoPredict ? Boolean(document.getElementById('m-d-ext-biz')?.checked) : false,
            paymentMethod: extMethod,
            sourceAccountId: autoPredict ? (document.getElementById('m-d-ext-src')?.value || null) : null,
            destAccountId: autoPredict && extMethod === 'transfer_pay' ? (document.getElementById('m-d-ext-dst')?.value || null) : null,
            status: document.getElementById('m-d-status').value,
          };
        }

        if (existing) {
          Object.assign(existing, data);
        } else {
          state.debts.unshift({
            id: debtId,
            ...data,
            updates: [],
          });
        }
        closeModal();
        saveAndRender();
        const extraMsg = [];
        if (reconciledCount > 0) extraMsg.push(`${reconciledCount} conciliada(s)`);
        if (historicalCount > 0) extraMsg.push(`${historicalCount} histórica(s) sem alterar saldo`);
        UI.toast(
          isClt
            ? 'Consignado CLT salvo com linha do tempo calculada.'
            : isInstallment
              ? `Dívida parcelada salva!${extraMsg.length ? ' (' + extraMsg.join(', ') + ')' : ''}`
              : data.autoPredict && data.monthlyInstallment > 0
                ? 'Dívida salva com previsão mensal em Lançamentos!'
                : 'Dívida salva.',
          'success'
        );
      });
    }

    // DEBT UPDATE
    else if (type === 'debtUpdate') {
      const debt = state.debts.find((d) => d.id === targetId);
      if (!debt) return;
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Atualizar proposta: ${esc(debt.name)}</h3>
            <p class="arc-dialog-desc">Registre quando viu, onde viu, por quanto estava e sua decisão.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-du-form" class="form-grid">
          <div class="arc-field">
            <label class="arc-label">Quando viu</label>
            <input class="arc-input" id="m-du-date" type="date" value="${todayISO()}" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Onde viu</label>
            <input class="arc-input" id="m-du-where" placeholder="Ex: Serasa, App Banco, WhatsApp..." required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Por quanto estava (R$)</label>
            <input class="arc-input mono arc-money" id="m-du-val" type="text" inputmode="numeric" value="${debt.currentAmount}" required placeholder="R$ 0,00" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Decisão no momento</label>
            <select class="arc-select" id="m-du-dec">
              <option>Em dia</option>
              <option>Vou renegociar</option>
              <option>Pensando</option>
              <option>Futuramente renegocio</option>
              <option>Aguardando desconto maior</option>
              <option>Quitada</option>
            </select>
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Anotação</label>
            <textarea class="arc-textarea" id="m-du-note" placeholder="Detalhes da oferta..."></textarea>
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar atualização</button>
          </div>
        </form>
      `);
      document.getElementById('m-du-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const val = UI.parseMoney(document.getElementById('m-du-val').value);
        const dec = document.getElementById('m-du-dec').value;
        debt.currentAmount = val;
        debt.status = dec;
        debt.updates = debt.updates || [];
        debt.updates.push({
          id: Store.uid('du'),
          date: document.getElementById('m-du-date').value,
          where: document.getElementById('m-du-where').value.trim(),
          value: val,
          decision: dec,
          note: document.getElementById('m-du-note').value.trim(),
        });
        closeModal();
        saveAndRender();
        UI.toast('Atualização salva no histórico da dívida.', 'success');
      });
    }

    // DEBT PAYMENT / PAYROLL DEDUCTION
    else if (type === 'debtPayment') {
      const debt = state.debts.find((d) => d.id === targetId);
      if (!debt) return;
      const mainAccs = state.accounts.filter((a) => !a.isSubaccount);
      const rawStart = String((state.user && state.user.startMonth) || '').trim();
      const startIso = rawStart.length === 7 ? `${rawStart}-01` : rawStart.length === 10 ? rawStart : '';
      const fmtDateBR = (iso) => {
        const p = String(iso || '').split('-');
        return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
      };
      const defaultMethod = debt.isCltLoan ? 'payroll' : 'account';
      const defaultAmount = debt.isCltLoan ? (Number(debt.monthlyInstallment) || Number(debt.currentAmount) || 0) : (Number(debt.currentAmount) || 0);

      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Registrar pagamento: ${esc(debt.name)}</h3>
            <p class="arc-dialog-desc">Marque como já paga ou descontada do salário informando a data.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-dp-form" class="form-grid">
          <div class="arc-field form-span-2">
            <label class="arc-label">Forma de baixa</label>
            <select class="arc-select" id="m-dp-method">
              <option value="payroll" ${defaultMethod === 'payroll' ? 'selected' : ''}>Descontada do salário (folha)</option>
              <option value="account" ${defaultMethod === 'account' ? 'selected' : ''}>Já paga (conta bancária)</option>
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Data do pagamento / desconto</label>
            <input class="arc-input" id="m-dp-date" type="date" value="${todayISO()}" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor pago (R$)</label>
            <input class="arc-input mono arc-money" id="m-dp-val" type="text" inputmode="numeric" value="${defaultAmount}" required placeholder="R$ 0,00" />
          </div>
          <div class="arc-field form-span-2" id="m-dp-acc-wrap" style="display:none">
            <label class="arc-label">Conta debitada</label>
            <select class="arc-select" id="m-dp-acc">
              ${mainAccs.map((a) => `<option value="${a.id}">${esc(formatAccountOption(a))} (${fmt(a.balance)})</option>`).join('') || '<option value="">Sem conta principal cadastrada</option>'}
            </select>
          </div>
          <div class="arc-field form-span-2" id="m-dp-info-wrap">
            <div id="m-dp-info" style="font-size:12.5px;color:var(--text-secondary);padding:10px 12px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border-subtle)"></div>
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Confirmar baixa</button>
          </div>
        </form>
      `);

      const methodEl = document.getElementById('m-dp-method');
      const dateEl = document.getElementById('m-dp-date');
      const accWrap = document.getElementById('m-dp-acc-wrap');
      const infoEl = document.getElementById('m-dp-info');

      const syncDebtPayUi = () => {
        const method = methodEl.value;
        const dt = dateEl.value;
        const isBeforeStart = Boolean(startIso && dt && dt < startIso);
        const shouldDebitAccount = method === 'account' && !isBeforeStart && mainAccs.length > 0;
        if (accWrap) accWrap.style.display = shouldDebitAccount ? '' : 'none';
        if (infoEl) {
          if (isBeforeStart) {
            infoEl.textContent = `Data anterior ao ponto de partida (${fmtDateBR(startIso)}): o valor será abatido da dívida e salvo no histórico, sem alterar seu saldo atual.`;
          } else if (method === 'payroll') {
            infoEl.textContent = 'Desconto em folha registrado no histórico da dívida, sem alterar o saldo atual das suas contas.';
          } else if (mainAccs.length === 0) {
            infoEl.textContent = 'Nenhuma conta principal cadastrada: o pagamento será registrado apenas no histórico da dívida.';
          } else {
            infoEl.textContent = 'O valor será debitado da conta selecionada e registrado em Lançamentos.';
          }
        }
      };

      methodEl.addEventListener('change', syncDebtPayUi);
      dateEl.addEventListener('change', syncDebtPayUi);
      syncDebtPayUi();

      document.getElementById('m-dp-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const method = methodEl.value;
        const dt = dateEl.value || todayISO();
        const val = UI.parseMoney(document.getElementById('m-dp-val').value);
        if (!val || val <= 0) {
          UI.toast('Informe um valor válido.', 'warning');
          return;
        }
        const isBeforeStart = Boolean(startIso && dt < startIso);
        const excludedFromBalance = isBeforeStart || method === 'payroll';
        let usedAccId = '';

        if (!excludedFromBalance && method === 'account') {
          const accId = document.getElementById('m-dp-acc').value;
          const acc = state.accounts.find((a) => a.id === accId);
          if (acc) {
            usedAccId = acc.id;
            acc.balance = Store.round2((Number(acc.balance) || 0) - val);
            state.transactions.unshift({
              id: Store.uid('tx'),
              type: 'expense',
              description: `Pagamento dívida: ${debt.name}`,
              category: 'Dívidas',
              amount: val,
              date: dt,
              accountId: acc.id,
              status: 'paid',
            });
          }
        }

        debt.payments = debt.payments || [];
        debt.payments.push({
          id: Store.uid('dp'),
          date: dt,
          amount: val,
          method,
          accountId: usedAccId,
          excludedFromBalance: excludedFromBalance || !usedAccId,
        });

        debt.currentAmount = Store.round2(Math.max(0, (Number(debt.currentAmount) || 0) - val));
        if (debt.isCltLoan) {
          const totalInst = Math.max(1, Number(debt.totalInstallments) || 1);
          debt.paidInstallments = Math.min(totalInst, (Number(debt.paidInstallments) || 0) + 1);
          if (debt.paidInstallments >= totalInst || debt.currentAmount <= 0) {
            debt.status = 'Quitada';
          }
        } else if (debt.currentAmount <= 0) {
          debt.status = 'Quitada';
        }

        closeModal();
        saveAndRender();
        UI.toast(
          excludedFromBalance
            ? 'Baixa registrada no histórico da dívida (sem alterar saldo atual).'
            : 'Pagamento registrado e debitado da conta.',
          'success'
        );
      });
    }
  }

  // Confirm a Predicted Entry (Adiantamento, Salário, Conta Fixa, Dívida, Fatura) -> Real Transaction + Account Balance!
  function confirmPredicted(predId, targetYm = null) {
    const item = Store.getPredictedItems(state, targetYm).find((p) => p.id === predId);
    if (!item) return;

    const mainAccounts = state.accounts.filter((a) => !a.isSubaccount);
    const subAccounts = state.accounts.filter((a) => a.isSubaccount);
    const isInc = item.type === 'income';
    const defaultDate = targetYm ? item.date : todayISO();
    const linkedBill = item.kind === 'fixed_bill' ? state.recurringBills.find((b) => b.id === item.billId) : null;
    const savedSrcId = (state.receivedSchedules && state.receivedSchedules[`src_${predId}`]) || '';
    const savedSrcAcc = savedSrcId ? state.accounts.find((a) => a.id === savedSrcId) : null;
    const savedIsSub = Boolean(savedSrcAcc && savedSrcAcc.isSubaccount);
    const defaultMethod = !isInc
      ? savedIsSub
        ? 'redeem_direct'
        : linkedBill && linkedBill.paymentMethod
        ? linkedBill.paymentMethod
        : item.kind === 'debt_installment' && item.paymentMethod
        ? item.paymentMethod
        : 'direct'
      : 'direct';
    const defaultSubAccId = savedIsSub
      ? savedSrcAcc.id
      : linkedBill && linkedBill.subAccountId
      ? linkedBill.subAccountId
      : subAccounts[0]
      ? subAccounts[0].id
      : '';
    if (savedSrcAcc) {
      item.accountId = savedIsSub ? (savedSrcAcc.parentId || item.accountId) : savedSrcAcc.id;
    }
    const defaultCashAccId =
      item.kind === 'debt_installment'
        ? item.destAccountId || ''
        : linkedBill && linkedBill.cashAccountId
        ? linkedBill.cashAccountId
        : mainAccounts[1]
        ? mainAccounts[1].id
        : '';
    const initNeedsSub = defaultMethod === 'redeem_direct' || defaultMethod === 'redeem_transfer_cash';
    const initNeedsDest = defaultMethod === 'transfer_pay' || defaultMethod === 'transfer_cash' || defaultMethod === 'redeem_transfer_cash';

    // Show quick confirmation modal allowing user to confirm/adjust amount, method, and account(s)
    showModal(`
      <div class="arc-dialog-head">
        <div>
          <h3 class="arc-dialog-title">${isInc ? 'Confirmar recebimento' : 'Confirmar pagamento'}</h3>
          <p class="arc-dialog-desc">${esc(item.description)}</p>
        </div>
        <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
      </div>
      <form id="m-pred-confirm" class="form-grid">
        <div class="arc-field">
          <label class="arc-label">Valor efetivo (R$)</label>
          <input class="arc-input mono arc-money" id="m-pc-val" type="text" inputmode="numeric" value="${item.amount}" required placeholder="R$ 0,00" />
        </div>
        <div class="arc-field">
          <label class="arc-label">Data</label>
          <input class="arc-input" id="m-pc-date" type="date" value="${defaultDate}" required />
        </div>
        ${!isInc ? `
          <div class="arc-field form-span-2">
            <label class="arc-label">Forma de pagamento</label>
            <select class="arc-select" id="m-pc-method">
              <option value="direct" ${defaultMethod === 'direct' ? 'selected' : ''}>Débito direto da conta</option>
              <option value="transfer_pay" ${defaultMethod === 'transfer_pay' ? 'selected' : ''}>Transferência de outra conta (Conta X → Conta Y / Banco)</option>
              <option value="redeem_direct" ${defaultMethod === 'redeem_direct' ? 'selected' : ''}>Resgatar subconta → Pagar pela conta original</option>
              <option value="transfer_cash" ${defaultMethod === 'transfer_cash' ? 'selected' : ''}>Transferir (Conta X → Conta Y) + Saque em espécie</option>
              <option value="redeem_transfer_cash" ${defaultMethod === 'redeem_transfer_cash' ? 'selected' : ''}>Resgatar subconta → Conta X → Transferir p/ Conta Y → Saque em espécie</option>
            </select>
          </div>
          <div class="arc-field form-span-2" id="m-pc-sub-wrap" style="${initNeedsSub ? '' : 'display:none'}">
            <label class="arc-label">Subconta de origem do resgate (Porquinho / Caixinha)</label>
            <select class="arc-select" id="m-pc-sub-acc">
              ${subAccounts.map((s) => `<option value="${s.id}" ${defaultSubAccId === s.id ? 'selected' : ''}>${esc(s.name)} (${esc(s.bank)} · ${fmt(s.balance)})</option>`).join('') || '<option value="">Nenhuma subconta cadastrada</option>'}
            </select>
          </div>
        ` : ''}
        <div class="arc-field form-span-2">
          <label class="arc-label" id="m-pc-acc-label">${isInc ? 'Conta onde entrou o dinheiro' : initNeedsDest ? 'Conta de origem da transferência (Conta X)' : initNeedsSub ? 'Conta original que recebe o resgate (Conta X)' : 'Conta usada no pagamento'}</label>
          <select class="arc-select" id="m-pc-acc">
            ${mainAccounts.map((a) => `<option value="${a.id}" ${item.accountId === a.id ? 'selected' : ''}>${esc(a.name)} (${fmt(a.balance)})</option>`).join('') || '<option value="">Sem conta cadastrada (lançar mesmo assim)</option>'}
          </select>
        </div>
        ${!isInc ? `
          <div class="arc-field form-span-2" id="m-pc-cash-wrap" style="${initNeedsDest ? '' : 'display:none'}">
            <label class="arc-label" id="m-pc-dest-label">${defaultMethod === 'transfer_pay' ? 'Conta destino da transferência (Conta Y)' : 'Conta intermediária do saque em espécie (Conta Y)'}</label>
            <select class="arc-select" id="m-pc-cash-acc">
              <option value="" ${!defaultCashAccId ? 'selected' : ''}>Outro banco externo / Pix</option>
              ${mainAccounts.map((a) => `<option value="${a.id}" ${defaultCashAccId === a.id ? 'selected' : ''}>${esc(a.name)} (${fmt(a.balance)})</option>`).join('')}
            </select>
            <span class="arc-helper" id="m-pc-chain-hint">${defaultMethod === 'transfer_pay' ? 'Registra a transferência da Conta X para a Conta Y (ou banco externo) e dá baixa automaticamente na dívida.' : defaultMethod === 'redeem_transfer_cash' ? 'Registra 3 movimentações em Lançamentos: 1) Resgate da subconta para Conta X, 2) Transferência Conta X → Conta Y, 3) Saque em espécie na Conta Y.' : 'Registra a transferência Conta X → Conta Y e o saque em espécie na Conta Y.'}</span>
          </div>
        ` : ''}
        <div class="arc-dialog-foot form-span-2">
          <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
          <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">${isInc ? 'Marcar como recebido' : 'Marcar como pago'}</button>
        </div>
      </form>
    `);

    const methodSel = document.getElementById('m-pc-method');
    const pcSubSel = document.getElementById('m-pc-sub-acc');
    const pcAccSel = document.getElementById('m-pc-acc');
    if (methodSel) {
      const syncConfirmMethodUI = () => {
        const m = methodSel.value;
        const needsSub = m === 'redeem_direct' || m === 'redeem_transfer_cash';
        const needsDest = m === 'transfer_pay' || m === 'transfer_cash' || m === 'redeem_transfer_cash';
        document.getElementById('m-pc-sub-wrap').style.display = needsSub ? '' : 'none';
        document.getElementById('m-pc-cash-wrap').style.display = needsDest ? '' : 'none';
        document.getElementById('m-pc-acc-label').textContent = needsDest
          ? 'Conta de origem da transferência (Conta X)'
          : needsSub
          ? 'Conta original que recebe o resgate (Conta X)'
          : 'Conta usada no pagamento';
        const destLbl = document.getElementById('m-pc-dest-label');
        if (destLbl) {
          destLbl.textContent = m === 'transfer_pay'
            ? 'Conta destino da transferência (Conta Y)'
            : 'Conta intermediária do saque em espécie (Conta Y)';
        }
        const hintEl = document.getElementById('m-pc-chain-hint');
        if (hintEl) {
          hintEl.textContent =
            m === 'transfer_pay'
              ? 'Registra a transferência da Conta X para a Conta Y (ou banco externo) e dá baixa na parcela.'
              : m === 'redeem_transfer_cash'
              ? 'Registra 3 movimentações em Lançamentos: 1) Resgate da subconta para Conta X, 2) Transferência Conta X → Conta Y, 3) Saque em espécie na Conta Y.'
              : 'Registra a transferência Conta X → Conta Y e o saque em espécie na Conta Y.';
        }
        if (needsSub && pcSubSel && pcSubSel.value) {
          const sub = state.accounts.find((a) => a.id === pcSubSel.value);
          if (sub && sub.parentId && pcAccSel) pcAccSel.value = sub.parentId;
        }
      };
      methodSel.addEventListener('change', syncConfirmMethodUI);
      if (pcSubSel) {
        pcSubSel.addEventListener('change', () => {
          const sub = state.accounts.find((a) => a.id === pcSubSel.value);
          if (sub && sub.parentId && pcAccSel) pcAccSel.value = sub.parentId;
        });
      }
    }

    const debitSubaccount = (subAcc, val) => {
      const prevBal = Number(subAcc.balance) || 0;
      const prevInv = subAcc.investedAmount !== undefined ? Number(subAcc.investedAmount) : prevBal;
      const ratio = prevBal > 0 ? Math.max(0, (prevBal - val) / prevBal) : 0;
      subAcc.balance = Store.round2(Math.max(0, prevBal - val));
      subAcc.investedAmount = Store.round2(Math.max(0, prevInv * ratio));
    };

    document.getElementById('m-pred-confirm').addEventListener('submit', (e) => {
      e.preventDefault();
      const val = UI.parseMoney(document.getElementById('m-pc-val').value);
      const dt = document.getElementById('m-pc-date').value;
      const accId = pcAccSel.value || null;
      const method = methodSel ? methodSel.value : 'direct';

      if (!isInc && method === 'redeem_transfer_cash') {
        const subAccId = pcSubSel ? pcSubSel.value || null : null;
        const cashAccId = document.getElementById('m-pc-cash-acc').value || null;
        if (!subAccId || !accId || !cashAccId) {
          UI.toast('Selecione a subconta, a Conta X e a Conta Y para registrar toda a cadeia.', 'warning');
          return;
        }
        if (accId === cashAccId) {
          UI.toast('Escolha contas diferentes para Conta X e Conta Y.', 'warning');
          return;
        }
        const subAcc = state.accounts.find((a) => a.id === subAccId);
        const fromAcc = state.accounts.find((a) => a.id === accId);
        const cashAcc = state.accounts.find((a) => a.id === cashAccId);
        if (subAcc) debitSubaccount(subAcc, val);
        state.transactions.unshift({
          id: Store.uid('tx'),
          type: 'expense',
          description: `3/3 Saque em espécie (${cashAcc ? cashAcc.name : 'Conta Y'}) · ${item.description}`,
          category: 'Saque em espécie · Conta Fixa',
          amount: val,
          date: dt,
          accountId: cashAccId,
        });
        state.transactions.unshift({
          id: Store.uid('tx'),
          type: 'transfer',
          description: `2/3 Transferência (${fromAcc ? fromAcc.name : 'Conta X'} → ${cashAcc ? cashAcc.name : 'Conta Y'}) · ${item.description}`,
          category: 'Transferência p/ Saque',
          amount: val,
          date: dt,
          accountId: accId,
          toAccountId: cashAccId,
        });
        state.transactions.unshift({
          id: Store.uid('tx'),
          type: 'transfer',
          description: `1/3 Resgate subconta (${subAcc ? subAcc.name : 'Subconta'} → ${fromAcc ? fromAcc.name : 'Conta X'}) · ${item.description}`,
          category: 'Resgate de Subconta',
          amount: val,
          date: dt,
          accountId: subAccId,
          toAccountId: accId,
        });
      } else if (!isInc && method === 'redeem_direct') {
        const subAccId = pcSubSel ? pcSubSel.value || null : null;
        if (!subAccId || !accId) {
          UI.toast('Selecione a subconta e a conta original.', 'warning');
          return;
        }
        const subAcc = state.accounts.find((a) => a.id === subAccId);
        const fromAcc = state.accounts.find((a) => a.id === accId);
        if (subAcc) debitSubaccount(subAcc, val);
        state.transactions.unshift({
          id: Store.uid('tx'),
          type: 'expense',
          description: `2/2 ${item.description}`,
          category: item.category,
          amount: val,
          date: dt,
          accountId: accId,
        });
        state.transactions.unshift({
          id: Store.uid('tx'),
          type: 'transfer',
          description: `1/2 Resgate subconta (${subAcc ? subAcc.name : 'Subconta'} → ${fromAcc ? fromAcc.name : 'Conta X'}) · ${item.description}`,
          category: 'Resgate de Subconta',
          amount: val,
          date: dt,
          accountId: subAccId,
          toAccountId: accId,
        });
      } else if (!isInc && method === 'transfer_cash') {
        const cashAccId = document.getElementById('m-pc-cash-acc').value || null;
        if (!accId || !cashAccId) {
          UI.toast('Selecione a Conta X e a Conta Y para a transferência + saque em espécie.', 'warning');
          return;
        }
        if (accId === cashAccId) {
          UI.toast('Escolha contas diferentes para Conta X e Conta Y.', 'warning');
          return;
        }
        const fromAcc = state.accounts.find((a) => a.id === accId);
        const cashAcc = state.accounts.find((a) => a.id === cashAccId);
        if (fromAcc) fromAcc.balance = Store.round2(fromAcc.balance - val);
        state.transactions.unshift({
          id: Store.uid('tx'),
          type: 'expense',
          description: `2/2 Saque em espécie (${cashAcc ? cashAcc.name : 'Conta Y'}) · ${item.description}`,
          category: 'Saque em espécie · Conta Fixa',
          amount: val,
          date: dt,
          accountId: cashAccId,
        });
        state.transactions.unshift({
          id: Store.uid('tx'),
          type: 'transfer',
          description: `1/2 Transferência (${fromAcc ? fromAcc.name : 'Conta X'} → ${cashAcc ? cashAcc.name : 'Conta Y'}) · ${item.description}`,
          category: 'Transferência p/ Saque',
          amount: val,
          date: dt,
          accountId: accId,
          toAccountId: cashAccId,
        });
      } else if (!isInc && method === 'transfer_pay') {
        const destAccId = document.getElementById('m-pc-cash-acc').value || null;
        const fromAcc = accId ? state.accounts.find((a) => a.id === accId) : null;
        const destAcc = destAccId ? state.accounts.find((a) => a.id === destAccId) : null;
        if (fromAcc) fromAcc.balance = Store.round2(fromAcc.balance - val);
        if (destAcc && destAccId !== accId) {
          state.transactions.unshift({
            id: Store.uid('tx'),
            type: 'expense',
            description: `2/2 Quitação (${destAcc.name}) · ${item.description}`,
            category: item.category,
            amount: val,
            date: dt,
            accountId: destAccId,
          });
          state.transactions.unshift({
            id: Store.uid('tx'),
            type: 'transfer',
            description: `1/2 Transferência (${fromAcc ? fromAcc.name : 'Conta X'} → ${destAcc.name}) · ${item.description}`,
            category: 'Transferência p/ Quitação',
            amount: val,
            date: dt,
            accountId: accId,
            toAccountId: destAccId,
          });
        } else {
          state.transactions.unshift({
            id: Store.uid('tx'),
            type: 'expense',
            description: `Transferência (${fromAcc ? fromAcc.name : 'Conta X'} → Banco externo) · ${item.description}`,
            category: item.category,
            amount: val,
            date: dt,
            accountId: accId,
          });
        }
      } else {
        if (accId) {
          const acc = state.accounts.find((a) => a.id === accId);
          if (acc) acc.balance = Store.round2(acc.balance + (isInc ? val : -val));
        }
        state.transactions.unshift({
          id: Store.uid('tx'),
          type: item.type,
          description: item.description,
          category: item.category,
          amount: val,
          date: dt,
          accountId: accId,
        });
      }

      if (item.kind === 'debt_installment' && item.debtId) {
        const debt = (state.debts || []).find((d) => d.id === item.debtId);
        if (debt) {
          debt.currentAmount = Store.round2(Math.max(0, (Number(debt.currentAmount) || 0) - val));
          debt.payments = debt.payments || [];
          debt.payments.push({
            id: Store.uid('dp'),
            date: dt,
            amount: val,
            method: method === 'transfer_pay' ? 'transfer_pay' : 'account',
            excludedFromBalance: false,
            note: 'Confirmado via Lançamentos',
          });
          if (debt.currentAmount <= 0) {
            debt.status = 'Quitada';
          }
        }
      }

      state.receivedSchedules = state.receivedSchedules || {};
      if (item.kind === 'fixed_bill') {
        const now = new Date();
        const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        if (!targetYm || targetYm === curYm) {
          const bill = state.recurringBills.find((b) => b.id === item.billId);
          if (bill) bill.paid = true;
        }
        if (item.billMonthKey) state.receivedSchedules[item.billMonthKey] = true;
      } else {
        state.receivedSchedules[item.id] = true;
      }

      closeModal();
      saveAndRender();
      UI.toast(
        isInc
          ? 'Recebimento confirmado e somado ao saldo.'
          : item.kind === 'debt_installment'
          ? 'Parcela da dívida confirmada e saldo pendente atualizado!'
          : method === 'transfer_pay'
          ? 'Transferência + quitação registradas em Lançamentos.'
          : method === 'redeem_transfer_cash'
          ? 'Resgate + transferência + saque em espécie registrados em Lançamentos.'
          : method === 'redeem_direct'
          ? 'Resgate da subconta + pagamento registrados em Lançamentos.'
          : method === 'transfer_cash'
          ? 'Transferência + saque em espécie registrados em Lançamentos.'
          : 'Pagamento confirmado e descontado do saldo.',
        'success'
      );
    });
  }

  // Expose actions
  window.FinoraApp = {
    openSourcePickerPopover(btnEl, predId) {
      const existing = document.getElementById('finora-source-popover');
      if (existing) {
        const wasSame = existing.dataset.predId === predId;
        existing.remove();
        if (wasSame) return;
      }
      const srcMap = state.receivedSchedules || {};
      const curSrc = srcMap[`src_${predId}`] || '';
      const mainAccs = (state.accounts || []).filter((a) => !a.isSubaccount);
      const allAccs = mainAccs;
      const rect = btnEl.getBoundingClientRect();

      const pop = document.createElement('div');
      pop.id = 'finora-source-popover';
      pop.dataset.predId = predId;
      pop.style.cssText = 'position:fixed;z-index:9999;min-width:176px;max-width:216px;padding:10px;border-radius:14px;background:var(--bg-elevated, var(--bg-surface, #ffffff));border:1px solid var(--border-default, var(--border-subtle));box-shadow:0 12px 32px rgba(15,16,18,0.16);';
      pop.innerHTML = `
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--text-muted);padding:0 2px 7px">Origem prevista</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">
          ${allAccs.map((a) => {
            const isSel = curSrc === a.id;
            return `
              <button type="button" data-pick-acc="${esc(a.id)}" title="${esc(a.name)}${a.isSubaccount ? ` (${esc(a.bank)})` : ''}" style="width:38px;height:38px;padding:0;border-radius:10px;border:1.5px solid ${isSel ? '#0F1012' : 'var(--border-subtle)'};background:${isSel ? 'rgba(15,16,18,0.06)' : 'var(--surface)'};display:inline-flex;align-items:center;justify-content:center;cursor:pointer">
                ${Store.renderBankLogo(a.bankId || a.bank, 22, a.customLogo)}
              </button>
            `;
          }).join('')}
          ${curSrc ? `
            <button type="button" data-pick-acc="" title="Remover origem" style="width:38px;height:38px;padding:0;border-radius:10px;border:1px dashed var(--border);background:transparent;color:var(--text-muted);font-size:15px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer">×</button>
          ` : ''}
        </div>
      `;
      document.body.appendChild(pop);

      const popW = pop.offsetWidth || 190;
      const popH = pop.offsetHeight || 120;
      let left = rect.right - popW;
      if (left < 8) left = Math.max(8, rect.left);
      if (left + popW > window.innerWidth - 8) left = window.innerWidth - popW - 8;
      let top = rect.bottom + 6;
      if (top + popH > window.innerHeight - 8) top = Math.max(8, rect.top - popH - 6);
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;

      const close = () => {
        pop.remove();
        document.removeEventListener('click', onDocClick, true);
      };
      const onDocClick = (ev) => {
        if (!pop.contains(ev.target) && ev.target !== btnEl && !btnEl.contains(ev.target)) {
          close();
        }
      };
      setTimeout(() => document.addEventListener('click', onDocClick, true), 0);

      pop.querySelectorAll('[data-pick-acc]').forEach((b) => {
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const val = b.dataset.pickAcc;
          close();
          window.FinoraApp.setPredictedSource(predId, val);
        });
      });
    },
    editPredicted(predId) {
      const txYM = `${txYear}-${String(txMonth + 1).padStart(2, '0')}`;
      const preds = Store.getPredictedItems(state, txYM) || [];
      const p = preds.find((x) => x.id === predId);
      if (!p) return;
      if (p.kind === 'bill' && p.billId) {
        openModal('editBill', p.billId);
      } else if ((p.kind === 'income' || p.kind === 'advance' || p.kind === 'salary') && p.incomeId) {
        openModal('editIncome', p.incomeId);
      } else if (p.kind === 'card' || String(predId).startsWith('card_')) {
        navigate('cards');
      } else if (p.kind === 'debt' || String(predId).startsWith('debt_')) {
        navigate('debts');
      } else {
        const billMatch = (state.recurringBills || []).find((b) => String(predId).includes(b.id));
        if (billMatch) openModal('editBill', billMatch.id);
        else UI.toast('Edite este item na seção correspondente (Renda, Cartões ou Dívidas).', 'info');
      }
    },
    toggleAccountOverview(accId) {
      const acc = (state.accounts || []).find((a) => a.id === accId);
      if (!acc) return;
      acc.hideFromOverview = !acc.hideFromOverview;
      saveAndRender();
      UI.toast(
        acc.hideFromOverview
          ? `${acc.name} ocultada da Visão Geral.`
          : `${acc.name} visível na Visão Geral.`,
        'info'
      );
    },
    openTelegramBotModal,
    openBulkCategorizeModal,
    navigate,
    openModal,
    confirmPredicted,
    setDebtStatusFilter(status) {
      debtStatusFilter = status || 'all';
      renderDebts();
    },
    toggleDebtCard(debtId) {
      if (!window.__expandedDebtCards) window.__expandedDebtCards = new Set();
      if (window.__expandedDebtCards.has(debtId)) window.__expandedDebtCards.delete(debtId);
      else window.__expandedDebtCards.add(debtId);
      renderDebts();
    },
    toggleCltTimeline(debtId) {
      if (expandedCltDebts.has(debtId)) expandedCltDebts.delete(debtId);
      else expandedCltDebts.add(debtId);
      renderDebts();
    },
    toggleCltInstallment(debtId, instNum) {
      const debt = state.debts.find((d) => d.id === debtId && d.isCltLoan);
      if (!debt) return;
      const totalInst = Math.max(1, Number(debt.totalInstallments) || 1);
      const num = parseInt(instNum, 10);
      if (!Number.isFinite(num) || num < 1 || num > totalInst) return;

      const paidSet = getCltPaidSet(debt);
      const wasPaid = paidSet.has(num);
      if (wasPaid) paidSet.delete(num);
      else paidSet.add(num);

      const paidNums = Array.from(paidSet).sort((a, b) => a - b);
      const instVal = Number(debt.monthlyInstallment) || 0;
      const totalVal = instVal > 0 ? Store.round2(instVal * totalInst) : (Number(debt.originalAmount) || 0);
      const remVal = instVal > 0 ? Store.round2(Math.max(0, totalVal - instVal * paidNums.length)) : (Number(debt.currentAmount) || 0);

      debt.paidInstallmentNumbers = paidNums;
      debt.paidInstallments = paidNums.length;
      debt.originalAmount = totalVal;
      debt.currentAmount = remVal;
      debt.status = paidNums.length >= totalInst ? 'Quitada' : 'Em dia (desconto em folha)';

      saveAndRender();
      UI.toast(
        debt.status === 'Quitada'
          ? `Parcela #${num} marcada. Consignado quitado!`
          : wasPaid
          ? `Parcela #${num} desmarcada. Restante: ${fmt(remVal)}.`
          : `Parcela #${num} marcada como paga. Restante: ${fmt(remVal)}.`,
        wasPaid ? 'info' : 'success'
      );
    },
    shiftTxMonth(delta) {
      txMonth += delta;
      if (txMonth < 0) {
        txMonth = 11;
        txYear -= 1;
      } else if (txMonth > 11) {
        txMonth = 0;
        txYear += 1;
      }
      renderTransactions();
    },
    openScheduleFor(incomeId) {
      calSelectedIncomeId = incomeId || 'all';
      navigate('schedule');
    },
    setCalClickMode(mode) {
      calClickMode = mode;
      renderSchedule();
      UI.initDropdowns(contentEl);
    },
    shiftCalMonth(delta) {
      calMonth += delta;
      if (calMonth < 0) {
        calMonth = 11;
        calYear -= 1;
      } else if (calMonth > 11) {
        calMonth = 0;
        calYear += 1;
      }
      renderSchedule();
    },
    selectCalIncome(incomeId) {
      calSelectedIncomeId = incomeId;
      renderSchedule();
    },
    toggleCalDayOff(incomeId, day) {
      const inc = state.incomes.find((i) => i.id === incomeId);
      if (!inc) return;
      const ym = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
      const iso = `${ym}-${String(day).padStart(2, '0')}`;

      if (calClickMode === 'absence') {
        const existingIdx = state.absences.findIndex((a) => a.incomeId === incomeId && a.date === iso);
        if (existingIdx >= 0) {
          state.absences.splice(existingIdx, 1);
          saveAndRender();
          UI.toast('Falta removida e previsão salarial recalculada.');
        } else {
          state.absences.push({
            id: Store.uid('abs'),
            incomeId,
            date: iso,
            type: 'unjustified',
            note: 'Marcada direto no calendário',
          });
          saveAndRender();
          UI.toast('Falta (Dia + DSR) marcada e holerite recalculado.', 'warning');
        }
        return;
      }

      if (calClickMode === 'holiday') {
        inc.holidaysByMonth = inc.holidaysByMonth && typeof inc.holidaysByMonth === 'object' ? inc.holidaysByMonth : {};
        const list = Array.isArray(inc.holidaysByMonth[ym]) ? inc.holidaysByMonth[ym].slice() : [];
        const idx = list.indexOf(day);
        if (idx >= 0) {
          list.splice(idx, 1);
          inc.holidaysByMonth[ym] = list;
          saveAndRender();
          UI.toast(`Feriado removido de ${String(day).padStart(2, '0')}/${String(calMonth + 1).padStart(2, '0')}.`);
        } else {
          list.push(day);
          inc.holidaysByMonth[ym] = list.sort((a, b) => a - b);
          saveAndRender();
          UI.toast(`Feriado marcado em ${String(day).padStart(2, '0')}/${String(calMonth + 1).padStart(2, '0')}.`, 'success');
        }
        return;
      }

      if (inc.dayOffMode === 'aleatoria') {
        inc.customDaysOffByMonth = inc.customDaysOffByMonth || {};
        const list = inc.customDaysOffByMonth[ym] || [];
        const idx = list.indexOf(day);
        if (idx >= 0) list.splice(idx, 1);
        else list.push(day);
        inc.customDaysOffByMonth[ym] = list;
      } else {
        const currentlyOff = Store.isIncomeDayOff(inc, calYear, calMonth, day);
        inc.fixedOverridesByMonth = inc.fixedOverridesByMonth || {};
        inc.fixedOverridesByMonth[ym] = inc.fixedOverridesByMonth[ym] || {};
        inc.fixedOverridesByMonth[ym][day] = !currentlyOff;
      }
      saveAndRender();
    },
    setTxFilter(f) {
      txFilter = f;
      renderTransactions();
    },
    setPredictedSource(predId, accId) {
      if (!predId) return;
      state.receivedSchedules = state.receivedSchedules || {};
      if (accId) {
        state.receivedSchedules[`src_${predId}`] = accId;
      } else {
        delete state.receivedSchedules[`src_${predId}`];
      }
      saveAndRender();
      const acc = accId ? state.accounts.find((a) => a.id === accId) : null;
      UI.toast(
        acc
          ? `Origem prevista definida: ${acc.name}${acc.isSubaccount ? ' (Caixinha)' : ''}.`
          : 'Origem prevista removida.',
        'info'
      );
    },
    setTxViewMode(mode) {
      if (txViewMode === mode) return;
      const prevMode = txViewMode;
      txViewMode = mode;
      if (mode === 'daily' || prevMode === 'daily') {
        renderTransactions();
        return;
      }
      const listEl = document.getElementById('tx-morph-list');
      UI.flipLayout(listEl, '.data-row[data-flip-id]', () => {
        if (listEl) listEl.classList.toggle('is-cards', mode === 'cards');
      });
      document.querySelectorAll('#tx-view-tabs [data-tx-mode]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.txMode === mode);
      });
    },
    toggleTxDensity() {
      const listEl = document.getElementById('tx-morph-list');
      UI.flipLayout(listEl, '.data-row[data-flip-id]', () => {
        txSpacious = !txSpacious;
        if (listEl) listEl.classList.toggle('is-spacious', txSpacious);
      });
      const btn = document.getElementById('tx-density-btn');
      if (btn) {
        btn.classList.toggle('is-spacious', txSpacious);
        const lbl = btn.querySelector('span');
        if (lbl) lbl.textContent = txSpacious ? 'Confortável' : 'Compacto';
      }
    },
    payBill(id) {
      const txYM = `${txYear}-${String(txMonth + 1).padStart(2, '0')}`;
      confirmPredicted(`bill_pred_${id}_${txYM}`, txYM);
    },
    deleteTx(id) {
      const tx = state.transactions.find((t) => t.id === id);
      if (tx && tx.accountId) {
        const acc = state.accounts.find((a) => a.id === tx.accountId);
        if (acc) {
          if (tx.type === 'income') acc.balance = Store.round2(acc.balance - tx.amount);
          else if (tx.type === 'expense') acc.balance = Store.round2(acc.balance + tx.amount);
        }
      }
      state.transactions = state.transactions.filter((t) => t.id !== id);
      saveAndRender();
      UI.toast('Lançamento removido.');
    },
    deleteIncome(id) {
      state.incomes = state.incomes.filter((i) => i.id !== id);
      saveAndRender();
      UI.toast('Fonte de renda removida.');
    },
    openHoleritesDetail() {
      showHoleritesDetail = true;
      renderIncome();
    },
    closeHoleritesDetail() {
      showHoleritesDetail = false;
      renderIncome();
      UI.initDropdowns(contentEl);
    },
    shiftHolMonth(delta) {
      const d = new Date(holYear, holMonth + delta, 1);
      holYear = d.getFullYear();
      holMonth = d.getMonth();
      renderIncome();
    },
    setHolYM(ym) {
      const [y, m] = String(ym || '').split('-').map(Number);
      if (y && m) {
        holYear = y;
        holMonth = m - 1;
        renderIncome();
      }
    },
    setHolIncomeFilter(incId) {
      holIncomeFilter = incId || 'all';
      renderIncome();
    },
    deleteHolerite(id) {
      state.holerites = (state.holerites || []).filter((h) => h.id !== id);
      saveAndRender();
      UI.toast('Holerite removido e previsões recalculadas.');
    },
    deleteAbsence(id) {
      state.absences = state.absences.filter((a) => a.id !== id);
      saveAndRender();
      UI.toast('Falta removida e previsão atualizada.');
    },
    toggleSubaccounts(accountId) {
      const map = getCollapsedSubMap();
      map[accountId] = !map[accountId];
      saveCollapsedSubMap(map);
      renderAccounts();
    },
    toggleAllSubaccounts() {
      const m = getMetrics();
      const map = getCollapsedSubMap();
      const withSubs = m.mainAccounts.filter((acc) => m.subAccounts.some((s) => s.parentId === acc.id));
      const allCollapsed = withSubs.length > 0 && withSubs.every((acc) => Boolean(map[acc.id]));
      withSubs.forEach((acc) => {
        map[acc.id] = !allCollapsed;
      });
      saveCollapsedSubMap(map);
      renderAccounts();
    },
    openCardInvoice(id, targetYm = null) {
      selectedCardId = id;
      if (targetYm) {
        const [y, m] = String(targetYm).split('-').map(Number);
        if (y && m) {
          cardYear = y;
          cardMonth = m - 1;
        }
      }
      renderCards();
      UI.initDropdowns(contentEl);
    },
    closeCardInvoice() {
      selectedCardId = null;
      renderCards();
      UI.initDropdowns(contentEl);
    },
    setCardYM(ym) {
      const [y, m] = String(ym || '').split('-').map(Number);
      if (y && m) {
        cardYear = y;
        cardMonth = m - 1;
        renderCards();
      }
    },
    shiftCardMonth(delta) {
      const d = new Date(cardYear, cardMonth + delta, 1);
      cardYear = d.getFullYear();
      cardMonth = d.getMonth();
      renderCards();
    },
    unpayCardInvoice(cardId, ym) {
      state.receivedSchedules = state.receivedSchedules || {};
      delete state.receivedSchedules[`card_inv_${cardId}_${ym}`];
      saveAndRender();
      UI.toast('Pagamento da fatura desfeito e limite recalculado.');
    },
    deleteCard(id) {
      if (selectedCardId === id) selectedCardId = null;
      state.cards = state.cards.filter((c) => c.id !== id);
      saveAndRender();
      UI.toast('Cartão removido.');
    },
    deleteCardPurchase(cardId, purchaseId) {
      const card = state.cards.find((c) => c.id === cardId);
      if (card) {
        card.purchases = (card.purchases || []).filter((p) => p.id !== purchaseId);
        saveAndRender();
        UI.toast('Compra removida da fatura.');
      }
    },
  };

  contentEl.innerHTML = `
    <div style="padding:56px 20px;text-align:center;color:var(--text-secondary);font-size:14px">
      Carregando seus dados na nuvem...
    </div>
  `;

  function waitForCloud() {
    if (window.FinoraCloud) return Promise.resolve(window.FinoraCloud);
    return new Promise((resolve) => {
      window.addEventListener('finora-cloud-ready', () => resolve(window.FinoraCloud), { once: true });
    });
  }

  waitForCloud().then((cloudApi) => {
    Cloud = cloudApi;
    Cloud.onAuthStateChanged(async (fbUser) => {
      if (unsubWorkspace) {
        unsubWorkspace();
        unsubWorkspace = null;
      }
      currentFbUser = fbUser;
      if (!fbUser) {
        window.location.replace('../login/');
        return;
      }
      try {
        state = await Cloud.loadOrCreateWorkspace(fbUser);
        try {
          if (state && state.user) {
            const uidKey = `finora_access_logged_${fbUser.uid}`;
            const nowIso = new Date().toISOString();
            const lastAt = state.user.lastLoginAt ? new Date(state.user.lastLoginAt).getTime() : 0;
            const elapsedMin = (Date.now() - lastAt) / 60000;
            const alreadyLoggedSession = (() => {
              try { return sessionStorage.getItem(uidKey) === '1'; } catch (_) { return false; }
            })();
            if (!alreadyLoggedSession || elapsedMin >= 15) {
              const ua = navigator.userAgent || '';
              const browser = /Edg\//.test(ua) ? 'Edge'
                : /Chrome\//.test(ua) && !/Chromium/.test(ua) ? 'Chrome'
                : /Firefox\//.test(ua) ? 'Firefox'
                : /Safari\//.test(ua) && !/Chrome\//.test(ua) ? 'Safari'
                : 'Navegador';
              const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS'
                : /Android/.test(ua) ? 'Android'
                : /Windows/.test(ua) ? 'Windows'
                : /Mac OS X/.test(ua) ? 'macOS'
                : /Linux/.test(ua) ? 'Linux'
                : 'Dispositivo';
              const history = Array.isArray(state.user.loginHistory) ? state.user.loginHistory.slice(0, 24) : [];
              history.unshift({ at: nowIso, device: `${browser} · ${os}` });
              state.user.lastLoginAt = nowIso;
              state.user.loginHistory = history;
              try { sessionStorage.setItem(uidKey, '1'); } catch (_) {}
              Cloud.saveWorkspace(state).catch(() => {});
            }
          }
        } catch (_) {}
        syncOwnerAdminButton(fbUser.email);
        function checkMandatoryPasswordChange() {
          if (!state || !state.user || !state.user.mustChangePassword) return;
          if (document.getElementById('finora-force-pwd-backdrop')) return;
          const overlay = document.createElement('div');
          overlay.id = 'finora-force-pwd-backdrop';
          overlay.className = 'arc-dialog-backdrop is-open';
          overlay.setAttribute('role', 'dialog');
          overlay.setAttribute('aria-modal', 'true');
          overlay.style.zIndex = '9999';
          overlay.innerHTML = `
            <div class="arc-dialog" style="max-width:440px;width:92vw">
              <div class="arc-dialog-head">
                <div>
                  <h3 class="arc-dialog-title">Defina sua nova senha</h3>
                  <p class="arc-dialog-sub">Você entrou com uma senha temporária. Por segurança, crie uma nova senha pessoal para continuar usando o Finora.</p>
                </div>
              </div>
              <form id="finora-force-pwd-form" style="display:flex;flex-direction:column;gap:12px">
                <div class="arc-field">
                  <label class="arc-label" for="force-pwd-new">Nova senha (mínimo 6 caracteres)</label>
                  <input class="arc-input" id="force-pwd-new" type="password" minlength="6" required autocomplete="new-password" placeholder="Digite sua nova senha" />
                </div>
                <div class="arc-field">
                  <label class="arc-label" for="force-pwd-confirm">Confirmar nova senha</label>
                  <input class="arc-input" id="force-pwd-confirm" type="password" minlength="6" required autocomplete="new-password" placeholder="Repita a nova senha" />
                </div>
                <div id="force-pwd-err" style="display:none;font-size:12px;color:#ef4444"></div>
                <div class="arc-dialog-foot" style="margin-top:4px">
                  <button type="submit" class="arc-btn arc-btn-primary" id="force-pwd-submit" style="width:100%">Salvar nova senha</button>
                </div>
              </form>
            </div>
          `;
          document.body.appendChild(overlay);
          const form = overlay.querySelector('#finora-force-pwd-form');
          const errEl = overlay.querySelector('#force-pwd-err');
          const submitBtn = overlay.querySelector('#force-pwd-submit');
          form.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            errEl.style.display = 'none';
            const p1 = String(overlay.querySelector('#force-pwd-new').value || '');
            const p2 = String(overlay.querySelector('#force-pwd-confirm').value || '');
            if (p1.length < 6) {
              errEl.textContent = 'A senha deve ter pelo menos 6 caracteres.';
              errEl.style.display = 'block';
              return;
            }
            if (p1 !== p2) {
              errEl.textContent = 'As senhas não coincidem.';
              errEl.style.display = 'block';
              return;
            }
            submitBtn.disabled = true;
            submitBtn.textContent = 'Salvando...';
            try {
              await Cloud.setAccountPassword(p1);
              await Cloud.clearMyMustChangePassword();
              if (state && state.user) state.user.mustChangePassword = false;
              overlay.remove();
              UI.toast('Nova senha definida com sucesso!', 'success');
            } catch (err) {
              console.error(err);
              errEl.textContent = err && err.code === 'auth/requires-recent-login'
                ? 'Por segurança, saia e entre novamente com a senha temporária para alterar.'
                : (err.message || 'Não foi possível salvar a nova senha.');
              errEl.style.display = 'block';
              submitBtn.disabled = false;
              submitBtn.textContent = 'Salvar nova senha';
            }
          });
        }

        isBooted = true;
        render();
        checkMandatoryPasswordChange();
        startSupportTicketsListener();
        const checkOfAutoSync = () => {
          try {
            const mins = Number(localStorage.getItem('finora_of_auto_sync_min_v1') || '0');
            if (!mins || mins < 30 || ofSyncing) return;
            const cfg = loadOfConfig();
            const hasItems = (cfg.items || []).some((i) => i && String(i.itemId || '').trim());
            if (!cfg.clientId || !cfg.clientSecret || !hasItems) return;
            const lastMs = ofSyncResult && ofSyncResult.syncedAt ? new Date(ofSyncResult.syncedAt).getTime() : 0;
            if (!lastMs || (Date.now() - lastMs) >= mins * 60000) {
              const now = new Date();
              const pad = (n) => String(n).padStart(2, '0');
              const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
              const fromStr = ofFromDate || `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
              const toStr = ofToDate || todayStr;
              runOpenFinanceSync(fromStr, toStr);
            }
          } catch (_) {}
        };
        setTimeout(checkOfAutoSync, 4000);
        setInterval(checkOfAutoSync, 60000);
        unsubWorkspace = Cloud.subscribeWorkspace(fbUser.uid, (nextState) => {
          state = nextState;
          if (!modalBackdrop.classList.contains('is-open')) {
            render();
          }
          checkMandatoryPasswordChange();
        });
      } catch (err) {
        console.error(err);
        contentEl.innerHTML = `
          <div class="empty-state" style="margin-top:32px">
            <h3>Não foi possível carregar sua conta na nuvem</h3>
            <p>Verifique sua conexão com a internet ou entre novamente.</p>
            <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.location.reload()">Tentar novamente</button>
          </div>
        `;
      }
    });
  });

  // Global Search (Lançamentos, Contas, Cartões e Categorias)
  function openGlobalSearch() {
    if (!state) return;
    showModal(`
      <div class="arc-dialog-head" style="padding-bottom:10px">
        <div style="display:flex;align-items:center;gap:8px;flex:1">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--text-muted);flex-shrink:0"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" id="finora-global-search-input" class="arc-input" placeholder="Buscar lançamentos, contas, cartões ou categorias..." style="border:none;box-shadow:none;padding:4px 0;font-size:14.5px;background:transparent" autocomplete="off" />
        </div>
        <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
      </div>
      <div id="finora-global-search-results" style="max-height:56vh;overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding-top:4px"></div>
    `);

    const inputEl = document.getElementById('finora-global-search-input');
    const resultsEl = document.getElementById('finora-global-search-results');
    if (!inputEl || !resultsEl) return;

    const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    const renderResults = (rawQ) => {
      const q = norm(rawQ.trim());
      const accounts = (state.accounts || []).filter((a) => !q || norm(a.name).includes(q) || norm(a.bank).includes(q));
      const cards = (state.cards || []).filter((c) => !q || norm(c.name).includes(q) || norm(c.bank).includes(q) || String(c.last4 || '').includes(q));
      const allCats = Array.from(new Set([...getCategoriesForType('expense'), ...getCategoriesForType('income')]));
      const cats = allCats.filter((c) => !q || norm(c).includes(q));
      const txs = (state.transactions || [])
        .filter((t) => !q || norm(t.description).includes(q) || norm(t.category).includes(q) || String(t.amount || '').includes(q) || String(t.date || '').includes(q))
        .slice(0, q ? 20 : 8);

      const sections = [];

      if (accounts.length > 0) {
        sections.push(`
          <div>
            <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;color:var(--text-muted);margin-bottom:6px">Contas (${accounts.length})</div>
            <div style="display:flex;flex-direction:column;gap:4px">
              ${accounts.slice(0, 6).map((a) => `
                <button type="button" class="js-gs-acc" data-acc-id="${esc(a.id)}" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--surface);cursor:pointer;text-align:left;width:100%">
                  <div style="display:flex;align-items:center;gap:8px;min-width:0">
                    ${Store.renderBankLogo(a.bankId || a.bank, 24, a.customLogo)}
                    <span style="font-size:13px;font-weight:600;color:var(--foreground)">${esc(a.name)}</span>
                  </div>
                  <span class="tabular" style="font-size:12.5px;font-weight:600;color:var(--text-secondary)">${fmt(a.balance)}</span>
                </button>
              `).join('')}
            </div>
          </div>
        `);
      }

      if (cards.length > 0) {
        sections.push(`
          <div>
            <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;color:var(--text-muted);margin-bottom:6px">Cartões (${cards.length})</div>
            <div style="display:flex;flex-direction:column;gap:4px">
              ${cards.slice(0, 6).map((c) => `
                <button type="button" class="js-gs-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--surface);cursor:pointer;text-align:left;width:100%">
                  <div style="display:flex;align-items:center;gap:8px;min-width:0">
                    ${Store.renderBankLogo(c.bankId || c.bank, 24)}
                    <span style="font-size:13px;font-weight:600;color:var(--foreground)">${esc(c.name)} ${c.last4 ? `(•••• ${esc(c.last4)})` : ''}</span>
                  </div>
                  <span style="font-size:11.5px;color:var(--text-muted)">Ver cartões ›</span>
                </button>
              `).join('')}
            </div>
          </div>
        `);
      }

      if (txs.length > 0) {
        sections.push(`
          <div>
            <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;color:var(--text-muted);margin-bottom:6px">Lançamentos (${txs.length}${q ? '' : ' recentes'})</div>
            <div style="display:flex;flex-direction:column;gap:4px">
              ${txs.map((t) => {
                const isInc = t.type === 'income';
                return `
                  <button type="button" class="js-gs-tx" data-tx-id="${esc(t.id)}" data-tx-date="${esc(t.date || '')}" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--surface);cursor:pointer;text-align:left;width:100%">
                    <div style="min-width:0">
                      <div style="font-size:13px;font-weight:600;color:var(--foreground);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.description)}</div>
                      <div style="font-size:11.5px;color:var(--text-muted)">${esc(fmtIsoDateBr(t.date) || t.date || '')} · ${esc(t.category || 'Sem categoria')}</div>
                    </div>
                    <span class="tabular ${isInc ? 'amount-pos' : 'amount-neg'}" style="font-size:12.5px;font-weight:600;white-space:nowrap">${isInc ? '+' : '-'} ${fmt(t.amount)}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `);
      }

      if (q && cats.length > 0) {
        sections.push(`
          <div>
            <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;color:var(--text-muted);margin-bottom:6px">Categorias (${cats.length})</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              ${cats.slice(0, 12).map((c) => `
                <button type="button" class="arc-badge js-gs-cat" style="cursor:pointer;height:26px;font-size:12px">${esc(c)}</button>
              `).join('')}
            </div>
          </div>
        `);
      }

      resultsEl.innerHTML = sections.length > 0
        ? sections.join('')
        : '<div style="padding:24px 12px;text-align:center;font-size:13px;color:var(--text-muted)">Nenhum resultado encontrado para essa busca.</div>';

      resultsEl.querySelectorAll('.js-gs-acc').forEach((btn) => {
        btn.addEventListener('click', () => {
          closeModal();
          openAccountStatement(btn.dataset.accId);
        });
      });
      resultsEl.querySelectorAll('.js-gs-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          closeModal();
          navigate('cards');
        });
      });
      resultsEl.querySelectorAll('.js-gs-cat').forEach((btn) => {
        btn.addEventListener('click', () => {
          closeModal();
          navigate('categories');
        });
      });
      resultsEl.querySelectorAll('.js-gs-tx').forEach((btn) => {
        btn.addEventListener('click', () => {
          const dt = btn.dataset.txDate || '';
          if (dt.length >= 7) {
            const [y, m] = dt.slice(0, 7).split('-').map(Number);
            if (y && m) {
              txYear = y;
              txMonth = m - 1;
            }
          }
          closeModal();
          navigate('transactions');
          setTimeout(() => openModal('editTx', btn.dataset.txId), 60);
        });
      });
    };

    inputEl.addEventListener('input', () => renderResults(inputEl.value));
    renderResults('');
    setTimeout(() => inputEl.focus(), 40);
  }

  const globalSearchBtn = document.getElementById('btn-global-search');
  if (globalSearchBtn) {
    globalSearchBtn.addEventListener('click', openGlobalSearch);
  }
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
      e.preventDefault();
      openGlobalSearch();
    }
  });

  // Click any bank logo (.js-upload-bank-logo) or modal upload button to attach a custom logo
  document.addEventListener('click', (e) => {
    const clearModalBtn = e.target.closest('#btn-m-acc-clear-logo');
    if (clearModalBtn) {
      e.preventDefault();
      const hidden = document.getElementById('m-acc-custom-logo');
      const prev = document.getElementById('m-acc-logo-preview');
      const bankId = document.getElementById('m-acc-bank-id')?.value || 'outro';
      if (hidden) hidden.value = '';
      if (prev) prev.innerHTML = Store.renderBankLogo(bankId, 34, '');
      clearModalBtn.style.display = 'none';
      return;
    }

    const modalUploadBtn = e.target.closest('#btn-m-acc-upload-logo');
    if (modalUploadBtn) {
      e.preventDefault();
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/png,image/jpeg,image/webp,image/svg+xml,image/*';
      inp.addEventListener('change', () => {
        const file = inp.files && inp.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          if (!dataUrl) return;
          const img = new Image();
          img.onload = () => {
            let finalUrl = '';
            try {
              const canvas = document.createElement('canvas');
              const size = 72;
              canvas.width = size;
              canvas.height = size;
              const ctx = canvas.getContext('2d');
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, size, size);
              const scale = Math.min(size / img.width, size / img.height);
              const w = img.width * scale;
              const h = img.height * scale;
              ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
              const webp = canvas.toDataURL('image/webp', 0.82);
              finalUrl = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85);
            } catch (_) {
              finalUrl = dataUrl.length <= 60000 ? dataUrl : '';
            }
            if (!finalUrl) {
              UI.toast('Imagem muito grande. Tente um arquivo menor.', 'warning');
              return;
            }
            const hidden = document.getElementById('m-acc-custom-logo');
            const prev = document.getElementById('m-acc-logo-preview');
            const clr = document.getElementById('btn-m-acc-clear-logo');
            if (hidden) hidden.value = finalUrl;
            if (prev) prev.innerHTML = Store.renderBankLogo('outro', 34, finalUrl);
            if (clr) clr.style.display = '';
          };
          img.onerror = () => UI.toast('Não foi possível ler essa imagem.', 'warning');
          img.src = dataUrl;
        };
        reader.readAsDataURL(file);
      });
      inp.click();
      return;
    }

    const btn = e.target.closest('.js-upload-bank-logo');
    if (!btn || !state) return;
    e.preventDefault();
    e.stopPropagation();
    const accId = btn.dataset.accId;
    const acc = (state.accounts || []).find((a) => a.id === accId);
    if (!acc) return;

    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/png,image/jpeg,image/webp,image/svg+xml,image/*';
    inp.addEventListener('change', () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        if (!dataUrl) return;
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            const size = 72;
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, size, size);
            const scale = Math.min(size / img.width, size / img.height);
            const w = img.width * scale;
            const h = img.height * scale;
            ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
            const webp = canvas.toDataURL('image/webp', 0.82);
            acc.customLogo = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85);
          } catch (_) {
            acc.customLogo = dataUrl.length <= 60000 ? dataUrl : '';
          }
          if (!acc.customLogo) {
            UI.toast('Imagem muito grande. Tente um arquivo menor.', 'warning');
            return;
          }
          if (Store.syncCustomBankLogos) Store.syncCustomBankLogos(state.accounts);
          saveAndRender();
          UI.toast(`Logo de ${acc.name} atualizada!`, 'success');
        };
        img.onerror = () => UI.toast('Não foi possível ler essa imagem.', 'warning');
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
    inp.click();
  }, true);
})();
