/* ==========================================================================
   Finora Core Store, Payroll Engine (INSS/IRRF/DSR/CLT Loans) & Test Account
   ========================================================================== */

(function () {
  const STORAGE_KEY = 'finora_state_v1';
  const SESSION_KEY = 'finora_session_v1';

  // Simulated CPF registry for instant auto-lookup on account creation
  const CPF_DIRECTORY = {
    '12345678900': 'Lucas Henrique Almeida Santos',
    '38492017455': 'Regis Sousa Oliveira',
    '52998224725': 'Mariana Costa Ferreira',
    '11144477735': 'Gabriel Mendes Nogueira',
    '83920194810': 'Camila Ribeiro Duarte',
  };

  function onlyDigits(str) {
    return String(str || '').replace(/\D/g, '');
  }

  function formatCPF(val) {
    const d = onlyDigits(val).slice(0, 11);
    return d
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  }

  function lookupCPF(rawCpf) {
    const digits = onlyDigits(rawCpf);
    if (digits.length !== 11) return null;
    if (CPF_DIRECTORY[digits]) return CPF_DIRECTORY[digits];
    // Deterministic realistic Brazilian full name for any other 11-digit CPF
    const firstNames = ['Rafael', 'Thiago', 'Beatriz', 'Larissa', 'Matheus', 'Juliana', 'Bruno', 'Fernanda', 'Gustavo', 'Amanda'];
    const midNames = ['Henrique', 'Eduardo', 'Cristina', 'Aparecida', 'Augusto', 'Carolina', 'Vinicius', 'Gabriela', 'Felipe', 'Helena'];
    const lastNames = ['Silva', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira', 'Lima', 'Gomes', 'Costa'];
    const a = parseInt(digits.slice(0, 2), 10) % firstNames.length;
    const b = parseInt(digits.slice(3, 5), 10) % midNames.length;
    const c = parseInt(digits.slice(6, 8), 10) % lastNames.length;
    const d = (parseInt(digits.slice(8, 10), 10) + 3) % lastNames.length;
    return `${firstNames[a]} ${midNames[b]} ${lastNames[c]} ${lastNames[d === c ? (d + 1) % lastNames.length : d]}`;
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

    // Filter absences belonging to this income source in current month
    const myAbsences = absences.filter((a) => a.incomeId === income.id);
    let absenceDays = 0;
    let dsrDays = 0;
    myAbsences.forEach((a) => {
      if (a.type === 'unjustified') {
        absenceDays += 1;
        dsrDays += 1; // Brazilian CLT: unjustified absence loses the day + weekly DSR
      } else if (a.type === 'half') {
        absenceDays += 0.5;
      }
    });
    const absenceDiscount = round2((absenceDays + dsrDays) * dailyRate);

    // INSS & IRRF apply to CLT
    const inssBase = Math.max(0, gross - absenceDiscount);
    const inss = isCLT ? calcINSS(inssBase) : 0;
    const irrf = isCLT ? calcIRRF(inssBase, inss) : 0;
    const vtDiscount = isCLT && income.hasVT ? round2(Math.min(gross * 0.06, income.vtCap || 260)) : 0;

    // Empréstimos CLT vinculados a esta empresa/renda
    const linkedLoans = cltLoans.filter(
      (l) => l.isCltLoan && l.status !== 'Quitada' && (l.incomeId === income.id || (income.company && l.company === income.company))
    );
    const cltLoanDiscount = round2(linkedLoans.reduce((sum, l) => sum + (Number(l.monthlyInstallment) || 0), 0));

    // Adiantamento (Vale)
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
      advanceDay: income.advanceDay || 15,
      payDay: income.payDay || 30,
      totalDiscounts,
      netMonthly,
      endOfMonthNet,
    };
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
    const advance = extractNum([
      /(?:adiantamento|vale\s*salarial|desc\.?\s*adiant)[^\d]*([\d.,]+)/i,
    ]);
    const inss = extractNum([/inss[^\d]*([\d.,]+)/i]);
    const irrf = extractNum([/(?:irrf|imposto\s*de\s*renda)[^\d]*([\d.,]+)/i]);
    const vt = extractNum([/(?:vale\s*transporte|v\.?t\.?)[^\d]*([\d.,]+)/i]);
    const cltLoan = extractNum([/(?:consignado|empr[eé]stimo\s*clt|empr[eé]stimo)[^\d]*([\d.,]+)/i]);
    const absences = extractNum([/(?:faltas|dsr|atrasos)[^\d]*([\d.,]+)/i]);
    const bonus = extractNum([/(?:horas?\s*extras?|adicional|b[oô]nus|comiss[aã]o)[^\d]*([\d.,]+)/i]);

    const net = round2(Math.max(0, gross + bonus - advance - inss - irrf - vt - cltLoan - absences));

    return {
      company: companyMatch ? companyMatch[1].trim() : 'TechNova Soluções Ltda',
      competence: monthMatch ? monthMatch[1].trim() : 'Dezembro/2026',
      gross: gross || 4800,
      bonus,
      advance,
      inss: inss || calcINSS(gross || 4800),
      irrf,
      vt,
      cltLoan,
      absences,
      net,
    };
  }

  // Default Pre-Seeded Test Account State
  function createDefaultState() {
    return {
      user: {
        cpf: '123.456.789-00',
        fullName: 'Lucas Henrique Almeida Santos',
        preferredName: 'Lucas',
        email: 'teste@finora.app',
        plan: 'Beta Founder',
      },
      accounts: [
        { id: 'acc_nubank', name: 'Nubank', bank: 'Nubank', type: 'Conta Corrente', balance: 2840.5, isSubaccount: false, parentId: null },
        { id: 'acc_inter', name: 'Banco Inter', bank: 'Inter', type: 'Conta Corrente', balance: 1420.0, isSubaccount: false, parentId: null },
        { id: 'acc_mp', name: 'Mercado Pago', bank: 'Mercado Pago', type: 'Conta Digital', balance: 615.3, isSubaccount: false, parentId: null },
        // Subcontas (não entram no saldo disponível para pagamentos!)
        { id: 'sub_caixinha', name: 'Caixinha Reserva', bank: 'Nubank', type: 'Caixinha (Nubank)', balance: 6450.0, isSubaccount: true, parentId: 'acc_nubank', goal: 10000 },
        { id: 'sub_porquinho', name: 'Porquinho Viagem', bank: 'Inter', type: 'Porquinho (Inter)', balance: 1850.0, isSubaccount: true, parentId: 'acc_inter', goal: 4000 },
        { id: 'sub_cofrinho', name: 'Cofrinho Notebook', bank: 'Mercado Pago', type: 'Cofrinho (Mercado Pago)', balance: 920.0, isSubaccount: true, parentId: 'acc_mp', goal: 3500 },
      ],
      incomes: [
        {
          id: 'inc_clt_1',
          name: 'Analista de Operações',
          company: 'TechNova Soluções Ltda',
          type: 'CLT',
          grossAmount: 4800,
          hasAdvance: true,
          advanceDay: 15,
          advancePercent: 40,
          payDay: 30,
          hasVT: true,
          vtCap: 220,
          scheduleType: '5x2',
          dayOffMode: 'fixa',
          daysOff: ['Sábado', 'Domingo'],
          shiftStart: '09:00',
          shiftEnd: '18:00',
        },
        {
          id: 'inc_freela_1',
          name: 'Projetos Web & Consultoria',
          company: 'Freelancer',
          type: 'Freelancer',
          grossAmount: 1350,
          hasAdvance: false,
          advanceDay: 15,
          advancePercent: 0,
          payDay: 20,
          hasVT: false,
          vtCap: 0,
          scheduleType: 'Flexível',
          dayOffMode: 'aleatoria',
          daysOff: [],
          shiftStart: '19:30',
          shiftEnd: '21:30',
        },
      ],
      absences: [
        {
          id: 'abs_1',
          incomeId: 'inc_clt_1',
          date: '2026-12-08',
          type: 'unjustified',
          note: 'Imprevisto pessoal (sem atestado)',
        },
      ],
      holerites: [
        {
          id: 'hol_1',
          incomeId: 'inc_clt_1',
          company: 'TechNova Soluções Ltda',
          competence: 'Novembro/2026',
          gross: 4800,
          bonus: 180,
          advance: 1920,
          inss: 492.42,
          irrf: 186.15,
          vt: 220,
          cltLoan: 345,
          absences: 0,
          net: 1816.43,
          createdAt: '2026-11-30',
        },
      ],
      recurringBills: [
        { id: 'bill_1', name: 'Aluguel + Condomínio', category: 'Moradia', amount: 1450, dueDay: 10, accountId: 'acc_nubank', paid: true },
        { id: 'bill_2', name: 'Internet Fibra 600MB', category: 'Utilidades', amount: 119.9, dueDay: 18, accountId: 'acc_nubank', paid: true },
        { id: 'bill_3', name: 'Energia Elétrica', category: 'Utilidades', amount: 168.4, dueDay: 22, accountId: 'acc_inter', paid: false },
        { id: 'bill_4', name: 'Academia Smart', category: 'Saúde', amount: 129.9, dueDay: 25, accountId: 'acc_nubank', paid: false },
      ],
      transactions: [
        { id: 'tx_1', type: 'income', description: 'Adiantamento Salarial (40%) — TechNova', category: 'Salário', amount: 1920.0, date: '2026-12-15', accountId: 'acc_nubank' },
        { id: 'tx_2', type: 'expense', description: 'Aluguel + Condomínio', category: 'Moradia', amount: 1450.0, date: '2026-12-10', accountId: 'acc_nubank' },
        { id: 'tx_3', type: 'expense', description: 'Supermercado Assaí', category: 'Alimentação', amount: 482.6, date: '2026-12-12', accountId: 'acc_inter' },
        { id: 'tx_4', type: 'transfer', description: 'Aporte mensal na Caixinha Reserva', category: 'Transferência', amount: 500.0, date: '2026-12-15', accountId: 'acc_nubank', toAccountId: 'sub_caixinha' },
        { id: 'tx_5', type: 'income', description: 'Landing page cliente Studio', category: 'Freelancer', amount: 850.0, date: '2026-12-16', accountId: 'acc_mp' },
        { id: 'tx_6', type: 'expense', description: 'Internet Fibra 600MB', category: 'Utilidades', amount: 119.9, date: '2026-12-18', accountId: 'acc_nubank' },
      ],
      cards: [
        {
          id: 'card_nu',
          name: 'Nubank Ultravioleta',
          bank: 'Nubank',
          last4: '4821',
          limit: 6500,
          closingDay: 21,
          dueDay: 28,
          purchases: [
            { id: 'cp_1', description: 'Spotify Duo', amount: 27.9, date: '2026-12-03', recurring: true, installments: 'Recorrente', category: 'Assinaturas' },
            { id: 'cp_2', description: 'iCloud+ 200GB', amount: 14.9, date: '2026-12-05', recurring: true, installments: 'Recorrente', category: 'Assinaturas' },
            { id: 'cp_3', description: 'Tênis Corrida Nike', amount: 199.9, date: '2026-12-09', recurring: false, installments: '2/4', category: 'Vestuário' },
            { id: 'cp_4', description: 'iFood & Restaurantes', amount: 312.4, date: '2026-12-14', recurring: false, installments: 'À vista', category: 'Alimentação' },
          ],
        },
        {
          id: 'card_inter',
          name: 'Inter Gold',
          bank: 'Inter',
          last4: '9034',
          limit: 3200,
          closingDay: 14,
          dueDay: 21,
          purchases: [
            { id: 'cp_5', description: 'Amazon Prime', amount: 19.9, date: '2026-12-02', recurring: true, installments: 'Recorrente', category: 'Assinaturas' },
            { id: 'cp_6', description: 'Farmácia Drogasil', amount: 146.8, date: '2026-12-11', recurring: false, installments: 'À vista', category: 'Saúde' },
          ],
        },
      ],
      debts: [
        {
          id: 'debt_clt_1',
          name: 'Empréstimo Consignado CLT',
          creditor: 'Banco Pan (Consignado)',
          isCltLoan: true,
          incomeId: 'inc_clt_1',
          company: 'TechNova Soluções Ltda',
          originalAmount: 7200,
          currentAmount: 4830,
          monthlyInstallment: 345,
          paidInstallments: 7,
          totalInstallments: 24,
          status: 'Em dia (desconto em folha)',
          updates: [
            {
              id: 'du_1',
              date: '2026-12-01',
              where: 'Portal RH TechNova',
              value: 4830,
              decision: 'Mantendo desconto em folha',
              note: 'Faltam 17 parcelas de R$ 345,00.',
            },
          ],
        },
        {
          id: 'debt_ext_1',
          name: 'Cartão Antigo Santander',
          creditor: 'Santander / Recovery',
          isCltLoan: false,
          incomeId: null,
          company: '',
          originalAmount: 3400,
          currentAmount: 1180,
          monthlyInstallment: 0,
          paidInstallments: 0,
          totalInstallments: 0,
          status: 'Pensando',
          updates: [
            {
              id: 'du_2',
              date: '2026-10-14',
              where: 'Serasa Limpa Nome',
              value: 1890,
              decision: 'Futuramente renegocio',
              note: 'Desconto ainda baixo (44%). Aguardar feirão.',
            },
            {
              id: 'du_3',
              date: '2026-12-12',
              where: 'Serasa Limpa Nome',
              value: 1180,
              decision: 'Pensando',
              note: 'Caiu para R$ 1.180 à vista ou 4x R$ 310. Avaliar após o 13º.',
            },
          ],
        },
        {
          id: 'debt_ext_2',
          name: 'Acordo Telefonia',
          creditor: 'Vivo',
          isCltLoan: false,
          incomeId: null,
          company: '',
          originalAmount: 420,
          currentAmount: 149.9,
          monthlyInstallment: 0,
          paidInstallments: 0,
          totalInstallments: 0,
          status: 'Vou renegociar',
          updates: [
            {
              id: 'du_4',
              date: '2026-12-17',
              where: 'App Acordo Certo',
              value: 149.9,
              decision: 'Vou renegociar',
              note: 'Oferta com 64% off válida até dia 28.',
            },
          ],
        },
      ],
      adminLicenses: [
        { id: 'lic_1', key: 'FNR-PRO-8841-BETA', user: 'Lucas Henrique (teste@finora.app)', plan: 'Pro + Nora', status: 'Ativa', expiresAt: '2027-12-31', price: 29.9 },
        { id: 'lic_2', key: 'FNR-PRO-2093-FND', user: 'Regis Sousa (regis@regiss.me)', plan: 'Founder Lifetime', status: 'Ativa', expiresAt: 'Vitalícia', price: 0 },
        { id: 'lic_3', key: 'FNR-STD-5510-TRL', user: 'Mariana Costa (mariana@email.com)', plan: 'Essencial', status: 'Trial', expiresAt: '2027-01-05', price: 14.9 },
        { id: 'lic_4', key: 'FNR-PRO-1192-EXP', user: 'Gabriel Mendes (gabriel@email.com)', plan: 'Pro + Nora', status: 'Suspensa', expiresAt: '2026-11-30', price: 29.9 },
      ],
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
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

  window.FinoraStore = {
    loadState,
    saveState,
    resetState,
    getSession,
    setSession,
    clearSession,
    formatCPF,
    lookupCPF,
    onlyDigits,
    calcINSS,
    calcIRRF,
    calculateIncomePayroll,
    parseHoleriteText,
    formatBRL,
    round2,
    uid,
  };
})();
