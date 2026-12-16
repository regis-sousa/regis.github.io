/* ============================================================================
   REGISS.ME/CURRICULO — APLICAÇÃO FRONTEND
   Login + Google Gemini ATS + Preview Editável Fiel ao LaTeX + PDF Vetorial
   ============================================================================ */

// Cole aqui a URL `/exec` do seu Google Apps Script após implantar (para funcionar em qualquer dispositivo):
const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycbyK6cydhVT2-OSw3joiVRgnCTz-_0VeJoGFIoNzHbTghSAQQ8utXMRbWUxMVAucN_hE/exec';

const STORAGE_KEYS = {
  API_URL: 'regis_cv_api_url',
  TOKEN: 'regis_cv_session_token',
};

/* ── CURRÍCULO BASE (CARREGADO DO SEU main.tex ATUAL) ── */
const BASE_RESUME = {
  language: 'pt',
  header: {
    displayName: 'Régis Sousa',
    fullName: 'Francisco Régis Sousa da Silva',
    phone: '+55 11 9 6315-4756',
    phoneUrl: 'https://api.whatsapp.com/send/?phone=558511963154756&text&type=phone_number&app_absent=0',
    email: 'regiss.contato@gmail.com',
    linkedinLabel: 'LinkedIn',
    linkedinUrl: 'https://www.linkedin.com/in/regissousa/',
    location: 'Fortaleza, Ceará',
    locationUrl: 'https://maps.app.goo.gl/1hM6NcY9kR1tYn698',
  },
  summary:
    'Profissional com experiência em liderança de equipes, análise de processos e desenvolvimento de pessoas, adquirida em ambiente de alta demanda na Concentrix, onde também atuei de forma interina como Team Leader, SME e Trainer. Em transição estruturada para a área financeira, cursando Bacharelado em Ciências Contábeis (UNIFOR) e consolidando experiência prática como Estagiário de Finanças na Temm Gestão. Combinando visão analítica, capacidade de gestão e formação técnica em TI, busco contribuir em ambientes que valorizem organização, resultados e aprendizado contínuo.',
  education: [
    {
      institution: 'Universidade de Fortaleza - UNIFOR',
      location: 'Fortaleza, Ceará - Brasil',
      degree: 'Graduação: Bacharelado em Ciências Contábeis',
      period: 'Ago. 2023 – Atual',
    },
    {
      institution: 'Faculdade Venda Nova do Imigrante - FAVENI',
      location: 'Espírito Santo, Brasil',
      degree: 'Especialização Lato Sensu: Arquitetura e Infraestrutura de T.I',
      period: 'Nov. 2022 – Mar. 2024',
    },
    {
      institution: 'Instituto Federal de Educação, Ciência e Tecnologia do Ceará - IFCE',
      location: 'Canindé, Ceará - Brasil',
      degree: 'Graduação: Tecnologia em Redes de Computadores',
      period: 'Nov. 2017 – Jun. 2021',
    },
  ],
  experience: [
    {
      company: 'Temm Gestão',
      location: 'Fortaleza, Ceará',
      role: 'Estagiário de Finanças',
      period: 'Abr. 2026 – Atual',
      bullets: [
        'Atuo no apoio às rotinas financeiras, realizando o lançamento e controle de contas a pagar e a receber, além da conciliação bancária e conferência de extratos. Auxilio na organização de documentos fiscais e financeiros, bem como na categorização de movimentações. Sou responsável por atualizar planilhas de controle e apoiar na elaboração de relatórios gerenciais. Dou suporte às atividades operacionais do setor financeiro e realizo atendimento a clientes por e-mail e plataformas de comunicação, contribuindo para a organização e eficiência dos processos.',
      ],
      subroles: [],
    },
    {
      company: 'Concentrix',
      location: 'Fortaleza, Ceará',
      role: 'Agente de Atendimento L1',
      period: 'Jun. 2023 – Atual',
      bullets: [
        'Realizo atendimento receptivo prestando suporte técnico e operacional aos usuários, resolvendo dúvidas e problemas com eficiência e qualidade. Ao longo do período, assumi de forma interina as funções de Team Leader, SME e Trainer, ampliando minha atuação para liderança de equipes, análise de processos e capacitação de representantes.',
      ],
      subroles: [
        {
          badge: 'INTERINO',
          title: 'Team Leader',
          period: 'Out. 2024 | Nov.– Dez. 2025',
          description:
            'Liderei equipes de 10 a 15 representantes, monitorando KPIs individuais e coletivos para garantir o cumprimento de metas e a qualidade do atendimento ao cliente. Utilizei a análise de métricas para fornecer feedbacks estruturados, identificar oportunidades de melhoria e implementar ações corretivas, otimizando a performance da equipe.',
        },
        {
          badge: 'INTERINO',
          title: 'SME — Analista de Processos',
          period: 'Dez. 2023 – Jan. 2024 | Jan.– Fev. 2025 | Set.– Out. 2025',
          description:
            'Atuei como referência técnica da operação, esclarecendo dúvidas e garantindo que os processos fossem seguidos corretamente pelos representantes, contribuindo para a melhoria contínua da eficiência e qualidade do atendimento. Desenvolvi material de apoio para um processo operacional que foi adotado pela equipe e posteriormente incorporado ao treinamento de novas turmas. Realizei análises de métricas dos representantes, repassando os resultados ao líder responsável para subsidiar decisões estratégicas.',
        },
        {
          badge: 'INTERINO',
          title: 'Trainer',
          period: 'Abr.– Maio 2024 | Jun. 2024 | Set.– Out. 2024',
          description:
            'Conduzi treinamentos de integração para turmas de até 18 pessoas, preparando novos representantes para o início na operação. Realizei sessões recorrentes de reciclagem com grupos de aproximadamente 5 pessoas, reforçando processos e corrigindo desvios de performance de forma contínua ao longo da operação. Criei e adaptei programas de capacitação, ajustando métodos de ensino conforme o perfil e progresso de cada turma.',
        },
      ],
    },
    {
      company: 'Meatz Burger',
      location: 'Fortaleza, Ceará',
      role: 'Operador de Caixa - Delivery',
      period: 'Mar. 2022 – Set. 2022',
      bullets: [
        'Gerenciei pedidos via delivery e realizei atendimento a clientes por telefone e WhatsApp, garantindo agilidade e qualidade no suporte. Operei o sistema ERP SAIPOS para controle e fechamento de caixa, assegurando a conferência e integridade dos valores ao fim de cada turno. Recepcionei entregadores e coletei feedbacks de clientes, tratando dúvidas, elogios, sugestões e reclamações de forma proativa.',
      ],
      subroles: [],
    },
  ],
  awards: [
    {
      title: 'Huawei ICT Competition Brasil 2021-2022',
      description:
        'Membro da equipe representante da Universidade Estadual do Ceará (UECE) na Categoria Network. Equipe classificada entre as seis melhores pontuações para a etapa final, e qualificada no terceiro lugar na fase final da competição (Nov. 2021).',
    },
    {
      title: 'Desempenho Acadêmico',
      description:
        'Premiado com um notebook pela Secretaria de Educação do Governo do Estado do Ceará, com base no desempenho no SPAECE/ENEM 2015. (Nov. 2015)',
    },
  ],
  courses: [
    { name: 'Google IT Support Certificate', institution: '(Google & Coursera)' },
    { name: 'Ciência de Dados com Reprodutibilidade usando Notebook Jupyter', institution: '(Google & Coursera)' },
    { name: 'Blockchain Advanced', institution: '(Faculdade de Informática e Administração Paulista)' },
    { name: 'Introdução às Tecnologias Blockchain', institution: '(Institut Europeen D\'Administration Des Affaires – INSEAD)' },
    { name: 'Capacitação: Contabilidade Fiscal e Tributária - 240h', institution: 'Faculdade Venda Nova do Imigrante (FAVENI)' },
  ],
  activities: [
    {
      title: 'Justiça Eleitoral',
      description:
        '1º Mesário nas Eleições Gerais 2018 (1º e 2º Turno); Presidente de Seção na Eleição Municipal 2020 (1º Turno); 1º Mesário nas Eleições Gerais 2022 (1º e 2º Turno); 1º Mesário na Eleição Municipal 2024 (1º Turno).',
    },
    {
      title: 'Comissão Eleitoral Local do Campus Canindé (2020)',
      description:
        'Eleito representante discente da comissão responsável por conduzir o processo de consulta para a escolha do Reitor do IFCE e do Diretor-Geral do IFCE campus Canindé;',
    },
    {
      title: 'Escritório em Nuvem (2019)',
      description:
        'Curso sobre as ferramentas de escritório do Google oferecido no Centro de Educação de Jovens e Adultos (CEJA) Frei José Ademir de Almeida – Canindé/CE. O projeto foi desenvolvido dentro do componente curricular de Projeto Social Aplicado à TIC da graduação em Tecnologia em Redes de Computadores.',
    },
  ],
  skills: [
    { category: 'Ferramentas de escritório', items: 'Microsoft Excel, Google Sheets, Google Workspace, Google Docs, Microsoft Word, Google Slides, Microsoft PowerPoint' },
    { category: 'Sistemas ERP', items: 'SAIPOS, ERP de e-commerce (setor de pós-venda), ERP de delivery' },
    { category: 'Gestão e produtividade', items: 'Notion, Trello, Asana, Microsoft Teams, Slack' },
    { category: 'Programação e dados', items: 'Python (análise de dados), Power BI' },
    { category: 'Financeiro e contábil', items: 'Lançamentos contábeis, conciliação bancária, contas a pagar e receber, fluxo de caixa, elaboração de relatórios gerenciais, organização de documentos fiscais' },
    { category: 'Atendimento e processos', items: 'Gestão de KPIs e SLA, atendimento multicanal (telefone, e-mail, chat, WhatsApp), elaboração de materiais de treinamento, gestão de reclamações e resolução de conflitos' },
    { category: 'Competências comportamentais', items: 'Liderança de equipes, capacitação de pessoas, comunicação assertiva, didática, adaptabilidade, trabalho sob pressão' },
    { category: 'Idiomas', items: 'Português (nativo), Inglês (básico), Espanhol (básico)' },
  ],
  sectionVisibility: {
    summary: true,
    education: true,
    experience: true,
    awards: true,
    courses: true,
    activities: true,
    skills: true,
  },
};

/* ── ESTADO GLOBAL ── */
const state = {
  apiUrl: localStorage.getItem(STORAGE_KEYS.API_URL) || DEFAULT_API_URL,
  token: sessionStorage.getItem(STORAGE_KEYS.TOKEN) || '',
  workspace: null,
  resume: deepClone(BASE_RESUME),
  analysis: null,
  history: [],
  crmFilter: 'Todos',
  showDiffHighlight: true,
};

/* ── ELEMENTOS DOM ── */
const el = {
  loginView: document.getElementById('loginView'),
  appView: document.getElementById('appView'),
  loginForm: document.getElementById('loginForm'),
  loginUser: document.getElementById('loginUser'),
  loginPass: document.getElementById('loginPass'),
  togglePassBtn: document.getElementById('togglePassBtn'),
  loginError: document.getElementById('loginError'),
  loginSubmitBtn: document.getElementById('loginSubmitBtn'),

  masterDocLink: document.getElementById('masterDocLink'),
  driveFolderLink: document.getElementById('driveFolderLink'),
  openHistoryBtn: document.getElementById('openHistoryBtn'),
  openSettingsBtn: document.getElementById('openSettingsBtn'),
  logoutBtn: document.getElementById('logoutBtn'),
  geminiWarning: document.getElementById('geminiWarning'),

  tabMatch: document.getElementById('tabMatch'),
  tabMessages: document.getElementById('tabMessages'),
  tabInterview: document.getElementById('tabInterview'),
  tabForms: document.getElementById('tabForms'),

  jobCompany: document.getElementById('jobCompany'),
  jobRole: document.getElementById('jobRole'),
  jobUrl: document.getElementById('jobUrl'),
  jobFocus: document.getElementById('jobFocus'),
  jobLang: document.getElementById('jobLang'),
  jobPages: document.getElementById('jobPages'),
  jobDescription: document.getElementById('jobDescription'),
  clearJobBtn: document.getElementById('clearJobBtn'),
  adaptBtn: document.getElementById('adaptBtn'),

  atsCard: document.getElementById('atsCard'),
  atsScoreBadge: document.getElementById('atsScoreBadge'),
  atsScoreVal: document.getElementById('atsScoreVal'),
  matchedKeywords: document.getElementById('matchedKeywords'),
  missingGroup: document.getElementById('missingGroup'),
  missingKeywords: document.getElementById('missingKeywords'),
  plan100Wrap: document.getElementById('plan100Wrap'),
  quickWinsWrap: document.getElementById('quickWinsWrap'),
  quickWinsList: document.getElementById('quickWinsList'),
  extraContextInput: document.getElementById('extraContextInput'),
  appendMasterChk: document.getElementById('appendMasterChk'),
  reoptimizeBtn: document.getElementById('reoptimizeBtn'),
  realGapsWrap: document.getElementById('realGapsWrap'),
  realGapsList: document.getElementById('realGapsList'),
  changesList: document.getElementById('changesList'),

  genMessagesBtn: document.getElementById('genMessagesBtn'),
  messagesResult: document.getElementById('messagesResult'),
  msgLinkedin: document.getElementById('msgLinkedin'),
  msgEmailSubject: document.getElementById('msgEmailSubject'),
  msgEmail: document.getElementById('msgEmail'),
  msgWhy: document.getElementById('msgWhy'),

  genInterviewBtn: document.getElementById('genInterviewBtn'),
  interviewResult: document.getElementById('interviewResult'),
  interviewPitch: document.getElementById('interviewPitch'),
  interviewQuestionsList: document.getElementById('interviewQuestionsList'),
  recruiterQuestionsList: document.getElementById('recruiterQuestionsList'),

  formQuestionInput: document.getElementById('formQuestionInput'),
  formToneSelect: document.getElementById('formToneSelect'),
  genFormAnswerBtn: document.getElementById('genFormAnswerBtn'),
  formAnswerCard: document.getElementById('formAnswerCard'),
  formAnswerOut: document.getElementById('formAnswerOut'),
  formAnswerTip: document.getElementById('formAnswerTip'),

  toggleDiffHighlight: document.getElementById('toggleDiffHighlight'),
  downloadPdfBtn: document.getElementById('downloadPdfBtn'),
  saveDriveBtn: document.getElementById('saveDriveBtn'),
  downloadTexBtn: document.getElementById('downloadTexBtn'),
  openOverleafBtn: document.getElementById('openOverleafBtn'),
  resetBaseBtn: document.getElementById('resetBaseBtn'),
  resumeSheet: document.getElementById('resumeSheet'),

  historyDrawer: document.getElementById('historyDrawer'),
  closeHistoryBtn: document.getElementById('closeHistoryBtn'),
  crmFilters: document.getElementById('crmFilters'),
  historyList: document.getElementById('historyList'),

  settingsModal: document.getElementById('settingsModal'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  settingsForm: document.getElementById('settingsForm'),
  setGeminiKey: document.getElementById('setGeminiKey'),
  setGeminiModel: document.getElementById('setGeminiModel'),
  setNewUser: document.getElementById('setNewUser'),
  setNewPass: document.getElementById('setNewPass'),
  saveSettingsBtn: document.getElementById('saveSettingsBtn'),

  overleafForm: document.getElementById('overleafForm'),
  overleafSnip: document.getElementById('overleafSnip'),
  overleafName: document.getElementById('overleafName'),
  toast: document.getElementById('toast'),
};

/* ── HELPERS ── */
function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let toastTimer = null;
function showToast(msg, type = '') {
  el.toast.textContent = msg;
  el.toast.className = 'toast no-print' + (type ? ' ' + type : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 3800);
}

function getApiUrl() {
  return (DEFAULT_API_URL || state.apiUrl || '').trim();
}

async function apiCall(action, payload = {}) {
  const url = getApiUrl();
  if (!url) {
    throw new Error('Backend não configurado.');
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, token: state.token, ...payload }),
  });
  const data = await res.json();
  if (!data.ok) {
    if (data.code === 'UNAUTHORIZED') {
      handleForceLogout();
    }
    throw new Error(data.error || 'Erro ao comunicar com o backend.');
  }
  return data;
}

/* ── AUTENTICAÇÃO ── */
function applyWorkspaceInfo(info) {
  state.workspace = info;
  if (info.masterDocUrl) {
    el.masterDocLink.href = info.masterDocUrl;
    el.masterDocLink.classList.remove('hidden');
  }
  if (info.driveFolderUrl) {
    el.driveFolderLink.href = info.driveFolderUrl;
    el.driveFolderLink.classList.remove('hidden');
  }
  el.geminiWarning.classList.toggle('hidden', Boolean(info.hasGeminiKey));
  if (info.geminiModel) {
    el.setGeminiModel.value = info.geminiModel;
  }
}

function showApp() {
  el.loginView.classList.add('hidden');
  el.appView.classList.remove('hidden');
  renderResume();
  syncSectionCheckboxes();
}

function handleForceLogout() {
  state.token = '';
  sessionStorage.removeItem(STORAGE_KEYS.TOKEN);
  el.appView.classList.add('hidden');
  el.loginView.classList.remove('hidden');
}

el.togglePassBtn.addEventListener('click', () => {
  el.loginPass.type = el.loginPass.type === 'password' ? 'text' : 'password';
});

el.loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.loginError.classList.add('hidden');

  const btn = el.loginSubmitBtn;
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Entrando...';

  try {
    const data = await apiCall('login', {
      username: el.loginUser.value.trim(),
      password: el.loginPass.value,
    });
    state.token = data.token;
    sessionStorage.setItem(STORAGE_KEYS.TOKEN, data.token);
    applyWorkspaceInfo(data);
    el.loginPass.value = '';
    showApp();
    showToast('Bem-vindo de volta!', 'success');
  } catch (err) {
    el.loginError.textContent = err.message;
    el.loginError.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Entrar no Painel';
  }
});

el.logoutBtn.addEventListener('click', async () => {
  try { await apiCall('logout'); } catch (_) {}
  handleForceLogout();
  showToast('Sessão encerrada.');
});

/* ── ABAS DA SIDEBAR & BOTÕES COPIAR ── */
document.querySelectorAll('.side-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.getAttribute('data-tab');
    document.querySelectorAll('.side-tab').forEach((b) => b.classList.toggle('active', b === btn));
    el.tabMatch.classList.toggle('hidden', tab !== 'match');
    el.tabMessages.classList.toggle('hidden', tab !== 'messages');
    el.tabInterview.classList.toggle('hidden', tab !== 'interview');
    el.tabForms.classList.toggle('hidden', tab !== 'forms');
  });
});

document.addEventListener('click', async (e) => {
  const copyBtn = e.target.closest('[data-copy-target]');
  if (!copyBtn) return;
  const target = document.getElementById(copyBtn.getAttribute('data-copy-target'));
  if (!target) return;
  let text = target.value ?? target.textContent ?? '';
  if (copyBtn.getAttribute('data-copy-target') === 'msgEmail' && el.msgEmailSubject.value) {
    text = 'Assunto: ' + el.msgEmailSubject.value + '\n\n' + text;
  }
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copiado para a área de transferência!', 'success');
  } catch (_) {
    target.select?.();
    document.execCommand('copy');
    showToast('Copiado!', 'success');
  }
});

/* ── ADAPTAR COM GEMINI + PLANO 100% MATCH ── */
async function runAdapt({ extraContext = '', appendToMaster = false, triggerBtn = el.adaptBtn } = {}) {
  const jobDescription = el.jobDescription.value.trim();
  if (jobDescription.length < 20) {
    showToast('Cole a descrição completa da vaga antes de adaptar.', 'error');
    el.jobDescription.focus();
    return;
  }

  const origHtml = triggerBtn.innerHTML;
  triggerBtn.disabled = true;
  triggerBtn.innerHTML = '<span class="spinner"></span> Analisando com Gemini...';

  try {
    const data = await apiCall('adapt', {
      company: el.jobCompany.value.trim(),
      role: el.jobRole.value.trim(),
      focus: el.jobFocus.value,
      language: el.jobLang.value,
      maxPages: Number(el.jobPages.value),
      jobDescription,
      extraContext,
      appendToMaster,
    });

    if (data.resume) {
      state.resume = normalizeResume(data.resume);
      renderResume();
      syncSectionCheckboxes();
    }
    if (data.analysis) {
      state.analysis = data.analysis;
      renderAnalysis(data.analysis);
    }
    if (data.appendedToMaster) {
      showToast('Currículo reotimizado e novidades salvas no seu Currículo Master!', 'success');
    } else {
      showToast('Currículo adaptado! Alterações destacadas em amarelo no portal.', 'success');
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    triggerBtn.disabled = false;
    triggerBtn.innerHTML = origHtml;
  }
}

el.adaptBtn.addEventListener('click', () => runAdapt({ triggerBtn: el.adaptBtn }));

el.reoptimizeBtn.addEventListener('click', () => {
  const selected = [];
  el.quickWinsList.querySelectorAll('.quickwin-item').forEach((item) => {
    const chk = item.querySelector('input[type="checkbox"]');
    const inp = item.querySelector('input[type="text"]');
    if (chk && chk.checked && inp && inp.value.trim()) {
      selected.push('- ' + inp.value.trim());
    }
  });
  const manual = el.extraContextInput.value.trim();
  if (manual) selected.push('- ' + manual);

  if (!selected.length) {
    showToast('Marque ao menos um item ou escreva uma experiência adicional para reotimizar.', 'error');
    return;
  }

  runAdapt({
    extraContext: selected.join('\n'),
    appendToMaster: Boolean(el.appendMasterChk.checked),
    triggerBtn: el.reoptimizeBtn,
  });
  el.extraContextInput.value = '';
});

el.clearJobBtn.addEventListener('click', () => {
  el.jobCompany.value = '';
  el.jobRole.value = '';
  el.jobUrl.value = '';
  el.jobDescription.value = '';
  el.atsCard.classList.add('hidden');
  el.messagesResult.classList.add('hidden');
  el.interviewResult.classList.add('hidden');
  state.analysis = null;
});

function normalizeResume(r) {
  const base = deepClone(BASE_RESUME);
  return {
    language: r.language || base.language,
    header: { ...base.header, ...(r.header || {}) },
    summary: r.summary ?? base.summary,
    education: Array.isArray(r.education) ? r.education : base.education,
    experience: Array.isArray(r.experience) ? r.experience : base.experience,
    awards: Array.isArray(r.awards) ? r.awards : base.awards,
    courses: Array.isArray(r.courses) ? r.courses : base.courses,
    activities: Array.isArray(r.activities) ? r.activities : base.activities,
    skills: Array.isArray(r.skills) ? r.skills : base.skills,
    sectionVisibility: { ...base.sectionVisibility, ...(r.sectionVisibility || {}) },
  };
}

function renderAnalysis(a) {
  el.atsCard.classList.remove('hidden');
  const score = Math.max(0, Math.min(100, Number(a.matchScore) || 0));
  el.atsScoreVal.textContent = score + '%';
  el.atsScoreBadge.className = 'score-badge' + (score < 60 ? ' low' : score < 80 ? ' mid' : '');

  el.matchedKeywords.innerHTML = (a.matchedKeywords || [])
    .map((k) => `<span class="kw-chip hit">${escapeHtml(k)}</span>`)
    .join('') || '<span class="hint">Nenhuma listada.</span>';

  const missing = a.missingKeywords || [];
  el.missingGroup.classList.toggle('hidden', missing.length === 0);
  el.missingKeywords.innerHTML = missing
    .map((k) => `<span class="kw-chip miss">${escapeHtml(k)}</span>`)
    .join('');

  // Plano para 100% de Match
  const plan = a.toReach100 || {};
  const quickWins = Array.isArray(plan.quickWins) ? plan.quickWins : [];
  const realGaps = Array.isArray(plan.realGaps) ? plan.realGaps : [];
  const hasPlan = quickWins.length > 0 || realGaps.length > 0 || score < 100;
  el.plan100Wrap.classList.toggle('hidden', !hasPlan);

  el.quickWinsWrap.classList.toggle('hidden', quickWins.length === 0 && score >= 100);
  el.quickWinsList.innerHTML = quickWins
    .map(
      (q, i) => `
      <div class="quickwin-item">
        <div class="quickwin-top">
          <label class="toggle-item" style="font-weight:700;color:var(--ink);">
            <input type="checkbox" data-qw-idx="${i}" />
            <span>${escapeHtml(q.requirement)}</span>
          </label>
          ${q.impactPoints ? `<span class="impact-pill">+${Number(q.impactPoints)}%</span>` : ''}
        </div>
        <p class="quickwin-q">${escapeHtml(q.question)}</p>
        <input type="text" class="input" style="padding:7px 10px;font-size:12px;" value="${escapeHtml(q.suggestedAddition || q.requirement)}" placeholder="Detalhe sua experiência real aqui..." />
      </div>`
    )
    .join('');

  el.realGapsWrap.classList.toggle('hidden', realGaps.length === 0);
  el.realGapsList.innerHTML = realGaps
    .map(
      (g) => `
      <div class="gap-item">
        <div class="gap-top">
          <strong>${escapeHtml(g.requirement)}</strong>
          ${g.impactPoints ? `<span class="impact-pill gap">+${Number(g.impactPoints)}%</span>` : ''}
        </div>
        <div style="font-size:12px;color:var(--muted);">${escapeHtml(g.howToBridge)}</div>
      </div>`
    )
    .join('');

  const changes = [...(a.changesSummary || []), ...(a.atsTips || [])];
  el.changesList.innerHTML = changes.map((c) => `<li>${escapeHtml(c)}</li>`).join('');
}

/* ── GERADOR DE MENSAGENS (LINKEDIN / E-MAIL / GUPY) ── */
el.genMessagesBtn.addEventListener('click', async () => {
  const jobDescription = el.jobDescription.value.trim();
  if (jobDescription.length < 20) {
    showToast('Cole a descrição da vaga primeiro na aba "Vaga & Match".', 'error');
    return;
  }
  const origHtml = el.genMessagesBtn.innerHTML;
  el.genMessagesBtn.disabled = true;
  el.genMessagesBtn.innerHTML = '<span class="spinner"></span> Gerando mensagens...';

  try {
    const data = await apiCall('generate_messages', {
      company: el.jobCompany.value.trim(),
      role: el.jobRole.value.trim(),
      language: el.jobLang.value,
      jobDescription,
      resume: state.resume,
    });
    const m = data.messages || {};
    el.msgLinkedin.value = m.linkedinNote || '';
    el.msgEmailSubject.value = m.emailSubject || '';
    el.msgEmail.value = m.emailBody || '';
    el.msgWhy.value = m.whyCompany || '';
    el.messagesResult.classList.remove('hidden');
    showToast('Mensagens geradas! Clique em Copiar no texto desejado.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.genMessagesBtn.disabled = false;
    el.genMessagesBtn.innerHTML = origHtml;
  }
});

/* ── PREPARAÇÃO EXPRESS PARA ENTREVISTA (STAR) ── */
el.genInterviewBtn.addEventListener('click', async () => {
  const jobDescription = el.jobDescription.value.trim();
  if (jobDescription.length < 20) {
    showToast('Cole a descrição da vaga primeiro na aba "Vaga & Match".', 'error');
    return;
  }
  const origHtml = el.genInterviewBtn.innerHTML;
  el.genInterviewBtn.disabled = true;
  el.genInterviewBtn.innerHTML = '<span class="spinner"></span> Preparando entrevista...';

  try {
    const data = await apiCall('generate_interview', {
      company: el.jobCompany.value.trim(),
      role: el.jobRole.value.trim(),
      language: el.jobLang.value,
      jobDescription,
      missingKeywords: (state.analysis && state.analysis.missingKeywords) || [],
    });
    const iv = data.interview || {};
    el.interviewPitch.value = iv.pitch30s || '';
    el.interviewQuestionsList.innerHTML = (iv.questions || [])
      .map(
        (q) => `
        <div class="interview-q-card">
          <span class="interview-cat">${escapeHtml(q.category || 'Pergunta')}</span>
          <p class="interview-question">${escapeHtml(q.question)}</p>
          ${q.whyTheyAsk ? `<p class="interview-why">O que avaliam: ${escapeHtml(q.whyTheyAsk)}</p>` : ''}
          <p class="interview-ans">${escapeHtml(q.suggestedAnswer)}</p>
        </div>`
      )
      .join('');
    el.recruiterQuestionsList.innerHTML = (iv.questionsToAskRecruiter || [])
      .map((q) => `<li>${escapeHtml(q)}</li>`)
      .join('');
    el.interviewResult.classList.remove('hidden');
    showToast('Simulação de entrevista pronta!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.genInterviewBtn.disabled = false;
    el.genInterviewBtn.innerHTML = origHtml;
  }
});

/* ── ASSISTENTE DE PERGUNTAS DE FORMULÁRIO (GUPY / KENOBY) ── */
el.genFormAnswerBtn.addEventListener('click', async () => {
  const question = el.formQuestionInput.value.trim();
  if (question.length < 5) {
    showToast('Digite ou cole a pergunta do formulário.', 'error');
    el.formQuestionInput.focus();
    return;
  }
  const origHtml = el.genFormAnswerBtn.innerHTML;
  el.genFormAnswerBtn.disabled = true;
  el.genFormAnswerBtn.innerHTML = '<span class="spinner"></span> Gerando resposta...';

  try {
    const data = await apiCall('answer_form_question', {
      question,
      tone: el.formToneSelect.value,
      company: el.jobCompany.value.trim(),
      role: el.jobRole.value.trim(),
      language: el.jobLang.value,
      jobDescription: el.jobDescription.value.trim(),
    });
    const fa = data.formAnswer || {};
    el.formAnswerOut.value = fa.answer || '';
    el.formAnswerTip.textContent = fa.tip ? 'Dica: ' + fa.tip : '';
    el.formAnswerCard.classList.remove('hidden');
    showToast('Resposta gerada!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.genFormAnswerBtn.disabled = false;
    el.genFormAnswerBtn.innerHTML = origHtml;
  }
});

/* ── RENDERIZAÇÃO FIEL AO LATEX (COM EDIÇÃO INLINE) ── */
const SVG_ICONS = {
  phone: '<svg class="cv-ico" viewBox="0 0 24 24" fill="currentColor"><path d="M17 1.01L7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z"/></svg>',
  at: '<svg class="cv-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/></svg>',
  linkedin: '<svg class="cv-ico" viewBox="0 0 24 24" fill="currentColor"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>',
  pin: '<svg class="cv-ico" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>',
};

function sectionLabels(lang) {
  if (lang === 'en') {
    return {
      summary: 'Professional Summary',
      education: 'Education',
      experience: 'Experience',
      awards: 'Awards & Achievements',
      courses: 'Courses & Certifications',
      activities: 'Other Activities',
      skills: 'Skills',
    };
  }
  return {
    summary: 'Resumo Profissional',
    education: 'Educação',
    experience: 'Experiência',
    awards: 'Prêmios & Conquistas',
    courses: 'Cursos',
    activities: 'Outras atividades',
    skills: 'Habilidades',
  };
}

function normText(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

const BASE_TEXT_SETS = (() => {
  const b = BASE_RESUME;
  return {
    summary: new Set([normText(b.summary)]),
    edInst: new Set(b.education.map((x) => normText(x.institution))),
    edDeg: new Set(b.education.map((x) => normText(x.degree))),
    exRole: new Set(b.experience.map((x) => normText(x.role))),
    exBullets: new Set(b.experience.flatMap((x) => (x.bullets || []).map(normText))),
    exSubDesc: new Set(b.experience.flatMap((x) => (x.subroles || []).map((sr) => normText(sr.description)))),
    exSubTitle: new Set(b.experience.flatMap((x) => (x.subroles || []).map((sr) => normText(sr.title)))),
    awards: new Set(b.awards.map((x) => normText(x.description))),
    courses: new Set(b.courses.map((x) => normText(x.name))),
    activities: new Set(b.activities.map((x) => normText(x.description))),
    skillCat: new Set(b.skills.map((x) => normText(x.category))),
    skillItems: new Set(b.skills.map((x) => normText(x.items))),
  };
})();

function diffCls(value, baseSet) {
  if (!state.showDiffHighlight) return '';
  const n = normText(value);
  if (!n) return '';
  return baseSet.has(n) ? '' : ' cv-changed';
}

function renderResume() {
  const r = state.resume;
  const vis = r.sectionVisibility || BASE_RESUME.sectionVisibility;
  const lbl = sectionLabels(r.language);
  const h = r.header || BASE_RESUME.header;

  let html = `
    <header class="cv-header">
      <h1 class="cv-name" contenteditable="true" data-path="header.displayName">${escapeHtml(h.displayName)}</h1>
      <p class="cv-fullname" contenteditable="true" data-path="header.fullName">${escapeHtml(h.fullName)}</p>
      <div class="cv-contacts">
        <a href="${escapeHtml(h.phoneUrl)}" target="_blank" rel="noopener">${SVG_ICONS.phone}<span>${escapeHtml(h.phone)}</span></a>
        <span class="cv-sep">|</span>
        <a href="mailto:${escapeHtml(h.email)}">${SVG_ICONS.at}<span>${escapeHtml(h.email)}</span></a>
        <span class="cv-sep">|</span>
        <a href="${escapeHtml(h.linkedinUrl)}" target="_blank" rel="noopener">${SVG_ICONS.linkedin}<span>${escapeHtml(h.linkedinLabel || 'LinkedIn')}</span></a>
        <span class="cv-sep">|</span>
        <a href="${escapeHtml(h.locationUrl)}" target="_blank" rel="noopener">${SVG_ICONS.pin}<span>${escapeHtml(h.location)}</span></a>
      </div>
    </header>
  `;

  if (vis.summary && r.summary) {
    html += `
      <section class="cv-section">
        <h2 class="cv-section-title centered">${escapeHtml(lbl.summary)}</h2>
        <p class="cv-summary-text${diffCls(r.summary, BASE_TEXT_SETS.summary)}" contenteditable="true" data-path="summary" data-diff-key="summary">${escapeHtml(r.summary)}</p>
      </section>
    `;
  }

  if (vis.education && r.education && r.education.length) {
    html += `
      <section class="cv-section">
        <h2 class="cv-section-title">${escapeHtml(lbl.education)}</h2>
        ${r.education
          .map(
            (ed, i) => `
          <div class="cv-entry">
            <div class="cv-row">
              <span class="cv-entry-title${diffCls(ed.institution, BASE_TEXT_SETS.edInst)}" contenteditable="true" data-path="education.${i}.institution" data-diff-key="edInst">${escapeHtml(ed.institution)}</span>
              <span class="cv-entry-loc" contenteditable="true" data-path="education.${i}.location">${escapeHtml(ed.location)}</span>
            </div>
            <div class="cv-row">
              <span class="cv-entry-sub${diffCls(ed.degree, BASE_TEXT_SETS.edDeg)}" contenteditable="true" data-path="education.${i}.degree" data-diff-key="edDeg">${escapeHtml(ed.degree)}</span>
              <span class="cv-entry-date" contenteditable="true" data-path="education.${i}.period">${escapeHtml(ed.period)}</span>
            </div>
          </div>`
          )
          .join('')}
      </section>
    `;
  }

  if (vis.experience && r.experience && r.experience.length) {
    html += `
      <section class="cv-section">
        <h2 class="cv-section-title">${escapeHtml(lbl.experience)}</h2>
        ${r.experience
          .map(
            (ex, i) => `
          <div class="cv-entry">
            <div class="cv-row">
              <span class="cv-entry-title">- <span contenteditable="true" data-path="experience.${i}.company">${escapeHtml(ex.company)}</span></span>
              <span class="cv-entry-loc" contenteditable="true" data-path="experience.${i}.location">${escapeHtml(ex.location)}</span>
            </div>
            <div class="cv-row">
              <span class="cv-entry-sub${diffCls(ex.role, BASE_TEXT_SETS.exRole)}" contenteditable="true" data-path="experience.${i}.role" data-diff-key="exRole">${escapeHtml(ex.role)}</span>
              <span class="cv-entry-date" contenteditable="true" data-path="experience.${i}.period">${escapeHtml(ex.period)}</span>
            </div>
            <ul class="cv-bullets">
              ${(ex.bullets || [])
                .map(
                  (b, bi) =>
                    `<li class="${diffCls(b, BASE_TEXT_SETS.exBullets).trim()}" contenteditable="true" data-path="experience.${i}.bullets.${bi}" data-diff-key="exBullets">${escapeHtml(b)}</li>`
                )
                .join('')}
              ${(ex.subroles || [])
                .map(
                  (sr, si) => `
                <li class="cv-subrole-li">
                  <div class="cv-subrole-box">
                    <div class="cv-subrole-head">
                      <span class="cv-subrole-left">
                        <span class="cv-interino-badge">${escapeHtml(sr.badge || 'interino')}</span>
                        <span class="cv-subrole-title${diffCls(sr.title, BASE_TEXT_SETS.exSubTitle)}" contenteditable="true" data-path="experience.${i}.subroles.${si}.title" data-diff-key="exSubTitle">${escapeHtml(sr.title)}</span>
                      </span>
                      <span class="cv-subrole-period" contenteditable="true" data-path="experience.${i}.subroles.${si}.period">${escapeHtml(sr.period)}</span>
                    </div>
                    <p class="cv-subrole-desc${diffCls(sr.description, BASE_TEXT_SETS.exSubDesc)}" contenteditable="true" data-path="experience.${i}.subroles.${si}.description" data-diff-key="exSubDesc">${escapeHtml(sr.description)}</p>
                  </div>
                </li>`
                )
                .join('')}
            </ul>
          </div>`
          )
          .join('')}
      </section>
    `;
  }

  if (vis.awards && r.awards && r.awards.length) {
    html += `
      <section class="cv-section">
        <h2 class="cv-section-title">${escapeHtml(lbl.awards)}</h2>
        <div class="cv-plain-list">
          ${r.awards
            .map(
              (aw, i) => `
            <p class="cv-plain-item">
              <strong>- <span contenteditable="true" data-path="awards.${i}.title">${escapeHtml(aw.title)}</span>:</strong>
              <span class="${diffCls(aw.description, BASE_TEXT_SETS.awards).trim()}" contenteditable="true" data-path="awards.${i}.description" data-diff-key="awards">${escapeHtml(aw.description)}</span>
            </p>`
            )
            .join('')}
        </div>
      </section>
    `;
  }

  if (vis.courses && r.courses && r.courses.length) {
    html += `
      <section class="cv-section">
        <h2 class="cv-section-title">${escapeHtml(lbl.courses)}</h2>
        ${r.courses
          .map(
            (c, i) => `
          <div class="cv-course-row">
            <strong>- <span class="${diffCls(c.name, BASE_TEXT_SETS.courses).trim()}" contenteditable="true" data-path="courses.${i}.name" data-diff-key="courses">${escapeHtml(c.name)}</span></strong>
            <span class="cv-course-inst" contenteditable="true" data-path="courses.${i}.institution">${escapeHtml(c.institution)}</span>
          </div>`
          )
          .join('')}
      </section>
    `;
  }

  if (vis.activities && r.activities && r.activities.length) {
    html += `
      <section class="cv-section">
        <h2 class="cv-section-title">${escapeHtml(lbl.activities)}</h2>
        <div class="cv-plain-list">
          ${r.activities
            .map(
              (ac, i) => `
            <p class="cv-plain-item">
              <strong>- <span contenteditable="true" data-path="activities.${i}.title">${escapeHtml(ac.title)}</span>:</strong>
              <span class="${diffCls(ac.description, BASE_TEXT_SETS.activities).trim()}" contenteditable="true" data-path="activities.${i}.description" data-diff-key="activities">${escapeHtml(ac.description)}</span>
            </p>`
            )
            .join('')}
        </div>
      </section>
    `;
  }

  if (vis.skills && r.skills && r.skills.length) {
    html += `
      <section class="cv-section">
        <h2 class="cv-section-title">${escapeHtml(lbl.skills)}</h2>
        <div class="cv-plain-list">
          ${r.skills
            .map(
              (sk, i) => `
            <p class="cv-plain-item">
              <strong>– <span class="${diffCls(sk.category, BASE_TEXT_SETS.skillCat).trim()}" contenteditable="true" data-path="skills.${i}.category" data-diff-key="skillCat">${escapeHtml(sk.category)}</span>:</strong>
              <span class="${diffCls(sk.items, BASE_TEXT_SETS.skillItems).trim()}" contenteditable="true" data-path="skills.${i}.items" data-diff-key="skillItems">${escapeHtml(sk.items)}</span>
            </p>`
            )
            .join('')}
        </div>
      </section>
    `;
  }

  el.resumeSheet.innerHTML = html;
}

if (el.toggleDiffHighlight) {
  el.toggleDiffHighlight.addEventListener('change', () => {
    state.showDiffHighlight = el.toggleDiffHighlight.checked;
    renderResume();
  });
}

/* Sincroniza edições inline no preview direto com state.resume e atualiza destaque amarelo */
el.resumeSheet.addEventListener('input', (e) => {
  const target = e.target.closest('[data-path]');
  if (!target) return;
  const path = target.getAttribute('data-path').split('.');
  let ref = state.resume;
  for (let i = 0; i < path.length - 1; i++) {
    ref = ref[path[i]];
    if (ref === undefined) return;
  }
  const newVal = target.textContent.trim();
  ref[path[path.length - 1]] = newVal;

  const diffKey = target.getAttribute('data-diff-key');
  if (diffKey && BASE_TEXT_SETS[diffKey] && state.showDiffHighlight) {
    target.classList.toggle('cv-changed', !BASE_TEXT_SETS[diffKey].has(normText(newVal)));
  }
});

/* Toggles de visibilidade de seções */
document.querySelectorAll('input[data-sec]').forEach((chk) => {
  chk.addEventListener('change', () => {
    const sec = chk.getAttribute('data-sec');
    if (!state.resume.sectionVisibility) state.resume.sectionVisibility = {};
    state.resume.sectionVisibility[sec] = chk.checked;
    renderResume();
  });
});

function syncSectionCheckboxes() {
  const vis = state.resume.sectionVisibility || BASE_RESUME.sectionVisibility;
  document.querySelectorAll('input[data-sec]').forEach((chk) => {
    const sec = chk.getAttribute('data-sec');
    chk.checked = vis[sec] !== false;
  });
}

/* ── EXPORTAÇÃO: PDF (ATS VETORIAL) + .TEX + OVERLEAF ── */
function buildPdfFileName() {
  const parts = ['Régis Sousa'];
  const role = el.jobRole.value.trim();
  const comp = el.jobCompany.value.trim();
  if (role) parts.push(role);
  if (comp) parts.push(comp);
  if (parts.length === 1) parts.push('Currículo');
  return parts
    .join(' - ')
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
}

function triggerBrowserPrintFallback() {
  const prevTitle = document.title;
  document.title = buildPdfFileName();
  const editables = Array.from(el.resumeSheet.querySelectorAll('[contenteditable="true"]'));
  editables.forEach((node) => node.removeAttribute('contenteditable'));

  setTimeout(() => {
    window.print();
    setTimeout(() => {
      editables.forEach((node) => node.setAttribute('contenteditable', 'true'));
      document.title = prevTitle;
    }, 600);
  }, 120);
}

function downloadBase64Pdf(base64Str, fileName) {
  const binary = atob(base64Str);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName + '.pdf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

el.downloadPdfBtn.addEventListener('click', async () => {
  const originalHtml = el.downloadPdfBtn.innerHTML;
  el.downloadPdfBtn.disabled = true;
  el.downloadPdfBtn.innerHTML = '<span class="spinner"></span> Compilando PDF (LaTeX)...';

  try {
    const latexSource = generateLatexSource(state.resume);
    const data = await apiCall('compile_pdf', { latexSource });
    if (data.pdfBase64) {
      downloadBase64Pdf(data.pdfBase64, buildPdfFileName());
      showToast('PDF compilado em LaTeX baixado com links clicáveis e texto selecionável!', 'success');
      return;
    }
    throw new Error('Resposta sem PDF.');
  } catch (err) {
    showToast('Compilador LaTeX indisponível (' + err.message + '). Abrindo impressão do navegador...', 'error');
    triggerBrowserPrintFallback();
  } finally {
    el.downloadPdfBtn.disabled = false;
    el.downloadPdfBtn.innerHTML = originalHtml;
  }
});

function escapeLatex(str) {
  return String(str ?? '')
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}')
    .replace(/—/g, '---')
    .replace(/–/g, '--')
    .replace(/\|/g, '$|$')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/º/g, '\\textordmasculine{}')
    .replace(/ª/g, '\\textordfeminine{}');
}

function generateLatexSource(r) {
  const vis = r.sectionVisibility || BASE_RESUME.sectionVisibility;
  const lbl = sectionLabels(r.language);
  const h = r.header || BASE_RESUME.header;

  const lines = [
    '\\documentclass[letterpaper,11pt]{article}',
    '\\usepackage[utf8]{inputenc}',
    '\\usepackage{latexsym}',
    '\\usepackage[empty]{fullpage}',
    '\\usepackage{titlesec}',
    '\\usepackage{marvosym}',
    '\\usepackage[usenames,dvipsnames]{color}',
    '\\usepackage{verbatim}',
    '\\usepackage{enumitem}',
    '\\usepackage[hidelinks]{hyperref}',
    '\\usepackage{fancyhdr}',
    '\\usepackage[english]{babel}',
    '\\usepackage{tabularx}',
    '\\usepackage{hyphenat}',
    '\\usepackage{fontawesome}',
    '\\input{glyphtounicode}',
    '\\usepackage{ragged2e}',
    '\\usepackage{graphicx}',
    '\\usepackage{xcolor}',
    '\\pagestyle{fancy}\\fancyhf{}\\fancyfoot{}',
    '\\renewcommand{\\headrulewidth}{0pt}\\renewcommand{\\footrulewidth}{0pt}',
    '\\addtolength{\\oddsidemargin}{-0.5in}\\addtolength{\\evensidemargin}{-0.5in}',
    '\\addtolength{\\textwidth}{1in}\\addtolength{\\topmargin}{-.5in}\\addtolength{\\textheight}{1.0in}',
    '\\urlstyle{same}\\raggedbottom\\raggedright\\setlength{\\tabcolsep}{0in}',
    '\\titleformat{\\section}{\\vspace{-4pt}\\scshape\\raggedright\\large}{}{0em}{}[\\color{black}\\titlerule \\vspace{-5pt}]',
    '\\pdfgentounicode=1',
    '\\newcommand{\\resumeItem}[1]{\\item\\small{{#1 \\vspace{-2pt}}}}',
    '\\newcommand{\\resumeSubheading}[4]{\\vspace{-2pt}\\item\\begin{tabular*}{0.97\\textwidth}[t]{l@{\\extracolsep{\\fill}}r}\\textbf{#1} & #2 \\\\ \\textit{\\small#3} & \\textit{\\small #4} \\\\ \\end{tabular*}\\vspace{-7pt}}',
    '\\newcommand{\\resumeProjectHeading}[2]{\\vspace{-2pt}\\item\\begin{tabular*}{0.97\\textwidth}{l@{\\extracolsep{\\fill}}r}\\small#1 & #2 \\\\ \\end{tabular*}\\vspace{-7pt}}',
    '\\renewcommand\\labelitemii{$\\vcenter{\\hbox{\\tiny$\\bullet$}}$}',
    '\\newcommand{\\resumeSubHeadingListStart}{\\begin{itemize}[leftmargin=0.15in, label={}]}',
    '\\newcommand{\\resumeSubHeadingListEnd}{\\end{itemize}}',
    '\\newcommand{\\resumeItemListStart}{\\begin{itemize}}',
    '\\newcommand{\\resumeItemListEnd}{\\end{itemize}\\vspace{-5pt}}',
    '\\begin{document}\\justifying',
    '\\begin{center}',
    `  \\textbf{\\Huge \\scshape ${escapeLatex(h.displayName)}} \\\\ \\vspace{3pt}`,
    `  \\small ${escapeLatex(h.fullName)} \\\\ \\vspace{4pt}`,
    `  \\small \\faMobile \\hspace{.5pt} \\href{${h.phoneUrl}}{${escapeLatex(h.phone)}} $|$ \\faAt \\hspace{.5pt} \\href{mailto:${h.email}}{${escapeLatex(h.email)}} $|$ \\faLinkedinSquare \\hspace{.5pt} \\href{${h.linkedinUrl}}{${escapeLatex(h.linkedinLabel || 'LinkedIn')}} $|$ \\faMapMarker \\hspace{.5pt} \\href{${h.locationUrl}}{${escapeLatex(h.location)}}`,
    '\\end{center}',
  ];

  if (vis.summary && r.summary) {
    lines.push(`\\section{\\centerline{${escapeLatex(lbl.summary)}}}\\vspace{4pt}`);
    lines.push(`{\\small\\rmfamily\\noindent ${escapeLatex(r.summary)}}\\vspace{6pt}`);
  }

  if (vis.education && r.education && r.education.length) {
    lines.push(`\\section{${escapeLatex(lbl.education)}}\\vspace{3pt}\\resumeSubHeadingListStart`);
    r.education.forEach((ed) => {
      lines.push(`  \\resumeSubheading{${escapeLatex(ed.institution)}}{${escapeLatex(ed.location)}}{${escapeLatex(ed.degree)}}{${escapeLatex(ed.period)}} \\\\ \\vspace{3pt}`);
    });
    lines.push('\\resumeSubHeadingListEnd');
  }

  if (vis.experience && r.experience && r.experience.length) {
    lines.push(`\\section{${escapeLatex(lbl.experience)}}\\vspace{3pt}\\resumeSubHeadingListStart`);
    r.experience.forEach((ex) => {
      lines.push(`  \\resumeSubheading{- ${escapeLatex(ex.company)}}{${escapeLatex(ex.location)}}{${escapeLatex(ex.role)}}{${escapeLatex(ex.period)}}\\vspace{2pt}\\resumeItemListStart`);
      (ex.bullets || []).forEach((b) => lines.push(`    \\resumeItem{${escapeLatex(b)}}`));
      (ex.subroles || []).forEach((sr) => {
        const badgeText = escapeLatex((sr.badge || 'interino').toLowerCase());
        lines.push(`    \\resumeItem{\\hspace{4pt}\\vrule width 1.5pt\\hspace{8pt}\\begin{minipage}[t]{0.90\\textwidth}\\fbox{\\textsc{\\footnotesize ${badgeText}}} \\textbf{\\textsc{${escapeLatex(sr.title)}}} \\hfill \\textit{${escapeLatex(sr.period)}} \\\\ ${escapeLatex(sr.description)}\\end{minipage}}`);
      });
      lines.push('  \\resumeItemListEnd');
    });
    lines.push('\\resumeSubHeadingListEnd');
  }

  if (vis.awards && r.awards && r.awards.length) {
    lines.push(`\\section{${escapeLatex(lbl.awards)}}\\vspace{2pt}\\resumeSubHeadingListStart\\small{\\item{`);
    lines.push(r.awards.map((a) => `\\textbf{- ${escapeLatex(a.title)}:} ${escapeLatex(a.description)}`).join(' \\vspace{3pt}\n\n'));
    lines.push('}}\\resumeSubHeadingListEnd');
  }

  if (vis.courses && r.courses && r.courses.length) {
    lines.push(`\\section{${escapeLatex(lbl.courses)}}\\vspace{1pt}\\resumeSubHeadingListStart`);
    r.courses.forEach((c) => {
      lines.push(`  \\resumeProjectHeading{\\textbf{- ${escapeLatex(c.name)}}}{${escapeLatex(c.institution)}}\\vspace{3pt}`);
    });
    lines.push('\\resumeSubHeadingListEnd');
  }

  if (vis.activities && r.activities && r.activities.length) {
    lines.push(`\\section{${escapeLatex(lbl.activities)}}\\vspace{2pt}\\resumeSubHeadingListStart\\small{\\item{`);
    lines.push(r.activities.map((a) => `\\textbf{- ${escapeLatex(a.title)}:} ${escapeLatex(a.description)}`).join(' \\vspace{3pt}\n\n'));
    lines.push('}}\\resumeSubHeadingListEnd');
  }

  if (vis.skills && r.skills && r.skills.length) {
    lines.push(`\\section{${escapeLatex(lbl.skills)}}\\vspace{2pt}\\resumeSubHeadingListStart\\small{\\item{`);
    lines.push(r.skills.map((s) => `\\textbf{-- ${escapeLatex(s.category)}:} ${escapeLatex(s.items)}`).join(' \\vspace{3pt}\n\n'));
    lines.push('}}\\resumeSubHeadingListEnd');
  }

  lines.push('\\end{document}');
  return lines.join('\n');
}

el.downloadTexBtn.addEventListener('click', () => {
  const tex = generateLatexSource(state.resume);
  const blob = new Blob([tex], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = buildPdfFileName() + '.tex';
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('Arquivo .tex baixado.');
});

el.openOverleafBtn.addEventListener('click', () => {
  el.overleafSnip.value = generateLatexSource(state.resume);
  el.overleafName.value = buildPdfFileName() + '.tex';
  el.overleafForm.submit();
});

el.resetBaseBtn.addEventListener('click', () => {
  if (!confirm('Restaurar o currículo base original?')) return;
  state.resume = deepClone(BASE_RESUME);
  state.analysis = null;
  el.atsCard.classList.add('hidden');
  renderResume();
  syncSectionCheckboxes();
  showToast('Currículo base restaurado.');
});

/* ── SALVAR NO GOOGLE DRIVE & CRM HISTÓRICO ── */
const CRM_STATUSES = ['Salvo', 'Candidatado', 'Entrevista', 'Proposta', 'Encerrado'];

el.saveDriveBtn.addEventListener('click', async () => {
  el.saveDriveBtn.disabled = true;
  el.saveDriveBtn.textContent = 'Salvando...';
  try {
    const data = await apiCall('save_version', {
      company: el.jobCompany.value.trim() || 'Sem Empresa',
      role: el.jobRole.value.trim() || 'Versão Personalizada',
      jobUrl: el.jobUrl.value.trim(),
      status: 'Salvo',
      focus: el.jobFocus.value,
      language: el.jobLang.value,
      jobDescription: el.jobDescription.value.trim(),
      resume: state.resume,
      analysis: state.analysis || {},
      latexSource: generateLatexSource(state.resume),
    });
    showToast(data.message || 'Salvo no Drive!', data.pdfSaved === false ? 'error' : 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.saveDriveBtn.disabled = false;
    el.saveDriveBtn.textContent = 'Salvar no Drive';
  }
});

function renderHistoryList() {
  const filtered = state.crmFilter === 'Todos'
    ? state.history
    : state.history.filter((x) => (x.status || 'Salvo') === state.crmFilter);

  if (!filtered.length) {
    el.historyList.innerHTML = `<p class="hint">Nenhuma vaga em "${escapeHtml(state.crmFilter)}".</p>`;
    return;
  }

  el.historyList.innerHTML = filtered
    .map(
      (it) => `
    <div class="history-item" data-item-id="${escapeHtml(it.id)}">
      <div class="history-top">
        <div>
          <div class="history-title">${escapeHtml(it.role)} — ${escapeHtml(it.company)}</div>
          <div class="history-meta">${escapeHtml(it.createdAt)} · ${it.language === 'en' ? 'EN' : 'PT'}${it.matchScore ? ' · Match ' + it.matchScore + '%' : ''}</div>
        </div>
        <select class="select crm-select" data-crm-status="${escapeHtml(it.id)}" aria-label="Status da candidatura">
          ${CRM_STATUSES.map((st) => `<option value="${st}" ${(it.status || 'Salvo') === st ? 'selected' : ''}>${st}</option>`).join('')}
        </select>
      </div>
      <textarea class="textarea crm-notes" data-crm-notes="${escapeHtml(it.id)}" placeholder="Anotações da vaga (salário, feedback, data da entrevista)...">${escapeHtml(it.notes || '')}</textarea>
      <div class="history-actions">
        <button type="button" class="btn btn-sm btn-primary" data-load-id="${escapeHtml(it.id)}">Carregar</button>
        <button type="button" class="btn btn-sm btn-soft" data-save-note="${escapeHtml(it.id)}">Salvar nota</button>
        ${it.jobUrl ? `<a href="${escapeHtml(it.jobUrl)}" target="_blank" rel="noopener" class="btn btn-sm btn-soft">Link Vaga</a>` : ''}
        ${it.folderUrl ? `<a href="${escapeHtml(it.folderUrl)}" target="_blank" rel="noopener" class="btn btn-sm btn-soft">Pasta Drive</a>` : ''}
        <button type="button" class="btn btn-sm btn-ghost" data-del-id="${escapeHtml(it.id)}">Excluir</button>
      </div>
    </div>`
    )
    .join('');
}

async function loadHistory() {
  el.historyList.innerHTML = '<p class="hint">Carregando CRM do Google Sheets...</p>';
  try {
    const data = await apiCall('list_history');
    state.history = data.items || [];
    renderHistoryList();
  } catch (err) {
    el.historyList.innerHTML = `<div class="alert-error">${escapeHtml(err.message)}</div>`;
  }
}

el.crmFilters.addEventListener('click', (e) => {
  const pill = e.target.closest('[data-status]');
  if (!pill) return;
  state.crmFilter = pill.getAttribute('data-status');
  el.crmFilters.querySelectorAll('.crm-pill').forEach((p) => p.classList.toggle('active', p === pill));
  renderHistoryList();
});

el.historyList.addEventListener('change', async (e) => {
  const sel = e.target.closest('[data-crm-status]');
  if (!sel) return;
  const id = sel.getAttribute('data-crm-status');
  const status = sel.value;
  try {
    await apiCall('update_history_crm', { id, status });
    const item = state.history.find((x) => x.id === id);
    if (item) item.status = status;
    showToast('Status atualizado para "' + status + '".', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

el.historyList.addEventListener('click', async (e) => {
  const loadBtn = e.target.closest('[data-load-id]');
  if (loadBtn) {
    const item = state.history.find((x) => x.id === loadBtn.getAttribute('data-load-id'));
    if (item && item.resume) {
      el.jobCompany.value = item.company || '';
      el.jobRole.value = item.role || '';
      el.jobUrl.value = item.jobUrl || '';
      el.jobDescription.value = item.jobDescription || '';
      state.resume = normalizeResume(item.resume);
      renderResume();
      syncSectionCheckboxes();
      if (item.analysis && item.analysis.matchScore) {
        state.analysis = item.analysis;
        renderAnalysis(item.analysis);
      }
      el.historyDrawer.classList.add('hidden');
      showToast('Versão carregada! Clique em Baixar PDF quando quiser.', 'success');
    }
    return;
  }

  const saveNoteBtn = e.target.closest('[data-save-note]');
  if (saveNoteBtn) {
    const id = saveNoteBtn.getAttribute('data-save-note');
    const ta = el.historyList.querySelector(`[data-crm-notes="${id}"]`);
    const notes = ta ? ta.value.trim() : '';
    try {
      await apiCall('update_history_crm', { id, notes });
      const item = state.history.find((x) => x.id === id);
      if (item) item.notes = notes;
      showToast('Anotação salva no CRM!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }

  const delBtn = e.target.closest('[data-del-id]');
  if (delBtn) {
    if (!confirm('Remover este registro do histórico?')) return;
    try {
      await apiCall('delete_history', { id: delBtn.getAttribute('data-del-id') });
      loadHistory();
      showToast('Removido do histórico.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
});

el.openHistoryBtn.addEventListener('click', () => {
  el.historyDrawer.classList.remove('hidden');
  loadHistory();
});
el.closeHistoryBtn.addEventListener('click', () => el.historyDrawer.classList.add('hidden'));
el.historyDrawer.addEventListener('click', (e) => {
  if (e.target === el.historyDrawer) el.historyDrawer.classList.add('hidden');
});

/* ── CONFIGURAÇÕES ── */
el.openSettingsBtn.addEventListener('click', () => el.settingsModal.classList.remove('hidden'));
el.closeSettingsBtn.addEventListener('click', () => el.settingsModal.classList.add('hidden'));
el.settingsModal.addEventListener('click', (e) => {
  if (e.target === el.settingsModal) el.settingsModal.classList.add('hidden');
});

el.settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.saveSettingsBtn.disabled = true;
  el.saveSettingsBtn.textContent = 'Salvando...';
  try {
    const data = await apiCall('update_settings', {
      geminiApiKey: el.setGeminiKey.value.trim(),
      geminiModel: el.setGeminiModel.value,
      newUsername: el.setNewUser.value.trim(),
      newPassword: el.setNewPass.value,
    });
    applyWorkspaceInfo(data);
    el.setGeminiKey.value = '';
    el.setNewUser.value = '';
    el.setNewPass.value = '';
    el.settingsModal.classList.add('hidden');
    showToast('Configurações salvas com sucesso!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.saveSettingsBtn.disabled = false;
    el.saveSettingsBtn.textContent = 'Salvar Configurações';
  }
});

/* ── INICIALIZAÇÃO ── */
async function init() {
  if (state.token && getApiUrl()) {
    try {
      const data = await apiCall('verify');
      applyWorkspaceInfo(data);
      showApp();
      return;
    } catch (_) {
      handleForceLogout();
    }
  }
}

init();
