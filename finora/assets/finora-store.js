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

  function getCardInvoiceForMonth(card, targetYm) {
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
    const cmp = diffMonthsYM(currentOpenYm, ym);
    const status = cmp < 0 ? 'Fechada' : cmp === 0 ? 'Aberta' : 'Próxima';
    return { ym, items, total, status, currentOpenYm };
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

        if (inc.type === 'CLT' && inc.hasAdvance && calc.advanceAmount > 0) {
          const advAdj = adjustToBusinessDay(ym, Number(calc.advanceDay) || 15, useBusinessDays);
          const advAlreadyPassed = ym === currentYm && advAdj.date < todayIso;
          const advBeforeStart = Boolean(startDate && advAdj.date < startDate);
          const key = `inc_adv_${inc.id}_${ym}`;
          if (!advAlreadyPassed && !advBeforeStart && !received[key]) {
            items.push({
              id: key,
              kind: 'income_advance',
              incomeId: inc.id,
              type: 'income',
              description: `Adiantamento (${inc.advancePercent || 40}%) · ${inc.company || inc.name}`,
              category: advAdj.shifted ? `Salário · Adiantamento (dia útil, ant. dia ${advAdj.originalDay})` : 'Salário · Adiantamento',
              amount: calc.advanceAmount,
              day: advAdj.day,
              date: advAdj.date,
              shiftedFromDay: advAdj.shifted ? advAdj.originalDay : null,
              accountId: inc.accountId || null,
              predicted: true,
            });
          }
        }

        const finalAmount = inc.type === 'CLT' && inc.hasAdvance ? calc.endOfMonthNet : calc.netMonthly;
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
              category: payAdj.shifted
                ? `${inc.type === 'CLT' ? 'Salário · Líquido' : inc.type} (dia útil, ant. dia ${payAdj.originalDay})`
                : inc.type === 'CLT'
                ? 'Salário · Líquido'
                : inc.type,
              amount: finalAmount,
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
              type: 'expense',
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

  function parseHoleriteText(rawText) {
    const text = String(rawText || '');
    const extractNum = (patterns) => {
      for (const rx of patterns) {
        const m = text.match(rx);
        if (m && m[1]) {
          const clean = m[1].replace(/\./g, '').replace(',', '.');
          const num = parseFloat(clean);
          if (!isNaN(num)) return num;
        }
      }
      return 0;
    };

    const companyMatch = text.match(/(?:empresa|empregador|raz[aã]o social)[:\s-]+([^\n]+)/i);
    const monthMatch = text.match(/(?:compet[eê]ncia|refer[eê]ncia|m[eê]s)[:\s-]+([^\n]+)/i);

    const gross = extractNum([
      /(?:sal[aá]rio\s*base|sal[aá]rio\s*bruto|vencimento\s*base|total\s*proventos)[^\d]*([\d.,]+)/i,
    ]);
    const advance = extractNum([/(?:adiantamento|vale\s*salarial|desc\.?\s*adiant)[^\d]*([\d.,]+)/i]);
    const inss = extractNum([/inss[^\d]*([\d.,]+)/i]);
    const irrf = extractNum([/(?:irrf|imposto\s*de\s*renda)[^\d]*([\d.,]+)/i]);
    const vt = extractNum([/(?:vale\s*transporte|v\.?t\.?)[^\d]*([\d.,]+)/i]);
    const cltLoan = extractNum([/(?:consignado|empr[eé]stimo\s*clt|empr[eé]stimo)[^\d]*([\d.,]+)/i]);
    const absences = extractNum([/(?:faltas|dsr|atrasos)[^\d]*([\d.,]+)/i]);
    const bonus = extractNum([/(?:horas?\s*extras?|adicional|b[oô]nus|comiss[aã]o)[^\d]*([\d.,]+)/i]);

    const net = round2(Math.max(0, gross + bonus - advance - inss - irrf - vt - cltLoan - absences));

    return {
      company: companyMatch ? companyMatch[1].trim() : '',
      competence: monthMatch ? monthMatch[1].trim() : 'Dezembro/2026',
      gross,
      bonus,
      advance,
      inss: inss || calcINSS(gross),
      irrf,
      vt,
      cltLoan,
      absences,
      net,
    };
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

  // Pre-saved Brazilian Banks Catalog with minimalist geometric brand marks
  const BANK_PRESETS = [
    { id: 'nubank', name: 'Nubank', bg: '#820AD1', fg: '#FFFFFF', mark: 'nu' },
    { id: 'inter', name: 'Banco Inter', bg: '#FF7A00', fg: '#FFFFFF', mark: 'inter' },
    { id: 'mercadopago', name: 'Mercado Pago', bg: '#009EE3', fg: '#FFFFFF', mark: 'MP' },
    { id: 'itau', name: 'Itaú', bg: '#EC7000', fg: '#FFFFFF', mark: 'Itaú' },
    { id: 'bradesco', name: 'Bradesco', bg: '#CC092F', fg: '#FFFFFF', mark: 'Br' },
    { id: 'santander', name: 'Santander', bg: '#EC0000', fg: '#FFFFFF', mark: 'S' },
    { id: 'bb', name: 'Banco do Brasil', bg: '#F9DD16', fg: '#003DA5', mark: 'BB' },
    { id: 'caixa', name: 'Caixa', bg: '#005CA9', fg: '#FFFFFF', mark: 'CX' },
    { id: 'c6', name: 'C6 Bank', bg: '#18181B', fg: '#FFFFFF', mark: 'C6' },
    { id: 'picpay', name: 'PicPay', bg: '#21C25E', fg: '#FFFFFF', mark: 'P' },
    { id: 'btg', name: 'BTG Pactual', bg: '#0A2240', fg: '#FFFFFF', mark: 'BTG' },
    { id: 'xp', name: 'XP', bg: '#18181B', fg: '#F5C400', mark: 'XP' },
    { id: 'sicoob', name: 'Sicoob', bg: '#003641', fg: '#7AB800', mark: 'SC' },
    { id: 'sicredi', name: 'Sicredi', bg: '#3FA110', fg: '#FFFFFF', mark: 'Si' },
    { id: 'infinitepay', name: 'InfinitePay', bg: '#111111', fg: '#00E676', mark: 'IP' },
    { id: 'outro', name: 'Outro / Carteira', bg: '#52525B', fg: '#FFFFFF', mark: 'R$' },
  ];

  function getBankMeta(bankIdOrName) {
    const q = String(bankIdOrName || '').trim().toLowerCase();
    if (!q) return BANK_PRESETS[BANK_PRESETS.length - 1];
    return (
      BANK_PRESETS.find((b) => b.id === q || b.name.toLowerCase() === q) ||
      BANK_PRESETS.find((b) => q.includes(b.id) || b.name.toLowerCase().includes(q)) ||
      { id: 'custom', name: bankIdOrName, bg: '#27272A', fg: '#FFFFFF', mark: String(bankIdOrName).slice(0, 2).toUpperCase() }
    );
  }

  function renderBankLogo(bankIdOrName, size = 32) {
    const b = getBankMeta(bankIdOrName);
    const radius = Math.round(size * 0.3);
    const fontSize = b.mark.length >= 4 ? Math.round(size * 0.27) : b.mark.length === 3 ? Math.round(size * 0.31) : Math.round(size * 0.38);
    return `<span class="bank-logo-badge" style="width:${size}px;height:${size}px;border-radius:${radius}px;background:${b.bg};color:${b.fg};font-size:${fontSize}px" aria-hidden="true">${b.mark}</span>`;
  }

  const BANK_SUBACCOUNT_MODELS = {
    nubank: ['Caixinha', 'Caixinha Nu Limite Garantido', 'Conta de Investimento', 'Reserva Separada'],
    inter: ['Porquinho', 'CDB Mais Limite', 'Conta de Investimento', 'Reserva Separada'],
    mercadopago: ['Cofrinho', 'Conta de Investimento', 'Reserva Separada'],
    c6: ['CDB Cartão de Crédito', 'Conta de Investimento', 'Reserva Separada'],
    picpay: ['Cofrinho', 'Conta de Investimento', 'Reserva Separada'],
  };

  function getSubaccountModelsForBank(bankIdOrName) {
    const meta = getBankMeta(bankIdOrName);
    if (meta && BANK_SUBACCOUNT_MODELS[meta.id]) {
      return BANK_SUBACCOUNT_MODELS[meta.id];
    }
    return ['Reserva Separada', 'CDB Limite Garantido', 'Conta de Investimento'];
  }

  window.FinoraStore = {
    OWNER_EMAIL,
    BANK_PRESETS,
    getBankMeta,
    getSubaccountModelsForBank,
    renderBankLogo,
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
    adjustToBusinessDay,
    getPredictedItems,
    isIncomeDayOff,
    parseHoleriteText,
    formatBRL,
    round2,
    uid,
  };
})();
