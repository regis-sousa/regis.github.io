/* ==========================================================================
   Finora Core Store, Payroll Engine (INSS/IRRF/DSR/CLT Loans) & Zeroed Seed
   ========================================================================== */

(function () {
  const STORAGE_KEY = 'finora_state_v2';
  const SESSION_KEY = 'finora_session_v2';

  function onlyDigits(str) {
    return String(str || '').replace(/\D/g, '');
  }

  function formatPhone(val) {
    const d = onlyDigits(val).slice(0, 11);
    if (d.length <= 2) return d ? `(${d}` : '';
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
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

  // Brazilian Progressive IRRF (considering simplified discount vs INSS)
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

  // Calculate detailed payroll for a single income source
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

  // Generate interconnected predicted ledger items from incomes, fixed bills & cards for a given YYYY-MM
  function getPredictedItems(state, targetYm = null) {
    const items = [];
    const received = state.receivedSchedules || {};
    const now = new Date();
    const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const ym = targetYm || currentYm;

    // 1. Predicted incomes (Advance + Main Payday)
    (state.incomes || []).forEach((inc) => {
      const calc = calculateIncomePayroll(inc, state.debts || [], state.absences || []);

      if (inc.type === 'CLT' && inc.hasAdvance && calc.advanceAmount > 0) {
        const key = `inc_adv_${inc.id}_${ym}`;
        if (!received[key]) {
          items.push({
            id: key,
            kind: 'income_advance',
            incomeId: inc.id,
            type: 'income',
            description: `Adiantamento (${inc.advancePercent || 40}%) — ${inc.company || inc.name}`,
            category: 'Salário · Adiantamento',
            amount: calc.advanceAmount,
            day: calc.advanceDay,
            date: `${ym}-${String(calc.advanceDay).padStart(2, '0')}`,
            accountId: inc.accountId || null,
            predicted: true,
          });
        }
      }

      const finalAmount = inc.type === 'CLT' && inc.hasAdvance ? calc.endOfMonthNet : calc.netMonthly;
      if (finalAmount > 0) {
        const key = `inc_pay_${inc.id}_${ym}`;
        if (!received[key]) {
          items.push({
            id: key,
            kind: 'income_salary',
            incomeId: inc.id,
            type: 'income',
            description: `${inc.type === 'CLT' ? 'Salário Líquido' : inc.name} — ${inc.company || inc.type}`,
            category: inc.type === 'CLT' ? 'Salário · Líquido' : inc.type,
            amount: finalAmount,
            day: calc.payDay,
            date: `${ym}-${String(calc.payDay).padStart(2, '0')}`,
            accountId: inc.accountId || null,
            predicted: true,
          });
        }
      }
    });

    // 2. Predicted unpaid fixed bills
    (state.recurringBills || []).forEach((b) => {
      const billMonthKey = `bill_paid_${b.id}_${ym}`;
      const isPaidForMonth = ym === currentYm ? Boolean(b.paid || received[billMonthKey]) : Boolean(received[billMonthKey]);
      if (!isPaidForMonth) {
        items.push({
          id: `bill_pred_${b.id}_${ym}`,
          kind: 'fixed_bill',
          billId: b.id,
          billMonthKey,
          type: 'expense',
          description: b.name,
          category: `${b.category} · Conta Fixa`,
          amount: Number(b.amount) || 0,
          day: Number(b.dueDay) || 10,
          date: `${ym}-${String(Number(b.dueDay) || 10).padStart(2, '0')}`,
          accountId: b.accountId || null,
          predicted: true,
        });
      }
    });

    // 3. Predicted credit card invoices (when card has purchases and not paid this month)
    (state.cards || []).forEach((c) => {
      const invoice = round2((c.purchases || []).reduce((s, p) => s + (Number(p.amount) || 0), 0));
      const key = `card_inv_${c.id}_${ym}`;
      if (invoice > 0 && !received[key]) {
        items.push({
          id: key,
          kind: 'card_invoice',
          cardId: c.id,
          type: 'expense',
          description: `Fatura ${c.name} (•••• ${c.last4})`,
          category: 'Cartão de Crédito',
          amount: invoice,
          day: Number(c.dueDay) || 20,
          date: `${ym}-${String(Number(c.dueDay) || 20).padStart(2, '0')}`,
          accountId: null,
          predicted: true,
        });
      }
    });

    return items.sort((a, b) => a.day - b.day);
  }

  // Parse raw holerite text into editable structured fields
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

  // Zeroed Clean Test Account State
  function createDefaultState() {
    return {
      user: {
        preferredName: 'Conta Teste',
        email: 'teste@finora.app',
        phone: '(11) 99999-0000',
        plan: 'Beta',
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
      adminLicenses: [
        { id: 'lic_1', key: 'FNR-PRO-8841-BETA', user: 'Conta Teste (teste@finora.app)', plan: 'Pro + Nora', status: 'Ativa', expiresAt: '2027-12-31', price: 29.9 },
        { id: 'lic_2', key: 'FNR-FND-2093-LIFE', user: 'Regis Sousa (regis@regiss.me)', plan: 'Founder Lifetime', status: 'Ativa', expiresAt: 'Vitalícia', price: 0 },
      ],
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!parsed.receivedSchedules) parsed.receivedSchedules = {};
        return parsed;
      }
    } catch (e) {}
    const def = createDefaultState();
    saveState(def);
    return def;
  }

  function saveState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function resetState() {
    const def = createDefaultState();
    saveState(def);
    return def;
  }

  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    } catch (e) {
      return null;
    }
  }

  function setSession(session) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  // Determine if a specific date (year, month 0-11, day 1-31) is a day off for an income source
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

    // Fixed days off mode (check fixedWeekdayIndices or daysOff names, with optional per-day override)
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

  window.FinoraStore = {
    loadState,
    saveState,
    resetState,
    getSession,
    setSession,
    clearSession,
    onlyDigits,
    formatPhone,
    calcINSS,
    calcIRRF,
    calculateIncomePayroll,
    getPredictedItems,
    isIncomeDayOff,
    parseHoleriteText,
    formatBRL,
    round2,
    uid,
  };
})();
