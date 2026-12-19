/* ==========================================================================
   Finora Main Application Controller
   ========================================================================== */

(function () {
  const Store = window.FinoraStore;
  const UI = window.ArcUI;
  const fmt = Store.formatBRL;

  // Ensure session exists (if user lands directly on /finora/app, auto-activate test account)
  let state = Store.loadState();
  let session = Store.getSession();
  if (!session || !session.loggedIn) {
    session = {
      loggedIn: true,
      email: state.user.email,
      preferredName: state.user.preferredName,
      isDemo: true,
    };
    Store.setSession(session);
  }

  let currentView = 'overview';
  let txFilter = 'all';

  const VIEW_TITLES = {
    overview: 'Visão Geral',
    transactions: 'Lançamentos & Contas Fixas',
    income: 'Rendas, Escala & Holerite',
    accounts: 'Contas & Subcontas',
    cards: 'Cartões de Crédito',
    debts: 'Dívidas & Consignado CLT',
    settings: 'Configurações',
  };

  // DOM refs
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

  function saveAndRender() {
    Store.saveState(state);
    render();
  }

  // Computed metrics across the whole app
  function getMetrics() {
    const mainAccounts = state.accounts.filter((a) => !a.isSubaccount);
    const subAccounts = state.accounts.filter((a) => a.isSubaccount);
    const availableBalance = Store.round2(mainAccounts.reduce((s, a) => s + (Number(a.balance) || 0), 0));
    const subBalance = Store.round2(subAccounts.reduce((s, a) => s + (Number(a.balance) || 0), 0));

    const payrolls = state.incomes.map((inc) => ({
      income: inc,
      calc: Store.calculateIncomePayroll(inc, state.debts, state.absences),
    }));

    const expectedNetIncome = Store.round2(payrolls.reduce((s, p) => s + p.calc.netMonthly, 0));
    const totalFixedBills = Store.round2(state.recurringBills.reduce((s, b) => s + (Number(b.amount) || 0), 0));
    const unpaidFixedBills = Store.round2(
      state.recurringBills.filter((b) => !b.paid).reduce((s, b) => s + (Number(b.amount) || 0), 0)
    );

    const totalCardsInvoice = Store.round2(
      state.cards.reduce((s, c) => s + c.purchases.reduce((ps, p) => ps + (Number(p.amount) || 0), 0), 0)
    );

    const freeMargin = Store.round2(expectedNetIncome - totalFixedBills - totalCardsInvoice);

    return {
      mainAccounts,
      subAccounts,
      availableBalance,
      subBalance,
      payrolls,
      expectedNetIncome,
      totalFixedBills,
      unpaidFixedBills,
      totalCardsInvoice,
      freeMargin,
    };
  }

  function accountName(id) {
    const a = state.accounts.find((x) => x.id === id);
    return a ? a.name : 'Conta removida';
  }

  // Navigation
  function navigate(view) {
    currentView = view;
    titleEl.textContent = VIEW_TITLES[view] || 'Finora';
    document.querySelectorAll('#sidebar-nav .nav-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === view);
    });
    sidebarEl.classList.remove('is-open');
    backdropEl.classList.remove('is-open');
    render();
  }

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

  document.getElementById('btn-logout').addEventListener('click', () => {
    Store.clearSession();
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
    modalBackdrop.classList.add('is-open');
    modalBox.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
  }

  // =========================================================================
  // RENDER VIEWS
  // =========================================================================
  function render() {
    userNameEl.textContent = state.user.preferredName || 'Usuário';

    if (currentView === 'overview') renderOverview();
    else if (currentView === 'transactions') renderTransactions();
    else if (currentView === 'income') renderIncome();
    else if (currentView === 'accounts') renderAccounts();
    else if (currentView === 'cards') renderCards();
    else if (currentView === 'debts') renderDebts();
    else if (currentView === 'settings') renderSettings();

    UI.initDropdowns(contentEl);
  }

  // 1. OVERVIEW
  function renderOverview() {
    const m = getMetrics();
    const cltPayroll = m.payrolls.find((p) => p.income.type === 'CLT');

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <h2 style="font-size:1.35rem;font-weight:500">Olá, ${esc(state.user.preferredName)}</h2>
          <p style="font-size:13px;color:var(--text-secondary)">Resumo consolidado de Dezembro/2026 · Conta ${esc(state.user.plan)}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('holerite')">Interpretar Holerite</button>
          <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('tx')">+ Lançamento</button>
        </div>
      </div>

      <section class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label"><span>Saldo p/ pagamentos</span><span class="arc-badge">Livre</span></div>
          <div class="kpi-value tabular">${fmt(m.availableBalance)}</div>
          <div class="kpi-sub">${m.mainAccounts.length} contas principais (subcontas isoladas)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Guardado em subcontas</span><span class="arc-badge arc-badge-info">Isolado</span></div>
          <div class="kpi-value tabular">${fmt(m.subBalance)}</div>
          <div class="kpi-sub">${m.subAccounts.length} caixinhas / porquinhos / cofrinhos</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Renda líquida prevista</span><span class="arc-badge">Mês</span></div>
          <div class="kpi-value tabular">${fmt(m.expectedNetIncome)}</div>
          <div class="kpi-sub">Já com INSS, DSR e consignado CLT</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Margem livre estimada</span><span class="arc-badge ${m.freeMargin >= 0 ? 'arc-badge-success' : 'arc-badge-danger'}">${m.freeMargin >= 0 ? 'Saudável' : 'Atenção'}</span></div>
          <div class="kpi-value tabular" style="color:${m.freeMargin >= 0 ? 'var(--success)' : 'var(--danger)'}">${fmt(m.freeMargin)}</div>
          <div class="kpi-sub">Base para futuras consultas da Nora</div>
        </div>
      </section>

      <div class="grid-2-1">
        <section class="arc-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Últimos lançamentos</h3>
              <p class="card-sub">Entradas, saídas e transferências recentes</p>
            </div>
            <button class="arc-btn arc-btn-ghost arc-btn-sm" onclick="window.FinoraApp.navigate('transactions')">Ver todos</button>
          </div>
          <div class="data-list">
            ${state.transactions.slice(0, 6).map((t) => {
              const cls = t.type === 'income' ? 'amount-pos' : t.type === 'expense' ? 'amount-neg' : 'amount-neu';
              const sign = t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '⇄';
              const accInfo = t.type === 'transfer' ? `${accountName(t.accountId)} → ${accountName(t.toAccountId)}` : accountName(t.accountId);
              return `
                <div class="data-row">
                  <div class="data-row-main">
                    <span class="data-row-title">${esc(t.description)}</span>
                    <span class="data-row-meta"><span>${esc(t.date)}</span> · <span>${esc(t.category)}</span> · <span>${esc(accInfo)}</span></span>
                  </div>
                  <div class="data-row-right">
                    <span class="${cls} tabular">${sign} ${fmt(t.amount)}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </section>

        <section class="arc-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Previsão de Holerite &amp; Fixas</h3>
              <p class="card-sub">Próximos eventos financeiros</p>
            </div>
            <button class="arc-btn arc-btn-ghost arc-btn-sm" onclick="window.FinoraApp.navigate('income')">Detalhes</button>
          </div>

          ${cltPayroll ? `
            <div class="payroll-breakdown" style="margin-bottom:16px">
              <div class="payroll-line">
                <span style="color:var(--text-secondary)">${esc(cltPayroll.income.company)} (CLT)</span>
                <span class="arc-badge">Escala ${esc(cltPayroll.income.scheduleType)}</span>
              </div>
              ${cltPayroll.income.hasAdvance ? `
                <div class="payroll-line">
                  <span>Adiantamento (${cltPayroll.income.advancePercent}% · dia ${cltPayroll.calc.advanceDay})</span>
                  <span class="tabular amount-pos">${fmt(cltPayroll.calc.advanceAmount)}</span>
                </div>
              ` : ''}
              <div class="payroll-line">
                <span>INSS + IRRF + VT</span>
                <span class="tabular amount-neg">- ${fmt(cltPayroll.calc.inss + cltPayroll.calc.irrf + cltPayroll.calc.vtDiscount)}</span>
              </div>
              ${cltPayroll.calc.cltLoanDiscount > 0 ? `
                <div class="payroll-line">
                  <span>Empréstimo CLT (folha)</span>
                  <span class="tabular amount-neg">- ${fmt(cltPayroll.calc.cltLoanDiscount)}</span>
                </div>
              ` : ''}
              ${cltPayroll.calc.absenceDiscount > 0 ? `
                <div class="payroll-line">
                  <span>Faltas (${cltPayroll.calc.absenceDays}d) + DSR (${cltPayroll.calc.dsrDays}d)</span>
                  <span class="tabular amount-neg">- ${fmt(cltPayroll.calc.absenceDiscount)}</span>
                </div>
              ` : ''}
              <div class="payroll-line is-total">
                <span>Saldo previsto dia ${cltPayroll.calc.payDay}</span>
                <span class="tabular">${fmt(cltPayroll.calc.endOfMonthNet)}</span>
              </div>
            </div>
          ` : ''}

          <div class="data-list">
            ${state.recurringBills.filter((b) => !b.paid).map((b) => `
              <div class="data-row">
                <div class="data-row-main">
                  <span class="data-row-title">${esc(b.name)}</span>
                  <span class="data-row-meta">Vence dia ${b.dueDay} · ${esc(accountName(b.accountId))}</span>
                </div>
                <div class="data-row-right">
                  <span class="tabular amount-neg">${fmt(b.amount)}</span>
                  <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.payBill('${b.id}')">Pagar</button>
                </div>
              </div>
            `).join('') || '<p style="font-size:13px;color:var(--text-muted)">Todas as contas fixas do mês foram pagas.</p>'}
          </div>
        </section>
      </div>
    `;
  }

  // 2. TRANSACTIONS & RECURRING BILLS
  function renderTransactions() {
    const filtered = state.transactions.filter((t) => txFilter === 'all' || t.type === txFilter);

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div class="arc-tabs" role="tablist">
          <button class="arc-tab ${txFilter === 'all' ? 'is-active' : ''}" onclick="window.FinoraApp.setTxFilter('all')">Todos</button>
          <button class="arc-tab ${txFilter === 'income' ? 'is-active' : ''}" onclick="window.FinoraApp.setTxFilter('income')">Entradas</button>
          <button class="arc-tab ${txFilter === 'expense' ? 'is-active' : ''}" onclick="window.FinoraApp.setTxFilter('expense')">Saídas</button>
          <button class="arc-tab ${txFilter === 'transfer' ? 'is-active' : ''}" onclick="window.FinoraApp.setTxFilter('transfer')">Transferências</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('transfer')">Transferência</button>
          <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('bill')">+ Conta Fixa</button>
          <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('tx')">+ Lançamento</button>
        </div>
      </div>

      <div class="grid-2-1">
        <section class="arc-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Extrato de lançamentos</h3>
              <p class="card-sub">${filtered.length} registro(s) exibido(s)</p>
            </div>
          </div>
          <div class="data-list">
            ${filtered.map((t) => {
              const cls = t.type === 'income' ? 'amount-pos' : t.type === 'expense' ? 'amount-neg' : 'amount-neu';
              const sign = t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '⇄';
              const accLabel = t.type === 'transfer' ? `${accountName(t.accountId)} → ${accountName(t.toAccountId)}` : accountName(t.accountId);
              return `
                <div class="data-row">
                  <div class="data-row-main">
                    <span class="data-row-title">${esc(t.description)}</span>
                    <span class="data-row-meta"><span>${esc(t.date)}</span> · <span>${esc(t.category)}</span> · <span>${esc(accLabel)}</span></span>
                  </div>
                  <div class="data-row-right">
                    <span class="${cls} tabular">${sign} ${fmt(t.amount)}</span>
                    <button class="arc-btn arc-btn-ghost arc-btn-sm" onclick="window.FinoraApp.deleteTx('${t.id}')" title="Remover">×</button>
                  </div>
                </div>
              `;
            }).join('') || '<p style="font-size:13px;color:var(--text-muted)">Nenhum lançamento nesta categoria.</p>'}
          </div>
        </section>

        <section class="arc-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Contas fixas &amp; recorrentes</h3>
              <p class="card-sub">Despesas mensais previstas</p>
            </div>
          </div>
          <div class="data-list">
            ${state.recurringBills.map((b) => `
              <div class="data-row">
                <div class="data-row-main">
                  <span class="data-row-title">${esc(b.name)}</span>
                  <span class="data-row-meta">Dia ${b.dueDay} · ${esc(b.category)} · ${esc(accountName(b.accountId))}</span>
                </div>
                <div class="data-row-right">
                  <span class="tabular">${fmt(b.amount)}</span>
                  ${b.paid
                    ? '<span class="arc-badge arc-badge-success">Pago</span>'
                    : `<button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.payBill('${b.id}')">Pagar</button>`
                  }
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  }

  // 3. INCOME, WORK SCHEDULE, ABSENCES (DSR) & HOLERITE
  function renderIncome() {
    const m = getMetrics();

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <h2 style="font-size:1.25rem;font-weight:500">Fontes de renda &amp; Folha automática</h2>
          <p style="font-size:13px;color:var(--text-secondary)">Cálculo automático de INSS progressivo, IRRF, adiantamento, escala, faltas com DSR e empréstimos CLT.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('absence')">Registrar Falta (DSR)</button>
          <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('holerite')">Interpretar Holerite</button>
          <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('income')">+ Nova Renda</button>
        </div>
      </div>

      <div class="grid-2">
        ${m.payrolls.map(({ income, calc }) => {
          const myAbs = state.absences.filter((a) => a.incomeId === income.id);
          return `
            <article class="arc-card">
              <div class="card-head">
                <div>
                  <div style="display:flex;align-items:center;gap:8px">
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
                    <button class="arc-dropdown-item" type="button" onclick="window.FinoraApp.openModal('schedule', '${income.id}')">Editar escala &amp; horário</button>
                    <button class="arc-dropdown-item" type="button" onclick="window.FinoraApp.openModal('absence', '${income.id}')">Registrar falta</button>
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
                    <span>Vale Transporte (6% até teto)</span>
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
                    <span>Restante líquido a cair no dia ${calc.payDay}</span>
                    <span class="tabular" style="font-weight:600;color:var(--foreground)">${fmt(calc.endOfMonthNet)}</span>
                  </div>
                ` : ''}
              </div>

              <div style="margin-top:14px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12.5px;color:var(--text-secondary)">
                <span class="arc-badge">Escala ${esc(income.scheduleType)}</span>
                <span class="arc-badge">${esc(income.shiftStart)} às ${esc(income.shiftEnd)}</span>
                <span class="arc-badge">${income.dayOffMode === 'fixa' ? 'Folgas fixas: ' + (income.daysOff || []).join(', ') : 'Folgas aleatórias / escala móvel'}</span>
              </div>

              ${myAbs.length > 0 ? `
                <div class="subaccount-list">
                  <div style="font-size:12px;font-weight:500;color:var(--text-secondary)">Faltas lançadas neste mês</div>
                  ${myAbs.map((a) => `
                    <div class="subaccount-pill">
                      <div>
                        <div style="font-size:13px;font-weight:500">${esc(a.date)} · ${a.type === 'unjustified' ? 'Sem justificativa (Dia + DSR)' : a.type === 'half' ? 'Meio período' : 'Justificada (sem desconto)'}</div>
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

      <section class="arc-card">
        <div class="card-head">
          <div>
            <h3 class="card-title">Holerites confirmados</h3>
            <p class="card-sub">Histórico de holerites interpretados e revisados</p>
          </div>
          <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('holerite')">+ Interpretar Holerite</button>
        </div>
        <div class="data-list">
          ${state.holerites.map((h) => `
            <div class="data-row">
              <div class="data-row-main">
                <span class="data-row-title">${esc(h.company)} — ${esc(h.competence)}</span>
                <span class="data-row-meta">
                  Bruto ${fmt(h.gross)} · Adiant. ${fmt(h.advance)} · INSS ${fmt(h.inss)} · IRRF ${fmt(h.irrf)} · Consignado ${fmt(h.cltLoan)} · Faltas/DSR ${fmt(h.absences)}
                </span>
              </div>
              <div class="data-row-right">
                <span class="tabular amount-pos" style="font-weight:600">Líquido: ${fmt(h.net)}</span>
              </div>
            </div>
          `).join('') || '<p style="font-size:13px;color:var(--text-muted)">Nenhum holerite registrado ainda.</p>'}
        </div>
      </section>
    `;
  }

  // 4. ACCOUNTS & SUBACCOUNTS
  function renderAccounts() {
    const m = getMetrics();

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <h2 style="font-size:1.25rem;font-weight:500">Contas bancárias &amp; Subcontas</h2>
          <p style="font-size:13px;color:var(--text-secondary)">Subcontas (Caixinha, Porquinho, Cofrinho, Investimento) ficam vinculadas ao banco original, mas não entram no saldo para pagamentos.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('subaccount')">+ Nova Subconta</button>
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

      <div class="grid-2">
        ${m.mainAccounts.map((acc) => {
          const subs = m.subAccounts.filter((s) => s.parentId === acc.id);
          return `
            <article class="arc-card">
              <div class="card-head" style="margin-bottom:8px">
                <div>
                  <h3 class="card-title">${esc(acc.name)}</h3>
                  <p class="card-sub">${esc(acc.bank)} · ${esc(acc.type)}</p>
                </div>
                <div style="text-align:right">
                  <div class="tabular" style="font-family:var(--font-display);font-size:1.3rem;font-weight:500">${fmt(acc.balance)}</div>
                  <span class="arc-badge" style="margin-top:4px">Saldo livre</span>
                </div>
              </div>

              <div class="subaccount-list">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <span style="font-size:12px;font-weight:500;color:var(--text-secondary)">Subcontas vinculadas (${subs.length})</span>
                  <button class="arc-btn arc-btn-ghost arc-btn-sm" onclick="window.FinoraApp.openModal('subaccount', '${acc.id}')">+ Criar subconta</button>
                </div>
                ${subs.map((sub) => `
                  <div class="subaccount-pill">
                    <div>
                      <div style="font-size:13px;font-weight:500">${esc(sub.name)}</div>
                      <div style="font-size:11.5px;color:var(--text-muted)">${esc(sub.type)} · Não conta p/ pagamentos</div>
                    </div>
                    <div style="text-align:right">
                      <div class="tabular" style="font-weight:600;font-size:13.5px">${fmt(sub.balance)}</div>
                      ${sub.goal ? `<div style="font-size:11px;color:var(--text-muted)">Meta ${fmt(sub.goal)}</div>` : ''}
                    </div>
                  </div>
                `).join('') || '<div style="font-size:12.5px;color:var(--text-muted)">Nenhuma caixinha ou subconta neste banco.</div>'}
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  // 5. CREDIT CARDS
  function renderCards() {
    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <h2 style="font-size:1.25rem;font-weight:500">Cartões de Crédito</h2>
          <p style="font-size:13px;color:var(--text-secondary)">Limite, fechamento, vencimento, compras parceladas e assinaturas recorrentes.</p>
        </div>
        <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('card')">+ Novo Cartão</button>
      </div>

      <div class="grid-2">
        ${state.cards.map((card) => {
          const used = Store.round2(card.purchases.reduce((s, p) => s + (Number(p.amount) || 0), 0));
          const avail = Store.round2(Math.max(0, card.limit - used));
          const pct = Math.min(100, Math.round((used / (card.limit || 1)) * 100));
          return `
            <article class="arc-card">
              <div class="cc-header">
                <div>
                  <h3 class="card-title">${esc(card.name)}</h3>
                  <div class="cc-chip">${esc(card.bank)} · •••• ${esc(card.last4)}</div>
                </div>
                <div class="arc-dropdown">
                  <button class="arc-dropdown-trigger" type="button" aria-haspopup="menu" aria-expanded="false">
                    <span>Opções</span>
                    <svg class="arc-dropdown-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m6 9 6 6 6-6"/></svg>
                  </button>
                  <div class="arc-dropdown-menu" role="menu">
                    <button class="arc-dropdown-item" type="button" onclick="window.FinoraApp.openModal('cardPurchase', '${card.id}')">Lançar compra / recorrente</button>
                    <div class="arc-dropdown-sep"></div>
                    <button class="arc-dropdown-item is-danger" type="button" onclick="window.FinoraApp.deleteCard('${card.id}')">Remover cartão</button>
                  </div>
                </div>
              </div>

              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:12px">
                <div>
                  <div style="font-size:11.5px;color:var(--text-muted)">Fatura atual</div>
                  <div class="tabular" style="font-weight:600;font-size:1rem">${fmt(used)}</div>
                </div>
                <div>
                  <div style="font-size:11.5px;color:var(--text-muted)">Limite disponível</div>
                  <div class="tabular" style="font-weight:500;font-size:1rem;color:var(--success)">${fmt(avail)}</div>
                </div>
                <div>
                  <div style="font-size:11.5px;color:var(--text-muted)">Fech. / Venc.</div>
                  <div style="font-weight:500;font-size:13px">Dia ${card.closingDay} / Dia ${card.dueDay}</div>
                </div>
              </div>

              <div class="arc-progress" style="margin-bottom:16px">
                <div class="arc-progress-bar ${pct > 80 ? 'is-danger' : ''}" style="width:${pct}%"></div>
              </div>

              <div class="data-list">
                ${card.purchases.map((p) => `
                  <div class="data-row">
                    <div class="data-row-main">
                      <span class="data-row-title">${esc(p.description)}</span>
                      <span class="data-row-meta">
                        <span>${esc(p.date)}</span> · <span>${esc(p.category)}</span>
                        ${p.recurring ? '<span class="arc-badge arc-badge-info" style="height:19px;font-size:10.5px">Recorrente</span>' : `<span>· ${esc(p.installments)}</span>`}
                      </span>
                    </div>
                    <div class="data-row-right">
                      <span class="tabular" style="font-weight:500">${fmt(p.amount)}</span>
                    </div>
                  </div>
                `).join('') || '<p style="font-size:13px;color:var(--text-muted)">Nenhuma compra lançada.</p>'}
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  // 6. DEBTS & CLT LOANS
  function renderDebts() {
    const cltDebts = state.debts.filter((d) => d.isCltLoan);
    const extDebts = state.debts.filter((d) => !d.isCltLoan);

    contentEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <h2 style="font-size:1.25rem;font-weight:500">Dívidas externas &amp; Empréstimos CLT</h2>
          <p style="font-size:13px;color:var(--text-secondary)">Registre atualizações de propostas de renegociação e vincule consignados CLT ao holerite.</p>
        </div>
        <button class="arc-btn arc-btn-primary arc-btn-sm" onclick="window.FinoraApp.openModal('debt')">+ Nova Dívida / Consignado</button>
      </div>

      ${cltDebts.length > 0 ? `
        <section class="arc-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Empréstimos CLT (Desconto automático em folha)</h3>
              <p class="card-sub">Estes valores já são abatidos automaticamente da previsão líquida da empresa vinculada</p>
            </div>
          </div>
          <div class="data-list">
            ${cltDebts.map((d) => `
              <div class="data-row">
                <div class="data-row-main">
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                    <span class="data-row-title">${esc(d.name)}</span>
                    <span class="arc-badge arc-badge-info">Desconta de: ${esc(d.company)}</span>
                  </div>
                  <span class="data-row-meta">${esc(d.creditor)} · Parcela ${d.paidInstallments}/${d.totalInstallments} · Saldo devedor ${fmt(d.currentAmount)}</span>
                </div>
                <div class="data-row-right">
                  <span class="tabular amount-neg" style="font-weight:600">- ${fmt(d.monthlyInstallment)}/mês</span>
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}

      <div class="grid-2">
        ${extDebts.map((d) => {
          const badgeCls =
            d.status === 'Vou renegociar'
              ? 'arc-badge-warning'
              : d.status === 'Quitada'
              ? 'arc-badge-success'
              : 'arc-badge';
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
                <div style="text-align:right">
                  <div style="font-size:11.5px;color:var(--text-muted)">Valor atual visto</div>
                  <div class="tabular" style="font-family:var(--font-display);font-size:1.25rem;font-weight:500">${fmt(d.currentAmount)}</div>
                </div>
              </div>

              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                <span style="font-size:12px;font-weight:500;color:var(--text-secondary)">Histórico de atualizações (${(d.updates || []).length})</span>
                <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.FinoraApp.openModal('debtUpdate', '${d.id}')">+ Atualizar proposta</button>
              </div>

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
    `;
  }

  // 7. SETTINGS
  function renderSettings() {
    const mainAccounts = state.accounts.filter((a) => !a.isSubaccount);

    contentEl.innerHTML = `
      <div class="grid-2">
        <section class="arc-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Perfil do usuário</h3>
              <p class="card-sub">Dados cadastrais e como você prefere ser chamado no Finora</p>
            </div>
          </div>
          <form id="settings-profile-form" style="display:flex;flex-direction:column;gap:14px">
            <div class="arc-field">
              <label class="arc-label">CPF</label>
              <input class="arc-input mono" value="${esc(state.user.cpf)}" readonly />
            </div>
            <div class="arc-field">
              <label class="arc-label">Nome completo</label>
              <input class="arc-input" value="${esc(state.user.fullName)}" readonly />
            </div>
            <div class="arc-field">
              <label class="arc-label" for="set-pref-name">Como prefere ser chamado</label>
              <input class="arc-input" id="set-pref-name" value="${esc(state.user.preferredName)}" required />
            </div>
            <div class="arc-field">
              <label class="arc-label" for="set-email">E-mail</label>
              <input class="arc-input" id="set-email" type="email" value="${esc(state.user.email)}" required />
            </div>
            <div>
              <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar perfil</button>
            </div>
          </form>
        </section>

        <section class="arc-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Criar Subconta (Caixinha / Porquinho / Cofrinho)</h3>
              <p class="card-sub">Vincule uma subconta a um banco existente sem somar ao saldo de pagamentos</p>
            </div>
          </div>
          <form id="settings-sub-form" style="display:flex;flex-direction:column;gap:14px">
            <div class="arc-field">
              <label class="arc-label" for="set-sub-parent">Banco original</label>
              <select class="arc-select" id="set-sub-parent" required>
                ${mainAccounts.map((a) => `<option value="${a.id}">${esc(a.name)} (${esc(a.bank)})</option>`).join('')}
              </select>
            </div>
            <div class="form-grid">
              <div class="arc-field">
                <label class="arc-label" for="set-sub-name">Nome da subconta</label>
                <input class="arc-input" id="set-sub-name" placeholder="Ex: Caixinha Emergência" required />
              </div>
              <div class="arc-field">
                <label class="arc-label" for="set-sub-type">Tipo</label>
                <select class="arc-select" id="set-sub-type">
                  <option>Caixinha (Nubank)</option>
                  <option>Porquinho (Inter)</option>
                  <option>Cofrinho (Mercado Pago)</option>
                  <option>Conta de Investimento</option>
                  <option>Reserva Separada</option>
                </select>
              </div>
            </div>
            <div class="form-grid">
              <div class="arc-field">
                <label class="arc-label" for="set-sub-bal">Saldo inicial (R$)</label>
                <input class="arc-input" id="set-sub-bal" type="number" step="0.01" value="0" />
              </div>
              <div class="arc-field">
                <label class="arc-label" for="set-sub-goal">Meta opcional (R$)</label>
                <input class="arc-input" id="set-sub-goal" type="number" step="0.01" placeholder="Ex: 5000" />
              </div>
            </div>
            <div>
              <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Criar subconta isolada</button>
            </div>
          </form>
        </section>
      </div>

      <section class="arc-card">
        <div class="card-head">
          <div>
            <h3 class="card-title">Aparência &amp; Dados da Conta Teste</h3>
            <p class="card-sub">Alternar tema visual ou restaurar todos os dados iniciais de demonstração</p>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
          <button class="arc-btn arc-btn-secondary arc-btn-sm" onclick="window.ArcUI.toggleTheme()">Alternar Claro / Escuro</button>
          <a href="../admin/" class="arc-btn arc-btn-secondary arc-btn-sm">Abrir Painel Admin (/admin)</a>
          <button class="arc-btn arc-btn-danger arc-btn-sm" id="btn-reset-demo">Restaurar conta teste original</button>
        </div>
      </section>
    `;

    document.getElementById('settings-profile-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.user.preferredName = document.getElementById('set-pref-name').value.trim();
      state.user.email = document.getElementById('set-email').value.trim();
      saveAndRender();
      UI.toast('Perfil atualizado com sucesso.', 'success');
    });

    document.getElementById('settings-sub-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const parentId = document.getElementById('set-sub-parent').value;
      const parent = state.accounts.find((a) => a.id === parentId);
      state.accounts.push({
        id: Store.uid('sub'),
        name: document.getElementById('set-sub-name').value.trim(),
        bank: parent ? parent.bank : 'Banco',
        type: document.getElementById('set-sub-type').value,
        balance: Number(document.getElementById('set-sub-bal').value) || 0,
        goal: Number(document.getElementById('set-sub-goal').value) || 0,
        isSubaccount: true,
        parentId,
      });
      saveAndRender();
      UI.toast('Subconta criada (isolada do saldo de pagamentos).', 'success');
    });

    document.getElementById('btn-reset-demo').addEventListener('click', () => {
      state = Store.resetState();
      render();
      UI.toast('Conta teste restaurada para o estado inicial.', 'success');
    });
  }

  // =========================================================================
  // MODALS (All Create / Edit / Parser Flows)
  // =========================================================================
  function openModal(type, targetId = null) {
    const mainAccounts = state.accounts.filter((a) => !a.isSubaccount);

    if (type === 'tx') {
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Novo lançamento</h3>
            <p class="arc-dialog-desc">Apenas contas principais (subcontas/caixinhas não aparecem para pagamento).</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-tx-form" class="form-grid">
          <div class="arc-field">
            <label class="arc-label">Tipo</label>
            <select class="arc-select" id="m-tx-type">
              <option value="expense">Saída</option>
              <option value="income">Entrada</option>
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor (R$)</label>
            <input class="arc-input" id="m-tx-amount" type="number" step="0.01" min="0.01" required />
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Descrição</label>
            <input class="arc-input" id="m-tx-desc" placeholder="Ex: Mercado, Aluguel, Projeto Freela..." required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Categoria</label>
            <input class="arc-input" id="m-tx-cat" value="Geral" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Conta principal</label>
            <select class="arc-select" id="m-tx-acc">
              ${mainAccounts.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}
            </select>
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Data</label>
            <input class="arc-input" id="m-tx-date" type="date" value="2026-12-19" required />
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar lançamento</button>
          </div>
        </form>
      `);
      document.getElementById('m-tx-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const txType = document.getElementById('m-tx-type').value;
        const amount = Number(document.getElementById('m-tx-amount').value);
        const accId = document.getElementById('m-tx-acc').value;
        const acc = state.accounts.find((a) => a.id === accId);
        if (acc) acc.balance = Store.round2(acc.balance + (txType === 'income' ? amount : -amount));
        state.transactions.unshift({
          id: Store.uid('tx'),
          type: txType,
          description: document.getElementById('m-tx-desc').value.trim(),
          category: document.getElementById('m-tx-cat').value.trim(),
          amount,
          date: document.getElementById('m-tx-date').value,
          accountId: accId,
        });
        closeModal();
        saveAndRender();
        UI.toast('Lançamento registrado.', 'success');
      });
    } else if (type === 'transfer') {
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Transferência entre contas</h3>
            <p class="arc-dialog-desc">Mova valores entre contas principais ou para suas caixinhas e subcontas.</p>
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
              ${state.accounts.map((a, idx) => `<option value="${a.id}" ${idx === 3 ? 'selected' : ''}>${esc(a.name)} ${a.isSubaccount ? '(Subconta)' : ''}</option>`).join('')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor (R$)</label>
            <input class="arc-input" id="m-tr-amount" type="number" step="0.01" min="0.01" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Data</label>
            <input class="arc-input" id="m-tr-date" type="date" value="2026-12-19" required />
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Descrição</label>
            <input class="arc-input" id="m-tr-desc" placeholder="Ex: Guardar na Caixinha Reserva" required />
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Transferir</button>
          </div>
        </form>
      `);
      document.getElementById('m-tr-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const fromId = document.getElementById('m-tr-from').value;
        const toId = document.getElementById('m-tr-to').value;
        if (fromId === toId) {
          UI.toast('Escolha contas diferentes para transferir.', 'warning');
          return;
        }
        const amount = Number(document.getElementById('m-tr-amount').value);
        const fromAcc = state.accounts.find((a) => a.id === fromId);
        const toAcc = state.accounts.find((a) => a.id === toId);
        if (fromAcc) fromAcc.balance = Store.round2(fromAcc.balance - amount);
        if (toAcc) toAcc.balance = Store.round2(toAcc.balance + amount);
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
    } else if (type === 'bill') {
      showModal(`
        <div class="arc-dialog-head">
          <div><h3 class="arc-dialog-title">Nova conta fixa / recorrente</h3></div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-bill-form" class="form-grid">
          <div class="arc-field form-span-2">
            <label class="arc-label">Nome da conta</label>
            <input class="arc-input" id="m-bill-name" placeholder="Ex: Aluguel, Internet, Plano de Saúde" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor (R$)</label>
            <input class="arc-input" id="m-bill-val" type="number" step="0.01" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Dia de vencimento</label>
            <input class="arc-input" id="m-bill-day" type="number" min="1" max="31" value="10" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Categoria</label>
            <input class="arc-input" id="m-bill-cat" value="Utilidades" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Conta para pagamento</label>
            <select class="arc-select" id="m-bill-acc">
              ${mainAccounts.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}
            </select>
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar conta fixa</button>
          </div>
        </form>
      `);
      document.getElementById('m-bill-form').addEventListener('submit', (e) => {
        e.preventDefault();
        state.recurringBills.push({
          id: Store.uid('bill'),
          name: document.getElementById('m-bill-name').value.trim(),
          category: document.getElementById('m-bill-cat').value.trim(),
          amount: Number(document.getElementById('m-bill-val').value),
          dueDay: Number(document.getElementById('m-bill-day').value),
          accountId: document.getElementById('m-bill-acc').value,
          paid: false,
        });
        closeModal();
        saveAndRender();
        UI.toast('Conta fixa cadastrada.', 'success');
      });
    } else if (type === 'income') {
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Nova fonte de renda</h3>
            <p class="arc-dialog-desc">CLT, Estágio, Freelancer ou PJ com adiantamento e escala de trabalho.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-inc-form" class="form-grid">
          <div class="arc-field">
            <label class="arc-label">Tipo</label>
            <select class="arc-select" id="m-inc-type">
              <option value="CLT">CLT</option>
              <option value="Estágio">Estágio</option>
              <option value="Freelancer">Freelancer</option>
              <option value="PJ">PJ / Outros</option>
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor Bruto Mensal (R$)</label>
            <input class="arc-input" id="m-inc-gross" type="number" step="0.01" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Cargo / Título</label>
            <input class="arc-input" id="m-inc-name" placeholder="Ex: Desenvolvedor Jr" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Empresa</label>
            <input class="arc-input" id="m-inc-comp" placeholder="Ex: TechNova Ltda" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Recebe adiantamento?</label>
            <select class="arc-select" id="m-inc-adv">
              <option value="yes">Sim</option>
              <option value="no">Não</option>
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">% Adiantamento / Dia</label>
            <div style="display:flex;gap:8px">
              <input class="arc-input" id="m-inc-adv-pct" type="number" value="40" placeholder="%" />
              <input class="arc-input" id="m-inc-adv-day" type="number" value="15" placeholder="Dia" />
            </div>
          </div>
          <div class="arc-field">
            <label class="arc-label">Dia do pagamento final</label>
            <input class="arc-input" id="m-inc-payday" type="number" value="30" min="1" max="31" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Escala de trabalho</label>
            <select class="arc-select" id="m-inc-sched">
              <option value="5x2">5x2</option>
              <option value="6x1">6x1</option>
              <option value="12x36">12x36</option>
              <option value="Flexível">Flexível</option>
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Horário (Início — Fim)</label>
            <div style="display:flex;gap:8px">
              <input class="arc-input" id="m-inc-start" type="time" value="09:00" />
              <input class="arc-input" id="m-inc-end" type="time" value="18:00" />
            </div>
          </div>
          <div class="arc-field">
            <label class="arc-label">Folgas</label>
            <select class="arc-select" id="m-inc-dayoff">
              <option value="fixa">Folgas fixas (Sáb/Dom)</option>
              <option value="aleatoria">Folgas aleatórias / escala móvel</option>
            </select>
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Adicionar renda</button>
          </div>
        </form>
      `, true);
      document.getElementById('m-inc-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const dayOffMode = document.getElementById('m-inc-dayoff').value;
        state.incomes.push({
          id: Store.uid('inc'),
          type: document.getElementById('m-inc-type').value,
          name: document.getElementById('m-inc-name').value.trim(),
          company: document.getElementById('m-inc-comp').value.trim(),
          grossAmount: Number(document.getElementById('m-inc-gross').value),
          hasAdvance: document.getElementById('m-inc-adv').value === 'yes',
          advancePercent: Number(document.getElementById('m-inc-adv-pct').value) || 40,
          advanceDay: Number(document.getElementById('m-inc-adv-day').value) || 15,
          payDay: Number(document.getElementById('m-inc-payday').value) || 30,
          hasVT: false,
          vtCap: 0,
          scheduleType: document.getElementById('m-inc-sched').value,
          dayOffMode,
          daysOff: dayOffMode === 'fixa' ? ['Sábado', 'Domingo'] : [],
          shiftStart: document.getElementById('m-inc-start').value,
          shiftEnd: document.getElementById('m-inc-end').value,
        });
        closeModal();
        saveAndRender();
        UI.toast('Fonte de renda adicionada.', 'success');
      });
    } else if (type === 'schedule') {
      const inc = state.incomes.find((i) => i.id === targetId) || state.incomes[0];
      if (!inc) return;
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Escala de trabalho — ${esc(inc.company)}</h3>
            <p class="arc-dialog-desc">Configure escala, folgas e horário de expediente.</p>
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
              <option value="aleatoria" ${inc.dayOffMode === 'aleatoria' ? 'selected' : ''}>Folgas aleatórias / escala móvel</option>
            </select>
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Dias de folga fixa (separados por vírgula)</label>
            <input class="arc-input" id="m-sc-days" value="${esc((inc.daysOff || []).join(', '))}" placeholder="Ex: Sábado, Domingo ou Terça" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Início do expediente</label>
            <input class="arc-input" id="m-sc-start" type="time" value="${esc(inc.shiftStart || '09:00')}" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Fim do expediente</label>
            <input class="arc-input" id="m-sc-end" type="time" value="${esc(inc.shiftEnd || '18:00')}" />
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar escala</button>
          </div>
        </form>
      `);
      document.getElementById('m-sched-form').addEventListener('submit', (e) => {
        e.preventDefault();
        inc.scheduleType = document.getElementById('m-sc-type').value;
        inc.dayOffMode = document.getElementById('m-sc-mode').value;
        inc.daysOff = document.getElementById('m-sc-days').value.split(',').map((s) => s.trim()).filter(Boolean);
        inc.shiftStart = document.getElementById('m-sc-start').value;
        inc.shiftEnd = document.getElementById('m-sc-end').value;
        closeModal();
        saveAndRender();
        UI.toast('Escala de trabalho atualizada.', 'success');
      });
    } else if (type === 'absence') {
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Registrar falta (cálculo automático de DSR)</h3>
            <p class="arc-dialog-desc">Falta não justificada desconta automaticamente 1 dia trabalhado + 1 dia de DSR na previsão do salário.</p>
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
            <input class="arc-input" id="m-abs-date" type="date" value="2026-12-19" required />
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
            <input class="arc-input" id="m-abs-note" placeholder="Ex: Consulta médica, imprevisto..." />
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
        UI.toast('Falta registrada — previsão salarial recalculada.', 'success');
      });
    } else if (type === 'holerite') {
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Registrar &amp; Interpretar Holerite</h3>
            <p class="arc-dialog-desc">Cole o texto do holerite para interpretar automaticamente e edite qualquer campo antes de confirmar.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>

        <div class="arc-field" style="margin-bottom:12px">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <label class="arc-label" for="m-hol-raw">Texto do holerite</label>
            <button type="button" class="arc-btn arc-btn-ghost arc-btn-sm" id="btn-sample-hol">Carregar exemplo</button>
          </div>
          <textarea class="arc-textarea mono" id="m-hol-raw" placeholder="Cole aqui os dados do holerite (Salário Base, Adiantamento, INSS, IRRF, Consignado, Faltas/DSR)..."></textarea>
          <div style="margin-top:6px">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" id="btn-parse-hol">Interpretar holerite</button>
          </div>
        </div>

        <form id="m-hol-form" class="form-grid">
          <div class="arc-field">
            <label class="arc-label">Empresa</label>
            <input class="arc-input" id="h-company" value="TechNova Soluções Ltda" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Competência</label>
            <input class="arc-input" id="h-comp" value="Dezembro/2026" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Salário Base (R$)</label>
            <input class="arc-input h-num" id="h-gross" type="number" step="0.01" value="4800" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Adicionais / Extras (R$)</label>
            <input class="arc-input h-num" id="h-bonus" type="number" step="0.01" value="0" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Desc. Adiantamento (R$)</label>
            <input class="arc-input h-num" id="h-adv" type="number" step="0.01" value="1920" />
          </div>
          <div class="arc-field">
            <label class="arc-label">INSS (R$)</label>
            <input class="arc-input h-num" id="h-inss" type="number" step="0.01" value="492.42" />
          </div>
          <div class="arc-field">
            <label class="arc-label">IRRF (R$)</label>
            <input class="arc-input h-num" id="h-irrf" type="number" step="0.01" value="186.15" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Vale Transporte (R$)</label>
            <input class="arc-input h-num" id="h-vt" type="number" step="0.01" value="220" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Empréstimo Consignado (R$)</label>
            <input class="arc-input h-num" id="h-loan" type="number" step="0.01" value="345" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Faltas / DSR (R$)</label>
            <input class="arc-input h-num" id="h-abs" type="number" step="0.01" value="320" />
          </div>
          <div class="arc-field form-span-2">
            <div class="payroll-breakdown">
              <div class="payroll-line is-total" style="margin-top:0;padding-top:0;border-top:none">
                <span>Líquido final revisado</span>
                <span class="tabular amount-pos" id="h-net-preview">R$ 1.316,43</span>
              </div>
            </div>
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Confirmar holerite</button>
          </div>
        </form>
      `, true);

      function recalcHolNet() {
        const g = Number(document.getElementById('h-gross').value) || 0;
        const b = Number(document.getElementById('h-bonus').value) || 0;
        const adv = Number(document.getElementById('h-adv').value) || 0;
        const inss = Number(document.getElementById('h-inss').value) || 0;
        const irrf = Number(document.getElementById('h-irrf').value) || 0;
        const vt = Number(document.getElementById('h-vt').value) || 0;
        const loan = Number(document.getElementById('h-loan').value) || 0;
        const abs = Number(document.getElementById('h-abs').value) || 0;
        const net = Store.round2(Math.max(0, g + b - adv - inss - irrf - vt - loan - abs));
        document.getElementById('h-net-preview').textContent = fmt(net);
        return net;
      }

      document.querySelectorAll('.h-num').forEach((el) => el.addEventListener('input', recalcHolNet));

      document.getElementById('btn-sample-hol').addEventListener('click', () => {
        document.getElementById('m-hol-raw').value =
          'Empresa: TechNova Soluções Ltda\nCompetência: Dezembro/2026\nSalário Base: 4.800,00\nHoras Extras: 240,00\nAdiantamento: 1.920,00\nINSS: 492,42\nIRRF: 186,15\nVale Transporte: 220,00\nEmpréstimo Consignado: 345,00\nFaltas/DSR: 320,00';
      });

      document.getElementById('btn-parse-hol').addEventListener('click', () => {
        const parsed = Store.parseHoleriteText(document.getElementById('m-hol-raw').value);
        document.getElementById('h-company').value = parsed.company;
        document.getElementById('h-comp').value = parsed.competence;
        document.getElementById('h-gross').value = parsed.gross;
        document.getElementById('h-bonus').value = parsed.bonus;
        document.getElementById('h-adv').value = parsed.advance;
        document.getElementById('h-inss').value = parsed.inss;
        document.getElementById('h-irrf').value = parsed.irrf;
        document.getElementById('h-vt').value = parsed.vt;
        document.getElementById('h-loan').value = parsed.cltLoan;
        document.getElementById('h-abs').value = parsed.absences;
        recalcHolNet();
        UI.toast('Holerite interpretado — revise os campos antes de confirmar.', 'success');
      });

      document.getElementById('m-hol-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const net = recalcHolNet();
        state.holerites.unshift({
          id: Store.uid('hol'),
          incomeId: targetId || (state.incomes[0] && state.incomes[0].id),
          company: document.getElementById('h-company').value.trim(),
          competence: document.getElementById('h-comp').value.trim(),
          gross: Number(document.getElementById('h-gross').value) || 0,
          bonus: Number(document.getElementById('h-bonus').value) || 0,
          advance: Number(document.getElementById('h-adv').value) || 0,
          inss: Number(document.getElementById('h-inss').value) || 0,
          irrf: Number(document.getElementById('h-irrf').value) || 0,
          vt: Number(document.getElementById('h-vt').value) || 0,
          cltLoan: Number(document.getElementById('h-loan').value) || 0,
          absences: Number(document.getElementById('h-abs').value) || 0,
          net,
          createdAt: '2026-12-19',
        });
        closeModal();
        saveAndRender();
        UI.toast('Holerite confirmado e salvo no histórico.', 'success');
      });
    } else if (type === 'account') {
      showModal(`
        <div class="arc-dialog-head">
          <div><h3 class="arc-dialog-title">Nova conta principal</h3></div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-acc-form" class="form-grid">
          <div class="arc-field">
            <label class="arc-label">Nome da conta</label>
            <input class="arc-input" id="m-acc-name" placeholder="Ex: Itaú Personalité" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Banco</label>
            <input class="arc-input" id="m-acc-bank" placeholder="Ex: Itaú" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Tipo</label>
            <select class="arc-select" id="m-acc-type">
              <option>Conta Corrente</option>
              <option>Conta Digital</option>
              <option>Carteira / Dinheiro</option>
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Saldo inicial (R$)</label>
            <input class="arc-input" id="m-acc-bal" type="number" step="0.01" value="0" />
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Criar conta</button>
          </div>
        </form>
      `);
      document.getElementById('m-acc-form').addEventListener('submit', (e) => {
        e.preventDefault();
        state.accounts.push({
          id: Store.uid('acc'),
          name: document.getElementById('m-acc-name').value.trim(),
          bank: document.getElementById('m-acc-bank').value.trim(),
          type: document.getElementById('m-acc-type').value,
          balance: Number(document.getElementById('m-acc-bal').value) || 0,
          isSubaccount: false,
          parentId: null,
        });
        closeModal();
        saveAndRender();
        UI.toast('Conta bancária criada.', 'success');
      });
    } else if (type === 'subaccount') {
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Nova Subconta (Caixinha / Porquinho / Cofrinho)</h3>
            <p class="arc-dialog-desc">Fica vinculada ao banco escolhido, mas não soma ao saldo disponível para pagamentos.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-sub-form" class="form-grid">
          <div class="arc-field form-span-2">
            <label class="arc-label">Banco original</label>
            <select class="arc-select" id="m-sub-parent">
              ${mainAccounts.map((a) => `<option value="${a.id}" ${a.id === targetId ? 'selected' : ''}>${esc(a.name)} (${esc(a.bank)})</option>`).join('')}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Nome</label>
            <input class="arc-input" id="m-sub-name" placeholder="Ex: Caixinha Viagem" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Modelo</label>
            <select class="arc-select" id="m-sub-type">
              <option>Caixinha (Nubank)</option>
              <option>Porquinho (Inter)</option>
              <option>Cofrinho (Mercado Pago)</option>
              <option>Conta de Investimento</option>
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Saldo inicial (R$)</label>
            <input class="arc-input" id="m-sub-bal" type="number" step="0.01" value="0" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Meta opcional (R$)</label>
            <input class="arc-input" id="m-sub-goal" type="number" step="0.01" placeholder="Ex: 5000" />
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Criar subconta</button>
          </div>
        </form>
      `);
      document.getElementById('m-sub-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const pid = document.getElementById('m-sub-parent').value;
        const parent = state.accounts.find((a) => a.id === pid);
        state.accounts.push({
          id: Store.uid('sub'),
          name: document.getElementById('m-sub-name').value.trim(),
          bank: parent ? parent.bank : 'Banco',
          type: document.getElementById('m-sub-type').value,
          balance: Number(document.getElementById('m-sub-bal').value) || 0,
          goal: Number(document.getElementById('m-sub-goal').value) || 0,
          isSubaccount: true,
          parentId: pid,
        });
        closeModal();
        saveAndRender();
        UI.toast('Subconta criada com sucesso.', 'success');
      });
    } else if (type === 'card') {
      showModal(`
        <div class="arc-dialog-head">
          <div><h3 class="arc-dialog-title">Novo Cartão de Crédito</h3></div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-card-form" class="form-grid">
          <div class="arc-field">
            <label class="arc-label">Nome do cartão</label>
            <input class="arc-input" id="m-c-name" placeholder="Ex: XP Visa Infinite" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Banco / Emissor</label>
            <input class="arc-input" id="m-c-bank" placeholder="Ex: XP" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Últimos 4 dígitos</label>
            <input class="arc-input mono" id="m-c-last4" maxlength="4" value="1234" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Limite total (R$)</label>
            <input class="arc-input" id="m-c-limit" type="number" step="0.01" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Dia de fechamento</label>
            <input class="arc-input" id="m-c-close" type="number" min="1" max="31" value="15" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Dia de vencimento</label>
            <input class="arc-input" id="m-c-due" type="number" min="1" max="31" value="22" required />
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Adicionar cartão</button>
          </div>
        </form>
      `);
      document.getElementById('m-card-form').addEventListener('submit', (e) => {
        e.preventDefault();
        state.cards.push({
          id: Store.uid('card'),
          name: document.getElementById('m-c-name').value.trim(),
          bank: document.getElementById('m-c-bank').value.trim(),
          last4: document.getElementById('m-c-last4').value.trim(),
          limit: Number(document.getElementById('m-c-limit').value),
          closingDay: Number(document.getElementById('m-c-close').value),
          dueDay: Number(document.getElementById('m-c-due').value),
          purchases: [],
        });
        closeModal();
        saveAndRender();
        UI.toast('Cartão adicionado.', 'success');
      });
    } else if (type === 'cardPurchase') {
      const card = state.cards.find((c) => c.id === targetId);
      if (!card) return;
      showModal(`
        <div class="arc-dialog-head">
          <div><h3 class="arc-dialog-title">Lançar compra — ${esc(card.name)}</h3></div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-cp-form" class="form-grid">
          <div class="arc-field form-span-2">
            <label class="arc-label">Descrição</label>
            <input class="arc-input" id="m-cp-desc" placeholder="Ex: Netflix, Monitor, Restaurante..." required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor da parcela / mês (R$)</label>
            <input class="arc-input" id="m-cp-val" type="number" step="0.01" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Modalidade</label>
            <select class="arc-select" id="m-cp-mode">
              <option value="single">À vista</option>
              <option value="recurring">Compra recorrente (assinatura)</option>
              <option value="installments">Parcelada</option>
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Parcelas (se parcelada)</label>
            <input class="arc-input" id="m-cp-inst" placeholder="Ex: 1/6" />
          </div>
          <div class="arc-field">
            <label class="arc-label">Categoria</label>
            <input class="arc-input" id="m-cp-cat" value="Compras" />
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Lançar no cartão</button>
          </div>
        </form>
      `);
      document.getElementById('m-cp-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const mode = document.getElementById('m-cp-mode').value;
        card.purchases.unshift({
          id: Store.uid('cp'),
          description: document.getElementById('m-cp-desc').value.trim(),
          amount: Number(document.getElementById('m-cp-val').value),
          date: '2026-12-19',
          recurring: mode === 'recurring',
          installments: mode === 'recurring' ? 'Recorrente' : mode === 'installments' ? (document.getElementById('m-cp-inst').value || '1/3') : 'À vista',
          category: document.getElementById('m-cp-cat').value.trim(),
        });
        closeModal();
        saveAndRender();
        UI.toast('Compra lançada na fatura.', 'success');
      });
    } else if (type === 'debt') {
      const cltIncomes = state.incomes.filter((i) => i.type === 'CLT');
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Nova Dívida ou Empréstimo CLT</h3>
            <p class="arc-dialog-desc">Se for empréstimo CLT, vincule à empresa para descontar automaticamente da previsão do holerite.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-debt-form" class="form-grid">
          <div class="arc-field form-span-2">
            <label class="arc-label">Tipo</label>
            <select class="arc-select" id="m-d-type">
              <option value="ext">Dívida externa (Serasa, banco, acordo)</option>
              <option value="clt">Empréstimo CLT (desconto em folha)</option>
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Nome da dívida</label>
            <input class="arc-input" id="m-d-name" placeholder="Ex: Cartão antigo / Consignado" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Credor / Banco</label>
            <input class="arc-input" id="m-d-cred" placeholder="Ex: Santander, Pan..." required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor original (R$)</label>
            <input class="arc-input" id="m-d-orig" type="number" step="0.01" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Valor atual (R$)</label>
            <input class="arc-input" id="m-d-curr" type="number" step="0.01" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Empresa CLT (se consignado)</label>
            <select class="arc-select" id="m-d-inc">
              ${cltIncomes.map((i) => `<option value="${i.id}" data-comp="${esc(i.company)}">${esc(i.company)}</option>`).join('') || '<option value="">Nenhuma CLT cadastrada</option>'}
            </select>
          </div>
          <div class="arc-field">
            <label class="arc-label">Parcela mensal CLT (R$)</label>
            <input class="arc-input" id="m-d-inst" type="number" step="0.01" value="0" />
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Situação / Decisão atual</label>
            <select class="arc-select" id="m-d-status">
              <option>Pensando</option>
              <option>Vou renegociar</option>
              <option>Futuramente renegocio</option>
              <option>Em dia (desconto em folha)</option>
            </select>
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Cadastrar</button>
          </div>
        </form>
      `);
      document.getElementById('m-debt-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const isClt = document.getElementById('m-d-type').value === 'clt';
        const incSel = document.getElementById('m-d-inc');
        const comp = incSel.selectedOptions[0] ? incSel.selectedOptions[0].dataset.comp || '' : '';
        state.debts.unshift({
          id: Store.uid('debt'),
          name: document.getElementById('m-d-name').value.trim(),
          creditor: document.getElementById('m-d-cred').value.trim(),
          isCltLoan: isClt,
          incomeId: isClt ? incSel.value : null,
          company: isClt ? comp : '',
          originalAmount: Number(document.getElementById('m-d-orig').value),
          currentAmount: Number(document.getElementById('m-d-curr').value),
          monthlyInstallment: isClt ? Number(document.getElementById('m-d-inst').value) || 0 : 0,
          paidInstallments: 0,
          totalInstallments: isClt ? 24 : 0,
          status: document.getElementById('m-d-status').value,
          updates: [],
        });
        closeModal();
        saveAndRender();
        UI.toast(isClt ? 'Empréstimo CLT vinculado ao holerite.' : 'Dívida externa cadastrada.', 'success');
      });
    } else if (type === 'debtUpdate') {
      const debt = state.debts.find((d) => d.id === targetId);
      if (!debt) return;
      showModal(`
        <div class="arc-dialog-head">
          <div>
            <h3 class="arc-dialog-title">Atualizar proposta — ${esc(debt.name)}</h3>
            <p class="arc-dialog-desc">Registre quando viu, onde viu, por quanto estava e sua decisão atual.</p>
          </div>
          <button class="arc-btn arc-btn-ghost arc-btn-sm" data-close-modal>✕</button>
        </div>
        <form id="m-du-form" class="form-grid">
          <div class="arc-field">
            <label class="arc-label">Quando viu</label>
            <input class="arc-input" id="m-du-date" type="date" value="2026-12-19" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Onde viu</label>
            <input class="arc-input" id="m-du-where" placeholder="Ex: Serasa, App Banco, WhatsApp..." required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Por quanto estava (R$)</label>
            <input class="arc-input" id="m-du-val" type="number" step="0.01" value="${debt.currentAmount}" required />
          </div>
          <div class="arc-field">
            <label class="arc-label">Decisão no momento</label>
            <select class="arc-select" id="m-du-dec">
              <option>Vou renegociar</option>
              <option>Pensando</option>
              <option>Futuramente renegocio</option>
              <option>Aguardando desconto maior</option>
              <option>Quitada</option>
            </select>
          </div>
          <div class="arc-field form-span-2">
            <label class="arc-label">Anotação</label>
            <textarea class="arc-textarea" id="m-du-note" placeholder="Ex: Desconto de 70% válido até fim do mês..."></textarea>
          </div>
          <div class="arc-dialog-foot form-span-2">
            <button type="button" class="arc-btn arc-btn-secondary arc-btn-sm" data-close-modal>Cancelar</button>
            <button type="submit" class="arc-btn arc-btn-primary arc-btn-sm">Salvar atualização</button>
          </div>
        </form>
      `);
      document.getElementById('m-du-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const val = Number(document.getElementById('m-du-val').value);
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
  }

  // Action handlers exposed to inline HTML
  window.FinoraApp = {
    navigate,
    openModal,
    setTxFilter(f) {
      txFilter = f;
      renderTransactions();
    },
    payBill(id) {
      const bill = state.recurringBills.find((b) => b.id === id);
      if (!bill || bill.paid) return;
      bill.paid = true;
      const acc = state.accounts.find((a) => a.id === bill.accountId && !a.isSubaccount);
      if (acc) acc.balance = Store.round2(acc.balance - bill.amount);
      state.transactions.unshift({
        id: Store.uid('tx'),
        type: 'expense',
        description: bill.name,
        category: bill.category,
        amount: bill.amount,
        date: '2026-12-19',
        accountId: bill.accountId,
      });
      saveAndRender();
      UI.toast(`Conta "${bill.name}" marcada como paga.`, 'success');
    },
    deleteTx(id) {
      state.transactions = state.transactions.filter((t) => t.id !== id);
      saveAndRender();
      UI.toast('Lançamento removido.');
    },
    deleteIncome(id) {
      state.incomes = state.incomes.filter((i) => i.id !== id);
      saveAndRender();
      UI.toast('Fonte de renda removida.');
    },
    deleteAbsence(id) {
      state.absences = state.absences.filter((a) => a.id !== id);
      saveAndRender();
      UI.toast('Falta removida — previsão salarial atualizada.');
    },
    deleteCard(id) {
      state.cards = state.cards.filter((c) => c.id !== id);
      saveAndRender();
      UI.toast('Cartão removido.');
    },
  };

  render();
})();
