/**
 * ============================================================================
 * REGISS.ME/CURRICULO — BACKEND GOOGLE APPS SCRIPT (CUSTO ZERO)
 * Autenticação + Google Drive (Currículo Master + Versões) + Google Gemini API
 * ============================================================================
 *
 * COMO IMPLANTAR (5 minutos):
 * 1. Acesse https://script.google.com → Novo projeto → nomeie "Curriculo IA Backend".
 * 2. Cole todo este arquivo em Code.gs e salve.
 * 3. No topo do editor, selecione a função `setupCurriculoInicial` e clique em Executar
 *    (autorize as permissões do Google Drive, Docs, Sheets e serviços externos).
 *    Isso cria automaticamente:
 *      - Pasta "Regis - Curriculo IA" no seu Google Drive
 *      - Subpasta "Versoes Geradas"
 *      - Google Doc "Curriculo Master - Base Completa" já preenchido com seus dados
 *      - Planilha "Curriculo IA - Historico"
 * 4. Configure sua chave gratuita do Google Gemini (https://aistudio.google.com/apikey)
 *    e sua senha padrão em:
 *      Configurações do Projeto (ícone de engrenagem) → Propriedades do script
 *    OU diretamente pelo botão "Configurações" após o 1º login no painel!
 *      - Login inicial padrão: regis
 *      - Senha inicial padrão: regis1234  (troque logo no 1º acesso!)
 * 5. Clique em Implantar → Nova implantação:
 *      - Tipo: App da Web
 *      - Executar como: Eu
 *      - Quem pode acessar: Qualquer pessoa
 * 6. Copie a URL `/exec` gerada e cole em `DEFAULT_API_URL` no arquivo
 *    `curriculo/app.js` do seu repositório.
 */

const APP_CONFIG = {
  ROOT_FOLDER_NAME: 'Regis - Curriculo IA',
  VERSIONS_FOLDER_NAME: 'Versoes Geradas',
  MASTER_DOC_NAME: 'Curriculo Master - Base Completa',
  HISTORY_SHEET_NAME: 'Curriculo IA - Historico',
  DEFAULT_USER: 'regis',
  DEFAULT_PASS: 'regis1234',
  DEFAULT_MODEL: 'gemini-3.5-flash-lite',
  TOKEN_TTL_SECONDS: 21600, // 6 horas
};

/* ════════════════════════════════════════════════════════════════════════════
   1. SETUP INICIAL (Execute uma vez no editor do Apps Script)
   ════════════════════════════════════════════════════════════════════════════ */
function setupCurriculoInicial() {
  const props = PropertiesService.getScriptProperties();

  // 1) Pasta raiz no Google Drive
  let rootFolder = getOrCreateFolder_(DriveApp.getRootFolder(), APP_CONFIG.ROOT_FOLDER_NAME, props.getProperty('ROOT_FOLDER_ID'));
  props.setProperty('ROOT_FOLDER_ID', rootFolder.getId());

  // 2) Subpasta de versões geradas
  let versionsFolder = getOrCreateFolder_(rootFolder, APP_CONFIG.VERSIONS_FOLDER_NAME, props.getProperty('VERSIONS_FOLDER_ID'));
  props.setProperty('VERSIONS_FOLDER_ID', versionsFolder.getId());

  // 3) Google Doc "Currículo Master - Base Completa"
  let masterDocId = props.getProperty('MASTER_DOC_ID');
  let masterDoc = null;
  if (masterDocId) {
    try {
      masterDoc = DocumentApp.openById(masterDocId);
    } catch (err) {
      masterDoc = null;
    }
  }
  if (!masterDoc) {
    masterDoc = DocumentApp.create(APP_CONFIG.MASTER_DOC_NAME);
    masterDocId = masterDoc.getId();
    const docFile = DriveApp.getFileById(masterDocId);
    rootFolder.addFile(docFile);
    DriveApp.getRootFolder().removeFile(docFile);
    populateInitialMasterDoc_(masterDoc);
    props.setProperty('MASTER_DOC_ID', masterDocId);
  }

  // 4) Planilha de histórico
  let sheetId = props.getProperty('HISTORY_SHEET_ID');
  let ss = null;
  if (sheetId) {
    try {
      ss = SpreadsheetApp.openById(sheetId);
    } catch (err) {
      ss = null;
    }
  }
  if (!ss) {
    ss = SpreadsheetApp.create(APP_CONFIG.HISTORY_SHEET_NAME);
    sheetId = ss.getId();
    const ssFile = DriveApp.getFileById(sheetId);
    rootFolder.addFile(ssFile);
    DriveApp.getRootFolder().removeFile(ssFile);
    const sh = ss.getActiveSheet();
    sh.setName('Historico');
    sh.appendRow([
      'ID', 'CriadoEm', 'Empresa', 'Cargo', 'Foco', 'Idioma',
      'MatchScore', 'PalavrasChave', 'Lacunas', 'DescricaoVaga',
      'ResumeJSON', 'AnalysisJSON', 'PastaDriveUrl'
    ]);
    sh.setFrozenRows(1);
    props.setProperty('HISTORY_SHEET_ID', sheetId);
  }

  // 5) Credenciais padrão (só define se ainda não existir)
  if (!props.getProperty('AUTH_USER')) {
    props.setProperty('AUTH_USER', APP_CONFIG.DEFAULT_USER);
  }
  if (!props.getProperty('AUTH_HASH')) {
    const salt = Utilities.getUuid();
    props.setProperty('AUTH_SALT', salt);
    props.setProperty('AUTH_HASH', hashPassword_(APP_CONFIG.DEFAULT_PASS, salt));
  }
  if (!props.getProperty('GEMINI_MODEL')) {
    props.setProperty('GEMINI_MODEL', APP_CONFIG.DEFAULT_MODEL);
  }

  Logger.log('=== SETUP CONCLUÍDO COM SUCESSO ===');
  Logger.log('Pasta Drive: ' + rootFolder.getUrl());
  Logger.log('Currículo Master (Google Doc): ' + masterDoc.getUrl());
  Logger.log('Planilha Histórico: ' + ss.getUrl());
  Logger.log('Login inicial: ' + props.getProperty('AUTH_USER') + ' | Senha inicial: ' + APP_CONFIG.DEFAULT_PASS);
}

/* ════════════════════════════════════════════════════════════════════════════
   2. ROTAS HTTP (doGet / doPost)
   ════════════════════════════════════════════════════════════════════════════ */
function doGet(e) {
  return jsonOut_({
    ok: true,
    service: 'Curriculo IA Backend',
    version: '1.0.0',
    message: 'Endpoint ativo. Use POST com JSON.'
  });
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '').trim();

    if (action === 'ping') {
      return jsonOut_({ ok: true, status: 'online' });
    }

    if (action === 'login') {
      return handleLogin_(body);
    }

    // Todas as demais ações exigem token válido
    const session = verifyToken_(body.token);
    if (!session) {
      return jsonOut_({ ok: false, error: 'Sessão expirada ou inválida. Faça login novamente.', code: 'UNAUTHORIZED' });
    }

    switch (action) {
      case 'verify':
        return jsonOut_({ ok: true, ...getWorkspaceInfo_(session.user) });
      case 'logout':
        CacheService.getScriptCache().remove('tok_' + body.token);
        return jsonOut_({ ok: true });
      case 'adapt':
        return handleAdapt_(body);
      case 'generate_messages':
        return handleGenerateMessages_(body);
      case 'generate_interview':
        return handleGenerateInterview_(body);
      case 'answer_form_question':
        return handleAnswerFormQuestion_(body);
      case 'compile_pdf':
        return handleCompilePdf_(body);
      case 'save_version':
        return handleSaveVersion_(body);
      case 'list_history':
        return handleListHistory_();
      case 'update_history_crm':
        return handleUpdateHistoryCrm_(body);
      case 'delete_history':
        return handleDeleteHistory_(body);
      case 'get_master_preview':
        return handleGetMasterPreview_();
      case 'update_settings':
        return handleUpdateSettings_(body);
      default:
        return jsonOut_({ ok: false, error: 'Ação desconhecida: ' + action });
    }
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

/* ════════════════════════════════════════════════════════════════════════════
   3. AUTENTICAÇÃO & CONFIGURAÇÕES
   ════════════════════════════════════════════════════════════════════════════ */
function handleLogin_(body) {
  const props = PropertiesService.getScriptProperties();
  const expectedUser = (props.getProperty('AUTH_USER') || APP_CONFIG.DEFAULT_USER).trim().toLowerCase();
  const expectedHash = props.getProperty('AUTH_HASH');
  const salt = props.getProperty('AUTH_SALT') || '';

  if (!expectedHash) {
    return jsonOut_({
      ok: false,
      error: 'Backend ainda não inicializado. Execute setupCurriculoInicial() no Apps Script.'
    });
  }

  const user = String(body.username || '').trim().toLowerCase();
  const pass = String(body.password || '');

  if (!user || !pass) {
    return jsonOut_({ ok: false, error: 'Informe usuário e senha.' });
  }

  const computedHash = hashPassword_(pass, salt);
  if (user !== expectedUser || computedHash !== expectedHash) {
    return jsonOut_({ ok: false, error: 'Usuário ou senha incorretos.' });
  }

  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put(
    'tok_' + token,
    JSON.stringify({ user: expectedUser, createdAt: Date.now() }),
    APP_CONFIG.TOKEN_TTL_SECONDS
  );

  return jsonOut_({
    ok: true,
    token: token,
    ...getWorkspaceInfo_(expectedUser)
  });
}

function verifyToken_(token) {
  if (!token) return null;
  const cached = CacheService.getScriptCache().get('tok_' + String(token).trim());
  if (!cached) return null;
  try {
    return JSON.parse(cached);
  } catch (e) {
    return null;
  }
}

function getActiveGeminiModel_(props) {
  const deprecated = ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro'];
  let model = String(props.getProperty('GEMINI_MODEL') || '').trim();
  if (!model || deprecated.indexOf(model) !== -1) {
    model = APP_CONFIG.DEFAULT_MODEL;
    props.setProperty('GEMINI_MODEL', model);
  }
  return model;
}

function getWorkspaceInfo_(user) {
  const props = PropertiesService.getScriptProperties();
  const masterDocId = props.getProperty('MASTER_DOC_ID') || '';
  const rootFolderId = props.getProperty('ROOT_FOLDER_ID') || '';
  const sheetId = props.getProperty('HISTORY_SHEET_ID') || '';
  const hasGeminiKey = Boolean(props.getProperty('GEMINI_API_KEY'));
  const model = getActiveGeminiModel_(props);

  return {
    user: user,
    masterDocUrl: masterDocId ? 'https://docs.google.com/document/d/' + masterDocId + '/edit' : '',
    driveFolderUrl: rootFolderId ? 'https://drive.google.com/drive/folders/' + rootFolderId : '',
    sheetUrl: sheetId ? 'https://docs.google.com/spreadsheets/d/' + sheetId + '/edit' : '',
    hasGeminiKey: hasGeminiKey,
    geminiModel: model
  };
}

function handleUpdateSettings_(body) {
  const props = PropertiesService.getScriptProperties();

  if (body.newUsername && String(body.newUsername).trim()) {
    props.setProperty('AUTH_USER', String(body.newUsername).trim().toLowerCase());
  }
  if (body.newPassword && String(body.newPassword).length >= 4) {
    const salt = Utilities.getUuid();
    props.setProperty('AUTH_SALT', salt);
    props.setProperty('AUTH_HASH', hashPassword_(String(body.newPassword), salt));
  }
  if (body.geminiApiKey && String(body.geminiApiKey).trim()) {
    props.setProperty('GEMINI_API_KEY', String(body.geminiApiKey).trim());
  }
  if (body.geminiModel && String(body.geminiModel).trim()) {
    props.setProperty('GEMINI_MODEL', String(body.geminiModel).trim());
  }

  return jsonOut_({
    ok: true,
    message: 'Configurações atualizadas com sucesso.',
    ...getWorkspaceInfo_(props.getProperty('AUTH_USER') || APP_CONFIG.DEFAULT_USER)
  });
}

function handleGetMasterPreview_() {
  const props = PropertiesService.getScriptProperties();
  const masterDocId = props.getProperty('MASTER_DOC_ID');
  if (!masterDocId) {
    return jsonOut_({ ok: false, error: 'MASTER_DOC_ID não encontrado. Execute setupCurriculoInicial().' });
  }
  const text = DocumentApp.openById(masterDocId).getBody().getText();
  return jsonOut_({
    ok: true,
    text: text,
    charCount: text.length,
    masterDocUrl: 'https://docs.google.com/document/d/' + masterDocId + '/edit'
  });
}

/* ════════════════════════════════════════════════════════════════════════════
   4. ADAPTAÇÃO COM GOOGLE GEMINI API (ATS + PALAVRAS-CHAVE)
   ════════════════════════════════════════════════════════════════════════════ */
function callGeminiJson_(prompt, temperature) {
  const props = PropertiesService.getScriptProperties();
  const apiKey = props.getProperty('GEMINI_API_KEY');
  if (!apiKey) {
    return { ok: false, error: 'Chave da Gemini API não configurada. Abra Configurações no painel e cole sua chave do Google AI Studio.' };
  }

  const model = getActiveGeminiModel_(props);
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey);

  const payload = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: typeof temperature === 'number' ? temperature : 0.3,
      responseMimeType: 'application/json'
    }
  };

  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  const statusCode = response.getResponseCode();
  const responseText = response.getContentText();

  if (statusCode < 200 || statusCode >= 300) {
    let errMsg = 'Erro Gemini (' + statusCode + ')';
    try {
      const parsedErr = JSON.parse(responseText);
      if (parsedErr.error && parsedErr.error.message) {
        errMsg += ': ' + parsedErr.error.message;
      }
    } catch (e) {}
    return { ok: false, error: errMsg };
  }

  const geminiData = JSON.parse(responseText);
  const candidateText =
    geminiData &&
    geminiData.candidates &&
    geminiData.candidates[0] &&
    geminiData.candidates[0].content &&
    geminiData.candidates[0].content.parts &&
    geminiData.candidates[0].content.parts[0] &&
    geminiData.candidates[0].content.parts[0].text;

  if (!candidateText) {
    return { ok: false, error: 'Resposta vazia da API Gemini.' };
  }

  try {
    const parsed = JSON.parse(candidateText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim());
    return { ok: true, data: parsed, modelUsed: model };
  } catch (e) {
    return { ok: false, error: 'Não foi possível interpretar o JSON retornado pela IA.' };
  }
}

function appendContextToMasterDoc_(masterDocId, extraContext) {
  if (!masterDocId || !extraContext) return false;
  try {
    const doc = DocumentApp.openById(masterDocId);
    const body = doc.getBody();
    const stamp = Utilities.formatDate(new Date(), 'America/Fortaleza', 'dd/MM/yyyy');
    body.appendParagraph('ATUALIZAÇÃO CONFIRMADA (' + stamp + ')').setHeading(DocumentApp.ParagraphHeading.HEADING3);
    body.appendParagraph(extraContext);
    doc.saveAndClose();
    return true;
  } catch (e) {
    return false;
  }
}

function handleAdapt_(body) {
  const props = PropertiesService.getScriptProperties();
  const jobDescription = String(body.jobDescription || '').trim();
  if (jobDescription.length < 20) {
    return jsonOut_({ ok: false, error: 'Cole uma descrição de vaga mais completa (mínimo 20 caracteres).' });
  }

  const masterDocId = props.getProperty('MASTER_DOC_ID');
  if (!masterDocId) {
    return jsonOut_({ ok: false, error: 'Currículo Master não configurado no Drive.' });
  }

  const extraContext = String(body.extraContext || '').trim();
  let appendedToMaster = false;
  if (extraContext && body.appendToMaster === true) {
    appendedToMaster = appendContextToMasterDoc_(masterDocId, extraContext);
  }

  const masterText = DocumentApp.openById(masterDocId).getBody().getText();
  const company = String(body.company || '').trim();
  const role = String(body.role || '').trim();
  const focus = String(body.focus || 'Automático (conforme a vaga)').trim();
  const language = String(body.language || 'pt').trim();
  const maxPages = Number(body.maxPages) === 1 ? 1 : 2;

  const prompt = buildGeminiPrompt_({
    masterText: masterText,
    extraContext: extraContext,
    jobDescription: jobDescription,
    company: company,
    role: role,
    focus: focus,
    language: language,
    maxPages: maxPages
  });

  const result = callGeminiJson_(prompt, 0.3);
  if (!result.ok) {
    return jsonOut_({ ok: false, error: result.error });
  }

  return jsonOut_({
    ok: true,
    resume: result.data.resume,
    analysis: result.data.analysis,
    modelUsed: result.modelUsed,
    appendedToMaster: appendedToMaster
  });
}

function handleGenerateMessages_(body) {
  const props = PropertiesService.getScriptProperties();
  const masterDocId = props.getProperty('MASTER_DOC_ID');
  const masterText = masterDocId ? DocumentApp.openById(masterDocId).getBody().getText() : '';
  const jobDescription = String(body.jobDescription || '').trim();
  if (jobDescription.length < 20) {
    return jsonOut_({ ok: false, error: 'Cole a descrição da vaga primeiro na aba Vaga & Match.' });
  }

  const company = String(body.company || 'a empresa').trim();
  const role = String(body.role || 'a vaga').trim();
  const language = String(body.language || 'pt').trim() === 'en' ? 'Inglês' : 'Português do Brasil';
  const resumeSummary = body.resume && body.resume.summary ? body.resume.summary : '';

  const prompt = [
    'Você é um especialista em recrutamento e comunicação executiva.',
    'Crie 3 textos curtos, naturais, humanos e persuasivos (sem clichês robóticos) para o candidato Régis Sousa se candidatar à vaga abaixo.',
    'Use apenas fatos reais da Base Master e do Resumo Adaptado. Idioma: ' + language + '.',
    '',
    'EMPRESA: ' + company,
    'CARGO: ' + role,
    'RESUMO ADAPTADO: ' + resumeSummary,
    'VAGA: ' + jobDescription,
    'BASE MASTER: ' + masterText,
    '',
    'Retorne JSON estrito:',
    JSON.stringify({
      linkedinNote: 'Mensagem curta (até 450 caracteres) para enviar ao recrutador/gestor no LinkedIn.',
      emailSubject: 'Assunto profissional e objetivo para o e-mail.',
      emailBody: 'Corpo do e-mail curto (3 parágrafos objetivos) para enviar com o currículo em PDF anexado.',
      whyCompany: 'Texto de 1 a 2 parágrafos pronto para colar em formulários (Gupy/LinkedIn) respondendo "Por que você quer trabalhar aqui e por que é ideal para a vaga?".'
    }, null, 2)
  ].join('\n');

  const result = callGeminiJson_(prompt, 0.45);
  if (!result.ok) return jsonOut_({ ok: false, error: result.error });
  return jsonOut_({ ok: true, messages: result.data });
}

function handleGenerateInterview_(body) {
  const props = PropertiesService.getScriptProperties();
  const masterDocId = props.getProperty('MASTER_DOC_ID');
  const masterText = masterDocId ? DocumentApp.openById(masterDocId).getBody().getText() : '';
  const jobDescription = String(body.jobDescription || '').trim();
  if (jobDescription.length < 20) {
    return jsonOut_({ ok: false, error: 'Cole a descrição da vaga primeiro na aba Vaga & Match.' });
  }

  const company = String(body.company || 'a empresa').trim();
  const role = String(body.role || 'a vaga').trim();
  const missingKeywords = Array.isArray(body.missingKeywords) ? body.missingKeywords.join(', ') : '';
  const language = String(body.language || 'pt').trim() === 'en' ? 'Inglês' : 'Português do Brasil';

  const prompt = [
    'Você é um entrevistador sênior e coach de carreira.',
    'Prepare o candidato Régis Sousa para a entrevista desta vaga específica usando exclusivamente fatos reais da Base Master.',
    'Inclua perguntas técnicas, comportamentais (método STAR), uma pergunta sobre transição de carreira (TI/Atendimento -> Financeiro, se aplicável) e como responder sobre eventuais lacunas.',
    'Idioma: ' + language + '.',
    '',
    'EMPRESA: ' + company,
    'CARGO: ' + role,
    'LACUNAS IDENTIFICADAS NO MATCH: ' + (missingKeywords || 'Nenhuma informada'),
    'VAGA: ' + jobDescription,
    'BASE MASTER: ' + masterText,
    '',
    'Retorne JSON estrito:',
    JSON.stringify({
      pitch30s: 'Apresentação pessoal de 30-45 segundos sob medida para abrir a entrevista ("Fale sobre você").',
      questions: [
        {
          category: 'Técnica | Comportamental (STAR) | Transição | Lacuna',
          question: 'Pergunta provável do entrevistador',
          whyTheyAsk: 'O que o recrutador está avaliando com essa pergunta',
          suggestedAnswer: 'Rascunho objetivo de resposta em 1ª pessoa baseado nas vivências reais do Régis (Temm Gestão, Concentrix, formação).'
        }
      ],
      questionsToAskRecruiter: [
        '2 a 3 perguntas inteligentes para o Régis fazer ao entrevistador no final.'
      ]
    }, null, 2)
  ].join('\n');

  const result = callGeminiJson_(prompt, 0.4);
  if (!result.ok) return jsonOut_({ ok: false, error: result.error });
  return jsonOut_({ ok: true, interview: result.data });
}

function handleAnswerFormQuestion_(body) {
  const props = PropertiesService.getScriptProperties();
  const masterDocId = props.getProperty('MASTER_DOC_ID');
  const masterText = masterDocId ? DocumentApp.openById(masterDocId).getBody().getText() : '';
  const question = String(body.question || '').trim();
  if (question.length < 5) {
    return jsonOut_({ ok: false, error: 'Digite ou cole a pergunta do formulário.' });
  }

  const company = String(body.company || '').trim();
  const role = String(body.role || '').trim();
  const jobDescription = String(body.jobDescription || '').trim();
  const tone = String(body.tone || 'Direto e profissional (1 parágrafo)').trim();
  const language = String(body.language || 'pt').trim() === 'en' ? 'Inglês' : 'Português do Brasil';

  const prompt = [
    'Você é um especialista em processos seletivos (Gupy, Greenhouse, LinkedIn, Kenoby).',
    'Responda à pergunta aberta abaixo em 1ª pessoa como Régis Sousa, usando apenas fatos reais da Base Master e conectando com a vaga alvo quando informada.',
    'Estilo/tamanho desejado: ' + tone + '. Idioma: ' + language + '.',
    '',
    'PERGUNTA DO FORMULÁRIO: ' + question,
    'EMPRESA / CARGO: ' + (company || '-') + ' / ' + (role || '-'),
    'DESCRIÇÃO DA VAGA: ' + (jobDescription || 'Não informada'),
    'BASE MASTER: ' + masterText,
    '',
    'Retorne JSON estrito:',
    JSON.stringify({
      answer: 'Resposta pronta para copiar e colar no formulário.',
      tip: '1 dica rápida para revisar antes de enviar.'
    }, null, 2)
  ].join('\n');

  const result = callGeminiJson_(prompt, 0.4);
  if (!result.ok) return jsonOut_({ ok: false, error: result.error });
  return jsonOut_({ ok: true, formAnswer: result.data });
}

function buildGeminiPrompt_(ctx) {
  const langLabel = ctx.language === 'en' ? 'Inglês (English)' : 'Português do Brasil';
  const pageRule = ctx.maxPages === 1
    ? 'LIMITE DE 1 PÁGINA: seja altamente seletivo e conciso; priorize apenas as experiências, cursos e habilidades mais aderentes à vaga; pode marcar seções secundárias (como awards ou activities) com false em sectionVisibility se não agregarem à vaga.'
    : 'LIMITE DE ATÉ 2 PÁGINAS: mantenha riqueza de detalhes nas experiências relevantes, reordenando e destacando o que mais gera aderência à vaga.';

  return [
    'Você é um especialista sênior em recrutamento, ATS (Applicant Tracking Systems) e redação de currículos.',
    '',
    'TAREFA:',
    'Adapte o currículo do candidato usando EXCLUSIVAMENTE os fatos reais presentes na BASE MASTER e nas INFORMAÇÕES ADICIONAIS CONFIRMADAS abaixo para maximizar a aderência e aprovação em filtros ATS para a VAGA ALVO.',
    '',
    'REGRAS INEGOCIÁVEIS:',
    '1. NUNCA invente empresas, cargos, datas, cursos, formações, ferramentas ou métricas que não existam na BASE MASTER ou nas INFORMAÇÕES ADICIONAIS CONFIRMADAS.',
    '2. Incorpore naturalmente as palavras-chave exatas da vaga (habilidades técnicas, rotinas, ferramentas, competências) onde houver respaldo real.',
    '3. Reescreva o Resumo Profissional sob medida para a vaga e o foco solicitado.',
    '4. Ajuste e priorize os bullets das experiências, destacando resultados, verbos de ação e termos da vaga.',
    '5. Na experiência da Concentrix, preserve a estrutura de `subroles` com badge "interino" para Team Leader, SME — Analista de Processos e Trainer quando forem relevantes para a vaga.',
    '6. Reordene as categorias de Habilidades colocando primeiro as mais relevantes para a vaga.',
    '7. Em `analysis.toReach100`, seja MUITO específico sobre o que falta para o candidato chegar a 100% de match:',
    '   - `quickWins`: requisitos da vaga que o candidato PODE JÁ TER vivência (mas não detalhou no Master Doc), com uma pergunta objetiva (ex: "Você usa Excel avançado como PROCV/Tabela Dinâmica ou algum ERP financeiro como Nibo/TOTVS?") e o ganho estimado em pontos percentuais (`impactPoints`).',
    '   - `realGaps`: requisitos que claramente ainda faltam na base (ex: certificação específica, inglês fluente, software específico), com orientação prática de como compensar ou desenvolver (`howToBridge`) e `impactPoints`.',
    '8. Idioma de saída do currículo: ' + langLabel + '.',
    '9. ' + pageRule,
    '',
    'METADADOS DA VAGA:',
    '- Empresa: ' + (ctx.company || 'Não informada'),
    '- Cargo: ' + (ctx.role || 'Não informado'),
    '- Foco desejado: ' + ctx.focus,
    '',
    'DESCRIÇÃO DA VAGA:',
    ctx.jobDescription,
    '',
    'INFORMAÇÕES ADICIONAIS CONFIRMADAS PELO CANDIDATO (USE COMO FATOS REAIS SE PRESENTE):',
    ctx.extraContext || '(Nenhuma)',
    '',
    'BASE MASTER DO CANDIDATO (FONTE ÚNICA DE VERDADE):',
    ctx.masterText,
    '',
    'FORMATO DE SAÍDA (JSON estrito, sem markdown fora do JSON):',
    JSON.stringify({
      resume: {
        language: ctx.language,
        header: {
          displayName: 'Régis Sousa',
          fullName: 'Francisco Régis Sousa da Silva',
          phone: '+55 11 9 6315-4756',
          phoneUrl: 'https://api.whatsapp.com/send/?phone=558511963154756&text&type=phone_number&app_absent=0',
          email: 'regiss.contato@gmail.com',
          linkedinLabel: 'LinkedIn',
          linkedinUrl: 'https://www.linkedin.com/in/regissousa/',
          location: 'Fortaleza, Ceará',
          locationUrl: 'https://maps.app.goo.gl/1hM6NcY9kR1tYn698'
        },
        summary: 'Parágrafo de resumo profissional sob medida para a vaga...',
        education: [
          {
            institution: 'Universidade de Fortaleza - UNIFOR',
            location: 'Fortaleza, Ceará - Brasil',
            degree: 'Graduação: Bacharelado em Ciências Contábeis',
            period: 'Ago. 2023 – Atual'
          }
        ],
        experience: [
          {
            company: 'Temm Gestão',
            location: 'Fortaleza, Ceará',
            role: 'Estagiário de Finanças',
            period: 'Abr. 2026 – Atual',
            bullets: ['Descrição ajustada com palavras-chave reais da vaga...'],
            subroles: [
              {
                badge: 'interino',
                title: 'Team Leader',
                period: 'Out. 2024 | Nov.– Dez. 2025',
                description: 'Texto da atuação interina...'
              }
            ]
          }
        ],
        awards: [
          { title: 'Huawei ICT Competition Brasil 2021-2022', description: 'Descrição...' }
        ],
        courses: [
          { name: 'Capacitação: Contabilidade Fiscal e Tributária - 240h', institution: 'Faculdade Venda Nova do Imigrante (FAVENI)' }
        ],
        activities: [
          { title: 'Justiça Eleitoral', description: 'Descrição...' }
        ],
        skills: [
          { category: 'Financeiro e contábil', items: 'Lançamentos contábeis, conciliação bancária...' }
        ],
        sectionVisibility: {
          summary: true,
          education: true,
          experience: true,
          awards: true,
          courses: true,
          activities: true,
          skills: true
        }
      },
      analysis: {
        matchScore: 85,
        matchedKeywords: ['Conciliação bancária', 'Contas a pagar', 'Excel'],
        missingKeywords: ['SAP', 'Inglês avançado'],
        changesSummary: [
          'Resumo reformulado com foco em rotinas financeiras e análise de KPIs.'
        ],
        atsTips: [
          'Dica prática de ATS.'
        ],
        toReach100: {
          quickWins: [
            {
              requirement: 'Excel Avançado (PROCV / Tabela Dinâmica)',
              impactPoints: 6,
              question: 'Você já utiliza PROCV/PROCX, Tabelas Dinâmicas ou dashboards no Excel no dia a dia da Temm Gestão?',
              suggestedAddition: 'Excel avançado (PROCV, Tabelas Dinâmicas e automação de controles financeiros)'
            }
          ],
          realGaps: [
            {
              requirement: 'Experiência com ERP SAP',
              impactPoints: 5,
              howToBridge: 'Na entrevista, destaque sua rápida adaptação ao ERP SAIPOS e ERPs de e-commerce + sua base técnica em TI para aprender SAP rapidamente.'
            }
          ]
        }
      }
    }, null, 2)
  ].join('\n');
}

/* ════════════════════════════════════════════════════════════════════════════
   4.5 COMPILAÇÃO LATEX REAL → PDF (PDFLATEX VIA LATEX.YTOTECH.COM)
   ════════════════════════════════════════════════════════════════════════════ */
function compileLatexToPdfBytes_(latexSource) {
  const payload = {
    compiler: 'pdflatex',
    resources: [
      {
        main: true,
        content: latexSource
      }
    ]
  };

  const res = UrlFetchApp.fetch('https://latex.ytotech.com/builds/sync', {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  const code = res.getResponseCode();
  const contentType = String(res.getHeaders()['Content-Type'] || res.getHeaders()['content-type'] || '').toLowerCase();

  if (code >= 200 && code < 300 && contentType.indexOf('application/pdf') !== -1) {
    return { ok: true, bytes: res.getContent() };
  }

  let errDetail = 'Falha ao compilar LaTeX (HTTP ' + code + ').';
  try {
    const txt = res.getContentText();
    if (txt) errDetail += ' ' + txt.slice(0, 320);
  } catch (e) {}
  return { ok: false, error: errDetail };
}

function handleCompilePdf_(body) {
  const latexSource = String(body.latexSource || '').trim();
  if (!latexSource) {
    return jsonOut_({ ok: false, error: 'Código LaTeX vazio.' });
  }

  const compiled = compileLatexToPdfBytes_(latexSource);
  if (!compiled.ok) {
    return jsonOut_({ ok: false, error: compiled.error });
  }

  return jsonOut_({
    ok: true,
    pdfBase64: Utilities.base64Encode(compiled.bytes)
  });
}

/* ════════════════════════════════════════════════════════════════════════════
   5. SALVAR VERSÃO NO DRIVE & HISTÓRICO NO SHEETS
   ════════════════════════════════════════════════════════════════════════════ */
function handleSaveVersion_(body) {
  const props = PropertiesService.getScriptProperties();
  const versionsFolderId = props.getProperty('VERSIONS_FOLDER_ID');
  const sheetId = props.getProperty('HISTORY_SHEET_ID');

  if (!versionsFolderId || !sheetId) {
    return jsonOut_({ ok: false, error: 'Pasta de versões ou planilha não configurada.' });
  }

  const company = String(body.company || 'Empresa').trim();
  const role = String(body.role || 'Vaga').trim();
  const focus = String(body.focus || '').trim();
  const language = String(body.language || 'pt').trim();
  const jobDescription = String(body.jobDescription || '').trim();
  const resume = body.resume || {};
  const analysis = body.analysis || {};
  const latexSource = String(body.latexSource || '');

  const now = new Date();
  const folderParts = [];
  if (role && role !== 'Vaga' && role !== 'Versão Personalizada') folderParts.push(role);
  if (company && company !== 'Empresa' && company !== 'Sem Empresa') folderParts.push(company);
  if (!folderParts.length) {
    folderParts.push('Currículo ' + Utilities.formatDate(now, 'America/Fortaleza', 'yyyy-MM-dd HHmm'));
  }
  const safeName = folderParts.join(' - ').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 95);

  const versionsFolder = DriveApp.getFolderById(versionsFolderId);
  const subFolder = versionsFolder.createFolder(safeName);

  let pdfSaved = false;
  let pdfError = '';
  if (latexSource) {
    subFolder.createFile('curriculo.tex', latexSource, MimeType.PLAIN_TEXT);
    const compiled = compileLatexToPdfBytes_(latexSource);
    if (compiled.ok) {
      const pdfParts = ['Régis Sousa'];
      if (role && role !== 'Vaga' && role !== 'Versão Personalizada') pdfParts.push(role);
      if (company && company !== 'Empresa' && company !== 'Sem Empresa') pdfParts.push(company);
      if (pdfParts.length === 1) pdfParts.push('Currículo');
      const pdfFileName = pdfParts.join(' - ').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 100) + '.pdf';
      const pdfBlob = Utilities.newBlob(compiled.bytes, 'application/pdf', pdfFileName);
      subFolder.createFile(pdfBlob);
      pdfSaved = true;
    } else {
      pdfError = compiled.error || 'Falha ao compilar PDF.';
    }
  }
  if (jobDescription) {
    subFolder.createFile('vaga.txt', jobDescription, MimeType.PLAIN_TEXT);
  }
  subFolder.createFile('dados.json', JSON.stringify({ resume: resume, analysis: analysis }, null, 2), MimeType.PLAIN_TEXT);

  const id = Utilities.getUuid().slice(0, 8);
  const sh = SpreadsheetApp.openById(sheetId).getSheetByName('Historico');
  ensureCrmColumns_(sh);
  sh.appendRow([
    id,
    Utilities.formatDate(now, 'America/Fortaleza', 'dd/MM/yyyy HH:mm'),
    company,
    role,
    focus,
    language,
    analysis.matchScore || '',
    (analysis.matchedKeywords || []).join(', '),
    (analysis.missingKeywords || []).join(', '),
    jobDescription,
    JSON.stringify(resume),
    JSON.stringify(analysis),
    subFolder.getUrl(),
    String(body.status || 'Salvo'),
    String(body.jobUrl || '').trim(),
    String(body.notes || '').trim()
  ]);

  return jsonOut_({
    ok: true,
    id: id,
    folderName: safeName,
    folderUrl: subFolder.getUrl(),
    pdfSaved: pdfSaved,
    pdfError: pdfError,
    message: pdfSaved
      ? 'Pasta "' + safeName + '" salva no Drive com PDF e .tex!'
      : 'Pasta "' + safeName + '" salva no Drive (.tex e dados). PDF não compilou: ' + pdfError
  });
}

function ensureCrmColumns_(sh) {
  const lastCol = sh.getLastColumn();
  if (lastCol < 16) {
    const headers = sh.getRange(1, 1, 1, Math.max(lastCol, 13)).getValues()[0];
    if (!headers[13]) sh.getRange(1, 14).setValue('Status');
    if (!headers[14]) sh.getRange(1, 15).setValue('LinkVaga');
    if (!headers[15]) sh.getRange(1, 16).setValue('Notas');
  }
}

function handleListHistory_() {
  const sheetId = PropertiesService.getScriptProperties().getProperty('HISTORY_SHEET_ID');
  if (!sheetId) return jsonOut_({ ok: true, items: [] });

  const sh = SpreadsheetApp.openById(sheetId).getSheetByName('Historico');
  ensureCrmColumns_(sh);
  const rows = sh.getDataRange().getValues();
  if (rows.length <= 1) return jsonOut_({ ok: true, items: [] });

  const items = [];
  for (let i = rows.length - 1; i >= 1; i--) {
    const r = rows[i];
    if (!r[0]) continue;
    let resumeObj = null;
    let analysisObj = null;
    try { resumeObj = JSON.parse(r[10]); } catch (e) {}
    try { analysisObj = JSON.parse(r[11]); } catch (e) {}
    items.push({
      id: String(r[0]),
      createdAt: String(r[1]),
      company: String(r[2]),
      role: String(r[3]),
      focus: String(r[4]),
      language: String(r[5]),
      matchScore: Number(r[6]) || 0,
      matchedKeywords: String(r[7] || ''),
      missingKeywords: String(r[8] || ''),
      jobDescription: String(r[9] || ''),
      resume: resumeObj,
      analysis: analysisObj,
      folderUrl: String(r[12] || ''),
      status: String(r[13] || 'Salvo'),
      jobUrl: String(r[14] || ''),
      notes: String(r[15] || '')
    });
  }

  return jsonOut_({ ok: true, items: items });
}

function handleUpdateHistoryCrm_(body) {
  const id = String(body.id || '').trim();
  const sheetId = PropertiesService.getScriptProperties().getProperty('HISTORY_SHEET_ID');
  if (!id || !sheetId) return jsonOut_({ ok: false, error: 'ID inválido.' });

  const sh = SpreadsheetApp.openById(sheetId).getSheetByName('Historico');
  ensureCrmColumns_(sh);
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === id) {
      const rowNum = i + 1;
      if (body.status !== undefined) sh.getRange(rowNum, 14).setValue(String(body.status).trim() || 'Salvo');
      if (body.jobUrl !== undefined) sh.getRange(rowNum, 15).setValue(String(body.jobUrl).trim());
      if (body.notes !== undefined) sh.getRange(rowNum, 16).setValue(String(body.notes).trim());
      return jsonOut_({ ok: true });
    }
  }
  return jsonOut_({ ok: false, error: 'Registro não encontrado.' });
}

function handleDeleteHistory_(body) {
  const id = String(body.id || '').trim();
  const sheetId = PropertiesService.getScriptProperties().getProperty('HISTORY_SHEET_ID');
  if (!id || !sheetId) return jsonOut_({ ok: false, error: 'ID inválido.' });

  const sh = SpreadsheetApp.openById(sheetId).getSheetByName('Historico');
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === id) {
      sh.deleteRow(i + 1);
      return jsonOut_({ ok: true });
    }
  }
  return jsonOut_({ ok: false, error: 'Registro não encontrado.' });
}

/* ════════════════════════════════════════════════════════════════════════════
   6. UTILITÁRIOS & BASE INICIAL DO CURRÍCULO MASTER
   ════════════════════════════════════════════════════════════════════════════ */
function hashPassword_(password, salt) {
  const rawBytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ':' + password,
    Utilities.Charset.UTF_8
  );
  return rawBytes.map(function (b) {
    const hex = (b < 0 ? b + 256 : b).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

function getOrCreateFolder_(parentFolder, name, existingId) {
  if (existingId) {
    try {
      const f = DriveApp.getFolderById(existingId);
      if (!f.isTrashed()) return f;
    } catch (e) {}
  }
  const it = parentFolder.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parentFolder.createFolder(name);
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function populateInitialMasterDoc_(doc) {
  const body = doc.getBody();
  body.clear();
  body.appendParagraph('CURRÍCULO MASTER — BASE COMPLETA DE DADOS (RÉGIS SOUSA)')
    .setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph(
    'Edite este documento livremente no Google Docs. Sempre que você adicionar novas experiências, métricas, projetos, ferramentas ou cursos aqui, a IA usará automaticamente na próxima adaptação de vaga.'
  );

  const sections = [
    [
      'DADOS PESSOAIS',
      [
        'Nome exibido: Régis Sousa',
        'Nome completo: Francisco Régis Sousa da Silva',
        'Telefone / WhatsApp: +55 11 9 6315-4756 (https://api.whatsapp.com/send/?phone=558511963154756&text&type=phone_number&app_absent=0)',
        'E-mail: regiss.contato@gmail.com',
        'LinkedIn: https://www.linkedin.com/in/regissousa/',
        'GitHub: https://github.com/regis-sousa',
        'Portfólio: https://regiss.me/',
        'Localização: Fortaleza, Ceará (https://maps.app.goo.gl/1hM6NcY9kR1tYn698)'
      ]
    ],
    [
      'RESUMO BASE',
      [
        'Profissional com experiência em liderança de equipes, análise de processos e desenvolvimento de pessoas, adquirida em ambiente de alta demanda na Concentrix, onde também atuou de forma interina como Team Leader, SME e Trainer. Em transição estruturada para a área financeira, cursando Bacharelado em Ciências Contábeis (UNIFOR) e consolidando experiência prática como Estagiário de Finanças na Temm Gestão. Combina visão analítica, capacidade de gestão e formação técnica em TI.'
      ]
    ],
    [
      'EDUCAÇÃO',
      [
        '- Universidade de Fortaleza - UNIFOR | Fortaleza, Ceará - Brasil | Graduação: Bacharelado em Ciências Contábeis | Ago. 2023 – Atual',
        '- Faculdade Venda Nova do Imigrante - FAVENI | Espírito Santo, Brasil | Especialização Lato Sensu: Arquitetura e Infraestrutura de T.I | Nov. 2022 – Mar. 2024',
        '- Instituto Federal de Educação, Ciência e Tecnologia do Ceará - IFCE | Canindé, Ceará - Brasil | Graduação: Tecnologia em Redes de Computadores | Nov. 2017 – Jun. 2021'
      ]
    ],
    [
      'EXPERIÊNCIAS PROFISSIONAIS',
      [
        '1) Temm Gestão | Fortaleza, Ceará | Estagiário de Finanças | Abr. 2026 – Atual',
        '- Apoio às rotinas financeiras: lançamento e controle de contas a pagar e a receber, conciliação bancária e conferência de extratos.',
        '- Organização de documentos fiscais e financeiros, categorização de movimentações.',
        '- Atualização de planilhas de controle e apoio na elaboração de relatórios gerenciais.',
        '- Suporte às atividades operacionais do setor financeiro e atendimento a clientes por e-mail e plataformas de comunicação.',
        '',
        '2) Concentrix | Fortaleza, Ceará | Agente de Atendimento L1 | Jun. 2023 – Atual',
        '- Atendimento receptivo prestando suporte técnico e operacional aos usuários, resolvendo dúvidas e problemas com eficiência e qualidade.',
        '- Assumiu de forma interina as funções de Team Leader, SME e Trainer.',
        '  * [INTERINO] Team Leader (Out. 2024 | Nov.– Dez. 2025): Liderou equipes de 10 a 15 representantes, monitorando KPIs individuais e coletivos para cumprimento de metas e qualidade do atendimento. Analisou métricas para feedbacks estruturados, identificação de oportunidades de melhoria e ações corretivas.',
        '  * [INTERINO] SME — Analista de Processos (Dez. 2023 – Jan. 2024 | Jan.– Fev. 2025 | Set.– Out. 2025): Referência técnica da operação, esclarecendo dúvidas e garantindo aderência aos processos. Desenvolveu material de apoio para processo operacional adotado pela equipe e incorporado ao treinamento de novas turmas. Realizou análises de métricas dos representantes para subsidiar decisões estratégicas.',
        '  * [INTERINO] Trainer (Abr.– Maio 2024 | Jun. 2024 | Set.– Out. 2024): Conduziu treinamentos de integração para turmas de até 18 pessoas. Realizou reciclagens recorrentes com grupos de ~5 pessoas. Criou e adaptou programas de capacitação conforme perfil e progresso de cada turma.',
        '',
        '3) Meatz Burger | Fortaleza, Ceará | Operador de Caixa - Delivery | Mar. 2022 – Set. 2022',
        '- Gerenciou pedidos via delivery e atendimento a clientes por telefone e WhatsApp.',
        '- Operou o sistema ERP SAIPOS para controle e fechamento de caixa, assegurando conferência e integridade dos valores ao fim de cada turno.',
        '- Recepcionou entregadores e coletou feedbacks de clientes, tratando dúvidas, elogios, sugestões e reclamações de forma proativa.'
      ]
    ],
    [
      'PRÊMIOS & CONQUISTAS',
      [
        '- Huawei ICT Competition Brasil 2021-2022: Membro da equipe representante da Universidade Estadual do Ceará (UECE) na Categoria Network. Equipe classificada entre as seis melhores pontuações para a etapa final e qualificada em 3º lugar na fase final (Nov. 2021).',
        '- Desempenho Acadêmico: Premiado com um notebook pela Secretaria de Educação do Governo do Estado do Ceará com base no desempenho no SPAECE/ENEM 2015 (Nov. 2015).'
      ]
    ],
    [
      'CURSOS & CERTIFICAÇÕES',
      [
        '- Google IT Support Certificate (Google & Coursera)',
        '- Ciência de Dados com Reprodutibilidade usando Notebook Jupyter (Google & Coursera)',
        '- Blockchain Advanced (Faculdade de Informática e Administração Paulista)',
        '- Introdução às Tecnologias Blockchain (Institut Europeen D\'Administration Des Affaires – INSEAD)',
        '- Capacitação: Contabilidade Fiscal e Tributária - 240h (Faculdade Venda Nova do Imigrante - FAVENI)'
      ]
    ],
    [
      'OUTRAS ATIVIDADES',
      [
        '- Justiça Eleitoral: 1º Mesário nas Eleições Gerais 2018 (1º e 2º Turno); Presidente de Seção na Eleição Municipal 2020 (1º Turno); 1º Mesário nas Eleições Gerais 2022 (1º e 2º Turno); 1º Mesário na Eleição Municipal 2024 (1º Turno).',
        '- Comissão Eleitoral Local do Campus Canindé (2020): Eleito representante discente da comissão responsável pelo processo de consulta para escolha do Reitor do IFCE e Diretor-Geral do IFCE campus Canindé.',
        '- Escritório em Nuvem (2019): Curso sobre ferramentas de escritório do Google oferecido no CEJA Frei José Ademir de Almeida – Canindé/CE (Projeto Social Aplicado à TIC).'
      ]
    ],
    [
      'HABILIDADES',
      [
        '- Ferramentas de escritório: Microsoft Excel, Google Sheets, Google Workspace, Google Docs, Microsoft Word, Google Slides, Microsoft PowerPoint',
        '- Sistemas ERP: SAIPOS, ERP de e-commerce (setor de pós-venda), ERP de delivery',
        '- Gestão e produtividade: Notion, Trello, Asana, Microsoft Teams, Slack',
        '- Programação e dados: Python (análise de dados), Power BI',
        '- Financeiro e contábil: Lançamentos contábeis, conciliação bancária, contas a pagar e receber, fluxo de caixa, elaboração de relatórios gerenciais, organização de documentos fiscais',
        '- Atendimento e processos: Gestão de KPIs e SLA, atendimento multicanal (telefone, e-mail, chat, WhatsApp), elaboração de materiais de treinamento, gestão de reclamações e resolução de conflitos',
        '- Competências comportamentais: Liderança de equipes, capacitação de pessoas, comunicação assertiva, didática, adaptabilidade, trabalho sob pressão',
        '- Idiomas: Português (nativo), Inglês (básico), Espanhol (básico)'
      ]
    ]
  ];

  sections.forEach(function (sec) {
    body.appendParagraph(sec[0]).setHeading(DocumentApp.ParagraphHeading.HEADING2);
    sec[1].forEach(function (line) {
      body.appendParagraph(line);
    });
  });

  doc.saveAndClose();
}
