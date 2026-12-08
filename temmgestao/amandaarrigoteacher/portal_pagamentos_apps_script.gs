/**
 * ============================================================================
 * TEMM GESTÃO — PORTAL DE PAGAMENTOS (TEACHERS & FORNECEDORES)
 * Backend Google Apps Script (Custo Zero: Sheets + Drive + Gmail/MailApp)
 * ============================================================================
 *
 * COMO IMPLANTAR:
 * 1. Crie uma nova Planilha Google (Google Sheets).
 * 2. Vá em Extensões → Apps Script e cole todo este arquivo no editor (Code.gs).
 * 3. (Opcional) Ajuste as constantes INITIAL_ADMIN_* abaixo antes da 1ª execução.
 * 4. Selecione a função `setupPlanilhaInicial` no menu superior e clique em Executar
 *    (autorize as permissões de Planilhas, Drive e E-mail).
 * 5. Clique em Implantar → Nova implantação → Tipo: App da Web:
 *      - Executar como: Eu (sua conta Google)
 *      - Quem pode acessar: Qualquer pessoa
 * 6. Copie a URL gerada (`/exec`) e cole em `API_URL` no arquivo `portal_pagamentos.html`.
 */

/* ════════════════════════════════════════════════════════════════════════════
   CONFIGURAÇÃO INICIAL (usada apenas na 1ª execução de setupPlanilhaInicial)
   ════════════════════════════════════════════════════════════════════════════ */
const INITIAL_ADMIN_EMAIL = 'financeiro@temmgestao.com';
const INITIAL_ADMIN_NAME  = 'Admin Temm Gestão';
const INITIAL_ADMIN_PIN   = '1234'; // Troque imediatamente pelo painel após o 1º login
const ROOT_FOLDER_NAME    = 'Temm Gestao - Portal de Pagamentos';
const TOKEN_TTL_SECONDS   = 21600; // 6 horas

/* Nomes das abas */
const SH = {
  SOLICITACOES: 'Solicitacoes',
  AULAS:        'Aulas',
  LOTES:        'Lotes',
  HIST_LOTES:   'Historico_Lotes',
  SOLICITANTES: 'Solicitantes',
  USUARIOS:     'Usuarios_Internos',
  CONFIG:       'Configuracoes'
};

const VALID_STATUS = ['Enviado', 'Em conferência', 'Lançado', 'Agendado', 'Pago'];

const DEFAULT_CONFIG = {
  nome_empresa: 'Temm Gestão · Portal de Pagamentos',
  pasta_raiz_drive_id: '',
  pasta_lotes_id: '',
  pasta_sem_lote_id: '',
  pasta_comprovantes_id: '',
  pasta_boletos_id: '',
  notificar_email_ativo: 'true',
  emails_notificacao: INITIAL_ADMIN_EMAIL,
  trava_valor_hora_teacher: 'true',
  alerta_pix_pj: 'A recomendação é que o PIX seja de conta PJ. Pagamentos para conta PF podem ser recusados, salvo em exceção justificada e autorizada.',
  categorias_json: JSON.stringify([
    'Honorários de Professores',
    'Serviços fixos',
    'Serviços freelancer',
    'Comissões sobre vendas',
    'Bônus Comercial',
    'Bônus Teachers'
  ]),
  meios_pagamento_json: JSON.stringify([
    'PIX',
    'Boleto Bancário',
    'PIX QR Code',
    'Transferência / TED'
  ]),
  formas_pagamento_json: JSON.stringify([
    'Quarta-feira (Padrão Semanal)',
    'Sexta-feira (Lote de Exceção)',
    'À Vista',
    'Quinzenal',
    'Mensal',
    'Parcelado'
  ])
};

/* ════════════════════════════════════════════════════════════════════════════
   1. SETUP INICIAL DA PLANILHA E PASTAS DO GOOGLE DRIVE
   ════════════════════════════════════════════════════════════════════════════ */
function setupPlanilhaInicial() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  ensureSheet_(ss, SH.SOLICITACOES, [
    'ID',
    'Carimbo de data/hora',
    'Categoria',
    'Razão Social ou Nome Completo',
    'CNPJ ou CPF',
    'Tipo Solicitante',
    'Semana Referência',
    'Semana Retroativa?',
    'Data do Serviço ou Pedido',
    'Data de Vencimento / Pagar até',
    'Descrição do Serviço',
    'Valor',
    'Valor Calculado Aulas',
    'Divergência',
    'Total Horas',
    'Horas Individual',
    'Horas Turma',
    'Qtd Aulas',
    'Meio de Pagamento',
    'Forma de Pagamento',
    'Chave PIX',
    'Tipo Conta PIX',
    'Justificativa PIX PF',
    'Observações',
    'Contato para eventuais dúvidas',
    'Anexo Boleto ou PIX QR Code',
    'Boleto Drive ID',
    'Nota Fiscal - Anexar aqui:',
    'NF Drive ID',
    'Sem NF (Exceção)?',
    'Motivo Sem NF',
    'Validação Sem NF',
    'Endereço de e-mail',
    'Lançado no Nibo?',
    'Status',
    'Lote ID',
    'Lote Nome',
    'Previsão Pagamento',
    'Comprovante URL',
    'Comprovante Drive ID',
    'Conferência Coordenadora',
    'Obs Coordenadora',
    'Atualizado em'
  ]);

  ensureSheet_(ss, SH.AULAS, [
    'Aula ID',
    'Solicitacao ID',
    'CNPJ ou CPF',
    'Teacher',
    'Semana Referência',
    'Data Aula',
    'Tipo',
    'Duração (min)',
    'Duração (h)',
    'Valor Hora',
    'Valor Calculado',
    'Observação'
  ]);

  ensureSheet_(ss, SH.LOTES, [
    'Lote ID',
    'Nome',
    'Data Pagamento',
    'Semana Referência',
    'Status',
    'Pasta Drive ID',
    'Pasta Drive URL',
    'Criado Por',
    'Criado Em',
    'Fechado Em',
    'Observações'
  ]);

  ensureSheet_(ss, SH.HIST_LOTES, [
    'Hist ID',
    'Data/Hora',
    'Solicitacao ID',
    'Solicitante',
    'Lote Anterior ID',
    'Lote Anterior Nome',
    'Lote Novo ID',
    'Lote Novo Nome',
    'Justificativa',
    'Responsável',
    'Perfil'
  ]);

  ensureSheet_(ss, SH.SOLICITANTES, [
    'CNPJ ou CPF',
    'Tipo',
    'Razão Social ou Nome Completo',
    'PIN Hash',
    'Email',
    'Telefone DDD',
    'Chave PIX',
    'Tipo Conta PIX',
    'Justificativa PIX PF',
    'Meio Pagamento Padrão',
    'Forma Pagamento Padrão',
    'Valor Hora',
    'Valor Hora Travado',
    'Ativo',
    'Criado Em',
    'Atualizado Em'
  ]);

  ensureSheet_(ss, SH.USUARIOS, [
    'Email',
    'Nome',
    'Perfil',
    'PIN Hash',
    'Recebe Resumo Email',
    'Ativo',
    'Criado Em'
  ]);

  ensureSheet_(ss, SH.CONFIG, ['Chave', 'Valor']);

  // Garante estrutura de pastas no Google Drive
  const cfg = getConfigMap_();
  let rootFolder;
  if (cfg.pasta_raiz_drive_id) {
    try {
      rootFolder = DriveApp.getFolderById(cfg.pasta_raiz_drive_id);
    } catch (e) {
      rootFolder = null;
    }
  }
  if (!rootFolder) {
    rootFolder = DriveApp.createFolder(ROOT_FOLDER_NAME);
    setConfigValue_('pasta_raiz_drive_id', rootFolder.getId());
  }

  const subLotes   = getOrCreateSubfolder_(rootFolder, cfg.pasta_lotes_id, 'Lotes');
  const subSemLote = getOrCreateSubfolder_(rootFolder, cfg.pasta_sem_lote_id, '00_Recebidas_Sem_Lote');
  const subComp    = getOrCreateSubfolder_(rootFolder, cfg.pasta_comprovantes_id, '01_Comprovantes_Pagamento');
  const subBol     = getOrCreateSubfolder_(rootFolder, cfg.pasta_boletos_id, '02_Boletos_e_QR_Codes');

  setConfigValue_('pasta_lotes_id', subLotes.getId());
  setConfigValue_('pasta_sem_lote_id', subSemLote.getId());
  setConfigValue_('pasta_comprovantes_id', subComp.getId());
  setConfigValue_('pasta_boletos_id', subBol.getId());

  // Preenche configurações padrão ausentes
  Object.keys(DEFAULT_CONFIG).forEach(function (k) {
    if (cfg[k] === undefined || cfg[k] === '') {
      if (k !== 'pasta_raiz_drive_id' && k !== 'pasta_lotes_id' && k !== 'pasta_sem_lote_id' && k !== 'pasta_comprovantes_id' && k !== 'pasta_boletos_id') {
        setConfigValue_(k, DEFAULT_CONFIG[k]);
      }
    }
  });

  // Garante um salt único na propriedade do script
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('PIN_SALT')) {
    props.setProperty('PIN_SALT', Utilities.getUuid());
  }

  // Cria usuário Admin inicial se a aba estiver vazia
  const usersSheet = ss.getSheetByName(SH.USUARIOS);
  if (usersSheet.getLastRow() < 2) {
    usersSheet.appendRow([
      INITIAL_ADMIN_EMAIL.toLowerCase(),
      INITIAL_ADMIN_NAME,
      'admin_temm',
      hashPin_(INITIAL_ADMIN_PIN),
      true,
      true,
      nowIso_()
    ]);
  }

  Logger.log('Setup concluído com sucesso! Pasta raiz Drive: ' + rootFolder.getUrl());
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#071a34')
      .setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}

function getOrCreateSubfolder_(parent, existingId, name) {
  if (existingId) {
    try { return DriveApp.getFolderById(existingId); } catch (e) {}
  }
  const iter = parent.getFoldersByName(name);
  if (iter.hasNext()) return iter.next();
  return parent.createFolder(name);
}

/* ════════════════════════════════════════════════════════════════════════════
   2. ENTRYPOINTS HTTP (doGet / doPost)
   ════════════════════════════════════════════════════════════════════════════ */
function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'ping';
    if (action === 'ping') {
      const cfg = getConfigMap_();
      return jsonOut_({
        ok: true,
        service: 'Temm Gestão — Portal de Pagamentos',
        publicConfig: getPublicConfig_(cfg)
      });
    }
    return jsonOut_({ ok: false, error: 'Use POST para ações autenticadas.' });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  let acquired = false;
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '');

    // Ações de leitura não precisam de lock longo; mutações usam lock
    const isMutation = [
      'registerRequester', 'updateRequesterProfile', 'submitRequest',
      'updateRequest', 'createBatch', 'updateBatch', 'assignBatch',
      'uploadReceipt', 'saveInternalUser', 'deleteInternalUser',
      'adminUpdateRequester', 'saveConfig', 'coordReview'
    ].indexOf(action) !== -1;

    if (isMutation) {
      acquired = lock.tryLock(25000);
      if (!acquired) return jsonOut_({ ok: false, error: 'Servidor ocupado. Tente novamente em alguns segundos.' });
    }

    switch (action) {
      /* ── Público / Autenticação ── */
      case 'getPublicConfig':       return jsonOut_({ ok: true, config: getPublicConfig_(getConfigMap_()) });
      case 'loginRequester':        return jsonOut_(handleLoginRequester_(body));
      case 'registerRequester':     return jsonOut_(handleRegisterRequester_(body));
      case 'loginInternal':         return jsonOut_(handleLoginInternal_(body));
      case 'validateSession':       return jsonOut_(handleValidateSession_(body));

      /* ── Solicitante (Teacher / Fornecedor) ── */
      case 'getRequesterDashboard': return jsonOut_(handleGetRequesterDashboard_(body));
      case 'updateRequesterProfile':return jsonOut_(handleUpdateRequesterProfile_(body));
      case 'submitRequest':         return jsonOut_(handleSubmitRequest_(body));

      /* ── Equipe Interna (Admin Temm / Empresa Coordenadora) ── */
      case 'getTeamDashboard':      return jsonOut_(handleGetTeamDashboard_(body));
      case 'coordReview':           return jsonOut_(handleCoordReview_(body));

      /* ── Exclusivo Admin Temm ── */
      case 'updateRequest':         return jsonOut_(handleUpdateRequest_(body));
      case 'createBatch':           return jsonOut_(handleCreateBatch_(body));
      case 'updateBatch':           return jsonOut_(handleUpdateBatch_(body));
      case 'assignBatch':           return jsonOut_(handleAssignBatch_(body));
      case 'uploadReceipt':         return jsonOut_(handleUploadReceipt_(body));
      case 'saveInternalUser':      return jsonOut_(handleSaveInternalUser_(body));
      case 'deleteInternalUser':    return jsonOut_(handleDeleteInternalUser_(body));
      case 'adminUpdateRequester':  return jsonOut_(handleAdminUpdateRequester_(body));
      case 'saveConfig':            return jsonOut_(handleSaveConfig_(body));

      default:
        return jsonOut_({ ok: false, error: 'Ação desconhecida: ' + action });
    }
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err.message || err) });
  } finally {
    if (acquired) lock.releaseLock();
  }
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ════════════════════════════════════════════════════════════════════════════
   3. SEGURANÇA: HASH DE PIN + SESSÃO EM CACHE
   ════════════════════════════════════════════════════════════════════════════ */
function hashPin_(pin) {
  const props = PropertiesService.getScriptProperties();
  let salt = props.getProperty('PIN_SALT');
  if (!salt) {
    salt = Utilities.getUuid();
    props.setProperty('PIN_SALT', salt);
  }
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + '::' + String(pin || '').trim(),
    Utilities.Charset.UTF_8
  );
  return bytes.map(function (b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function createSession_(payload) {
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('sess_' + token, JSON.stringify(payload), TOKEN_TTL_SECONDS);
  return token;
}

function requireSession_(token, allowedRoles) {
  if (!token) throw new Error('Sessão não informada. Faça login novamente.');
  const raw = CacheService.getScriptCache().get('sess_' + String(token));
  if (!raw) throw new Error('Sessão expirada. Faça login novamente.');
  const sess = JSON.parse(raw);
  // Renova TTL
  CacheService.getScriptCache().put('sess_' + String(token), raw, TOKEN_TTL_SECONDS);
  if (allowedRoles && allowedRoles.indexOf(sess.role) === -1) {
    throw new Error('Sem permissão para executar esta ação.');
  }
  return sess;
}

function onlyDigits_(s) {
  return String(s || '').replace(/\D/g, '');
}

function nowIso_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm:ss");
}

function fmtDateBr_(isoOrDate) {
  if (!isoOrDate) return '';
  const s = String(isoOrDate);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[3] + '/' + m[2] + '/' + m[1];
  return s;
}

function fmtMoney_(v) {
  const n = Number(v || 0);
  return 'R$ ' + n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/* ════════════════════════════════════════════════════════════════════════════
   4. AUTENTICAÇÃO E CADASTRO
   ════════════════════════════════════════════════════════════════════════════ */
function handleValidateSession_(body) {
  const sess = requireSession_(body.token);
  return { ok: true, session: sess, config: getPublicConfig_(getConfigMap_()) };
}

function handleLoginRequester_(body) {
  const doc = onlyDigits_(body.doc);
  const pin = String(body.pin || '').trim();
  if (doc.length !== 11 && doc.length !== 14) {
    throw new Error('Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.');
  }
  if (!pin) throw new Error('Informe o PIN.');

  const row = findRequesterRow_(doc);
  if (!row) {
    return { ok: false, code: 'NOT_FOUND', error: 'CPF/CNPJ ainda não cadastrado. Clique em "Primeiro Acesso" para configurar seu cadastro.' };
  }
  if (!isTrue_(row.data['Ativo'])) {
    throw new Error('Cadastro desativado. Contate o financeiro da Temm Gestão.');
  }
  if (row.data['PIN Hash'] !== hashPin_(pin)) {
    throw new Error('PIN incorreto.');
  }

  const profile = formatRequesterProfile_(row.data);
  const token = createSession_({
    role: 'requester',
    doc: doc,
    name: profile.name,
    tipo: profile.tipo
  });

  return {
    ok: true,
    token: token,
    session: { role: 'requester', doc: doc, name: profile.name, tipo: profile.tipo },
    profile: profile,
    config: getPublicConfig_(getConfigMap_())
  };
}

function handleRegisterRequester_(body) {
  const doc = onlyDigits_(body.doc);
  const pin = String(body.pin || '').trim();
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const phone = String(body.phone || '').trim();
  const pixKey = String(body.pixKey || '').trim();
  const pixAccountType = String(body.pixAccountType || 'PJ').toUpperCase() === 'PF' ? 'PF' : 'PJ';
  const pixPfReason = String(body.pixPfReason || '').trim();
  const tipo = String(body.tipo || 'teacher') === 'fornecedor' ? 'fornecedor' : 'teacher';
  const defaultPayMethod = String(body.defaultPayMethod || 'PIX').trim();
  const defaultPayForm = String(body.defaultPayForm || 'Quarta-feira (Padrão Semanal)').trim();
  const hourlyRate = Number(body.hourlyRate || 0);

  if (doc.length !== 11 && doc.length !== 14) throw new Error('CPF (11 dígitos) ou CNPJ (14 dígitos) inválido.');
  if (pin.length < 4 || pin.length > 8) throw new Error('Defina um PIN entre 4 e 8 caracteres.');
  if (!name) throw new Error('Informe a Razão Social ou Nome Completo.');
  if (!email || email.indexOf('@') === -1) throw new Error('Informe um e-mail válido.');
  if (!phone) throw new Error('Informe o telefone com DDD.');
  if (!pixKey) throw new Error('Informe a chave PIX.');
  if (pixAccountType === 'PF' && !pixPfReason) {
    throw new Error('Pagamentos para conta PF exigem justificativa de exceção.');
  }
  if (tipo === 'teacher' && (!hourlyRate || hourlyRate <= 0)) {
    throw new Error('Teachers devem informar o valor da hora-aula (R$).');
  }

  if (findRequesterRow_(doc)) {
    throw new Error('Este CPF/CNPJ já possui cadastro. Use a aba "Entrar" ou peça ao financeiro para redefinir o PIN.');
  }

  const cfg = getConfigMap_();
  const lockRate = isTrue_(cfg.trava_valor_hora_teacher);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SH.SOLICITANTES);
  const now = nowIso_();

  sh.appendRow([
    doc,
    tipo,
    name,
    hashPin_(pin),
    email,
    phone,
    pixKey,
    pixAccountType,
    pixPfReason,
    defaultPayMethod,
    defaultPayForm,
    tipo === 'teacher' ? hourlyRate : 0,
    lockRate,
    true,
    now,
    now
  ]);

  const profile = {
    doc: doc,
    tipo: tipo,
    name: name,
    email: email,
    phone: phone,
    pixKey: pixKey,
    pixAccountType: pixAccountType,
    pixPfReason: pixPfReason,
    defaultPayMethod: defaultPayMethod,
    defaultPayForm: defaultPayForm,
    hourlyRate: tipo === 'teacher' ? hourlyRate : 0,
    rateLocked: lockRate
  };

  const token = createSession_({ role: 'requester', doc: doc, name: name, tipo: tipo });
  return {
    ok: true,
    token: token,
    session: { role: 'requester', doc: doc, name: name, tipo: tipo },
    profile: profile,
    config: getPublicConfig_(cfg)
  };
}

function handleLoginInternal_(body) {
  const email = String(body.email || '').trim().toLowerCase();
  const pin = String(body.pin || '').trim();
  if (!email || !pin) throw new Error('Informe e-mail e PIN.');

  const rows = readTable_(SH.USUARIOS);
  const found = rows.find(function (r) {
    return String(r.data['Email'] || '').trim().toLowerCase() === email;
  });
  if (!found) throw new Error('Usuário interno não encontrado.');
  if (!isTrue_(found.data['Ativo'])) throw new Error('Usuário desativado.');
  if (found.data['PIN Hash'] !== hashPin_(pin)) throw new Error('PIN incorreto.');

  const role = String(found.data['Perfil'] || 'empresa_coord');
  const name = String(found.data['Nome'] || email);
  const token = createSession_({ role: role, email: email, name: name });

  return {
    ok: true,
    token: token,
    session: { role: role, email: email, name: name },
    config: getPublicConfig_(getConfigMap_())
  };
}

/* ════════════════════════════════════════════════════════════════════════════
   5. ÁREA DO SOLICITANTE (PERFIL + HISTÓRICO + ENVIO DE SOLICITAÇÃO)
   ════════════════════════════════════════════════════════════════════════════ */
function handleGetRequesterDashboard_(body) {
  const sess = requireSession_(body.token, ['requester']);
  const reqRow = findRequesterRow_(sess.doc);
  if (!reqRow) throw new Error('Cadastro não encontrado.');

  const allReqs = readTable_(SH.SOLICITACOES)
    .filter(function (r) { return onlyDigits_(r.data['CNPJ ou CPF']) === sess.doc; })
    .map(function (r) { return formatRequestObj_(r.data); });

  const reqIds = {};
  allReqs.forEach(function (q) { reqIds[q.id] = true; });

  const allLessons = readTable_(SH.AULAS)
    .filter(function (r) { return reqIds[String(r.data['Solicitacao ID'])]; })
    .map(function (r) { return formatLessonObj_(r.data); });

  const allHistory = readTable_(SH.HIST_LOTES)
    .filter(function (r) { return reqIds[String(r.data['Solicitacao ID'])]; })
    .map(function (r) { return formatBatchHistoryObj_(r.data); });

  const lessonsByReq = {};
  allLessons.forEach(function (l) {
    if (!lessonsByReq[l.requestId]) lessonsByReq[l.requestId] = [];
    lessonsByReq[l.requestId].push(l);
  });
  const histByReq = {};
  allHistory.forEach(function (h) {
    if (!histByReq[h.requestId]) histByReq[h.requestId] = [];
    histByReq[h.requestId].push(h);
  });

  allReqs.forEach(function (q) {
    q.lessons = lessonsByReq[q.id] || [];
    q.batchHistory = histByReq[q.id] || [];
  });
  allReqs.sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });

  return {
    ok: true,
    profile: formatRequesterProfile_(reqRow.data),
    requests: allReqs,
    config: getPublicConfig_(getConfigMap_())
  };
}

function handleUpdateRequesterProfile_(body) {
  const sess = requireSession_(body.token, ['requester']);
  const row = findRequesterRow_(sess.doc);
  if (!row) throw new Error('Cadastro não encontrado.');

  const cfg = getConfigMap_();
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITANTES);
  const headers = row.headers;
  const rIdx = row.rowIndex;

  const name = String(body.name || row.data['Razão Social ou Nome Completo']).trim();
  const email = String(body.email || row.data['Email']).trim().toLowerCase();
  const phone = String(body.phone || row.data['Telefone DDD']).trim();
  const pixKey = String(body.pixKey || row.data['Chave PIX']).trim();
  const pixAccountType = String(body.pixAccountType || row.data['Tipo Conta PIX'] || 'PJ').toUpperCase() === 'PF' ? 'PF' : 'PJ';
  const pixPfReason = String(body.pixPfReason !== undefined ? body.pixPfReason : row.data['Justificativa PIX PF']).trim();
  const defaultPayMethod = String(body.defaultPayMethod || row.data['Meio Pagamento Padrão']).trim();
  const defaultPayForm = String(body.defaultPayForm || row.data['Forma Pagamento Padrão']).trim();

  if (pixAccountType === 'PF' && !pixPfReason) {
    throw new Error('Informe a justificativa de exceção para chave PIX de conta PF.');
  }

  let hourlyRate = Number(row.data['Valor Hora'] || 0);
  const locked = isTrue_(row.data['Valor Hora Travado']) || isTrue_(cfg.trava_valor_hora_teacher);
  if (body.hourlyRate !== undefined && Number(body.hourlyRate) > 0 && !locked) {
    hourlyRate = Number(body.hourlyRate);
  }

  setCellByName_(sh, headers, rIdx, 'Razão Social ou Nome Completo', name);
  setCellByName_(sh, headers, rIdx, 'Email', email);
  setCellByName_(sh, headers, rIdx, 'Telefone DDD', phone);
  setCellByName_(sh, headers, rIdx, 'Chave PIX', pixKey);
  setCellByName_(sh, headers, rIdx, 'Tipo Conta PIX', pixAccountType);
  setCellByName_(sh, headers, rIdx, 'Justificativa PIX PF', pixPfReason);
  setCellByName_(sh, headers, rIdx, 'Meio Pagamento Padrão', defaultPayMethod);
  setCellByName_(sh, headers, rIdx, 'Forma Pagamento Padrão', defaultPayForm);
  setCellByName_(sh, headers, rIdx, 'Valor Hora', hourlyRate);
  if (body.newPin && String(body.newPin).trim().length >= 4) {
    setCellByName_(sh, headers, rIdx, 'PIN Hash', hashPin_(body.newPin));
  }
  setCellByName_(sh, headers, rIdx, 'Atualizado Em', nowIso_());

  const updated = findRequesterRow_(sess.doc);
  return { ok: true, profile: formatRequesterProfile_(updated.data) };
}

function handleSubmitRequest_(body) {
  const sess = requireSession_(body.token, ['requester']);
  const reqProfileRow = findRequesterRow_(sess.doc);
  if (!reqProfileRow) throw new Error('Cadastro do solicitante não encontrado.');
  const profile = formatRequesterProfile_(reqProfileRow.data);
  const cfg = getConfigMap_();

  const categories = Array.isArray(body.categories) ? body.categories.map(String).filter(Boolean) : [];
  if (!categories.length) throw new Error('Selecione ao menos uma categoria.');

  const declaredValue = Number(body.declaredValue || 0);
  if (!declaredValue || declaredValue <= 0) throw new Error('Informe um valor válido para a solicitação.');

  const payMethod = String(body.payMethod || profile.defaultPayMethod || 'PIX').trim();
  const payForm = String(body.payForm || profile.defaultPayForm || '').trim();
  const pixKey = String(body.pixKey || profile.pixKey || '').trim();
  const pixAccountType = String(body.pixAccountType || profile.pixAccountType || 'PJ').toUpperCase() === 'PF' ? 'PF' : 'PJ';
  const pixPfReason = String(body.pixPfReason !== undefined ? body.pixPfReason : profile.pixPfReason || '').trim();

  if (payMethod === 'PIX' && pixAccountType === 'PF' && !pixPfReason) {
    throw new Error('Pagamentos para conta PF exigem justificativa de exceção.');
  }

  const noNfException = Boolean(body.noNfException);
  const noNfReason = String(body.noNfReason || '').trim();
  const nfFile = body.nfFile;

  // Validação do PDF da Nota Fiscal (exceto quando marcado Sem NF — Exceção)
  if (!noNfException) {
    if (!nfFile || !nfFile.base64 || !nfFile.name) {
      throw new Error('Anexe a DANFE / PDF da Nota Fiscal (.pdf) ou marque a opção de exceção sem NF.');
    }
    const nfNameLower = String(nfFile.name).toLowerCase();
    const nfMimeLower = String(nfFile.mimeType || '').toLowerCase();
    if (nfNameLower.endsWith('.xml') || nfMimeLower.indexOf('xml') !== -1) {
      throw new Error('Arquivo XML não é aceito. Envie a DANFE / PDF da Nota Fiscal (.pdf).');
    }
    if (!nfNameLower.endsWith('.pdf') && nfMimeLower !== 'application/pdf') {
      throw new Error('A Nota Fiscal precisa ser enviada no formato PDF (.pdf).');
    }
  }

  // Valida aulas estruturadas (se Teacher ou se enviou linhas de aula)
  const lessonsInput = Array.isArray(body.lessons) ? body.lessons : [];
  if (profile.tipo === 'teacher' && lessonsInput.length === 0) {
    throw new Error('Teachers devem lançar ao menos uma aula na relação estruturada.');
  }

  const rate = Number(profile.hourlyRate || 0);
  let totalMin = 0, indivMin = 0, turmaMin = 0;
  const parsedLessons = lessonsInput.map(function (l, idx) {
    const mins = Number(l.durationMin || 0);
    if (!mins || mins <= 0) throw new Error('Duração inválida na aula #' + (idx + 1));
    const lType = String(l.type || 'Turma') === 'Individual' ? 'Individual' : 'Turma';
    const hrs = mins / 60;
    const val = round2_(hrs * rate);
    totalMin += mins;
    if (lType === 'Individual') indivMin += mins; else turmaMin += mins;
    return {
      date: String(l.date || ''),
      type: lType,
      durationMin: mins,
      durationHours: round2_(hrs),
      rate: rate,
      value: val,
      obs: String(l.obs || '').trim()
    };
  });

  const totalHours = round2_(totalMin / 60);
  const indivHours = round2_(indivMin / 60);
  const turmaHours = round2_(turmaMin / 60);
  const calcValue = parsedLessons.length > 0 ? round2_(totalHours * rate) : declaredValue;
  const diffValue = parsedLessons.length > 0 ? round2_(declaredValue - calcValue) : 0;

  const reqId = 'SOL-' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyyMMdd-HHmmss') + '-' + Math.floor(100 + Math.random() * 900);
  const now = nowIso_();

  // Salva NF em PDF na pasta de entrada (00_Recebidas_Sem_Lote), se enviada
  let savedNf = { id: '', url: '' };
  if (!noNfException && nfFile && nfFile.base64) {
    const semLoteFolder = DriveApp.getFolderById(cfg.pasta_sem_lote_id);
    const safeName = sanitizeFilename_(profile.name) + '_' + reqId + '_NF.pdf';
    savedNf = saveBase64File_(semLoteFolder, nfFile.base64, 'application/pdf', safeName);
  }

  // Salva Boleto/QR Code opcional
  let savedBoleto = { id: '', url: '' };
  if (body.boletoFile && body.boletoFile.base64 && body.boletoFile.name) {
    const bolFolder = DriveApp.getFolderById(cfg.pasta_boletos_id);
    const ext = getExt_(body.boletoFile.name) || 'pdf';
    const bolName = sanitizeFilename_(profile.name) + '_' + reqId + '_Boleto.' + ext;
    savedBoleto = saveBase64File_(bolFolder, body.boletoFile.base64, body.boletoFile.mimeType || 'application/pdf', bolName);
  }

  let desc = String(body.description || '').trim();
  if (!desc && parsedLessons.length > 0) {
    desc = parsedLessons.length + ' aulas (' + totalHours + 'h total: ' + indivHours + 'h Individual + ' + turmaHours + 'h Turma)';
  }

  const weekLabel = String(body.weekRef || '');
  const isRetroactive = Boolean(body.isRetroactive);
  const paymentForecast = String(body.dueDate || body.expectedPayDate || '');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const shSol = ss.getSheetByName(SH.SOLICITACOES);
  shSol.appendRow([
    reqId,
    now,
    categories.join(', '),
    profile.name,
    profile.doc,
    profile.tipo,
    weekLabel,
    isRetroactive ? 'Sim' : 'Não',
    String(body.serviceDate || ''),
    String(body.dueDate || ''),
    desc,
    declaredValue,
    calcValue,
    diffValue,
    totalHours,
    indivHours,
    turmaHours,
    parsedLessons.length,
    payMethod,
    payForm,
    pixKey,
    pixAccountType,
    pixPfReason,
    String(body.observations || '').trim(),
    String(body.contactPhone || profile.phone || '').trim(),
    savedBoleto.url,
    savedBoleto.id,
    savedNf.url,
    savedNf.id,
    noNfException ? 'Sim' : 'Não',
    noNfReason,
    noNfException ? 'Aguardando validação' : 'Não aplicável',
    String(body.email || profile.email || '').trim(),
    'Não',
    'Enviado',
    '',
    '',
    paymentForecast,
    '',
    '',
    'Pendente',
    '',
    now
  ]);

  if (parsedLessons.length > 0) {
    const shAulas = ss.getSheetByName(SH.AULAS);
    parsedLessons.forEach(function (l, i) {
      shAulas.appendRow([
        reqId + '-A' + (i + 1),
        reqId,
        profile.doc,
        profile.name,
        weekLabel,
        l.date,
        l.type,
        l.durationMin,
        l.durationHours,
        l.rate,
        l.value,
        l.obs
      ]);
    });
  }

  // Envia e-mail resumo automático para os destinatários configurados
  try {
    sendSubmissionSummaryEmail_(cfg, {
      id: reqId,
      name: profile.name,
      doc: profile.doc,
      tipo: profile.tipo,
      categories: categories,
      weekRef: weekLabel,
      isRetroactive: isRetroactive,
      dueDate: String(body.dueDate || ''),
      declaredValue: declaredValue,
      calcValue: calcValue,
      diffValue: diffValue,
      totalHours: totalHours,
      indivHours: indivHours,
      turmaHours: turmaHours,
      lessonsCount: parsedLessons.length,
      payMethod: payMethod,
      pixKey: pixKey,
      pixAccountType: pixAccountType,
      pixPfReason: pixPfReason,
      nfUrl: savedNf.url,
      noNfException: noNfException,
      noNfReason: noNfReason,
      observations: String(body.observations || '').trim()
    });
  } catch (emailErr) {
    Logger.log('Aviso: falha ao enviar e-mail de resumo: ' + emailErr);
  }

  return { ok: true, id: reqId, nfUrl: savedNf.url };
}

/* ════════════════════════════════════════════════════════════════════════════
   6. PAINEL DA EQUIPE (ADMIN TEMM + EMPRESA/COORDENADORA)
   ════════════════════════════════════════════════════════════════════════════ */
function handleGetTeamDashboard_(body) {
  const sess = requireSession_(body.token, ['admin_temm', 'empresa_coord']);
  const isAdmin = sess.role === 'admin_temm';
  const cfg = getConfigMap_();

  const requests = readTable_(SH.SOLICITACOES).map(function (r) { return formatRequestObj_(r.data); });
  const lessons = readTable_(SH.AULAS).map(function (r) { return formatLessonObj_(r.data); });
  const batches = readTable_(SH.LOTES).map(function (r) { return formatBatchObj_(r.data); });
  const history = readTable_(SH.HIST_LOTES).map(function (r) { return formatBatchHistoryObj_(r.data); });

  const lessonsByReq = {};
  lessons.forEach(function (l) {
    if (!lessonsByReq[l.requestId]) lessonsByReq[l.requestId] = [];
    lessonsByReq[l.requestId].push(l);
  });
  const histByReq = {};
  history.forEach(function (h) {
    if (!histByReq[h.requestId]) histByReq[h.requestId] = [];
    histByReq[h.requestId].push(h);
  });

  requests.forEach(function (q) {
    q.lessons = lessonsByReq[q.id] || [];
    q.batchHistory = histByReq[q.id] || [];
  });
  requests.sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
  batches.sort(function (a, b) { return String(b.paymentDate || b.createdAt).localeCompare(String(a.paymentDate || a.createdAt)); });

  const res = {
    ok: true,
    session: sess,
    requests: requests,
    batches: batches,
    batchHistory: history,
    config: isAdmin ? getAdminConfig_(cfg) : getPublicConfig_(cfg)
  };

  if (isAdmin) {
    res.requesters = readTable_(SH.SOLICITANTES).map(function (r) { return formatRequesterProfile_(r.data); });
    res.internalUsers = readTable_(SH.USUARIOS).map(function (r) {
      return {
        email: String(r.data['Email'] || ''),
        name: String(r.data['Nome'] || ''),
        role: String(r.data['Perfil'] || 'empresa_coord'),
        notifyEmail: isTrue_(r.data['Recebe Resumo Email']),
        active: isTrue_(r.data['Ativo']),
        createdAt: String(r.data['Criado Em'] || '')
      };
    });
  }

  return res;
}

function handleCoordReview_(body) {
  const sess = requireSession_(body.token, ['admin_temm', 'empresa_coord']);
  const reqId = String(body.requestId || '');
  const status = String(body.coordStatus || 'Conferido'); // Pendente | Conferido | Divergência
  const obs = String(body.coordObs || '').trim();

  const row = findById_(SH.SOLICITACOES, 'ID', reqId);
  if (!row) throw new Error('Solicitação não encontrada.');

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  setCellByName_(sh, row.headers, row.rowIndex, 'Conferência Coordenadora', status);
  setCellByName_(sh, row.headers, row.rowIndex, 'Obs Coordenadora', obs);
  setCellByName_(sh, row.headers, row.rowIndex, 'Atualizado em', nowIso_());

  return { ok: true, by: sess.name };
}

function handleUpdateRequest_(body) {
  requireSession_(body.token, ['admin_temm']);
  const reqId = String(body.requestId || '');
  const row = findById_(SH.SOLICITACOES, 'ID', reqId);
  if (!row) throw new Error('Solicitação não encontrada.');

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  if (body.status !== undefined) {
    if (VALID_STATUS.indexOf(body.status) === -1) throw new Error('Status inválido.');
    setCellByName_(sh, row.headers, row.rowIndex, 'Status', body.status);
  }
  if (body.launchedNibo !== undefined) {
    setCellByName_(sh, row.headers, row.rowIndex, 'Lançado no Nibo?', body.launchedNibo ? 'Sim' : 'Não');
  }
  if (body.paymentForecast !== undefined) {
    setCellByName_(sh, row.headers, row.rowIndex, 'Previsão Pagamento', String(body.paymentForecast));
  }
  if (body.coordStatus !== undefined) {
    setCellByName_(sh, row.headers, row.rowIndex, 'Conferência Coordenadora', String(body.coordStatus));
  }
  if (body.coordObs !== undefined) {
    setCellByName_(sh, row.headers, row.rowIndex, 'Obs Coordenadora', String(body.coordObs));
  }
  if (body.noNfApproval !== undefined) {
    setCellByName_(sh, row.headers, row.rowIndex, 'Validação Sem NF', String(body.noNfApproval));
  }
  setCellByName_(sh, row.headers, row.rowIndex, 'Atualizado em', nowIso_());
  return { ok: true };
}

/* ════════════════════════════════════════════════════════════════════════════
   7. GESTÃO DE LOTES + PASTAS NO DRIVE + HISTÓRICO COM JUSTIFICATIVA
   ════════════════════════════════════════════════════════════════════════════ */
function handleCreateBatch_(body) {
  const sess = requireSession_(body.token, ['admin_temm']);
  const name = String(body.name || '').trim();
  const paymentDate = String(body.paymentDate || '').trim();
  const weekRef = String(body.weekRef || '').trim();
  const obs = String(body.obs || '').trim();

  if (!name) throw new Error('Informe o nome do lote.');
  if (!paymentDate) throw new Error('Informe a data de pagamento do lote.');

  const cfg = getConfigMap_();
  const rootFolder = DriveApp.getFolderById(cfg.pasta_raiz_drive_id);
  const lotesParent = getOrCreateSubfolder_(rootFolder, cfg.pasta_lotes_id, 'Lotes');
  if (!cfg.pasta_lotes_id) setConfigValue_('pasta_lotes_id', lotesParent.getId());
  const folderName = sanitizeFilename_(name) + ' (' + fmtDateBr_(paymentDate).replace(/\//g, '-') + ')';
  const batchFolder = lotesParent.createFolder(folderName);

  const batchId = 'LOT-' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyyMMdd-HHmmss');
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.LOTES);
  sh.appendRow([
    batchId,
    name,
    paymentDate,
    weekRef,
    'Aberto',
    batchFolder.getId(),
    batchFolder.getUrl(),
    sess.name,
    nowIso_(),
    '',
    obs
  ]);

  return {
    ok: true,
    batch: {
      id: batchId,
      name: name,
      paymentDate: paymentDate,
      weekRef: weekRef,
      status: 'Aberto',
      folderId: batchFolder.getId(),
      folderUrl: batchFolder.getUrl()
    }
  };
}

function handleUpdateBatch_(body) {
  requireSession_(body.token, ['admin_temm']);
  const batchId = String(body.batchId || '');
  const row = findById_(SH.LOTES, 'Lote ID', batchId);
  if (!row) throw new Error('Lote não encontrado.');

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.LOTES);
  const newStatus = body.status ? String(body.status) : String(row.data['Status']);

  if (body.name) setCellByName_(sh, row.headers, row.rowIndex, 'Nome', String(body.name).trim());
  if (body.paymentDate) setCellByName_(sh, row.headers, row.rowIndex, 'Data Pagamento', String(body.paymentDate));
  if (body.obs !== undefined) setCellByName_(sh, row.headers, row.rowIndex, 'Observações', String(body.obs));
  if (body.status) {
    setCellByName_(sh, row.headers, row.rowIndex, 'Status', newStatus);
    if (newStatus === 'Fechado' || newStatus === 'Pago') {
      setCellByName_(sh, row.headers, row.rowIndex, 'Fechado Em', nowIso_());
    }
  }

  // Opcional: propagar data de pagamento ou status em massa para as solicitações do lote
  if (body.propagateDate && body.paymentDate) {
    const solSh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
    readTable_(SH.SOLICITACOES).forEach(function (r) {
      if (String(r.data['Lote ID']) === batchId) {
        setCellByName_(solSh, r.headers, r.rowIndex, 'Previsão Pagamento', String(body.paymentDate));
      }
    });
  }
  if (body.propagateRequestStatus && VALID_STATUS.indexOf(body.propagateRequestStatus) !== -1) {
    const solSh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
    readTable_(SH.SOLICITACOES).forEach(function (r) {
      if (String(r.data['Lote ID']) === batchId) {
        setCellByName_(solSh, r.headers, r.rowIndex, 'Status', body.propagateRequestStatus);
        setCellByName_(solSh, r.headers, r.rowIndex, 'Atualizado em', nowIso_());
      }
    });
  }

  return { ok: true };
}

function handleAssignBatch_(body) {
  const sess = requireSession_(body.token, ['admin_temm']);
  const reqId = String(body.requestId || '');
  const targetBatchId = String(body.targetBatchId || ''); // '' = remover do lote
  const justification = String(body.justification || '').trim();

  const reqRow = findById_(SH.SOLICITACOES, 'ID', reqId);
  if (!reqRow) throw new Error('Solicitação não encontrada.');

  const prevBatchId = String(reqRow.data['Lote ID'] || '');
  const prevBatchName = String(reqRow.data['Lote Nome'] || '');

  // Se já estava em um lote e está mudando/removendo, exige justificativa!
  if (prevBatchId && prevBatchId !== targetBatchId && !justification) {
    throw new Error('Informe uma justificativa obrigatória para alterar o lote desta solicitação.');
  }

  const cfg = getConfigMap_();
  let targetFolderId = cfg.pasta_sem_lote_id;
  let targetBatchName = '';
  let targetPaymentDate = String(reqRow.data['Previsão Pagamento'] || '');

  if (targetBatchId) {
    const batchRow = findById_(SH.LOTES, 'Lote ID', targetBatchId);
    if (!batchRow) throw new Error('Lote de destino não encontrado.');
    if (String(batchRow.data['Status']) === 'Fechado' && !body.forceClosed) {
      throw new Error('Este lote está fechado. Reabra o lote ou selecione um lote aberto.');
    }
    targetBatchName = String(batchRow.data['Nome'] || '');
    targetFolderId = String(batchRow.data['Pasta Drive ID'] || cfg.pasta_sem_lote_id);
    if (batchRow.data['Data Pagamento']) {
      targetPaymentDate = String(batchRow.data['Data Pagamento']);
    }
  }

  // Move o arquivo PDF da NF no Google Drive para a pasta do lote destino
  const nfFileId = String(reqRow.data['NF Drive ID'] || '');
  if (nfFileId && targetFolderId) {
    try {
      const file = DriveApp.getFileById(nfFileId);
      const destFolder = DriveApp.getFolderById(targetFolderId);
      file.moveTo(destFolder);
    } catch (moveErr) {
      Logger.log('Aviso ao mover NF no Drive: ' + moveErr);
    }
  }

  const shSol = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Lote ID', targetBatchId);
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Lote Nome', targetBatchName);
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Previsão Pagamento', targetPaymentDate);
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Atualizado em', nowIso_());

  // Registra no histórico de lotes sempre que houver justificativa ou troca entre lotes
  if (prevBatchId !== targetBatchId) {
    const shHist = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.HIST_LOTES);
    shHist.appendRow([
      'HST-' + Date.now(),
      nowIso_(),
      reqId,
      String(reqRow.data['Razão Social ou Nome Completo'] || ''),
      prevBatchId,
      prevBatchName || 'Sem lote',
      targetBatchId,
      targetBatchName || 'Sem lote',
      justification || 'Alocação inicial no lote',
      sess.name,
      sess.role
    ]);
  }

  return { ok: true, batchName: targetBatchName, paymentForecast: targetPaymentDate };
}

function handleUploadReceipt_(body) {
  requireSession_(body.token, ['admin_temm']);
  const reqId = String(body.requestId || '');
  const file = body.file;
  if (!file || !file.base64 || !file.name) throw new Error('Selecione o arquivo do comprovante.');

  const reqRow = findById_(SH.SOLICITACOES, 'ID', reqId);
  if (!reqRow) throw new Error('Solicitação não encontrada.');

  const cfg = getConfigMap_();
  const folder = DriveApp.getFolderById(cfg.pasta_comprovantes_id);
  const ext = getExt_(file.name) || 'pdf';
  const saved = saveBase64File_(
    folder,
    file.base64,
    file.mimeType || 'application/pdf',
    sanitizeFilename_(reqRow.data['Razão Social ou Nome Completo']) + '_' + reqId + '_Comprovante.' + ext
  );

  const shSol = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Comprovante URL', saved.url);
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Comprovante Drive ID', saved.id);
  if (body.markPaid !== false) {
    setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Status', 'Pago');
  }
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Atualizado em', nowIso_());

  return { ok: true, receiptUrl: saved.url };
}

/* ════════════════════════════════════════════════════════════════════════════
   8. ADMIN: USUÁRIOS INTERNOS, SOLICITANTES E CONFIGURAÇÕES
   ════════════════════════════════════════════════════════════════════════════ */
function handleSaveInternalUser_(body) {
  requireSession_(body.token, ['admin_temm']);
  const email = String(body.email || '').trim().toLowerCase();
  const name = String(body.name || '').trim();
  const role = String(body.role || 'empresa_coord') === 'admin_temm' ? 'admin_temm' : 'empresa_coord';
  const pin = String(body.pin || '').trim();
  const notifyEmail = Boolean(body.notifyEmail);
  const active = body.active !== false;

  if (!email || email.indexOf('@') === -1) throw new Error('E-mail inválido.');
  if (!name) throw new Error('Informe o nome.');

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.USUARIOS);
  const rows = readTable_(SH.USUARIOS);
  const existing = rows.find(function (r) {
    return String(r.data['Email'] || '').trim().toLowerCase() === email;
  });

  if (existing) {
    setCellByName_(sh, existing.headers, existing.rowIndex, 'Nome', name);
    setCellByName_(sh, existing.headers, existing.rowIndex, 'Perfil', role);
    if (pin.length >= 4) {
      setCellByName_(sh, existing.headers, existing.rowIndex, 'PIN Hash', hashPin_(pin));
    }
    setCellByName_(sh, existing.headers, existing.rowIndex, 'Recebe Resumo Email', notifyEmail);
    setCellByName_(sh, existing.headers, existing.rowIndex, 'Ativo', active);
  } else {
    if (pin.length < 4) throw new Error('Defina um PIN de pelo menos 4 caracteres para o novo usuário.');
    sh.appendRow([email, name, role, hashPin_(pin), notifyEmail, active, nowIso_()]);
  }
  return { ok: true };
}

function handleDeleteInternalUser_(body) {
  const sess = requireSession_(body.token, ['admin_temm']);
  const email = String(body.email || '').trim().toLowerCase();
  if (email === sess.email) throw new Error('Você não pode excluir o próprio usuário logado.');

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.USUARIOS);
  const rows = readTable_(SH.USUARIOS);
  const existing = rows.find(function (r) {
    return String(r.data['Email'] || '').trim().toLowerCase() === email;
  });
  if (!existing) throw new Error('Usuário não encontrado.');
  sh.deleteRow(existing.rowIndex);
  return { ok: true };
}

function handleAdminUpdateRequester_(body) {
  requireSession_(body.token, ['admin_temm']);
  const doc = onlyDigits_(body.doc);
  const row = findRequesterRow_(doc);
  if (!row) throw new Error('Solicitante não encontrado.');

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITANTES);
  if (body.name) setCellByName_(sh, row.headers, row.rowIndex, 'Razão Social ou Nome Completo', String(body.name).trim());
  if (body.tipo) setCellByName_(sh, row.headers, row.rowIndex, 'Tipo', body.tipo === 'fornecedor' ? 'fornecedor' : 'teacher');
  if (body.hourlyRate !== undefined) setCellByName_(sh, row.headers, row.rowIndex, 'Valor Hora', Number(body.hourlyRate || 0));
  if (body.rateLocked !== undefined) setCellByName_(sh, row.headers, row.rowIndex, 'Valor Hora Travado', Boolean(body.rateLocked));
  if (body.active !== undefined) setCellByName_(sh, row.headers, row.rowIndex, 'Ativo', Boolean(body.active));
  if (body.resetPin && String(body.resetPin).trim().length >= 4) {
    setCellByName_(sh, row.headers, row.rowIndex, 'PIN Hash', hashPin_(body.resetPin));
  }
  setCellByName_(sh, row.headers, row.rowIndex, 'Atualizado Em', nowIso_());
  return { ok: true };
}

function handleSaveConfig_(body) {
  requireSession_(body.token, ['admin_temm']);
  const updates = body.config || {};

  if (Array.isArray(updates.categories)) {
    setConfigValue_('categorias_json', JSON.stringify(updates.categories.map(String).filter(Boolean)));
  }
  if (Array.isArray(updates.payMethods)) {
    setConfigValue_('meios_pagamento_json', JSON.stringify(updates.payMethods.map(String).filter(Boolean)));
  }
  if (Array.isArray(updates.payForms)) {
    setConfigValue_('formas_pagamento_json', JSON.stringify(updates.payForms.map(String).filter(Boolean)));
  }
  if (updates.notifyEmailActive !== undefined) {
    setConfigValue_('notificar_email_ativo', updates.notifyEmailActive ? 'true' : 'false');
  }
  if (updates.notifyEmails !== undefined) {
    setConfigValue_('emails_notificacao', String(updates.notifyEmails).trim());
  }
  if (updates.lockHourlyRate !== undefined) {
    setConfigValue_('trava_valor_hora_teacher', updates.lockHourlyRate ? 'true' : 'false');
  }
  if (updates.companyName !== undefined) {
    setConfigValue_('nome_empresa', String(updates.companyName).trim());
  }
  if (updates.rootDriveFolderId !== undefined && String(updates.rootDriveFolderId).trim()) {
    setConfigValue_('pasta_raiz_drive_id', String(updates.rootDriveFolderId).trim());
  }

  return { ok: true, config: getAdminConfig_(getConfigMap_()) };
}

/* ════════════════════════════════════════════════════════════════════════════
   9. E-MAIL AUTOMÁTICO DE RESUMO AO ENVIAR SOLICITAÇÃO
   ════════════════════════════════════════════════════════════════════════════ */
function sendSubmissionSummaryEmail_(cfg, info) {
  if (!isTrue_(cfg.notificar_email_ativo)) return;

  const recipientsSet = {};
  String(cfg.emails_notificacao || '').split(/[,;\s]+/).forEach(function (e) {
    const clean = e.trim().toLowerCase();
    if (clean && clean.indexOf('@') !== -1) recipientsSet[clean] = true;
  });

  readTable_(SH.USUARIOS).forEach(function (r) {
    if (isTrue_(r.data['Ativo']) && isTrue_(r.data['Recebe Resumo Email'])) {
      const clean = String(r.data['Email'] || '').trim().toLowerCase();
      if (clean && clean.indexOf('@') !== -1) recipientsSet[clean] = true;
    }
  });

  const recipients = Object.keys(recipientsSet);
  if (!recipients.length) return;

  const hasDiff = Math.abs(info.diffValue || 0) >= 0.02;
  const subject = '[Portal Pagamentos] Nova solicitação: ' + info.name + ' · ' + fmtMoney_(info.declaredValue) + (info.noNfException ? ' ⚠ SEM NF (EXCEÇÃO)' : '') + (hasDiff ? ' ⚠ DIVERGÊNCIA' : '');

  const html = '' +
    '<div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;color:#10233e;border:1px solid #dce6ef;border-radius:14px;overflow:hidden;">' +
      '<div style="background:#071a34;color:#ffffff;padding:20px 24px;">' +
        '<div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#00cdd4;font-weight:bold;">TEMM GESTÃO · PORTAL DE PAGAMENTOS</div>' +
        '<h2 style="margin:6px 0 0;font-size:20px;">Nova Solicitação Recebida</h2>' +
      '</div>' +
      '<div style="padding:22px 24px;background:#ffffff;">' +
        (info.noNfException ? '<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:12px 14px;margin-bottom:14px;color:#92400e;font-size:13px;"><strong>⚠ Solicitação enviada SEM Nota Fiscal (Exceção)</strong><br>Aguardando validação/liberação do financeiro.' + (info.noNfReason ? '<br>Motivo: ' + info.noNfReason : '') + '</div>' : '') +
        '<p style="margin:0 0 14px;font-size:14px;">Uma nova solicitação foi registrada no portal:</p>' +
        '<table style="width:100%;border-collapse:collapse;font-size:13.5px;">' +
          '<tr><td style="padding:7px 0;color:#64748b;width:42%;">Protocolo</td><td style="padding:7px 0;font-weight:bold;">' + info.id + '</td></tr>' +
          '<tr><td style="padding:7px 0;color:#64748b;">Solicitante</td><td style="padding:7px 0;font-weight:bold;">' + info.name + ' (' + info.doc + ')</td></tr>' +
          '<tr><td style="padding:7px 0;color:#64748b;">Perfil / Categorias</td><td style="padding:7px 0;">' + (info.tipo === 'teacher' ? 'Teacher' : 'Fornecedor') + ' · ' + info.categories.join(', ') + '</td></tr>' +
          (info.weekRef ? '<tr><td style="padding:7px 0;color:#64748b;">Semana de Referência</td><td style="padding:7px 0;">' + info.weekRef + (info.isRetroactive ? ' <strong style="color:#b45309;">(Semana Anterior / Retroativa)</strong>' : '') + '</td></tr>' : '') +
          '<tr><td style="padding:7px 0;color:#64748b;">Vencimento / Previsão</td><td style="padding:7px 0;">' + fmtDateBr_(info.dueDate) + '</td></tr>' +
          '<tr><td style="padding:7px 0;color:#64748b;">Valor Informado</td><td style="padding:7px 0;font-weight:bold;font-size:15px;color:#1559e8;">' + fmtMoney_(info.declaredValue) + '</td></tr>' +
          (info.lessonsCount > 0 ?
            '<tr><td style="padding:7px 0;color:#64748b;">Aulas Lançadas</td><td style="padding:7px 0;">' + info.lessonsCount + ' aulas (' + info.totalHours + 'h total · ' + info.indivHours + 'h Indiv. / ' + info.turmaHours + 'h Turma)</td></tr>' +
            '<tr><td style="padding:7px 0;color:#64748b;">Valor Calculado</td><td style="padding:7px 0;font-weight:bold;color:' + (hasDiff ? '#e11d48' : '#059669') + ';">' + fmtMoney_(info.calcValue) + (hasDiff ? ' (Divergência: ' + fmtMoney_(info.diffValue) + ')' : ' (Confere ✓)') + '</td></tr>'
          : '') +
          '<tr><td style="padding:7px 0;color:#64748b;">Pagamento / PIX</td><td style="padding:7px 0;">' + info.payMethod + ' · ' + info.pixKey + ' <strong>(Conta ' + info.pixAccountType + ')</strong>' + (info.pixAccountType === 'PF' ? '<br><span style="color:#b45309;">Justificativa PF: ' + info.pixPfReason + '</span>' : '') + '</td></tr>' +
          (info.observations ? '<tr><td style="padding:7px 0;color:#64748b;">Observações</td><td style="padding:7px 0;">' + info.observations + '</td></tr>' : '') +
        '</table>' +
        (info.nfUrl ? '<div style="margin-top:20px;"><a href="' + info.nfUrl + '" style="display:inline-block;background:#1559e8;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:bold;font-size:13px;">Abrir Nota Fiscal (PDF no Drive) ↗</a></div>' : '') +
      '</div>' +
    '</div>';

  MailApp.sendEmail({
    to: recipients.join(','),
    subject: subject,
    htmlBody: html
  });
}

/* ════════════════════════════════════════════════════════════════════════════
   10. HELPERS DE PLANILHA E DRIVE
   ════════════════════════════════════════════════════════════════════════════ */
function saveBase64File_(folder, base64Data, mimeType, filename) {
  const cleanB64 = String(base64Data).replace(/^data:[^;]+;base64,/, '');
  const bytes = Utilities.base64Decode(cleanB64);
  const blob = Utilities.newBlob(bytes, mimeType, filename);
  const file = folder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    // Em alguns domínios Google Workspace o compartilhamento público pode ser restrito
  }
  return { id: file.getId(), url: file.getUrl() };
}

function sanitizeFilename_(s) {
  return String(s || 'arquivo')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

function getExt_(filename) {
  const m = String(filename || '').match(/\.([a-zA-Z0-9]+)$/);
  return m ? m[1].toLowerCase() : '';
}

function round2_(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function isTrue_(v) {
  if (v === true) return true;
  const s = String(v || '').trim().toLowerCase();
  return s === 'true' || s === 'sim' || s === '1';
}

function readTable_(sheetName) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return [];
  const values = sh.getDataRange().getValues();
  const headers = values[0].map(String);
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = values[i][c];
    }
    rows.push({ rowIndex: i + 1, headers: headers, data: obj });
  }
  return rows;
}

function findById_(sheetName, idCol, idVal) {
  const rows = readTable_(sheetName);
  return rows.find(function (r) { return String(r.data[idCol]) === String(idVal); }) || null;
}

function findRequesterRow_(doc) {
  const clean = onlyDigits_(doc);
  const rows = readTable_(SH.SOLICITANTES);
  return rows.find(function (r) { return onlyDigits_(r.data['CNPJ ou CPF']) === clean; }) || null;
}

function setCellByName_(sh, headers, rowIndex, colName, value) {
  const idx = headers.indexOf(colName);
  if (idx !== -1) sh.getRange(rowIndex, idx + 1).setValue(value);
}

function getConfigMap_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.CONFIG);
  const map = Object.assign({}, DEFAULT_CONFIG);
  if (!sh || sh.getLastRow() < 2) return map;
  const vals = sh.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    const k = String(vals[i][0] || '').trim();
    if (k) map[k] = String(vals[i][1] === undefined ? '' : vals[i][1]);
  }
  return map;
}

function setConfigValue_(key, value) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.CONFIG);
  const vals = sh.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    if (String(vals[i][0]).trim() === key) {
      sh.getRange(i + 1, 2).setValue(String(value));
      return;
    }
  }
  sh.appendRow([key, String(value)]);
}

function safeParseJson_(s, fallback) {
  try { return JSON.parse(s); } catch (e) { return fallback; }
}

function getPublicConfig_(cfg) {
  return {
    companyName: cfg.nome_empresa || DEFAULT_CONFIG.nome_empresa,
    categories: safeParseJson_(cfg.categorias_json, JSON.parse(DEFAULT_CONFIG.categorias_json)),
    payMethods: safeParseJson_(cfg.meios_pagamento_json, JSON.parse(DEFAULT_CONFIG.meios_pagamento_json)),
    payForms: safeParseJson_(cfg.formas_pagamento_json, JSON.parse(DEFAULT_CONFIG.formas_pagamento_json)),
    lockHourlyRate: isTrue_(cfg.trava_valor_hora_teacher),
    pixPjAlert: cfg.alerta_pix_pj || DEFAULT_CONFIG.alerta_pix_pj
  };
}

function getAdminConfig_(cfg) {
  return Object.assign(getPublicConfig_(cfg), {
    notifyEmailActive: isTrue_(cfg.notificar_email_ativo),
    notifyEmails: cfg.emails_notificacao || '',
    rootDriveFolderId: cfg.pasta_raiz_drive_id || ''
  });
}

function formatRequesterProfile_(d) {
  return {
    doc: onlyDigits_(d['CNPJ ou CPF']),
    tipo: String(d['Tipo'] || 'teacher'),
    name: String(d['Razão Social ou Nome Completo'] || ''),
    email: String(d['Email'] || ''),
    phone: String(d['Telefone DDD'] || ''),
    pixKey: String(d['Chave PIX'] || ''),
    pixAccountType: String(d['Tipo Conta PIX'] || 'PJ'),
    pixPfReason: String(d['Justificativa PIX PF'] || ''),
    defaultPayMethod: String(d['Meio Pagamento Padrão'] || 'PIX'),
    defaultPayForm: String(d['Forma Pagamento Padrão'] || 'Quarta-feira (Padrão Semanal)'),
    hourlyRate: Number(d['Valor Hora'] || 0),
    rateLocked: isTrue_(d['Valor Hora Travado']),
    active: isTrue_(d['Ativo'])
  };
}

function formatRequestObj_(d) {
  return {
    id: String(d['ID'] || ''),
    createdAt: String(d['Carimbo de data/hora'] || ''),
    categories: String(d['Categoria'] || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean),
    requesterName: String(d['Razão Social ou Nome Completo'] || ''),
    doc: onlyDigits_(d['CNPJ ou CPF']),
    requesterType: String(d['Tipo Solicitante'] || 'teacher'),
    weekRef: String(d['Semana Referência'] || ''),
    isRetroactive: isTrue_(d['Semana Retroativa?']),
    serviceDate: String(d['Data do Serviço ou Pedido'] || ''),
    dueDate: String(d['Data de Vencimento / Pagar até'] || ''),
    description: String(d['Descrição do Serviço'] || ''),
    declaredValue: Number(d['Valor'] || 0),
    calcValue: Number(d['Valor Calculado Aulas'] || 0),
    diffValue: Number(d['Divergência'] || 0),
    totalHours: Number(d['Total Horas'] || 0),
    indivHours: Number(d['Horas Individual'] || 0),
    turmaHours: Number(d['Horas Turma'] || 0),
    lessonsCount: Number(d['Qtd Aulas'] || 0),
    payMethod: String(d['Meio de Pagamento'] || ''),
    payForm: String(d['Forma de Pagamento'] || ''),
    pixKey: String(d['Chave PIX'] || ''),
    pixAccountType: String(d['Tipo Conta PIX'] || 'PJ'),
    pixPfReason: String(d['Justificativa PIX PF'] || ''),
    observations: String(d['Observações'] || ''),
    contactPhone: String(d['Contato para eventuais dúvidas'] || ''),
    boletoUrl: String(d['Anexo Boleto ou PIX QR Code'] || ''),
    nfUrl: String(d['Nota Fiscal - Anexar aqui:'] || ''),
    noNfException: isTrue_(d['Sem NF (Exceção)?']),
    noNfReason: String(d['Motivo Sem NF'] || ''),
    noNfApproval: String(d['Validação Sem NF'] || (isTrue_(d['Sem NF (Exceção)?']) ? 'Aguardando validação' : 'Não aplicável')),
    email: String(d['Endereço de e-mail'] || ''),
    launchedNibo: isTrue_(d['Lançado no Nibo?']),
    status: String(d['Status'] || 'Enviado'),
    batchId: String(d['Lote ID'] || ''),
    batchName: String(d['Lote Nome'] || ''),
    paymentForecast: String(d['Previsão Pagamento'] || ''),
    receiptUrl: String(d['Comprovante URL'] || ''),
    coordStatus: String(d['Conferência Coordenadora'] || 'Pendente'),
    coordObs: String(d['Obs Coordenadora'] || ''),
    updatedAt: String(d['Atualizado em'] || '')
  };
}

function formatLessonObj_(d) {
  return {
    id: String(d['Aula ID'] || ''),
    requestId: String(d['Solicitacao ID'] || ''),
    date: String(d['Data Aula'] || ''),
    type: String(d['Tipo'] || 'Turma'),
    durationMin: Number(d['Duração (min)'] || 60),
    durationHours: Number(d['Duração (h)'] || 1),
    rate: Number(d['Valor Hora'] || 0),
    value: Number(d['Valor Calculado'] || 0),
    obs: String(d['Observação'] || '')
  };
}

function formatBatchObj_(d) {
  return {
    id: String(d['Lote ID'] || ''),
    name: String(d['Nome'] || ''),
    paymentDate: String(d['Data Pagamento'] || ''),
    weekRef: String(d['Semana Referência'] || ''),
    status: String(d['Status'] || 'Aberto'),
    folderId: String(d['Pasta Drive ID'] || ''),
    folderUrl: String(d['Pasta Drive URL'] || ''),
    createdBy: String(d['Criado Por'] || ''),
    createdAt: String(d['Criado Em'] || ''),
    closedAt: String(d['Fechado Em'] || ''),
    obs: String(d['Observações'] || '')
  };
}

function formatBatchHistoryObj_(d) {
  return {
    id: String(d['Hist ID'] || ''),
    date: String(d['Data/Hora'] || ''),
    requestId: String(d['Solicitacao ID'] || ''),
    requesterName: String(d['Solicitante'] || ''),
    prevBatchId: String(d['Lote Anterior ID'] || ''),
    prevBatchName: String(d['Lote Anterior Nome'] || ''),
    newBatchId: String(d['Lote Novo ID'] || ''),
    newBatchName: String(d['Lote Novo Nome'] || ''),
    justification: String(d['Justificativa'] || ''),
    by: String(d['Responsável'] || ''),
    role: String(d['Perfil'] || '')
  };
}
