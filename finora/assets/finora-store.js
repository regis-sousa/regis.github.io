/* ==========================================================================
   Finora Core Store: Multi-User Isolated Workspaces & Payroll Engine
   Owner / Admin: regiss.contato@gmail.com
   ========================================================================== */

(function () {
  const OWNER_EMAIL = 'regiss.contato@gmail.com';
  const USERS_KEY = 'finora_users_v3';
  const SESSION_KEY = 'finora_session_v3';
  const ADMIN_LICENSES_KEY = 'finora_admin_licenses_v3';
  const DATA_PREFIX = 'finora_data_v3_';

  function normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
  }

  function onlyDigits(str) {
    return String(str || '').replace(/\D/g, '');
  }

  function formatPhone(val) {
    const d = onlyDigits(val).slice(0, 11);
    if (!d) return '';
    if (d.length <= 2) return `(${d}`;
    if (d.length === 3) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3)}`;
    if (d.length === 10 && d[2] !== '9') {
      return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    }
    return `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3, 7)}-${d.slice(7)}`;
  }

  // Lightweight deterministic hash for local password verification
  function hashPassword(pw) {
    const str = String(pw || '');
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `fnr_${(h >>> 0).toString(16)}`;
  }

  // Brazilian 2025/2026 Progressive INSS Table
  function calcINSS(gross) {
    const val = Math.max(0, Number(gross) || 0);
    const brackets = [
      { limit: 1518.0, rate: 0.075 },
      { limit: 2793.88, rate: 0.09 },
      { limit: 4190.83, rate: 0.12 },
      { limit: 8157.41, rate: 0.14 },
    ];
    let prev = 0;
    let total = 0;
    for (const b of brackets) {
      if (val > prev) {
        const taxable = Math.min(val, b.limit) - prev;
        total += taxable * b.rate;
        prev = b.limit;
      }
    }
    return round2(total);
  }

  // Brazilian Progressive IRRF
  function calcIRRF(gross, inss) {
    const val = Math.max(0, Number(gross) || 0);
    const base = Math.max(0, val - Math.max(inss, 564.8));
    if (base <= 2259.2) return 0;
    if (base <= 2826.65) return round2(Math.max(0, base * 0.075 - 169.44));
    if (base <= 3751.05) return round2(Math.max(0, base * 0.15 - 381.44));
    if (base <= 4664.68) return round2(Math.max(0, base * 0.225 - 662.77));
    return round2(Math.max(0, base * 0.275 - 896.0));
  }

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function formatBRL(value) {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(Number(value) || 0);
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
  }

  // =========================================================================
  // AUTH & USER REGISTRY (Per-User Isolated Storage)
  // =========================================================================
  function getUsers() {
    try {
      const raw = localStorage.getItem(USERS_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return [];
  }

  function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  function isOwner(email) {
    return normalizeEmail(email) === OWNER_EMAIL;
  }

  function deleteUser(email) {
    const normEmail = normalizeEmail(email);
    if (!normEmail) return { ok: false, error: 'E-mail inválido.' };
    if (isOwner(normEmail)) {
      return { ok: false, error: 'A conta principal é protegida e nunca pode ser excluída.' };
    }
    const users = getUsers().filter((u) => normalizeEmail(u.email) !== normEmail);
    saveUsers(users);
    return { ok: true };
  }

  function registerUser({ email, phone, preferredName, password }) {
    const normEmail = normalizeEmail(email);
    if (!normEmail || !password || password.length < 6) {
      return { ok: false, error: 'Informe um e-mail válido e senha com pelo menos 6 caracteres.' };
    }
    const users = getUsers();
    if (users.some((u) => normalizeEmail(u.email) === normEmail)) {
      return { ok: false, error: 'Já existe uma conta cadastrada com este e-mail. Use a aba Entrar.' };
    }

    const userRecord = {
      id: uid('usr'),
      email: normEmail,
      phone: formatPhone(phone),
      preferredName: String(preferredName || '').trim() || normEmail.split('@')[0],
      passwordHash: hashPassword(password),
      role: isOwner(normEmail) ? 'owner' : 'member',
      plan: isOwner(normEmail) ? 'Founder' : 'Essencial',
      createdAt: new Date().toISOString().slice(0, 10),
    };

    users.push(userRecord);
    saveUsers(users);

    // Initialize clean zeroed workspace for this user
    const initialData = createEmptyWorkspace(userRecord);
    saveStateForEmail(normEmail, initialData);

    // Also register license in confidential admin registry
    const licenses = loadAdminLicenses();
    if (!licenses.some((l) => l.email === normEmail)) {
      licenses.unshift({
        id: uid('lic'),
        key: `FNR-${isOwner(normEmail) ? 'FND' : 'USR'}-${Math.floor(1000 + Math.random() * 9000)}`,
        email: normEmail,
        user: `${userRecord.preferredName} (${normEmail})`,
        plan: isOwner(normEmail) ? 'Founder Lifetime' : 'Essencial',
        status: 'Ativa',
        expiresAt: isOwner(normEmail) ? 'Vitalícia' : '2027-12-31',
        price: isOwner(normEmail) ? 0 : 14.9,
      });
      saveAdminLicenses(licenses);
    }

    setSession({
      loggedIn: true,
      email: normEmail,
      preferredName: userRecord.preferredName,
      role: userRecord.role,
    });

    return { ok: true, user: userRecord };
  }

  function loginUser({ email, password }) {
    const normEmail = normalizeEmail(email);
    const users = getUsers();
    const found = users.find((u) => normalizeEmail(u.email) === normEmail);
    if (!found) {
      return {
        ok: false,
        error: 'Conta não encontrada. Clique em "Criar conta" para fazer seu primeiro cadastro.',
      };
    }
    if (found.passwordHash !== hashPassword(password)) {
      return { ok: false, error: 'Senha incorreta. Tente novamente.' };
    }

    setSession({
      loggedIn: true,
      email: found.email,
      preferredName: found.preferredName,
      role: found.role || (isOwner(found.email) ? 'owner' : 'member'),
    });

    return { ok: true, user: found };
  }

  function getSession() {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (s && s.loggedIn && s.email) return s;
    } catch (e) {}
    return null;
  }

  function setSession(session) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  function createEmptyWorkspace(userRecord) {
    return {
      user: {
        preferredName: userRecord?.preferredName || 'Usuário',
        email: userRecord?.email || '',
        phone: userRecord?.phone || '',
        plan: userRecord?.plan || 'Essencial',
      },
      accounts: [],
      incomes: [],
      absences: [],
      holerites: [],
      recurringBills: [],
      transactions: [],
      cards: [],
      debts: [],
      receivedSchedules: {},
    };
  }

  function dataKey(email) {
    return `${DATA_PREFIX}${normalizeEmail(email)}`;
  }

  function saveStateForEmail(email, state) {
    if (!email) return;
    localStorage.setItem(dataKey(email), JSON.stringify(state));
  }

  function loadState() {
    const session = getSession();
    if (!session || !session.email) return null;
    try {
      const raw = localStorage.getItem(dataKey(session.email));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!parsed.receivedSchedules) parsed.receivedSchedules = {};
        return parsed;
      }
    } catch (e) {}
    const users = getUsers();
    const u = users.find((x) => normalizeEmail(x.email) === normalizeEmail(session.email)) || {
      email: session.email,
      preferredName: session.preferredName,
      phone: '',
      plan: isOwner(session.email) ? 'Founder' : 'Essencial',
    };
    const empty = createEmptyWorkspace(u);
    saveStateForEmail(session.email, empty);
    return empty;
  }

  function saveState(state) {
    const session = getSession();
    if (!session || !session.email) return;
    saveStateForEmail(session.email, state);

    // Keep user profile synced in registry & session
    if (state.user) {
      const users = getUsers();
      const idx = users.findIndex((u) => normalizeEmail(u.email) === normalizeEmail(session.email));
      if (idx >= 0) {
        users[idx].preferredName = state.user.preferredName;
        users[idx].phone = state.user.phone || '';
        saveUsers(users);
      }
      setSession({
        ...session,
        preferredName: state.user.preferredName,
      });
    }
  }

  function resetState() {
    const session = getSession();
    if (!session || !session.email) return null;
    const current = loadState();
    const fresh = createEmptyWorkspace(current?.user || session);
    saveStateForEmail(session.email, fresh);
    return fresh;
  }

  // Confidential Admin Licenses Store
  function loadAdminLicenses() {
    try {
      const raw = localStorage.getItem(ADMIN_LICENSES_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    const seed = [
      {
        id: 'lic_owner',
        key: 'FNR-FND-0001-OWN',
        email: OWNER_EMAIL,
        user: `Regis (${OWNER_EMAIL})`,
        plan: 'Founder Lifetime',
        status: 'Ativa',
        expiresAt: 'Vitalícia',
        price: 0,
      },
    ];
    saveAdminLicenses(seed);
    return seed;
  }

  function saveAdminLicenses(licenses) {
    const list = Array.isArray(licenses) ? licenses.slice() : [];
    const idx = list.findIndex((l) => normalizeEmail(l.email) === OWNER_EMAIL || l.id === 'lic_owner');
    if (idx === -1) {
      list.unshift({
        id: 'lic_owner',
        key: 'FNR-FND-0001-OWN',
        email: OWNER_EMAIL,
        user: `Regis (${OWNER_EMAIL})`,
        plan: 'Founder Lifetime',
        status: 'Ativa',
        expiresAt: 'Vitalícia',
        price: 0,
        protected: true,
      });
    } else {
      list[idx].status = 'Ativa';
      list[idx].protected = true;
      list[idx].email = OWNER_EMAIL;
    }
    localStorage.setItem(ADMIN_LICENSES_KEY, JSON.stringify(list));
  }

  // =========================================================================
  // PAYROLL, PREDICTED LEDGER & SCHEDULE HELPERS
  // =========================================================================
  function calculateIncomePayroll(income, cltLoans = [], absences = []) {
    const gross = Number(income.grossAmount) || 0;
    const isCLT = income.type === 'CLT';
    const dailyRate = round2(gross / 30);

    const myAbsences = absences.filter((a) => a.incomeId === income.id);
    let absenceDays = 0;
    let dsrDays = 0;
    myAbsences.forEach((a) => {
      if (a.type === 'unjustified') {
        absenceDays += 1;
        dsrDays += 1;
      } else if (a.type === 'half') {
        absenceDays += 0.5;
      }
    });
    const absenceDiscount = round2((absenceDays + dsrDays) * dailyRate);

    const inssBase = Math.max(0, gross - absenceDiscount);
    const inss = isCLT ? calcINSS(inssBase) : 0;
    const irrf = isCLT ? calcIRRF(inssBase, inss) : 0;
    const vtDiscount = isCLT && income.hasVT ? round2(Math.min(gross * 0.06, Number(income.vtCap) || 260)) : 0;

    const linkedLoans = cltLoans.filter(
      (l) =>
        l.isCltLoan &&
        l.status !== 'Quitada' &&
        (l.incomeId === income.id || (income.company && l.company === income.company))
    );
    const cltLoanDiscount = round2(linkedLoans.reduce((sum, l) => sum + (Number(l.monthlyInstallment) || 0), 0));

    const advanceAmount =
      isCLT && income.hasAdvance
        ? round2(gross * ((Number(income.advancePercent) || 40) / 100))
        : 0;

    const totalDiscounts = round2(inss + irrf + vtDiscount + absenceDiscount + cltLoanDiscount);
    const netMonthly = round2(Math.max(0, gross - totalDiscounts));
    const endOfMonthNet = round2(Math.max(0, netMonthly - advanceAmount));

    return {
      gross,
      dailyRate,
      inss,
      irrf,
      vtDiscount,
      absenceDays,
      dsrDays,
      absenceDiscount,
      cltLoanDiscount,
      linkedLoans,
      advanceAmount,
      advanceDay: Number(income.advanceDay) || 15,
      payDay: Number(income.payDay) || 30,
      totalDiscounts,
      netMonthly,
      endOfMonthNet,
    };
  }

  function addMonthsYM(ym, delta) {
    const [y, m] = String(ym).split('-').map(Number);
    const d = new Date(y, (m || 1) - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function diffMonthsYM(fromYm, toYm) {
    const [fy, fm] = String(fromYm).split('-').map(Number);
    const [ty, tm] = String(toYm).split('-').map(Number);
    return (ty - fy) * 12 + (tm - fm);
  }

  function getPurchaseBillingYM(purchaseDateStr, closingDay, dueDay) {
    const parts = String(purchaseDateStr || '').split('-').map(Number);
    const now = new Date();
    const y = parts[0] || now.getFullYear();
    const m = parts[1] || now.getMonth() + 1;
    const d = parts[2] || now.getDate();
    const close = Math.max(1, Math.min(31, Number(closingDay) || 15));
    const due = Math.max(1, Math.min(31, Number(dueDay) || 22));

    let offset = 0;
    if (d >= close) offset += 1;
    if (due < close) offset += 1;
    return addMonthsYM(`${y}-${String(m).padStart(2, '0')}`, offset);
  }

  function getCardInvoiceForMonth(card, targetYm, receivedSchedules = {}) {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const currentOpenYm = getPurchaseBillingYM(todayStr, card.closingDay, card.dueDay);
    const ym = targetYm || currentOpenYm;

    const items = [];
    (card.purchases || []).forEach((p) => {
      const startYm = p.billingMonth || getPurchaseBillingYM(p.date, card.closingDay, card.dueDay);
      const diff = diffMonthsYM(startYm, ym);

      if (p.recurring) {
        if (diff >= 0) {
          items.push({ ...p, displayInstallment: 'Recorrente' });
        }
        return;
      }

      let startInst = 1;
      let totalInst = Number(p.totalInstallments) || 1;
      if (totalInst <= 1 && typeof p.installments === 'string' && p.installments.includes('/')) {
        const [a, b] = p.installments.split('/').map((n) => parseInt(n, 10));
        if (a > 0 && b > 1) {
          startInst = a;
          totalInst = b;
        }
      }

      if (totalInst > 1) {
        const currentInst = startInst + diff;
        if (diff >= 0 && currentInst <= totalInst) {
          items.push({ ...p, displayInstallment: `${currentInst}/${totalInst}` });
        }
      } else if (diff === 0) {
        items.push({ ...p, displayInstallment: p.installments || 'À vista' });
      }
    });

    const total = round2(items.reduce((s, p) => s + (Number(p.amount) || 0), 0));
    const isPaid = Boolean(receivedSchedules && receivedSchedules[`card_inv_${card.id}_${ym}`]);
    const cmp = diffMonthsYM(currentOpenYm, ym);
    const status = isPaid ? 'Paga' : cmp < 0 ? 'Fechada' : cmp === 0 ? 'Aberta' : 'Próxima';
    return { ym, items, total, status, isPaid, currentOpenYm };
  }

  function getCardCommittedLimit(card, receivedSchedules = {}) {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const currentOpenYm = getPurchaseBillingYM(todayStr, card.closingDay, card.dueDay);
    const isMonthPaid = (ym) => Boolean(receivedSchedules && receivedSchedules[`card_inv_${card.id}_${ym}`]);

    let committedTotal = 0;
    const unpaidMonths = new Set();

    (card.purchases || []).forEach((p) => {
      const amt = Number(p.amount) || 0;
      if (amt <= 0) return;
      const startYm = p.billingMonth || getPurchaseBillingYM(p.date, card.closingDay, card.dueDay);

      if (p.recurring) {
        const targetYm = diffMonthsYM(currentOpenYm, startYm) > 0 ? startYm : currentOpenYm;
        if (!isMonthPaid(targetYm)) {
          committedTotal += amt;
          unpaidMonths.add(targetYm);
        }
        return;
      }

      let startInst = 1;
      let totalInst = Number(p.totalInstallments) || 1;
      if (totalInst <= 1 && typeof p.installments === 'string' && p.installments.includes('/')) {
        const [a, b] = p.installments.split('/').map((n) => parseInt(n, 10));
        if (a > 0 && b > 1) {
          startInst = a;
          totalInst = b;
        }
      }

      if (totalInst > 1) {
        for (let inst = startInst; inst <= totalInst; inst += 1) {
          const instYm = addMonthsYM(startYm, inst - startInst);
          if (!isMonthPaid(instYm)) {
            committedTotal += amt;
            unpaidMonths.add(instYm);
          }
        }
      } else if (!isMonthPaid(startYm)) {
        committedTotal += amt;
        unpaidMonths.add(startYm);
      }
    });

    return {
      committedTotal: round2(committedTotal),
      unpaidMonthsCount: unpaidMonths.size,
      currentOpenYm,
    };
  }

  function adjustToBusinessDay(ym, rawDay, businessDaysOnly = true) {
    const [y, m] = String(ym).split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const clampedDay = Math.max(1, Math.min(lastDay, Number(rawDay) || 1));
    const dt = new Date(y, m - 1, clampedDay);
    let shifted = false;
    if (businessDaysOnly) {
      const dow = dt.getDay();
      if (dow === 6) {
        dt.setDate(dt.getDate() - 1);
        shifted = true;
      } else if (dow === 0) {
        dt.setDate(dt.getDate() - 2);
        shifted = true;
      }
    }
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    return {
      day: dt.getDate(),
      date: iso,
      shifted,
      originalDay: clampedDay,
    };
  }

  function getPredictedItems(state, targetYm = null) {
    const items = [];
    const received = state.receivedSchedules || {};
    const now = new Date();
    const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const ym = targetYm || currentYm;
    const rawStart = (state.user && state.user.startMonth) ? String(state.user.startMonth).trim() : '';
    const startDate = rawStart.length === 7 ? `${rawStart}-01` : rawStart.length === 10 ? rawStart : '';
    const isPastMonth = ym < currentYm;

    if (!isPastMonth) {
      (state.incomes || []).forEach((inc) => {
        const calc = calculateIncomePayroll(inc, state.debts || [], state.absences || []);
        const useBusinessDays = inc.businessDaysOnly !== false;

        const holsForInc = (state.holerites || []).filter(
          (h) => h && h.incomeId === inc.id && h.month === ym && h.applyToPrediction !== false
        );
        const advHol = holsForInc.find((h) => h.kind === 'advance');
        const salHol = holsForInc.find((h) => h.kind !== 'advance');

        if ((inc.type === 'CLT' && inc.hasAdvance && calc.advanceAmount > 0) || advHol) {
          const advAdj = adjustToBusinessDay(ym, Number(calc.advanceDay) || 15, useBusinessDays);
          const advAlreadyPassed = ym === currentYm && advAdj.date < todayIso;
          const advBeforeStart = Boolean(startDate && advAdj.date < startDate);
          const key = `inc_adv_${inc.id}_${ym}`;
          const effectiveAdvAmount = advHol ? Number(advHol.net) || 0 : calc.advanceAmount;
          if (effectiveAdvAmount > 0 && !advAlreadyPassed && !advBeforeStart && !received[key]) {
            items.push({
              id: key,
              kind: 'income_advance',
              incomeId: inc.id,
              type: 'income',
              description: `Adiantamento (${inc.advancePercent || 40}%) · ${inc.company || inc.name}`,
              category: advHol
                ? 'Salário · Adiantamento (ajustado por holerite)'
                : advAdj.shifted
                ? `Salário · Adiantamento (dia útil, ant. dia ${advAdj.originalDay})`
                : 'Salário · Adiantamento',
              amount: effectiveAdvAmount,
              originalAmount: advHol ? calc.advanceAmount : null,
              adjustedByHolerite: Boolean(advHol),
              day: advAdj.day,
              date: advAdj.date,
              shiftedFromDay: advAdj.shifted ? advAdj.originalDay : null,
              accountId: inc.accountId || null,
              predicted: true,
            });
          }
        }

        const baseFinalAmount = inc.type === 'CLT' && inc.hasAdvance ? calc.endOfMonthNet : calc.netMonthly;
        const finalAmount = salHol ? Number(salHol.net) || 0 : baseFinalAmount;
        if (finalAmount > 0) {
          const payAdj = adjustToBusinessDay(ym, Number(calc.payDay) || 30, useBusinessDays);
          const payAlreadyPassed = ym === currentYm && payAdj.date < todayIso;
          const payBeforeStart = Boolean(startDate && payAdj.date < startDate);
          const key = `inc_pay_${inc.id}_${ym}`;
          if (!payAlreadyPassed && !payBeforeStart && !received[key]) {
            items.push({
              id: key,
              kind: 'income_salary',
              incomeId: inc.id,
              type: 'income',
              description: `${inc.type === 'CLT' ? 'Salário Líquido' : inc.name} · ${inc.company || inc.type}`,
              category: salHol
                ? `${inc.type === 'CLT' ? 'Salário · Líquido' : inc.type} (ajustado por holerite)`
                : payAdj.shifted
                ? `${inc.type === 'CLT' ? 'Salário · Líquido' : inc.type} (dia útil, ant. dia ${payAdj.originalDay})`
                : inc.type === 'CLT'
                ? 'Salário · Líquido'
                : inc.type,
              amount: finalAmount,
              originalAmount: salHol ? baseFinalAmount : null,
              adjustedByHolerite: Boolean(salHol),
              day: payAdj.day,
              date: payAdj.date,
              shiftedFromDay: payAdj.shifted ? payAdj.originalDay : null,
              accountId: inc.accountId || null,
              predicted: true,
            });
          }
        }
      });

      (state.recurringBills || []).forEach((b) => {
        if (Array.isArray(b.skippedMonths) && b.skippedMonths.includes(ym)) return;
        if (b.oneOffDate) {
          if (!String(b.oneOffDate).startsWith(ym)) return;
          const billMonthKey = `bill_paid_${b.id}_${ym}`;
          if (received[billMonthKey]) return;
          const billBeforeStart = Boolean(startDate && b.oneOffDate < startDate);
          if (billBeforeStart) return;
          const dayNum = parseInt(String(b.oneOffDate).slice(8, 10), 10) || 1;
          items.push({
            id: `bill_pred_${b.id}_${ym}`,
            kind: 'fixed_bill',
            billId: b.id,
            billMonthKey,
            type: b.txType === 'income' ? 'income' : 'expense',
            description: b.name,
            category: `${b.category || 'Parcelado'} · Parcela prevista`,
            amount: Number(b.amount) || 0,
            day: dayNum,
            date: b.oneOffDate,
            shiftedFromDay: null,
            accountId: b.accountId || null,
            predicted: true,
          });
          return;
        }
        const billMonthKey = `bill_paid_${b.id}_${ym}`;
        const isPaidForMonth = ym === currentYm ? Boolean(b.paid || received[billMonthKey]) : Boolean(received[billMonthKey]);
        if (!isPaidForMonth) {
          const useBusinessDays = b.businessDaysOnly !== false;
          const billAdj = adjustToBusinessDay(ym, Number(b.dueDay) || 10, useBusinessDays);
          const billBeforeStart = Boolean(startDate && billAdj.date < startDate);
          if (!billBeforeStart) {
            items.push({
              id: `bill_pred_${b.id}_${ym}`,
              kind: 'fixed_bill',
              billId: b.id,
              billMonthKey,
              type: b.txType === 'income' ? 'income' : 'expense',
              description: b.name,
              category: billAdj.shifted ? `${b.category} · Conta Fixa (dia útil, ant. dia ${billAdj.originalDay})` : `${b.category} · Conta Fixa`,
              amount: Number(b.amount) || 0,
              day: billAdj.day,
              date: billAdj.date,
              shiftedFromDay: billAdj.shifted ? billAdj.originalDay : null,
              accountId: b.accountId || null,
              predicted: true,
            });
          }
        }
      });

      (state.debts || []).forEach((d) => {
        if (d.isCltLoan || d.status === 'Quitada' || !d.autoPredict) return;
        const instVal = Number(d.monthlyInstallment) || 0;
        const dueDay = Number(d.dueDay) || 0;
        if (instVal <= 0 || dueDay <= 0) return;
        const debtKey = `debt_pred_${d.id}_${ym}`;
        if (received[debtKey]) return;

        let instNum = null;
        if (d.isInstallmentDebt && d.firstInstallmentDate && Number(d.totalInstallments) > 0) {
          const [fy, fm] = String(d.firstInstallmentDate).slice(0, 7).split('-').map(Number);
          const [cy, cm] = String(ym).split('-').map(Number);
          if (fy && fm && cy && cm) {
            instNum = (cy - fy) * 12 + (cm - fm) + 1;
            if (instNum < 1 || instNum > Number(d.totalInstallments)) return;
            const paidNums = Array.isArray(d.paidInstallmentNumbers) ? d.paidInstallmentNumbers : [];
            if (paidNums.includes(instNum)) return;
          }
        }

        const debtAdj = adjustToBusinessDay(ym, dueDay, Boolean(d.businessDaysOnly));
        const debtBeforeStart = Boolean(startDate && debtAdj.date < startDate);
        if (debtBeforeStart) return;
        const rem = Number(d.currentAmount) || 0;
        const amt = rem > 0 ? round2(Math.min(instVal, rem)) : round2(instVal);
        if (amt <= 0) return;
        const isTransfer = d.paymentMethod === 'transfer_pay';
        const baseCat = isTransfer ? 'Dívida · Transferência prevista' : 'Dívida · Parcela prevista';
        const descPrefix = instNum ? `(${instNum}/${d.totalInstallments}) - ` : 'Parcela dívida: ';
        items.push({
          id: debtKey,
          kind: 'debt_installment',
          debtId: d.id,
          debtInstallment: instNum,
          type: 'expense',
          description: `${descPrefix}${d.name}${d.creditor ? ` (${d.creditor})` : ''}`,
          category: debtAdj.shifted ? `${baseCat} (dia útil, ant. dia ${debtAdj.originalDay})` : baseCat,
          amount: amt,
          day: debtAdj.day,
          date: debtAdj.date,
          shiftedFromDay: debtAdj.shifted ? debtAdj.originalDay : null,
          accountId: d.sourceAccountId || null,
          destAccountId: d.destAccountId || null,
          paymentMethod: d.paymentMethod || 'direct',
          predicted: true,
        });
      });
    }

    (state.cards || []).forEach((c) => {
      const inv = getCardInvoiceForMonth(c, ym);
      const key = `card_inv_${c.id}_${ym}`;
      if (inv.total > 0 && !received[key]) {
        items.push({
          id: key,
          kind: 'card_invoice',
          cardId: c.id,
          type: 'expense',
          description: `Fatura ${c.name} (•••• ${c.last4})`,
          category: 'Cartão de Crédito',
          amount: inv.total,
          day: Number(c.dueDay) || 20,
          date: `${ym}-${String(Number(c.dueDay) || 20).padStart(2, '0')}`,
          accountId: null,
          predicted: true,
        });
      }
    });

    return items.sort((a, b) => a.day - b.day);
  }

  function splitHoleritePages(fullText) {
    const norm = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const rawPages = String(fullText || '')
      .split(/\n{2,}(?=(?:concentrix|recibo\s+de\s+pagamento|demonstrativo|folha))/i)
      .map((p) => p.trim())
      .filter((p) => p.length > 30);
    const pages = rawPages.length > 1
      ? rawPages
      : String(fullText || '').split(/\f+/).map((p) => p.trim()).filter((p) => p.length > 30);

    if (pages.length <= 1) return pages;

    // Merge continuation pages (e.g., Pagina 2, Pagina 3 of the same Folha) into previous page
    const merged = [];
    for (const p of pages) {
      const pn = norm(p);
      const isContinuationPage = /\bpagina[\s:\n]+(?:[2-9]|\d{2,})\b/.test(pn);
      if (isContinuationPage && merged.length > 0) {
        merged[merged.length - 1] = `${merged[merged.length - 1]}\n${p}`;
      } else {
        merged.push(p);
      }
    }
    return merged;
  }

  function parseHoleriteText(rawText, incomes = []) {
    const fullText = String(rawText || '');
    const norm = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

    // Split multi-page PDFs (merging continuation pages like Pagina 2) and pick the MENSAL page when present
    const pages = splitHoleritePages(fullText);

    let text = fullText;
    let detectedMultiPages = pages.length > 1;
    let selectedPageLabel = '';

    if (pages.length > 1) {
      const explicitMensal = pages.find((p) => /folha[\s:\n]+mensal\b/.test(norm(p)));
      const fallbackMensal = pages.find((p) => {
        const pn = norm(p);
        const is13 = /folha[\s:\n]+13/.test(pn) || (/\b13\s*salario\b/.test(pn) && !/\bsalario\b\s+\d+\s+[\d.,]+/.test(pn));
        const isAdv = /folha[\s:\n]+adiantamento/.test(pn);
        const isPlr = /folha[\s:\n]+(?:particip|plr|ppr|lucros)|partic\w*\s+lucros/.test(pn);
        const isFerias = /folha[\s:\n]+ferias/.test(pn);
        return !is13 && !isAdv && !isPlr && !isFerias && /total\s+de\s+proventos/.test(pn);
      });
      const mensalPage = explicitMensal || fallbackMensal;
      if (mensalPage) {
        text = mensalPage;
        selectedPageLabel = 'Mensal';
      }
    }

    const textNorm = norm(text);
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const BRL_RX = /\d{1,3}(?:\.\d{3})*,\d{2}/g;

    const parseBrl = (str) => {
      if (!str) return 0;
      const n = parseFloat(String(str).replace(/\./g, '').replace(',', '.'));
      return Number.isNaN(n) ? 0 : n;
    };

    // Extract the last BRL currency amount on a matching line (or next line if wrapped)
    const extractLineBrl = (lineRegex, sumAll = false) => {
      let total = 0;
      const matchedLines = [];
      for (let i = 0; i < lines.length; i += 1) {
        const ln = lines[i];
        if (!lineRegex.test(norm(ln))) continue;
        let matches = ln.match(BRL_RX);
        if ((!matches || !matches.length) && i + 1 < lines.length) {
          matches = lines[i + 1].match(BRL_RX);
          if ((!matches || !matches.length) && i + 2 < lines.length) {
            matches = lines[i + 2].match(BRL_RX);
          }
        }
        if (matches && matches.length) {
          const val = parseBrl(matches[matches.length - 1]);
          if (val > 0) {
            total = round2(total + val);
            matchedLines.push({ raw: ln, amount: val });
            if (!sumAll) return { total, matchedLines };
          }
        }
      }
      return { total, matchedLines };
    };

    const companyMatch = text.match(/(?:empresa|empregador|raz[aã]o social)[:\s-]+([^\n]+)/i);
    const monthMatch = text.match(/(?:compet[eê]ncia|refer[eê]ncia|m[eê]s)[:\s-]+([^\n]+)/i);

    // Detect YYYY-MM competence month
    const now = new Date();
    let month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const ptMonths = {
      jan: '01', janeiro: '01',
      fev: '02', fevereiro: '02',
      mar: '03', marco: '03',
      abr: '04', abril: '04',
      mai: '05', maio: '05',
      jun: '06', junho: '06',
      jul: '07', julho: '07',
      ago: '08', agosto: '08',
      set: '09', setembro: '09',
      out: '10', outubro: '10',
      nov: '11', novembro: '11',
      dez: '12', dezembro: '12',
    };
    const mmYyyy = text.match(/\b(0?[1-9]|1[0-2])\s*\/\s*(20\d{2})\b/);
    const ptMonthM = textNorm.match(/\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\s*(?:de|\/|-|\s)\s*(20\d{2})\b/);
    if (ptMonthM && ptMonths[ptMonthM[1]]) {
      month = `${ptMonthM[2]}-${ptMonths[ptMonthM[1]]}`;
    } else if (mmYyyy) {
      month = `${mmYyyy[2]}-${String(mmYyyy[1]).padStart(2, '0')}`;
    }

    // Auto-match registered income by company or name
    let matchedIncomeId = '';
    let matchedCompany = companyMatch ? companyMatch[1].trim() : '';
    if (Array.isArray(incomes) && incomes.length > 0) {
      const found = incomes.find((inc) => {
        const comp = norm(inc.company);
        const nm = norm(inc.name);
        return (comp && comp.length >= 3 && textNorm.includes(comp)) || (nm && nm.length >= 3 && textNorm.includes(nm));
      });
      if (found) {
        matchedIncomeId = found.id;
        if (!matchedCompany) matchedCompany = found.company || found.name;
      }
    }

    const isAdvanceDoc =
      /folha[\s:\n]+adiantamento|recibo\s+de\s+adiantamento/.test(textNorm) &&
      !/folha[\s:\n]+mensal/.test(textNorm);

    // Totals from footer (supports both stacked lines and 3-column single-line OCR footer)
    let totalProventos = 0;
    let totalDescontos = 0;
    let reportedNet = 0;
    for (let i = 0; i < lines.length; i += 1) {
      const lnNorm = norm(lines[i]);
      if (/total\s*(?:de\s*)?proventos/.test(lnNorm) && /total\s*(?:de\s*)?descontos/.test(lnNorm)) {
        const nextVals = (lines[i + 1] || '').match(BRL_RX) || [];
        if (nextVals.length >= 3) {
          totalProventos = parseBrl(nextVals[0]);
          totalDescontos = parseBrl(nextVals[1]);
          reportedNet = parseBrl(nextVals[2]);
          break;
        }
      }
    }
    if (!totalProventos) totalProventos = extractLineBrl(/total\s*(?:de\s*)?(?:proventos|vencimentos)/).total;
    if (!totalDescontos) totalDescontos = extractLineBrl(/total\s*(?:de\s*)?descontos/).total;
    if (!reportedNet) reportedNet = extractLineBrl(/(?:total\s*liquido\s*a\s*receber|valor\s*liquido|liquido\s*a\s*receber|total\s*liquido)/).total;
    if (totalDescontos > 0 && reportedNet > 0 && Math.abs(totalProventos - reportedNet) < 0.02) {
      totalProventos = round2(totalDescontos + reportedNet);
    }

    // Specific line items (strictly BRL currency amounts; ignore header "Salario Contratual")
    const baseSalary = extractLineBrl(/^(?:salario(?!\s+contratual)\b|salario\s*base|vencimento\s*base|bolsa\s*auxilio)/).total;
    const advance = extractLineBrl(/(?:desconto\s*adiantamento\s*quinzenal|desc\.?\s*adiant\w*\s*quinzenal|adiantamento\s*salarial|vale\s*salarial)/).total;
    const inss = extractLineBrl(/^inss\b/, true).total;
    const irrf = extractLineBrl(/^(?:irrf\b|imposto\s*de\s*renda)/, true).total;
    const vt = extractLineBrl(/^(?:vale\s*transporte|v\.?t\.?\b)/, true).total;
    const cltLoanRes = extractLineBrl(/(?:e-?consignado|consignado|credito\s*do\s*trabalhador|emprestimo\s*clt|emprestimo\s*consignado|desc\.?\s*emprestimo)/, true);
    const cltLoan = cltLoanRes.total;
    const cltLoanLines = cltLoanRes.matchedLines;
    const absences = extractLineBrl(/^(?:faltas|desc\.?\s*faltas|atrasos|dsr\s*s\/\s*faltas)/, true).total;

    const effectiveGross = isAdvanceDoc
      ? (totalProventos || reportedNet || baseSalary)
      : (baseSalary > 0 && (!totalProventos || baseSalary <= totalProventos) ? baseSalary : (totalProventos || baseSalary));
    const bonus = !isAdvanceDoc && totalProventos > effectiveGross
      ? round2(totalProventos - effectiveGross)
      : 0;
    const effectiveAdvance = isAdvanceDoc ? 0 : advance;
    const effectiveInss = isAdvanceDoc ? 0 : inss;

    const knownDiscounts = round2(effectiveAdvance + effectiveInss + irrf + vt + cltLoan + absences);
    let otherDiscounts = 0;
    if (totalDescontos > knownDiscounts) {
      otherDiscounts = round2(totalDescontos - knownDiscounts);
    } else if (reportedNet > 0) {
      const calcBeforeOther = round2(effectiveGross + bonus - knownDiscounts);
      if (calcBeforeOther > reportedNet) {
        otherDiscounts = round2(calcBeforeOther - reportedNet);
      }
    }

    const calcNet = round2(Math.max(0, effectiveGross + bonus - knownDiscounts - otherDiscounts));
    const net = reportedNet > 0 ? round2(reportedNet) : calcNet;

    return {
      company: matchedCompany,
      incomeId: matchedIncomeId,
      kind: isAdvanceDoc ? 'advance' : 'salary',
      month,
      competence: monthMatch ? monthMatch[1].trim() : month,
      gross: effectiveGross,
      bonus,
      advance: effectiveAdvance,
      inss: effectiveInss,
      irrf,
      vt,
      cltLoan,
      cltLoanLines,
      absences,
      otherDiscounts,
      net,
      detectedMultiPages,
      selectedPageLabel,
    };
  }

  function parseAllHoleritePages(rawText, incomes = []) {
    const fullText = String(rawText || '').trim();
    if (!fullText) return [];
    const norm = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

    const pages = splitHoleritePages(fullText);
    const list = pages.length ? pages : [fullText];
    return list.map((pageText) => {
      const pn = norm(pageText);
      const parsed = parseHoleriteText(pageText, incomes);
      const hasMensalSignals = /folha[\s:\n]+mensal\b/.test(pn) || (/\binss\s+mes\b/.test(pn) && /\bdesconto\s+adiantamento\b/.test(pn));
      let folhaType = 'mensal';
      let folhaLabel = 'Mensal';
      if (hasMensalSignals) {
        folhaType = 'mensal';
        folhaLabel = 'Mensal';
      } else if (/folha[\s:\n]+13/.test(pn) || (/\b13\s*salario\b/.test(pn) && !/folha[\s:\n]+mensal/.test(pn))) {
        folhaType = '13';
        folhaLabel = '13º Salário';
      } else if (/folha[\s:\n]+adiantamento|recibo\s+de\s+adiantamento/.test(pn) || (/\badiantamento\s+quinzenal\b/.test(pn) && !/\bdesconto\s+adiantamento\b/.test(pn))) {
        folhaType = 'advance';
        folhaLabel = 'Adiantamento';
      } else if (/folha[\s:\n]+(?:particip|plr|ppr|lucros)|partic\w*\s+lucros/.test(pn)) {
        folhaType = 'plr';
        folhaLabel = 'PLR / Participação de Lucros';
      } else if (/folha[\s:\n]+ferias|recibo\s+de\s+ferias/.test(pn)) {
        folhaType = 'ferias';
        folhaLabel = 'Férias';
      } else if (/folha[\s:\n]+complementar/.test(pn)) {
        folhaType = 'complementar';
        folhaLabel = 'Complementar';
      } else if (/folha[\s:\n]+rescis/.test(pn)) {
        folhaType = 'rescisao';
        folhaLabel = 'Rescisão';
      }
      const totalProventos = round2((parsed.gross || 0) + (parsed.bonus || 0));
      const totalDiscounts = round2(
        (parsed.advance || 0) +
        (parsed.inss || 0) +
        (parsed.irrf || 0) +
        (parsed.vt || 0) +
        (parsed.cltLoan || 0) +
        (parsed.absences || 0) +
        (parsed.otherDiscounts || 0)
      );
      return {
        ...parsed,
        folhaType,
        folhaLabel,
        totalProventos,
        totalDiscounts,
      };
    });
  }

  const WEEKDAY_MAP = {
    domingo: 0, dom: 0,
    segunda: 1, seg: 1, 'segunda-feira': 1,
    terça: 2, terca: 2, ter: 2, 'terça-feira': 2,
    quarta: 3, qua: 3, 'quarta-feira': 3,
    quinta: 4, qui: 4, 'quinta-feira': 4,
    sexta: 5, sex: 5, 'sexta-feira': 5,
    sábado: 6, sabado: 6, sab: 6, sáb: 6,
  };

  function isIncomeDayOff(income, year, monthIndex, day) {
    const ym = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const customMap = income.customDaysOffByMonth || {};

    if (income.dayOffMode === 'aleatoria') {
      const list = customMap[ym] || [];
      return list.includes(day);
    }

    const overrides = (income.fixedOverridesByMonth || {})[ym] || {};
    if (typeof overrides[day] === 'boolean') return overrides[day];

    const dow = new Date(year, monthIndex, day).getDay();
    if (Array.isArray(income.fixedWeekdays) && income.fixedWeekdays.length > 0) {
      return income.fixedWeekdays.includes(dow);
    }
    const parsed = (income.daysOff || [])
      .map((name) => WEEKDAY_MAP[String(name).trim().toLowerCase()])
      .filter((v) => typeof v === 'number');
    return parsed.includes(dow);
  }

  // Pre-saved Brazilian Banks & Benefit Issuers Catalog (crisp thesvg.org vector SVGs + clean minimalist badges)
  const BANK_PRESETS = [
    { id: 'nubank', name: 'Nubank', thesvg: 'nubank', aliases: ['nu pagamentos', 'nu bank', 'nu'], bg: '#820AD1', fg: '#FFFFFF', mark: 'nu' },
    { id: 'inter', name: 'Banco Inter', aliases: ['inter', 'banco inter'], bg: '#FF7A00', fg: '#FFFFFF', mark: 'inter' },
    { id: 'mercadopago', name: 'Mercado Pago', thesvg: 'mercado-pago', aliases: ['mercado pago', 'meli', 'mp'], bg: '#009EE3', fg: '#FFFFFF', mark: 'MP' },
    { id: 'itau', name: 'Itaú', thesvg: 'itau', aliases: ['itau', 'itaú', 'unibanco'], bg: '#EC7000', fg: '#FFFFFF', mark: 'Itaú' },
    {
      id: 'bradesco',
      name: 'Bradesco',
      aliases: ['bradesco', 'banco bradesco', 'next'],
      bg: '#CC092F',
      fg: '#FFFFFF',
      mark: 'Br',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M5 17c1.5-5.5 5-9 10-9 2.2 0 3.8 1 4 2.5"/><path d="M9.5 17c1-3.2 3.1-5.2 6.2-5.2 1.2 0 2.2.5 2.5 1.3"/><circle cx="11.5" cy="17.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="15.2" cy="17.5" r="1.4" fill="currentColor" stroke="none"/></svg>',
    },
    {
      id: 'santander',
      name: 'Santander',
      aliases: ['santander', 'banco santander'],
      bg: '#EC0000',
      fg: '#FFFFFF',
      mark: 'S',
      svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.4 4.2c-.3 1.8.8 2.9 1.9 4 1.3 1.2 2.4 2.5 2.2 4.5-.1 1.4-.9 2.5-2.1 3.1.5-1.2.3-2.5-.6-3.5-.7-.8-1.6-1.5-1.8-2.8-.9 1.1-1.3 2.3-1 3.6.2.9.8 1.6 1.5 2.3-2.1-.1-3.9-1.5-4.3-3.6-.3-1.7.4-3.3 1.6-4.5-.2 1.1.3 2 1.1 2.7-.4-1.8.2-4.1 1.5-5.8zM6.2 17.5c0-1 .8-1.7 2-2.2 1.1.9 2.4 1.4 3.8 1.4s2.7-.5 3.8-1.4c1.2.5 2 1.2 2 2.2 0 1.6-2.6 2.7-5.8 2.7s-5.8-1.1-5.8-2.7z"/></svg>',
    },
    { id: 'bb', name: 'Banco do Brasil', aliases: ['banco do brasil', 'bb'], bg: '#F9DD16', fg: '#003DA5', mark: 'BB' },
    { id: 'caixa', name: 'Caixa', aliases: ['caixa economica', 'caixa econômica', 'cef'], bg: '#005CA9', fg: '#FFFFFF', mark: 'CX' },
    { id: 'c6', name: 'C6 Bank', aliases: ['c6', 'c6 bank'], bg: '#18181B', fg: '#FFFFFF', mark: 'C6' },
    { id: 'picpay', name: 'PicPay', thesvg: 'picpay', aliases: ['picpay', 'pic pay'], bg: '#21C25E', fg: '#FFFFFF', mark: 'PP' },
    { id: '99pay', name: '99Pay', aliases: ['99pay', '99 pay', '99'], bg: '#FFCC00', fg: '#111114', mark: '99' },
    { id: 'btg', name: 'BTG Pactual', aliases: ['btg', 'btg pactual'], bg: '#0A2240', fg: '#FFFFFF', mark: 'BTG' },
    { id: 'xp', name: 'XP', aliases: ['xp investimentos', 'xp'], bg: '#18181B', fg: '#F5C400', mark: 'XP' },
    { id: 'sicoob', name: 'Sicoob', aliases: ['sicoob'], bg: '#003641', fg: '#7AB800', mark: 'SC' },
    { id: 'sicredi', name: 'Sicredi', aliases: ['sicredi'], bg: '#3FA110', fg: '#FFFFFF', mark: 'Si' },
    { id: 'infinitepay', name: 'InfinitePay', aliases: ['infinitepay', 'infinite pay'], bg: '#111111', fg: '#00E676', mark: 'IP' },
    // Benefit Issuers (shown only when account type is VR / VA / Benefício)
    { id: 'pluxee', name: 'Pluxee', isBenefit: true, aliases: ['pluxee', 'sodexo', 'vr pluxee', 'va pluxee'], bg: '#00EB5E', fg: '#1E1B4B', mark: 'PLX' },
    { id: 'alelo', name: 'Alelo', isBenefit: true, aliases: ['alelo', 'alelo refeicao', 'alelo alimentacao'], bg: '#008751', fg: '#FFFFFF', mark: 'AL' },
    { id: 'ticket', name: 'Ticket', isBenefit: true, aliases: ['ticket', 'ticket restaurante', 'ticket alimentacao'], bg: '#E30613', fg: '#FFFFFF', mark: 'TK' },
    { id: 'vr', name: 'VR Benefícios', isBenefit: true, aliases: ['vr beneficios', 'vr refeicao', 'vr alimentacao'], bg: '#00A859', fg: '#FFFFFF', mark: 'VR' },
    { id: 'flash', name: 'Flash', isBenefit: true, aliases: ['flash', 'flash beneficios'], bg: '#FF3B7F', fg: '#FFFFFF', mark: 'FL' },
    { id: 'caju', name: 'Caju', isBenefit: true, aliases: ['caju', 'caju beneficios'], bg: '#E83F25', fg: '#FFFFFF', mark: 'CJ' },
    { id: 'swile', name: 'Swile', isBenefit: true, aliases: ['swile', 'vee'], bg: '#111111', fg: '#FFFFFF', mark: 'SW' },
    { id: 'outro', name: 'Outro / Carteira', aliases: ['carteira', 'dinheiro', 'outro'], bg: '#52525B', fg: '#FFFFFF', mark: 'R$' },
  ];

  function getBankMeta(bankIdOrName) {
    const q = String(bankIdOrName || '').trim().toLowerCase();
    if (!q) return BANK_PRESETS[BANK_PRESETS.length - 1];
    return (
      BANK_PRESETS.find((b) => b.id === q || b.name.toLowerCase() === q) ||
      BANK_PRESETS.find((b) => (b.aliases || []).some((al) => q === al || q.includes(al))) ||
      BANK_PRESETS.find((b) => q.includes(b.id) || b.name.toLowerCase().includes(q)) ||
      { id: 'custom', name: bankIdOrName, bg: '#27272A', fg: '#FFFFFF', mark: String(bankIdOrName).slice(0, 2).toUpperCase() }
    );
  }

  let customBankLogosMap = {};
  function syncCustomBankLogos(accounts) {
    const next = {};
    (accounts || []).forEach((a) => {
      if (a && a.customLogo) {
        const k1 = String(a.bankId || '').trim().toLowerCase();
        const k2 = String(a.bank || '').trim().toLowerCase();
        const k3 = String(a.name || '').trim().toLowerCase();
        if (k1) next[k1] = a.customLogo;
        if (k2) next[k2] = a.customLogo;
        if (k3) next[k3] = a.customLogo;
      }
    });
    customBankLogosMap = next;
  }

  function renderBankLogo(bankIdOrName, size = 32, customLogoUrl = null) {
    const b = getBankMeta(bankIdOrName);
    const radius = Math.round(size * 0.3);
    const rawKey = String(bankIdOrName || '').trim().toLowerCase();
    const customSrc = customLogoUrl || customBankLogosMap[rawKey] || customBankLogosMap[String(b.id || '').toLowerCase()] || customBankLogosMap[String(b.name || '').toLowerCase()] || '';
    if (customSrc) {
      return `<span class="bank-logo-badge" style="width:${size}px;height:${size}px;border-radius:${radius}px;background:#FFFFFF;border:1px solid rgba(15,16,18,0.1);display:inline-flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0" aria-hidden="true"><img src="${customSrc}" alt="" style="width:100%;height:100%;object-fit:cover;display:block" /></span>`;
    }
    if (b.svg) {
      const iconSize = Math.round(size * 0.68);
      return `<span class="bank-logo-badge" style="width:${size}px;height:${size}px;border-radius:${radius}px;background:${b.bg};color:${b.fg};display:inline-flex;align-items:center;justify-content:center;flex-shrink:0" aria-hidden="true"><span style="width:${iconSize}px;height:${iconSize}px;display:inline-flex;align-items:center;justify-content:center">${b.svg}</span></span>`;
    }
    const fontSize = b.mark.length >= 4 ? Math.round(size * 0.27) : b.mark.length === 3 ? Math.round(size * 0.31) : Math.round(size * 0.38);
    if (b.thesvg) {
      const pad = Math.max(3, Math.round(size * 0.14));
      const url = `https://thesvg.org/icons/${encodeURIComponent(b.thesvg)}/default.svg`;
      return `<span class="bank-logo-badge" style="width:${size}px;height:${size}px;border-radius:${radius}px;background:#FFFFFF;border:1px solid rgba(15,16,18,0.1);color:${b.fg};font-size:${fontSize}px;display:inline-flex;align-items:center;justify-content:center;padding:${pad}px;box-sizing:border-box;overflow:hidden;flex-shrink:0" aria-hidden="true"><img src="${url}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:contain;display:block" onerror="this.style.display='none';this.parentElement.style.background='${b.bg}';this.parentElement.style.padding='0';this.nextElementSibling.style.display='inline'" /><span style="display:none">${b.mark}</span></span>`;
    }
    return `<span class="bank-logo-badge" style="width:${size}px;height:${size}px;border-radius:${radius}px;background:${b.bg};color:${b.fg};font-size:${fontSize}px;flex-shrink:0" aria-hidden="true">${b.mark}</span>`;
  }

  const BANK_SUBACCOUNT_MODELS = {
    nubank: ['Caixinha', 'Caixinha Nu Limite Garantido', 'Conta de Investimento', 'Reserva Separada'],
    inter: ['Porquinho', 'CDB Mais Limite', 'Conta de Investimento', 'Reserva Separada'],
    mercadopago: ['Cofrinho', 'Conta de Investimento', 'Reserva Separada'],
    c6: ['CDB Cartão de Crédito', 'Conta de Investimento', 'Reserva Separada'],
    picpay: ['Cofrinho', 'Conta de Investimento', 'Reserva Separada'],
    '99pay': ['Cofrinho', 'Conta de Investimento', 'Reserva Separada'],
  };

  function getSubaccountModelsForBank(bankIdOrName) {
    const meta = getBankMeta(bankIdOrName);
    if (meta && BANK_SUBACCOUNT_MODELS[meta.id]) {
      return BANK_SUBACCOUNT_MODELS[meta.id];
    }
    return ['Reserva Separada', 'CDB Limite Garantido', 'Conta de Investimento'];
  }

  const SERVICE_BRANDS = [
    { id: 'apple_one', name: 'Apple One', keys: ['apple one', 'appleone'], bg: '#111111', fg: '#ffffff', short: '1' },
    { id: 'apple_music', name: 'Apple Music', keys: ['apple music', 'applemusic'], bg: '#fa243c', fg: '#ffffff', short: '♪' },
    { id: 'icloud', name: 'iCloud', keys: ['icloud', 'apple.com/bill', 'apple bill', 'app store', 'itunes'], bg: '#1d1d1f', fg: '#ffffff', short: '' },
    { id: 'netflix', name: 'Netflix', keys: ['netflix'], bg: '#e50914', fg: '#ffffff', short: 'N' },
    { id: 'spotify', name: 'Spotify', keys: ['spotify'], bg: '#1db954', fg: '#ffffff', short: 'S' },
    { id: 'hbo', name: 'Max / HBO', keys: ['hbo', 'hbo max', 'max.com', 'hbomax'], bg: '#002be7', fg: '#ffffff', short: 'max' },
    { id: 'prime_video', name: 'Prime Video', keys: ['prime video', 'primevideo', 'amazon prime'], bg: '#00a8e1', fg: '#ffffff', short: 'PV' },
    { id: 'crunchyroll', name: 'Crunchyroll', keys: ['crunchyroll', 'crunchroll', 'crunchy'], bg: '#f47521', fg: '#ffffff', short: 'CR' },
    { id: 'disney', name: 'Disney+', keys: ['disney', 'disney+', 'disneyplus'], bg: '#113ccf', fg: '#ffffff', short: 'D+' },
    { id: 'youtube', name: 'YouTube', keys: ['youtube', 'yt premium', 'google youtube'], bg: '#ff0000', fg: '#ffffff', short: '▶' },
    { id: 'globoplay', name: 'Globoplay', keys: ['globoplay', 'globo.com'], bg: '#ff003c', fg: '#ffffff', short: 'G' },
    { id: 'deezer', name: 'Deezer', keys: ['deezer'], bg: '#a238ff', fg: '#ffffff', short: 'Dz' },
    { id: 'paramount', name: 'Paramount+', keys: ['paramount'], bg: '#0064ff', fg: '#ffffff', short: 'P+' },
    { id: 'amazon', name: 'Amazon', keys: ['amazon', 'amzn'], bg: '#232f3e', fg: '#ff9900', short: 'a' },
    { id: 'mercadolivre', name: 'Mercado Livre', keys: ['mercado livre', 'mercadolivre', 'meli', 'mercadopago*ml'], bg: '#ffe600', fg: '#2d3277', short: 'ML' },
    { id: 'shopee', name: 'Shopee', keys: ['shopee'], bg: '#ee4d2d', fg: '#ffffff', short: 'S' },
    { id: 'magalu', name: 'Magazine Luiza', keys: ['magazine luiza', 'magalu', 'magazineluiza'], bg: '#0086ff', fg: '#ffffff', short: 'ML' },
    { id: 'casasbahia', name: 'Casas Bahia', keys: ['casas bahia', 'casasbahia'], bg: '#0033c6', fg: '#ffffff', short: 'CB' },
    { id: 'shein', name: 'Shein', keys: ['shein'], bg: '#111111', fg: '#ffffff', short: 'SH' },
    { id: 'aliexpress', name: 'AliExpress', keys: ['aliexpress', 'alibaba'], bg: '#e62e04', fg: '#ffffff', short: 'AE' },
    { id: 'americanas', name: 'Americanas', keys: ['americanas'], bg: '#e60014', fg: '#ffffff', short: 'A' },
    { id: 'kabum', name: 'KaBuM!', keys: ['kabum'], bg: '#ff6500', fg: '#ffffff', short: 'K!' },
    { id: 'netshoes', name: 'Netshoes', keys: ['netshoes'], bg: '#5a2d82', fg: '#ffffff', short: 'NS' },
    { id: 'renner', name: 'Renner', keys: ['renner'], bg: '#d91a21', fg: '#ffffff', short: 'R' },
    { id: 'ifood', name: 'iFood', keys: ['ifood', 'ifd*'], bg: '#ea1d2c', fg: '#ffffff', short: 'iF' },
    { id: 'rappi', name: 'Rappi', keys: ['rappi'], bg: '#ff441f', fg: '#ffffff', short: 'Rp' },
    { id: 'uber', name: 'Uber', keys: ['uber', 'uber *', 'uber eats'], bg: '#000000', fg: '#ffffff', short: 'U' },
    { id: '99app', name: '99', keys: ['99app', '99pop', '99food', '99 *', '99pay'], bg: '#ffdd00', fg: '#111111', short: '99' },
    { id: 'zedelivery', name: 'Zé Delivery', keys: ['ze delivery', 'zé delivery'], bg: '#ffcc00', fg: '#111111', short: 'Zé' },
    { id: 'semparar', name: 'Sem Parar', keys: ['sem parar', 'semparar'], bg: '#e30613', fg: '#ffffff', short: 'SP' },
    { id: 'vivo', name: 'Vivo', keys: ['vivo', 'telefonica'], bg: '#660099', fg: '#ffffff', short: 'V' },
    { id: 'claro', name: 'Claro', keys: ['claro', 'net virtua'], bg: '#da291c', fg: '#ffffff', short: 'C' },
    { id: 'tim', name: 'TIM', keys: ['tim celular', 'tim s.a', 'tim brasil', 'recarga tim'], bg: '#00368f', fg: '#ffffff', short: 'TIM' },
    { id: 'google', name: 'Google', keys: ['google one', 'google storage', 'google play', 'google *'], bg: '#4285f4', fg: '#ffffff', short: 'G' },
    { id: 'microsoft', name: 'Microsoft / Xbox', keys: ['microsoft', 'xbox', 'game pass', 'office 365'], bg: '#107c10', fg: '#ffffff', short: 'MS' },
    { id: 'playstation', name: 'PlayStation', keys: ['playstation', 'psn', 'sony interactive'], bg: '#003791', fg: '#ffffff', short: 'PS' },
    { id: 'steam', name: 'Steam', keys: ['steam', 'steampowered'], bg: '#1b2838', fg: '#66c0f4', short: 'St' },
    { id: 'openai', name: 'ChatGPT / OpenAI', keys: ['openai', 'chatgpt'], bg: '#10a37f', fg: '#ffffff', short: 'AI' },
    { id: 'adobe', name: 'Adobe', keys: ['adobe', 'creative cloud'], bg: '#ff0000', fg: '#ffffff', short: 'Ad' },
    { id: 'canva', name: 'Canva', keys: ['canva'], bg: '#00c4cc', fg: '#ffffff', short: 'Cv' },
    { id: 'wellhub', name: 'Wellhub / Gympass', keys: ['gympass', 'wellhub'], bg: '#ff4f5a', fg: '#ffffff', short: 'Wh' },
    { id: 'smartfit', name: 'Smart Fit', keys: ['smart fit', 'smartfit'], bg: '#f5b800', fg: '#111111', short: 'SF' },
    { id: 'enel', name: 'Enel', keys: ['enel'], bg: '#ff0f64', fg: '#ffffff', short: 'En' },
  ];

  function detectServiceBrand(description) {
    const raw = String(description || '').toLowerCase();
    if (!raw) return null;
    for (let i = 0; i < SERVICE_BRANDS.length; i += 1) {
      const b = SERVICE_BRANDS[i];
      if (b.keys.some((k) => raw.includes(k))) return b;
    }
    return null;
  }

  function renderServiceLogo(description, size = 22) {
    const brand = detectServiceBrand(description);
    if (!brand) return '';
    const fs = brand.short.length >= 3 ? Math.round(size * 0.36) : brand.short.length === 2 ? Math.round(size * 0.44) : Math.round(size * 0.52);
    return `<span class="finora-service-logo" title="${brand.name}" style="display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:7px;background:${brand.bg};color:${brand.fg};font-size:${fs}px;font-weight:700;letter-spacing:-0.03em;line-height:1;flex-shrink:0;vertical-align:middle;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.14)">${brand.short}</span>`;
  }

  window.FinoraStore = {
    OWNER_EMAIL,
    BANK_PRESETS,
    SERVICE_BRANDS,
    getBankMeta,
    getSubaccountModelsForBank,
    renderBankLogo,
    detectServiceBrand,
    renderServiceLogo,
    isOwner,
    getUsers,
    deleteUser,
    registerUser,
    loginUser,
    getSession,
    setSession,
    clearSession,
    loadState,
    saveState,
    resetState,
    loadAdminLicenses,
    saveAdminLicenses,
    onlyDigits,
    formatPhone,
    calcINSS,
    calcIRRF,
    calculateIncomePayroll,
    getPurchaseBillingYM,
    getCardInvoiceForMonth,
    getCardCommittedLimit,
    adjustToBusinessDay,
    getPredictedItems,
    isIncomeDayOff,
    parseHoleriteText,
    parseAllHoleritePages,
    formatBRL,
    round2,
    uid,
    syncCustomBankLogos,
  };
})();
