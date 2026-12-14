/**
 * ============================================================================
 * TEMM GESTÃO — PORTAL DE PAGAMENTOS (AMANDA ARRIGO TEACHER)
 * Backend Google Apps Script (Custo Zero: Sheets + Drive + Gmail/MailApp)
 * ============================================================================
 *
 * ROADMAP DE INTEGRAÇÃO REGISTRADO:
 * - Envio de resumo estruturado + PDF da NF para o Nibo: a integração definitiva
 *   de disparo de e-mails será conectada ao Brevo (API/SMTP) em uma próxima etapa.
 *   As colunas de controle ("Email Nibo Enviado?" / "Email Nibo Enviado Em") e as
 *   ações exclusivas do Admin Master já ficam preparadas no portal.
 *
 * COMO IMPLANTAR / ATUALIZAR:
 * 1. Abra sua Planilha Google → Extensões → Apps Script.
 * 2. Cole todo este arquivo em Code.gs e ajuste INITIAL_ADMIN_* abaixo.
 * 3. Execute a função `setupPlanilhaInicial` (garante todas as abas, colunas
 *    novas sem apagar dados existentes, e as subpastas no Drive).
 * 4. Implantar → Nova implantação (ou Gerenciar implantações → Editar → Nova versão):
 *      - Tipo: App da Web
 *      - Executar como: Eu
 *      - Quem pode acessar: Qualquer pessoa
 * 5. Copie a URL `/exec` e cole em `DEFAULT_API_URL` no arquivo
 *    `temmgestao/amandaarrigoteacher/index.html` para ficar online em qualquer navegador.
 */

/* ════════════════════════════════════════════════════════════════════════════
   CONFIGURAÇÃO INICIAL (usada na 1ª execução de setupPlanilhaInicial)
   ════════════════════════════════════════════════════════════════════════════ */
const INITIAL_ADMIN_EMAIL = 'regis.sousa@temmgestao.com';
const INITIAL_ADMIN_NAME  = 'Regis Sousa — Temm Gestão';
const INITIAL_ADMIN_PIN   = '1234'; // Troque pelo painel após o 1º login
const ROOT_FOLDER_NAME    = 'Temm Gestao - Portal de Pagamentos';
const TOKEN_TTL_SECONDS   = 21600; // 6 horas
const CACHE_TTL_SECONDS   = 300;   // 5 minutos em CacheService (RAM do Apps Script)

const SH = {
  SOLICITACOES: 'Solicitacoes',
  AULAS:        'Aulas',
  LOTES:        'Lotes',
  HIST_LOTES:   'Historico_Lotes',
  SOLICITANTES: 'Solicitantes',
  USUARIOS:     'Usuarios_Internos',
  CONFIG:       'Configuracoes',
  FILA_EMAILS:  'Fila_Emails'
};

const TEXT_COLS_ = {
  'CNPJ ou CPF': true,
  'CPF CNPJ Vinculado': true,
  'Chave PIX': true,
  'Chave PIX Anterior': true,
  'Telefone DDD': true,
  'Contato para eventuais dúvidas': true,
  'Data do Serviço ou Pedido': true,
  'Data de Vencimento / Pagar até': true,
  'Previsão Pagamento': true,
  'Quarta Original Prevista': true,
  'Data Pagamento': true,
  'Data Aula': true,
};

// Cache em RAM durante a mesma execução HTTP (evita ler a mesma aba 2x)
let EXEC_CACHE_ = {};
function resetExecCache_() { EXEC_CACHE_ = {}; }

const VALID_STATUS = ['Enviado', 'Em conferência', 'Lançado', 'Agendado', 'Pago'];

const DEFAULT_EMAIL_PREFS = {
  onReceived: true,
  onReviewed: true,
  onScheduled: true,
  onPaid: true
};

const DEFAULT_PERMS = {
  canCoordView: false,
  verSolicitacoes: false,
  conferirAulas: false,
  verLotes: false,
  verPagamentos: false,
  verComprovantes: false
};

const DEFAULT_CONFIG = {
  nome_empresa: 'Temm Gestão · Portal de Pagamentos',
  pasta_raiz_drive_id: '',
  pasta_lotes_id: '',
  pasta_sem_lote_id: '',
  pasta_comprovantes_id: '',
  pasta_boletos_id: '',
  notificar_email_ativo: 'true',
  envio_email_assincrono: 'true',
  emails_notificacao: INITIAL_ADMIN_EMAIL,
  email_destino_nibo: '',
  provedor_email_nibo: 'brevo',
  brevo_sender_email: INITIAL_ADMIN_EMAIL,
  brevo_sender_name: 'Temm Gestão · Portal de Pagamentos',
  whatsapp_suporte: '5511999999999',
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
  cargos_solicitante_json: JSON.stringify([
    'Teacher',
    'Fornecedor'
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

const SOLICITACOES_HEADERS_ = [
  'ID',
  'Carimbo de data/hora',
  'Categoria',
  'Razão Social ou Nome Completo',
  'CNPJ ou CPF',
  'Tipo Solicitante',
  'Semana Referência',
  'Mês Referência',
  'Semana Retroativa?',
  'Quarta Original Prevista',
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
  'PIX Alterado?',
  'Chave PIX Anterior',
  'PIX Alterado Em',
  'PIX Validado?',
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
  'Criado Por Admin',
  'Atualizado em',
  'Cargo Solicitante',
  'Valor Individual',
  'Valor Turma',
  'Itens Extras JSON',
  'Valor Extras',
  'Evidencia URL',
  'Evidencia Drive ID',
  'Evidencia Nome',
  'Email Nibo Enviado?',
  'Email Nibo Enviado Em'
];

/* ════════════════════════════════════════════════════════════════════════════
   1. SETUP INICIAL / MIGRAÇÃO SEGURA DE COLUNAS, PASTAS E GATILHO DE E-MAILS
   ════════════════════════════════════════════════════════════════════════════ */
function setupPlanilhaInicial() {
  resetExecCache_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  ensureSheet_(ss, SH.SOLICITACOES, SOLICITACOES_HEADERS_);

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
    'Observações',
    'Pasta Comprovantes ID',
    'Pasta Comprovantes URL'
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
    'Trocar PIN?',
    'Email',
    'Telefone DDD',
    'Chave PIX',
    'Tipo Conta PIX',
    'Justificativa PIX PF',
    'Chave PIX Anterior',
    'PIX Alterado Em',
    'PIX Alterado Pendente?',
    'Meio Pagamento Padrão',
    'Forma Pagamento Padrão',
    'Valor Hora',
    'Valor Hora Travado',
    'Prefs Email JSON',
    'Permissoes JSON',
    'Ativo',
    'Criado Em',
    'Atualizado Em',
    'Cargo',
    'Cargo Gerencial'
  ]);

  ensureSheet_(ss, SH.USUARIOS, [
    'Email',
    'Nome',
    'Perfil',
    'PIN Hash',
    'Trocar PIN?',
    'Permissoes JSON',
    'CPF CNPJ Vinculado',
    'Recebe Resumo Email',
    'Ativo',
    'Criado Em'
  ]);

  ensureSheet_(ss, SH.CONFIG, ['Chave', 'Valor']);

  ensureSheet_(ss, SH.FILA_EMAILS, [
    'Email ID',
    'Criado Em',
    'Para',
    'Assunto',
    'HTML',
    'Status',
    'Tentativas',
    'Erro',
    'Enviado Em'
  ]);

  // Estrutura de pastas no Google Drive (cada lote dentro de Lotes/ e Comprovantes de Pagamentos/)
  invalidateAllCaches_();
  const cfg = getConfigMap_();
  let rootFolder;
  if (cfg.pasta_raiz_drive_id) {
    try { rootFolder = DriveApp.getFolderById(cfg.pasta_raiz_drive_id); } catch (e) { rootFolder = null; }
  }
  if (!rootFolder) {
    rootFolder = DriveApp.createFolder(ROOT_FOLDER_NAME);
  }

  const subLotes   = getOrCreateSubfolder_(rootFolder, cfg.pasta_lotes_id, 'Lotes');
  const subSemLote = getOrCreateSubfolder_(rootFolder, cfg.pasta_sem_lote_id, '00_Recebidas_Sem_Lote');
  const subComp    = getOrCreateSubfolder_(rootFolder, cfg.pasta_comprovantes_id, 'Comprovantes de Pagamentos');
  const subBol     = getOrCreateSubfolder_(rootFolder, cfg.pasta_boletos_id, '02_Boletos_e_QR_Codes');

  const cfgPatch = {
    pasta_raiz_drive_id: rootFolder.getId(),
    pasta_lotes_id: subLotes.getId(),
    pasta_sem_lote_id: subSemLote.getId(),
    pasta_comprovantes_id: subComp.getId(),
    pasta_boletos_id: subBol.getId()
  };

  Object.keys(DEFAULT_CONFIG).forEach(function (k) {
    if (cfg[k] === undefined || cfg[k] === '') {
      if (!cfgPatch[k]) cfgPatch[k] = DEFAULT_CONFIG[k];
    }
  });
  setConfigValuesBatch_(cfgPatch);

  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('PIN_SALT')) {
    props.setProperty('PIN_SALT', Utilities.getUuid());
  }

  const usersSheet = ss.getSheetByName(SH.USUARIOS);
  if (usersSheet.getLastRow() < 2) {
    const fullPerms = JSON.stringify({
      canCoordView: true, verSolicitacoes: true, conferirAulas: true,
      verLotes: true, verPagamentos: true, verComprovantes: true
    });
    appendObjRow_(usersSheet, {
      'Email': INITIAL_ADMIN_EMAIL.toLowerCase(),
      'Nome': INITIAL_ADMIN_NAME,
      'Perfil': 'admin_temm',
      'PIN Hash': hashPin_(INITIAL_ADMIN_PIN),
      'Trocar PIN?': false,
      'Permissoes JSON': fullPerms,
      'CPF CNPJ Vinculado': '',
      'Recebe Resumo Email': true,
      'Ativo': true,
      'Criado Em': nowIso_()
    });
    invalidateCache_(SH.USUARIOS);
  }

  // Instala gatilho automático de 1 minuto para envio assíncrono de e-mails sem travar os cliques
  ensureEmailQueueTrigger_();

  invalidateAllCaches_();
  Logger.log('Setup concluído! Pasta raiz: ' + rootFolder.getUrl() + ' | Lotes: ' + subLotes.getUrl());
}

/**
 * Instala (sem duplicar) o gatilho de tempo de 1 minuto para processar a fila de e-mails.
 */
function ensureEmailQueueTrigger_() {
  const props = PropertiesService.getScriptProperties();
  try {
    const triggers = ScriptApp.getProjectTriggers();
    let exists = false;
    triggers.forEach(function (t) {
      if (t.getHandlerFunction() === 'processarFilaEmails') {
        if (!exists) exists = true;
        else ScriptApp.deleteTrigger(t);
      }
    });
    if (!exists) {
      ScriptApp.newTrigger('processarFilaEmails').timeBased().everyMinutes(1).create();
    }
    props.setProperty('EMAIL_QUEUE_TRIGGER_READY', 'true');
  } catch (e) {
    props.setProperty('EMAIL_QUEUE_TRIGGER_READY', 'false');
    Logger.log('Aviso gatilho de fila de e-mails (usará envio imediato): ' + e);
  }
}

/**
 * Cria a aba ou adiciona apenas colunas novas que ainda não existam na linha 1
 * (preserva 100% dos dados existentes quando você atualiza o Code.gs!).
 */
function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length)
      .setValues([headers])
      .setFontWeight('bold')
      .setBackground('#071a34')
      .setFontColor('#ffffff');
    sh.setFrozenRows(1);
    return sh;
  }
  const existing = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const toAdd = headers.filter(function (h) { return existing.indexOf(h) === -1; });
  if (toAdd.length) {
    const startCol = sh.getLastColumn() + 1;
    sh.getRange(1, startCol, 1, toAdd.length)
      .setValues([toAdd])
      .setFontWeight('bold')
      .setBackground('#071a34')
      .setFontColor('#ffffff');
  }
  return sh;
}

function appendObjRow_(sh, obj) {
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const nextRow = sh.getLastRow() + 1;
  const row = headers.map(function (h) {
    const v = obj[h] !== undefined ? obj[h] : '';
    return TEXT_COLS_[h] ? String(v === null ? '' : v) : v;
  });
  const formats = headers.map(function (h) { return TEXT_COLS_[h] ? '@' : 'General'; });
  const range = sh.getRange(nextRow, 1, 1, headers.length);
  range.setNumberFormats([formats]);
  range.setValues([row]);
  return { rowIndex: nextRow, headers: headers, data: obj };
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
  resetExecCache_();
  try {
    const action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'ping';
    if (action === 'ping') {
      return jsonOut_({
        ok: true,
        service: 'Temm Gestão — Portal de Pagamentos',
        publicConfig: getPublicConfig_(getConfigMap_())
      });
    }
    return jsonOut_({ ok: false, error: 'Use POST para ações autenticadas.' });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  resetExecCache_();
  const lock = LockService.getScriptLock();
  let acquired = false;
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '');

    const isMutation = [
      'registerRequester', 'updateRequesterProfile', 'changeOwnPin',
      'submitRequest', 'adminSubmitRequest', 'updateRequest', 'validatePixChange',
      'approveNoNf', 'sendNiboEmail', 'sendNiboEmailsPending',
      'createBatch', 'updateBatch', 'assignBatch', 'assignBatchBulk', 'uploadReceipt',
      'linkBatchReceipts', 'saveInternalUser', 'deleteInternalUser', 'adminUpdateRequester',
      'adminResetRequesterPin', 'saveConfig', 'coordReview', 'processEmailQueueNow'
    ].indexOf(action) !== -1;

    if (isMutation) {
      acquired = lock.tryLock(25000);
      if (!acquired) return jsonOut_({ ok: false, error: 'Servidor ocupado. Tente novamente em instantes.' });
    }

    switch (action) {
      /* Público / Autenticação */
      case 'getPublicConfig':        return jsonOut_({ ok: true, config: getPublicConfig_(getConfigMap_()) });
      case 'loginRequester':         return jsonOut_(handleLoginRequester_(body));
      case 'registerRequester':      return jsonOut_(handleRegisterRequester_(body));
      case 'loginInternal':          return jsonOut_(handleLoginInternal_(body));
      case 'validateSession':        return jsonOut_(handleValidateSession_(body));
      case 'changeOwnPin':           return jsonOut_(handleChangeOwnPin_(body));

      /* Solicitante (incluindo Coordenadora que também envia solicitações) */
      case 'getRequesterDashboard':  return jsonOut_(handleGetRequesterDashboard_(body));
      case 'updateRequesterProfile': return jsonOut_(handleUpdateRequesterProfile_(body));
      case 'submitRequest':          return jsonOut_(handleSubmitRequest_(body));

      /* Equipe (Admin Temm + Coordenadora / Solicitante com permissão Coord) */
      case 'getTeamDashboard':       return jsonOut_(handleGetTeamDashboard_(body));
      case 'coordReview':            return jsonOut_(handleCoordReview_(body));
      case 'approveNoNf':            return jsonOut_(handleApproveNoNf_(body));

      /* Exclusivo Admin Temm */
      case 'adminSubmitRequest':     return jsonOut_(handleAdminSubmitRequest_(body));
      case 'updateRequest':          return jsonOut_(handleUpdateRequest_(body));
      case 'validatePixChange':      return jsonOut_(handleValidatePixChange_(body));
      case 'sendNiboEmail':          return jsonOut_(handleSendNiboEmail_(body));
      case 'sendNiboEmailsPending':  return jsonOut_(handleSendNiboEmailsPending_(body));
      case 'createBatch':            return jsonOut_(handleCreateBatch_(body));
      case 'updateBatch':            return jsonOut_(handleUpdateBatch_(body));
      case 'assignBatch':            return jsonOut_(handleAssignBatch_(body));
      case 'assignBatchBulk':        return jsonOut_(handleAssignBatchBulk_(body));
      case 'uploadReceipt':          return jsonOut_(handleUploadReceipt_(body));
      case 'listBatchReceiptFiles':  return jsonOut_(handleListBatchReceiptFiles_(body));
      case 'linkBatchReceipts':      return jsonOut_(handleLinkBatchReceipts_(body));
      case 'saveInternalUser':       return jsonOut_(handleSaveInternalUser_(body));
      case 'deleteInternalUser':     return jsonOut_(handleDeleteInternalUser_(body));
      case 'adminUpdateRequester':   return jsonOut_(handleAdminUpdateRequester_(body));
      case 'adminResetRequesterPin': return jsonOut_(handleAdminResetRequesterPin_(body));
      case 'saveConfig':             return jsonOut_(handleSaveConfig_(body));
      case 'processEmailQueueNow':   return jsonOut_(handleProcessEmailQueueNow_(body));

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
  CacheService.getScriptCache().put('sess_' + String(token), raw, TOKEN_TTL_SECONDS);
  if (allowedRoles && allowedRoles.indexOf(sess.role) === -1) {
    throw new Error('Sem permissão para executar esta ação.');
  }
  return sess;
}

function requireTeamAccess_(token, permKey) {
  const sess = requireSession_(token);
  if (sess.role === 'admin_temm') return sess;
  const perms = sess.permissions || {};
  if (sess.role === 'empresa_coord' || sess.role === 'empresa_socia' || perms.canCoordView) {
    if (!permKey || perms[permKey]) return sess;
  }
  throw new Error('Sem permissão para acessar esta área.');
}

function onlyDigits_(s) { return String(s || '').replace(/\D/g, ''); }

function sameDoc_(a, b) {
  const da = onlyDigits_(a);
  const db = onlyDigits_(b);
  if (!da || !db) return false;
  if (da === db) return true;
  return da.replace(/^0+/, '') === db.replace(/^0+/, '');
}

function nowIso_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm:ss");
}

function normDateStr_(v) {
  if (!v) return '';
  if (v instanceof Date && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, Session.getScriptTimeZone() || 'America/Sao_Paulo', 'yyyy-MM-dd');
  }
  const s = String(v).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return br[3] + '-' + br[2] + '-' + br[1];
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, Session.getScriptTimeZone() || 'America/Sao_Paulo', 'yyyy-MM-dd');
  }
  return s;
}

function normDateTimeStr_(v) {
  if (!v) return '';
  if (v instanceof Date && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, Session.getScriptTimeZone() || 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm:ss");
  }
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s;
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, Session.getScriptTimeZone() || 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm:ss");
  }
  return s;
}

function fmtDateBr_(iso) {
  if (!iso) return '';
  const n = normDateStr_(iso);
  const m = String(n).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? (m[3] + '/' + m[2] + '/' + m[1]) : String(iso);
}

function fmtMoney_(v) {
  const n = Number(v || 0);
  return 'R$ ' + n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function fmtMoneyBr_(v) {
  return fmtMoney_(v);
}

function formatWeekDisplay_(s) {
  return String(s || '').replace(/\bS\.(\d{1,2})\b/g, 'Semana $1');
}

function escapeHtml_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ════════════════════════════════════════════════════════════════════════════
   4. AUTENTICAÇÃO, CADASTRO E TROCA OBRIGATÓRIA DE PIN TEMPORÁRIO
   ════════════════════════════════════════════════════════════════════════════ */
function handleValidateSession_(body) {
  const sess = requireSession_(body.token);
  return { ok: true, session: sess, config: getPublicConfig_(getConfigMap_()) };
}

function handleLoginRequester_(body) {
  const doc = onlyDigits_(body.doc);
  const pin = String(body.pin || '').trim();
  if (doc.length !== 11 && doc.length !== 14) throw new Error('Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.');
  if (!pin) throw new Error('Informe o PIN.');

  const row = findRequesterRow_(doc);
  if (!row) {
    return { ok: false, code: 'NOT_FOUND', error: 'CPF/CNPJ ainda não cadastrado. Clique em "Primeiro acesso" para configurar seu cadastro.' };
  }
  if (!isTrue_(row.data['Ativo'])) throw new Error('Cadastro desativado. Contate o financeiro.');
  if (row.data['PIN Hash'] !== hashPin_(pin)) throw new Error('PIN incorreto.');

  const profile = formatRequesterProfile_(row.data);
  const sessObj = {
    role: 'requester',
    doc: profile.doc || doc,
    name: profile.name,
    tipo: profile.tipo,
    cargo: profile.cargo,
    cargos: profile.cargos,
    managerRole: profile.managerRole || '',
    mustChangePin: profile.mustChangePin,
    permissions: profile.permissions
  };
  const token = createSession_(sessObj);

  return {
    ok: true,
    token: token,
    session: sessObj,
    profile: profile,
    config: getPublicConfig_(getConfigMap_())
  };
}

function normalizeCargos_(cargosInput, cargoStr, fallbackTipo) {
  let list = [];
  if (Array.isArray(cargosInput)) {
    list = cargosInput.map(function (s) { return String(s || '').trim(); }).filter(Boolean);
  }
  if (!list.length && cargoStr !== undefined && cargoStr !== null) {
    list = String(cargoStr).split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  }
  if (!list.length) {
    list = [String(fallbackTipo || 'teacher') === 'fornecedor' ? 'Fornecedor' : 'Teacher'];
  }
  const seen = {};
  const dedup = [];
  list.forEach(function (c) {
    const k = c.toLowerCase();
    if (!seen[k]) { seen[k] = true; dedup.push(c); }
  });
  const isTeacher = dedup.some(function (c) { return c.toLowerCase() === 'teacher'; });
  return {
    cargos: dedup,
    cargoStr: dedup.join(', '),
    isTeacher: isTeacher,
    tipo: isTeacher ? 'teacher' : 'fornecedor'
  };
}

function isHonorariosCategory_(cat) {
  const s = String(cat || '').toLowerCase();
  return /honor[aá]rio/.test(s) || (/professor/.test(s) && !/b[oô]nus/.test(s));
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
  const cargoNorm = normalizeCargos_(body.cargos, body.cargo, body.tipo);
  const cargo = cargoNorm.cargoStr;
  const tipo = cargoNorm.tipo;
  const defaultPayMethod = String(body.defaultPayMethod || 'PIX').trim();
  const defaultPayForm = String(body.defaultPayForm || 'Quarta-feira (Padrão Semanal)').trim();
  const hourlyRate = Number(body.hourlyRate || 0);
  const emailPrefs = Object.assign({}, DEFAULT_EMAIL_PREFS, body.emailPrefs || {});

  if (doc.length !== 11 && doc.length !== 14) throw new Error('CPF (11 dígitos) ou CNPJ (14 dígitos) inválido.');
  if (pin.length < 4 || pin.length > 8) throw new Error('Defina um PIN entre 4 e 8 caracteres.');
  if (!name) throw new Error('Informe a Razão Social ou Nome Completo.');
  if (!email || email.indexOf('@') === -1) throw new Error('Informe um e-mail válido.');
  if (!phone) throw new Error('Informe o telefone com DDD.');
  if (!pixKey) throw new Error('Informe a chave PIX.');
  if (pixAccountType === 'PF' && !pixPfReason) throw new Error('Pagamentos para conta PF exigem justificativa de exceção.');
  if (tipo === 'teacher' && (!hourlyRate || hourlyRate <= 0)) throw new Error('Teachers devem informar o valor da hora-aula (R$).');
  if (findRequesterRow_(doc)) throw new Error('Este CPF/CNPJ já possui cadastro. Use "Já tenho cadastro" ou peça o reset do PIN no WhatsApp.');

  const cfg = getConfigMap_();
  const lockRate = isTrue_(cfg.trava_valor_hora_teacher);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ensureSheet_(ss, SH.SOLICITANTES, [
    'CNPJ ou CPF', 'Tipo', 'Razão Social ou Nome Completo', 'PIN Hash', 'Trocar PIN?',
    'Email', 'Telefone DDD', 'Chave PIX', 'Tipo Conta PIX', 'Justificativa PIX PF',
    'Chave PIX Anterior', 'PIX Alterado Em', 'PIX Alterado Pendente?',
    'Meio Pagamento Padrão', 'Forma Pagamento Padrão', 'Valor Hora', 'Valor Hora Travado',
    'Prefs Email JSON', 'Permissoes JSON', 'Ativo', 'Criado Em', 'Atualizado Em',
    'Cargo', 'Cargo Gerencial'
  ]);
  const now = nowIso_();

  const rowData = {
    'CNPJ ou CPF': doc,
    'Tipo': tipo,
    'Razão Social ou Nome Completo': name,
    'PIN Hash': hashPin_(pin),
    'Trocar PIN?': false,
    'Email': email,
    'Telefone DDD': phone,
    'Chave PIX': pixKey,
    'Tipo Conta PIX': pixAccountType,
    'Justificativa PIX PF': pixPfReason,
    'Chave PIX Anterior': '',
    'PIX Alterado Em': '',
    'PIX Alterado Pendente?': false,
    'Meio Pagamento Padrão': defaultPayMethod,
    'Forma Pagamento Padrão': defaultPayForm,
    'Valor Hora': tipo === 'teacher' ? hourlyRate : 0,
    'Valor Hora Travado': lockRate,
    'Prefs Email JSON': JSON.stringify(emailPrefs),
    'Permissoes JSON': JSON.stringify(DEFAULT_PERMS),
    'Ativo': true,
    'Criado Em': now,
    'Atualizado Em': now,
    'Cargo': cargo,
    'Cargo Gerencial': ''
  };

  appendObjRow_(sh, rowData);
  invalidateCache_(SH.SOLICITANTES);

  const profile = formatRequesterProfile_(rowData);
  const sessObj = {
    role: 'requester', doc: doc, name: name, tipo: tipo,
    cargo: profile.cargo, cargos: profile.cargos, managerRole: '', mustChangePin: false, permissions: profile.permissions
  };
  const token = createSession_(sessObj);

  return {
    ok: true,
    token: token,
    session: sessObj,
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
  const linkedDoc = onlyDigits_(found.data['CPF CNPJ Vinculado']);
  const mustChangePin = isTrue_(found.data['Trocar PIN?']);
  let perms;
  if (role === 'admin_temm') {
    perms = { canCoordView: true, verSolicitacoes: true, conferirAulas: true, verLotes: true, verPagamentos: true, verComprovantes: true };
  } else if (role === 'empresa_socia') {
    perms = Object.assign(
      {}, DEFAULT_PERMS,
      { canCoordView: true, verSolicitacoes: true, conferirAulas: false, verLotes: true, verPagamentos: true, verComprovantes: true },
      safeParseJson_(found.data['Permissoes JSON'], {})
    );
  } else {
    perms = Object.assign(
      {}, DEFAULT_PERMS,
      { canCoordView: true, verSolicitacoes: true, conferirAulas: true },
      safeParseJson_(found.data['Permissoes JSON'], {})
    );
  }

  const sessObj = {
    role: role,
    email: email,
    name: name,
    doc: linkedDoc,
    mustChangePin: mustChangePin,
    permissions: perms
  };
  const token = createSession_(sessObj);

  return {
    ok: true,
    token: token,
    session: sessObj,
    config: getPublicConfig_(getConfigMap_())
  };
}

function handleChangeOwnPin_(body) {
  const sess = requireSession_(body.token);
  const newPin = String(body.newPin || '').trim();
  if (newPin.length < 4 || newPin.length > 8) throw new Error('Defina um novo PIN entre 4 e 8 caracteres.');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (sess.role === 'requester') {
    const row = findRequesterRow_(sess.doc);
    if (!row) throw new Error('Cadastro não encontrado.');
    const sh = ss.getSheetByName(SH.SOLICITANTES);
    updateRowBatch_(sh, row, {
      'PIN Hash': hashPin_(newPin),
      'Trocar PIN?': false,
      'Atualizado Em': nowIso_()
    });
    invalidateCache_(SH.SOLICITANTES);
  } else {
    const rows = readTable_(SH.USUARIOS);
    const found = rows.find(function (r) { return String(r.data['Email'] || '').trim().toLowerCase() === sess.email; });
    if (!found) throw new Error('Usuário não encontrado.');
    const sh = ss.getSheetByName(SH.USUARIOS);
    updateRowBatch_(sh, found, {
      'PIN Hash': hashPin_(newPin),
      'Trocar PIN?': false
    });
    invalidateCache_(SH.USUARIOS);
  }

  sess.mustChangePin = false;
  CacheService.getScriptCache().put('sess_' + String(body.token), JSON.stringify(sess), TOKEN_TTL_SECONDS);
  return { ok: true, session: sess };
}

/* ════════════════════════════════════════════════════════════════════════════
   5. ÁREA DO SOLICITANTE (PERFIL + RASTREIO PIX + SOLICITAÇÕES)
   ════════════════════════════════════════════════════════════════════════════ */
function handleGetRequesterDashboard_(body) {
  const sess = requireSession_(body.token, ['requester', 'admin_temm', 'empresa_coord']);
  const doc = sess.role === 'requester' ? sess.doc : onlyDigits_(body.doc || sess.doc);
  const reqRow = doc ? findRequesterRow_(doc) : null;

  const allReqs = doc
    ? readTable_(SH.SOLICITACOES)
        .filter(function (r) { return sameDoc_(r.data['CNPJ ou CPF'], doc); })
        .map(function (r) { return formatRequestObj_(r.data); })
    : [];

  attachDetailsToRequests_(allReqs);
  allReqs.sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });

  return {
    ok: true,
    profile: reqRow ? formatRequesterProfile_(reqRow.data) : null,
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

  const name = String(body.name || row.data['Razão Social ou Nome Completo']).trim();
  const email = String(body.email || row.data['Email']).trim().toLowerCase();
  const phone = String(body.phone || row.data['Telefone DDD']).trim();
  const oldPix = String(row.data['Chave PIX'] || '').trim();
  const newPix = String(body.pixKey || oldPix).trim();
  const pixAccountType = String(body.pixAccountType || row.data['Tipo Conta PIX'] || 'PJ').toUpperCase() === 'PF' ? 'PF' : 'PJ';
  const pixPfReason = String(body.pixPfReason !== undefined ? body.pixPfReason : row.data['Justificativa PIX PF']).trim();
  const defaultPayMethod = String(body.defaultPayMethod || row.data['Meio Pagamento Padrão']).trim();
  const defaultPayForm = String(body.defaultPayForm || row.data['Forma Pagamento Padrão']).trim();

  if (pixAccountType === 'PF' && !pixPfReason) throw new Error('Informe a justificativa de exceção para chave PIX de conta PF.');

  let hourlyRate = Number(row.data['Valor Hora'] || 0);
  const locked = isTrue_(row.data['Valor Hora Travado']) || isTrue_(cfg.trava_valor_hora_teacher);
  if (body.hourlyRate !== undefined && Number(body.hourlyRate) > 0 && !locked) {
    hourlyRate = Number(body.hourlyRate);
  }

  const now = nowIso_();
  const pixChanged = Boolean(oldPix && newPix && oldPix !== newPix);
  const patch = {
    'Razão Social ou Nome Completo': name,
    'Email': email,
    'Telefone DDD': phone,
    'Chave PIX': newPix,
    'Tipo Conta PIX': pixAccountType,
    'Justificativa PIX PF': pixPfReason,
    'Meio Pagamento Padrão': defaultPayMethod,
    'Forma Pagamento Padrão': defaultPayForm,
    'Valor Hora': hourlyRate,
    'Atualizado Em': now
  };
  if (pixChanged) {
    patch['Chave PIX Anterior'] = oldPix;
    patch['PIX Alterado Em'] = now;
    patch['PIX Alterado Pendente?'] = true;
  }
  if (body.emailPrefs) {
    patch['Prefs Email JSON'] = JSON.stringify(Object.assign({}, DEFAULT_EMAIL_PREFS, body.emailPrefs));
  }
  if (body.newPin && String(body.newPin).trim().length >= 4) {
    patch['PIN Hash'] = hashPin_(body.newPin);
    patch['Trocar PIN?'] = false;
  }

  updateRowBatch_(sh, row, patch);
  invalidateCache_(SH.SOLICITANTES);

  return { ok: true, pixChanged: pixChanged, profile: formatRequesterProfile_(row.data) };
}

function handleSubmitRequest_(body) {
  const sess = requireSession_(body.token, ['requester']);
  return createRequestInternal_(sess.doc, body, '');
}

function handleAdminSubmitRequest_(body) {
  const sess = requireSession_(body.token, ['admin_temm']);
  const targetDoc = onlyDigits_(body.targetDoc);
  if (!targetDoc) throw new Error('Selecione o solicitante para o qual deseja criar a solicitação.');
  return createRequestInternal_(targetDoc, body, sess.name);
}

function createRequestInternal_(doc, body, createdByAdminName) {
  const reqProfileRow = findRequesterRow_(doc);
  if (!reqProfileRow) throw new Error('Cadastro do solicitante não encontrado.');
  const profile = formatRequesterProfile_(reqProfileRow.data);
  const cfg = getConfigMap_();

  const categories = Array.isArray(body.categories) ? body.categories.map(String).filter(Boolean) : [];
  if (!categories.length) throw new Error('Selecione ao menos uma categoria (obrigatório).');

  const declaredValue = Number(body.declaredValue || 0);
  if (!declaredValue || declaredValue <= 0) throw new Error('Informe um valor válido para a solicitação.');

  const payMethod = String(body.payMethod || profile.defaultPayMethod || 'PIX').trim();
  const payForm = String(body.payForm || profile.defaultPayForm || 'Quarta-feira (Padrão Semanal)').trim();
  const pixKey = String(body.pixKey || profile.pixKey || '').trim();
  const pixAccountType = String(body.pixAccountType || profile.pixAccountType || 'PJ').toUpperCase() === 'PF' ? 'PF' : 'PJ';
  const pixPfReason = String(body.pixPfReason !== undefined ? body.pixPfReason : profile.pixPfReason || '').trim();

  if (payMethod === 'PIX' && pixAccountType === 'PF' && !pixPfReason) {
    throw new Error('Pagamentos para conta PF exigem justificativa de exceção.');
  }

  // Detecta se a Chave PIX foi alterada no perfil ou direto na solicitação
  let pixChanged = Boolean(profile.pixChangePending);
  let prevPixKey = profile.previousPixKey || '';
  let pixChangedAt = profile.pixChangedAt || '';
  const now = nowIso_();

  if (profile.pixKey && pixKey && pixKey !== profile.pixKey) {
    pixChanged = true;
    prevPixKey = profile.pixKey;
    pixChangedAt = now;
    const shSolCad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITANTES);
    updateRowBatch_(shSolCad, reqProfileRow, {
      'Chave PIX Anterior': prevPixKey,
      'Chave PIX': pixKey,
      'PIX Alterado Em': now,
      'PIX Alterado Pendente?': true
    });
    invalidateCache_(SH.SOLICITANTES);
  }

  const noNfException = Boolean(body.noNfException);
  const noNfReason = String(body.noNfReason || '').trim();
  const nfFile = body.nfFile;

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

  const hasHonorarios = categories.some(isHonorariosCategory_);
  const lessonsInput = Array.isArray(body.lessons) ? body.lessons : [];
  if (profile.tipo === 'teacher' && hasHonorarios && lessonsInput.length === 0) {
    throw new Error('A relação de aulas é obrigatória quando a categoria Honorários de Professores está selecionada.');
  }

  const rate = Number(profile.hourlyRate || 0);
  let totalMin = 0, indivMin = 0, turmaMin = 0;
  const parsedLessons = (hasHonorarios ? lessonsInput : []).map(function (l, idx) {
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

  const extraItemsRaw = Array.isArray(body.extraItems) ? body.extraItems : [];
  const parsedExtras = [];
  let extrasTotal = 0;
  extraItemsRaw.forEach(function (it) {
    if (!it) return;
    const cat = String(it.category || '').trim();
    const val = round2_(Number(it.value || 0));
    const dsc = String(it.desc || '').trim();
    if (cat && (val > 0 || dsc)) {
      parsedExtras.push({ category: cat, value: val > 0 ? val : 0, desc: dsc });
      if (val > 0) extrasTotal = round2_(extrasTotal + val);
    }
  });

  const totalHours = round2_(totalMin / 60);
  const indivHours = round2_(indivMin / 60);
  const turmaHours = round2_(turmaMin / 60);
  const indivValue = round2_(indivHours * rate);
  const turmaValue = round2_(turmaHours * rate);
  const lessonsCalcValue = round2_(totalHours * rate);
  const hasStructuredCalc = parsedLessons.length > 0 || extrasTotal > 0;
  const calcValue = hasStructuredCalc ? round2_(lessonsCalcValue + extrasTotal) : declaredValue;
  const diffValue = hasStructuredCalc ? round2_(declaredValue - calcValue) : 0;

  const weekLabel = formatWeekDisplay_(body.weekRef || '');
  const monthRef = String(body.monthRef || '');
  const isRetroactive = Boolean(body.isRetroactive);
  const originalDueWed = normDateStr_(body.originalDueWed || '');
  const dueDate = normDateStr_(body.dueDate || '');
  const paymentForecast = dueDate || normDateStr_(body.expectedPayDate || '');

  const reqId = 'SOL-' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyyMMdd-HHmmss') + '-' + Math.floor(100 + Math.random() * 900);

  let savedNf = { id: '', url: '' };
  if (!noNfException && nfFile && nfFile.base64) {
    const semLoteFolder = DriveApp.getFolderById(cfg.pasta_sem_lote_id);
    const safeName = buildNfFilename_(paymentForecast, profile.name, declaredValue);
    savedNf = saveBase64File_(semLoteFolder, nfFile.base64, 'application/pdf', safeName);
  }

  let savedEvidence = { id: '', url: '', name: '' };
  if (noNfException && body.evidenceFile && body.evidenceFile.base64 && body.evidenceFile.name) {
    const semLoteFolder = DriveApp.getFolderById(cfg.pasta_sem_lote_id);
    const evExt = getExt_(body.evidenceFile.name) || 'pdf';
    const evBase = buildNfFilename_(paymentForecast, profile.name, declaredValue).replace(/\.pdf$/i, '');
    const evName = 'EVIDENCIA - ' + evBase + '.' + evExt;
    const saved = saveBase64File_(semLoteFolder, body.evidenceFile.base64, body.evidenceFile.mimeType || 'application/octet-stream', evName);
    savedEvidence = { id: saved.id, url: saved.url, name: evName };
  }

  let savedBoleto = { id: '', url: '' };
  if (body.boletoFile && body.boletoFile.base64 && body.boletoFile.name) {
    const bolFolder = DriveApp.getFolderById(cfg.pasta_boletos_id);
    const ext = getExt_(body.boletoFile.name) || 'pdf';
    const bolName = sanitizeFilename_(profile.name) + '_' + reqId + '_Boleto.' + ext;
    savedBoleto = saveBase64File_(bolFolder, body.boletoFile.base64, body.boletoFile.mimeType || 'application/pdf', bolName);
  }

  let desc = String(body.description || '').trim();
  if (!desc) {
    const parts = [];
    if (parsedLessons.length > 0) {
      parts.push(parsedLessons.length + ' aulas (' + totalHours + 'h total: ' + indivHours + 'h Individual + ' + turmaHours + 'h Turma)');
    }
    if (parsedExtras.length > 0) {
      parts.push(parsedExtras.map(function (it) {
        return it.category + ': R$ ' + it.value.toFixed(2).replace('.', ',') + (it.desc ? ' (' + it.desc + ')' : '');
      }).join(' | '));
    }
    desc = parts.join(' + ');
  }

  // Verifica se já existe lote FECHADO ou PAGO para a data escolhida (via cache de Lotes)
  const closedDates = getClosedBatchDates_();
  const hitClosedBatch = Boolean(dueDate && closedDates.indexOf(dueDate) !== -1);

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const shSol = ensureSheet_(ss, SH.SOLICITACOES, SOLICITACOES_HEADERS_);
  const solRowObj = {
    'ID': reqId,
    'Carimbo de data/hora': now,
    'Categoria': categories.join(', '),
    'Razão Social ou Nome Completo': profile.name,
    'CNPJ ou CPF': profile.doc,
    'Tipo Solicitante': profile.tipo,
    'Semana Referência': weekLabel,
    'Mês Referência': monthRef,
    'Semana Retroativa?': isRetroactive ? 'Sim' : 'Não',
    'Quarta Original Prevista': originalDueWed,
    'Data do Serviço ou Pedido': String(body.serviceDate || ''),
    'Data de Vencimento / Pagar até': dueDate,
    'Descrição do Serviço': desc,
    'Valor': declaredValue,
    'Valor Calculado Aulas': calcValue,
    'Divergência': diffValue,
    'Total Horas': totalHours,
    'Horas Individual': indivHours,
    'Horas Turma': turmaHours,
    'Qtd Aulas': parsedLessons.length,
    'Meio de Pagamento': payMethod,
    'Forma de Pagamento': payForm,
    'Chave PIX': pixKey,
    'Tipo Conta PIX': pixAccountType,
    'Justificativa PIX PF': pixPfReason,
    'PIX Alterado?': pixChanged ? 'Sim' : 'Não',
    'Chave PIX Anterior': prevPixKey,
    'PIX Alterado Em': pixChangedAt,
    'PIX Validado?': pixChanged ? 'Pendente' : 'OK',
    'Observações': String(body.observations || '').trim(),
    'Contato para eventuais dúvidas': String(body.contactPhone || profile.phone || '').trim(),
    'Anexo Boleto ou PIX QR Code': savedBoleto.url,
    'Boleto Drive ID': savedBoleto.id,
    'Nota Fiscal - Anexar aqui:': savedNf.url,
    'NF Drive ID': savedNf.id,
    'Sem NF (Exceção)?': noNfException ? 'Sim' : 'Não',
    'Motivo Sem NF': noNfReason,
    'Validação Sem NF': noNfException ? 'Aguardando validação' : 'Não aplicável',
    'Endereço de e-mail': String(body.email || profile.email || '').trim(),
    'Lançado no Nibo?': 'Não',
    'Status': 'Enviado',
    'Lote ID': '',
    'Lote Nome': '',
    'Previsão Pagamento': paymentForecast,
    'Comprovante URL': '',
    'Comprovante Drive ID': '',
    'Conferência Coordenadora': 'Pendente',
    'Obs Coordenadora': '',
    'Criado Por Admin': createdByAdminName || '',
    'Atualizado em': now,
    'Cargo Solicitante': profile.cargo || (profile.tipo === 'teacher' ? 'Teacher' : 'Fornecedor'),
    'Valor Individual': indivValue,
    'Valor Turma': turmaValue,
    'Itens Extras JSON': parsedExtras.length ? JSON.stringify(parsedExtras) : '',
    'Valor Extras': extrasTotal,
    'Evidencia URL': savedEvidence.url,
    'Evidencia Drive ID': savedEvidence.id,
    'Evidencia Nome': savedEvidence.name,
    'Email Nibo Enviado?': 'Não',
    'Email Nibo Enviado Em': ''
  };
  appendObjRow_(shSol, solRowObj);

  // Grava TODAS as aulas de uma única vez em lote (1 setValues em vez de N appendRow)
  if (parsedLessons.length > 0) {
    const shAulas = ss.getSheetByName(SH.AULAS);
    const aulaRows = parsedLessons.map(function (l, i) {
      return [
        reqId + '-A' + (i + 1), reqId, String(profile.doc), profile.name, weekLabel,
        String(l.date), l.type, l.durationMin, l.durationHours, l.rate, l.value, l.obs
      ];
    });
    const startRow = shAulas.getLastRow() + 1;
    const aulaFormats = aulaRows.map(function () {
      return ['General', 'General', '@', 'General', 'General', '@', 'General', 'General', 'General', 'General', 'General', 'General'];
    });
    const aulaRange = shAulas.getRange(startRow, 1, aulaRows.length, 12);
    aulaRange.setNumberFormats(aulaFormats);
    aulaRange.setValues(aulaRows);
  }

  // 1) E-mail resumo para o Financeiro (fila assíncrona ou imediato)
  try {
    sendSubmissionSummaryEmail_(cfg, {
      id: reqId, name: profile.name, doc: profile.doc, tipo: profile.tipo,
      categories: categories, weekRef: weekLabel, monthRef: monthRef,
      isRetroactive: isRetroactive, originalDueWed: originalDueWed, dueDate: dueDate,
      declaredValue: declaredValue, calcValue: calcValue, diffValue: diffValue,
      totalHours: totalHours, indivHours: indivHours, turmaHours: turmaHours,
      lessonsCount: parsedLessons.length, payMethod: payMethod, pixKey: pixKey,
      pixAccountType: pixAccountType, pixPfReason: pixPfReason,
      pixChanged: pixChanged, prevPixKey: prevPixKey,
      nfUrl: savedNf.url, noNfException: noNfException, noNfReason: noNfReason,
      createdByAdmin: createdByAdminName,
      observations: String(body.observations || '').trim()
    });
  } catch (emailErr) {
    Logger.log('Aviso e-mail financeiro: ' + emailErr);
  }

  // 2) E-mail de confirmação para o Solicitante (fila assíncrona ou imediato)
  try {
    sendRequesterStatusEmail_(profile, {
      id: reqId, status: 'Enviado', declaredValue: declaredValue,
      paymentForecast: paymentForecast, weekRef: weekLabel,
      noNfException: noNfException, hitClosedBatch: hitClosedBatch, dueDate: dueDate
    }, cfg);
  } catch (reqEmailErr) {
    Logger.log('Aviso e-mail solicitante: ' + reqEmailErr);
  }

  const createdRequest = formatRequestObj_(solRowObj);
  createdRequest.lessons = parsedLessons.map(function (l, i) {
    return Object.assign({ id: reqId + '-A' + (i + 1), requestId: reqId }, l);
  });
  createdRequest.batchHistory = [];

  return {
    ok: true,
    id: reqId,
    nfUrl: savedNf.url,
    hitClosedBatch: hitClosedBatch,
    request: createdRequest
  };
}

/* ════════════════════════════════════════════════════════════════════════════
   6. PAINEL DA EQUIPE (ADMIN TEMM + COORDENADORA COM PERMISSÕES GRANULARES)
   ════════════════════════════════════════════════════════════════════════════ */
function handleGetTeamDashboard_(body) {
  const sess = requireTeamAccess_(body.token);
  const isAdmin = sess.role === 'admin_temm';
  const perms = isAdmin
    ? { canCoordView: true, verSolicitacoes: true, conferirAulas: true, verLotes: true, verPagamentos: true, verComprovantes: true }
    : (sess.permissions || DEFAULT_PERMS);
  const cfg = getConfigMap_();

  const requests = (isAdmin || perms.verSolicitacoes || perms.conferirAulas || perms.verPagamentos)
    ? readTable_(SH.SOLICITACOES).map(function (r) {
        const obj = formatRequestObj_(r.data);
        if (!isAdmin && !perms.verComprovantes) obj.receiptUrl = '';
        return obj;
      })
    : [];
  attachDetailsToRequests_(requests);
  requests.sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });

  const batches = (isAdmin || perms.verLotes)
    ? readTable_(SH.LOTES).map(function (r) { return formatBatchObj_(r.data); })
    : [];
  batches.sort(function (a, b) { return String(b.paymentDate || b.createdAt).localeCompare(String(a.paymentDate || a.createdAt)); });

  const history = (isAdmin || perms.verLotes)
    ? readTable_(SH.HIST_LOTES).map(function (r) { return formatBatchHistoryObj_(r.data); })
    : [];

  const res = {
    ok: true,
    session: sess,
    permissions: perms,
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
        linkedDoc: onlyDigits_(r.data['CPF CNPJ Vinculado']),
        permissions: Object.assign({}, DEFAULT_PERMS, safeParseJson_(r.data['Permissoes JSON'], {})),
        notifyEmail: isTrue_(r.data['Recebe Resumo Email']),
        active: isTrue_(r.data['Ativo']),
        createdAt: String(r.data['Criado Em'] || '')
      };
    });
  }

  return res;
}

function handleCoordReview_(body) {
  const sess = requireTeamAccess_(body.token, 'conferirAulas');
  const reqId = String(body.requestId || '');
  const status = String(body.coordStatus || 'Conferido');
  const obs = String(body.coordObs || '').trim();

  const row = findById_(SH.SOLICITACOES, 'ID', reqId);
  if (!row) throw new Error('Solicitação não encontrada.');

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  updateRowBatch_(sh, row, {
    'Conferência Coordenadora': status,
    'Obs Coordenadora': obs,
    'Atualizado em': nowIso_()
  });
  return { ok: true, by: sess.name, request: formatRequestObj_(row.data) };
}

function handleUpdateRequest_(body) {
  requireSession_(body.token, ['admin_temm']);
  const reqId = String(body.requestId || '');
  const row = findById_(SH.SOLICITACOES, 'ID', reqId);
  if (!row) throw new Error('Solicitação não encontrada.');

  const prevStatus = String(row.data['Status'] || 'Enviado');
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  const patch = { 'Atualizado em': nowIso_() };

  if (body.status !== undefined) {
    if (VALID_STATUS.indexOf(body.status) === -1) throw new Error('Status inválido.');
    patch['Status'] = body.status;
  }
  if (body.launchedNibo !== undefined) {
    patch['Lançado no Nibo?'] = body.launchedNibo ? 'Sim' : 'Não';
  }
  if (body.paymentForecast !== undefined) {
    const newFc = normDateStr_(body.paymentForecast);
    patch['Previsão Pagamento'] = newFc;
    renameNfFileIfPresent_(row.data['NF Drive ID'], newFc, row.data['Razão Social ou Nome Completo'], row.data['Valor']);
  }
  if (body.coordStatus !== undefined) {
    patch['Conferência Coordenadora'] = String(body.coordStatus);
  }
  if (body.coordObs !== undefined) {
    patch['Obs Coordenadora'] = String(body.coordObs);
  }
  if (body.noNfApproval !== undefined) {
    patch['Validação Sem NF'] = String(body.noNfApproval);
  }

  updateRowBatch_(sh, row, patch);

  // Notifica solicitante por e-mail (assíncrono na fila para não travar o clique)
  if (body.status && body.status !== prevStatus) {
    try {
      const cfg = getConfigMap_();
      const reqProfRow = findRequesterRow_(row.data['CNPJ ou CPF']);
      if (reqProfRow) {
        sendRequesterStatusEmail_(formatRequesterProfile_(reqProfRow.data), {
          id: reqId,
          status: body.status,
          declaredValue: Number(row.data['Valor'] || 0),
          paymentForecast: normDateStr_(row.data['Previsão Pagamento']),
          weekRef: String(row.data['Semana Referência'] || ''),
          receiptUrl: String(row.data['Comprovante URL'] || '')
        }, cfg);
      }
    } catch (e) { Logger.log('Aviso e-mail mudança de status: ' + e); }
  }

  return { ok: true, request: formatRequestObj_(row.data) };
}

function handleValidatePixChange_(body) {
  requireSession_(body.token, ['admin_temm']);
  const reqId = String(body.requestId || '');
  const row = findById_(SH.SOLICITACOES, 'ID', reqId);
  if (!row) throw new Error('Solicitação não encontrada.');

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  updateRowBatch_(sh, row, {
    'PIX Validado?': 'Validado ✓',
    'Atualizado em': nowIso_()
  });

  // Limpa flag pendente no cadastro do solicitante para próximas solicitações
  const reqProfRow = findRequesterRow_(row.data['CNPJ ou CPF']);
  if (reqProfRow) {
    const shCad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITANTES);
    updateRowBatch_(shCad, reqProfRow, { 'PIX Alterado Pendente?': false });
    invalidateCache_(SH.SOLICITANTES);
  }

  return {
    ok: true,
    request: formatRequestObj_(row.data),
    doc: onlyDigits_(row.data['CNPJ ou CPF'])
  };
}

/**
 * Permite que Admin Geral OU Coordenação aprovem/recusem exceções "Sem NF".
 * Mantém Sócia / Diretoria em modo somente leitura.
 */
function handleApproveNoNf_(body) {
  const sess = requireTeamAccess_(body.token);
  const isAdmin = sess.role === 'admin_temm';
  const isCoord = sess.role === 'empresa_coord' ||
    (sess.role === 'requester' && sess.managerRole === 'empresa_coord') ||
    (sess.role === 'requester' && !sess.managerRole && sess.permissions && sess.permissions.canCoordView);
  if (!isAdmin && !isCoord) {
    throw new Error('Apenas o Financeiro (Admin Geral) ou a Coordenação podem aprovar/recusar solicitações sem NF.');
  }

  const reqId = String(body.requestId || '');
  const approval = String(body.noNfApproval || '').trim();
  if (['Aprovada', 'Recusada', 'Aguardando validação'].indexOf(approval) === -1) {
    throw new Error('Status de validação sem NF inválido.');
  }
  const row = findById_(SH.SOLICITACOES, 'ID', reqId);
  if (!row) throw new Error('Solicitação não encontrada.');

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  updateRowBatch_(sh, row, {
    'Validação Sem NF': approval,
    'Atualizado em': nowIso_()
  });
  return { ok: true, by: sess.name, request: formatRequestObj_(row.data) };
}

/**
 * Monta e envia o e-mail para o Nibo via API do Brevo:
 * - Assunto: apenas Valor - Nome da Pessoa
 * - Corpo: detalhamento de Aulas Individuais / Turma (quando houver) e outras categorias
 * - Anexo: somente o PDF da NF (quando houver); em solicitações SEM NF, gera automaticamente
 *   um PDF do resumo para que o Nibo sempre receba PDF e nunca arquivo .html.
 */
function sendNiboEmailForRow_(sh, row, cfg) {
  const toEmail = String(cfg.email_destino_nibo || '').trim();
  if (!toEmail) {
    throw new Error('Configure primeiro o "E-mail de destino Nibo" em Configurações.');
  }
  const req = formatRequestObj_(row.data);
  const nfDriveId = String(row.data['NF Drive ID'] || '').trim();
  const attachments = [];
  if (nfDriveId) {
    try {
      const file = DriveApp.getFileById(nfDriveId);
      let rawName = String(file.getName() || req.nfName || ('NF_' + req.id + '.pdf')).trim();
      if (!/\.pdf$/i.test(rawName)) rawName = rawName.replace(/\.[^.]+$/, '') + '.pdf';
      let blob = file.getBlob();
      const ctype = String(blob.getContentType ? blob.getContentType() : '').toLowerCase();
      if (ctype && ctype.indexOf('pdf') === -1 && typeof blob.getAs === 'function') {
        try { blob = blob.getAs('application/pdf'); } catch (convErr) {}
      }
      const pdfBlob = Utilities.newBlob(blob.getBytes(), 'application/pdf', rawName);
      attachments.push({ name: rawName, blob: pdfBlob });
    } catch (e) {
      Logger.log('Aviso ao anexar NF em PDF para Nibo (' + req.id + '): ' + e);
    }
  }

  const breakdownRows = [];
  const breakdownPlain = [];
  if (req.lessonsCount > 0) {
    if (req.indivHours > 0 || req.indivValue > 0) {
      breakdownRows.push('<tr><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0">Aulas Individuais (' + req.indivHours + 'h)</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700">' + fmtMoneyBr_(req.indivValue) + '</td></tr>');
      breakdownPlain.push('- Aulas Individuais (' + req.indivHours + 'h): ' + fmtMoneyBr_(req.indivValue));
    }
    if (req.turmaHours > 0 || req.turmaValue > 0) {
      breakdownRows.push('<tr><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0">Aulas de Turma (' + req.turmaHours + 'h)</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700">' + fmtMoneyBr_(req.turmaValue) + '</td></tr>');
      breakdownPlain.push('- Aulas de Turma (' + req.turmaHours + 'h): ' + fmtMoneyBr_(req.turmaValue));
    }
  }
  (req.extraItems || []).forEach(function (it) {
    breakdownRows.push('<tr><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0">' + escapeHtml_(it.category) + (it.desc ? ' — ' + escapeHtml_(it.desc) : '') + '</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700">' + fmtMoneyBr_(it.value) + '</td></tr>');
    breakdownPlain.push('- ' + it.category + (it.desc ? ' (' + it.desc + ')' : '') + ': ' + fmtMoneyBr_(it.value));
  });
  if (!breakdownRows.length) {
    const catTxt = (req.categories || []).join(', ') || 'Serviço';
    breakdownRows.push('<tr><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0">' + escapeHtml_(catTxt) + '</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700">' + fmtMoneyBr_(req.declaredValue) + '</td></tr>');
    breakdownPlain.push('- ' + catTxt + ': ' + fmtMoneyBr_(req.declaredValue));
  }

  const weekTxt = formatWeekDisplay_(req.weekRef || req.serviceDate || '—');
  const forecastTxt = fmtDateBr_(req.paymentForecast || req.dueDate || '');

  // Assunto exatamente com Valor e Nome da Pessoa
  const subject = fmtMoneyBr_(req.declaredValue) + ' - ' + req.requesterName;

  const textBody = [
    'Solicitante: ' + req.requesterName + ' (' + req.doc + ')',
    'Valor Total: ' + fmtMoneyBr_(req.declaredValue),
    'Protocolo: ' + req.id + ' | Perfil: ' + req.requesterCargo,
    'Categorias: ' + ((req.categories || []).join(', ') || '—'),
    'Semana / Serviço: ' + weekTxt + ' | Previsão Pagto: ' + (forecastTxt || '—'),
    'Lote: ' + (req.batchName || 'Sem lote'),
    'PIX (' + req.pixAccountType + '): ' + (req.pixKey || '—'),
    '',
    'DETALHAMENTO DE VALORES:',
    breakdownPlain.join('\n'),
    'TOTAL: ' + fmtMoneyBr_(req.declaredValue),
    '',
    req.nfUrl
      ? 'NF (PDF): ' + req.nfUrl + (attachments.length ? ' (anexada em PDF)' : '')
      : 'Sem NF (Exceção): ' + req.noNfApproval + (req.evidenceUrl ? ' | Evidência: ' + req.evidenceUrl : ''),
    req.observations ? 'Observações: ' + req.observations : ''
  ].filter(Boolean).join('\n');

  const htmlBody =
    '<div style="font-family:Arial,sans-serif;color:#10233e;max-width:640px">' +
      '<div style="background:#071a34;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0">' +
        '<div style="font-size:11px;letter-spacing:1.2px;color:#00cdd4;text-transform:uppercase;font-weight:700">Temm Gestão · Detalhamento da Solicitação</div>' +
        '<h2 style="margin:4px 0 0;font-size:18px">' + fmtMoneyBr_(req.declaredValue) + ' - ' + escapeHtml_(req.requesterName) + '</h2>' +
      '</div>' +
      '<div style="border:1px solid #dce6ef;border-top:none;padding:16px 20px;border-radius:0 0 10px 10px;background:#fff">' +
        '<p style="margin:0 0 10px;font-size:13px"><strong>Protocolo:</strong> ' + escapeHtml_(req.id) + ' &nbsp;|&nbsp; <strong>CPF/CNPJ:</strong> ' + escapeHtml_(req.doc) + ' &nbsp;|&nbsp; <strong>Perfil:</strong> ' + escapeHtml_(req.requesterCargo) + '</p>' +
        '<p style="margin:0 0 10px;font-size:13px"><strong>Categorias:</strong> ' + escapeHtml_((req.categories || []).join(', ')) + '<br>' +
        '<strong>Semana / Serviço:</strong> ' + escapeHtml_(weekTxt) + ' &nbsp;|&nbsp; <strong>Previsão Pagto:</strong> ' + escapeHtml_(forecastTxt || '—') + '<br>' +
        '<strong>Lote:</strong> ' + escapeHtml_(req.batchName || 'Sem lote') + ' &nbsp;|&nbsp; <strong>PIX (' + escapeHtml_(req.pixAccountType) + '):</strong> ' + escapeHtml_(req.pixKey) + '</p>' +
        '<table style="width:100%;border-collapse:collapse;font-size:13px;margin:12px 0;border:1px solid #dce6ef">' +
          '<thead><tr style="background:#f3f7fb"><th style="text-align:left;padding:7px 10px">Detalhamento</th><th style="text-align:right;padding:7px 10px">Valor</th></tr></thead>' +
          '<tbody>' + breakdownRows.join('') +
            '<tr style="background:#eaf1ff"><td style="padding:8px 10px;font-weight:800">TOTAL</td><td style="padding:8px 10px;text-align:right;font-weight:800;color:#1559e8">' + fmtMoneyBr_(req.declaredValue) + '</td></tr>' +
          '</tbody>' +
        '</table>' +
        (req.nfUrl ? '<p style="font-size:12px"><strong>NF (PDF):</strong> <a href="' + escapeHtml_(req.nfUrl) + '">Abrir no Drive</a>' + (attachments.length ? ' (anexada em PDF)' : '') + '</p>' : '<p style="font-size:12px;color:#b45309"><strong>Sem NF (Exceção):</strong> ' + escapeHtml_(req.noNfApproval) + (req.evidenceUrl ? ' · <a href="' + escapeHtml_(req.evidenceUrl) + '">Ver Evidência</a>' : '') + '</p>') +
        (req.observations ? '<p style="font-size:12px;color:#475569"><strong>Observações:</strong> ' + escapeHtml_(req.observations) + '</p>' : '') +
      '</div>' +
    '</div>';

  // Se for solicitação SEM NF (nenhum PDF anexado), gera um PDF do resumo automaticamente
  // para que o Nibo receba PDF e não transforme o corpo HTML em anexo .html.
  if (!attachments.length) {
    try {
      const pdfDocHtml = '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:24px;font-family:Arial,sans-serif">' + htmlBody + '</body></html>';
      const summaryName = 'RESUMO - ' + buildNfFilename_(req.paymentForecast || req.dueDate, req.requesterName, req.declaredValue);
      const summaryPdf = Utilities.newBlob(pdfDocHtml, 'text/html', 'resumo.html').getAs('application/pdf').setName(summaryName);
      attachments.push({ name: summaryName, blob: summaryPdf });
    } catch (pdfErr) {
      Logger.log('Aviso ao gerar PDF resumo para solicitação sem NF (' + req.id + '): ' + pdfErr);
    }
  }

  sendPortalEmail_(cfg, {
    to: toEmail,
    subject: subject,
    htmlBody: htmlBody,
    textBody: textBody,
    attachments: attachments,
    requireBrevo: true
  });

  const now = nowIso_();
  updateRowBatch_(sh, row, {
    'Email Nibo Enviado?': 'Sim',
    'Email Nibo Enviado Em': now,
    'Atualizado em': now
  });
  return formatRequestObj_(row.data);
}

function handleSendNiboEmail_(body) {
  requireSession_(body.token, ['admin_temm']);
  const reqId = String(body.requestId || '');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ensureSheet_(ss, SH.SOLICITACOES, SOLICITACOES_HEADERS_);
  const row = findById_(SH.SOLICITACOES, 'ID', reqId);
  if (!row) throw new Error('Solicitação não encontrada.');
  row.headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);

  const cfg = getConfigMap_();
  const updated = sendNiboEmailForRow_(sh, row, cfg);
  return { ok: true, request: updated };
}

function handleSendNiboEmailsPending_(body) {
  requireSession_(body.token, ['admin_temm']);
  const batchIdFilter = String(body.batchId || '').trim();
  const cfg = getConfigMap_();
  if (!String(cfg.email_destino_nibo || '').trim()) {
    throw new Error('Configure primeiro o "E-mail de destino Nibo" em Configurações (integração Brevo registrada para a próxima etapa).');
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ensureSheet_(ss, SH.SOLICITACOES, SOLICITACOES_HEADERS_);
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const rows = readTable_(SH.SOLICITACOES);
  const pending = rows.filter(function (r) {
    if (isTrue_(r.data['Email Nibo Enviado?'])) return false;
    if (batchIdFilter && String(r.data['Lote ID'] || '') !== batchIdFilter) return false;
    return true;
  });

  const maxPerRun = 20;
  const toSend = pending.slice(0, maxPerRun);
  const updatedRequests = [];
  const errors = [];

  toSend.forEach(function (r) {
    r.headers = headers;
    try {
      updatedRequests.push(sendNiboEmailForRow_(sh, r, cfg));
    } catch (e) {
      errors.push(String(r.data['ID'] || '') + ': ' + String(e.message || e));
    }
  });

  return {
    ok: true,
    sentCount: updatedRequests.length,
    remainingCount: Math.max(0, pending.length - toSend.length),
    updatedRequests: updatedRequests,
    errors: errors
  };
}

/* ════════════════════════════════════════════════════════════════════════════
   7. GESTÃO DE LOTES + SUBPASTA LOTES/ NO DRIVE + HISTÓRICO
   ════════════════════════════════════════════════════════════════════════════ */
function handleCreateBatch_(body) {
  const sess = requireSession_(body.token, ['admin_temm']);
  const name = String(body.name || '').trim();
  const paymentDate = normDateStr_(body.paymentDate);
  const weekRef = formatWeekDisplay_(String(body.weekRef || '').trim());
  const obs = String(body.obs || '').trim();

  if (!name) throw new Error('Informe o nome do lote.');
  if (!paymentDate) throw new Error('Informe a data de pagamento do lote.');

  const cfg = getConfigMap_();
  const rootFolder = DriveApp.getFolderById(cfg.pasta_raiz_drive_id);
  const lotesParent = getOrCreateSubfolder_(rootFolder, cfg.pasta_lotes_id, 'Lotes');
  const compParent = getOrCreateSubfolder_(rootFolder, cfg.pasta_comprovantes_id, 'Comprovantes de Pagamentos');
  const cfgUpdates = {};
  if (!cfg.pasta_lotes_id) cfgUpdates.pasta_lotes_id = lotesParent.getId();
  if (!cfg.pasta_comprovantes_id) cfgUpdates.pasta_comprovantes_id = compParent.getId();
  if (Object.keys(cfgUpdates).length) setConfigValuesBatch_(cfgUpdates);

  const folderName = sanitizeFilename_(name) + ' (' + fmtDateBr_(paymentDate).replace(/\//g, '-') + ')';
  const batchFolder = lotesParent.createFolder(folderName);
  const receiptsFolder = compParent.createFolder(folderName);

  const batchId = 'LOT-' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyyMMdd-HHmmss');
  const now = nowIso_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ensureSheet_(ss, SH.LOTES, [
    'Lote ID', 'Nome', 'Data Pagamento', 'Semana Referência', 'Status',
    'Pasta Drive ID', 'Pasta Drive URL', 'Criado Por', 'Criado Em', 'Fechado Em',
    'Observações', 'Pasta Comprovantes ID', 'Pasta Comprovantes URL'
  ]);
  const batchRowObj = {
    'Lote ID': batchId,
    'Nome': name,
    'Data Pagamento': paymentDate,
    'Semana Referência': weekRef,
    'Status': 'Aberto',
    'Pasta Drive ID': batchFolder.getId(),
    'Pasta Drive URL': batchFolder.getUrl(),
    'Criado Por': sess.name,
    'Criado Em': now,
    'Fechado Em': '',
    'Observações': obs,
    'Pasta Comprovantes ID': receiptsFolder.getId(),
    'Pasta Comprovantes URL': receiptsFolder.getUrl()
  };
  appendObjRow_(sh, batchRowObj);
  invalidateCache_(SH.LOTES);

  return {
    ok: true,
    batch: formatBatchObj_(batchRowObj),
    config: getAdminConfig_(cfg)
  };
}

function handleUpdateBatch_(body) {
  requireSession_(body.token, ['admin_temm']);
  const batchId = String(body.batchId || '');
  const row = findById_(SH.LOTES, 'Lote ID', batchId);
  if (!row) throw new Error('Lote não encontrado.');

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.LOTES);
  const prevName = String(row.data['Nome'] || '');
  const prevDate = normDateStr_(row.data['Data Pagamento']);
  const newName = body.name !== undefined && String(body.name).trim() ? String(body.name).trim() : prevName;
  const newDate = body.paymentDate !== undefined && String(body.paymentDate).trim() ? normDateStr_(body.paymentDate) : prevDate;
  const newStatus = body.status ? String(body.status) : String(row.data['Status']);

  const batchPatch = {};
  if (body.name && newName !== prevName) batchPatch['Nome'] = newName;
  if (body.paymentDate && newDate !== prevDate) batchPatch['Data Pagamento'] = newDate;
  if (body.weekRef !== undefined) batchPatch['Semana Referência'] = formatWeekDisplay_(body.weekRef);
  if (body.obs !== undefined) batchPatch['Observações'] = String(body.obs);
  if (body.status) {
    batchPatch['Status'] = newStatus;
    if (newStatus === 'Fechado' || newStatus === 'Pago') {
      batchPatch['Fechado Em'] = nowIso_();
    }
  }
  updateRowBatch_(sh, row, batchPatch);
  invalidateCache_(SH.LOTES);

  // Renomeia as pastas correspondentes (Lotes/ e Comprovantes de Pagamentos/) sempre que Nome ou Data mudarem
  if (newName !== prevName || newDate !== prevDate) {
    const folderName = sanitizeFilename_(newName) + (newDate ? ' (' + fmtDateBr_(newDate).replace(/\//g, '-') + ')' : '');
    const folderId = String(row.data['Pasta Drive ID'] || '');
    if (folderId) {
      try {
        DriveApp.getFolderById(folderId).setName(folderName);
      } catch (renameErr) {
        Logger.log('Aviso ao renomear pasta do lote no Drive: ' + renameErr);
      }
    }
    const receiptsFolderId = String(row.data['Pasta Comprovantes ID'] || '');
    if (receiptsFolderId) {
      try {
        DriveApp.getFolderById(receiptsFolderId).setName(folderName);
      } catch (renameCompErr) {
        Logger.log('Aviso ao renomear pasta de comprovantes do lote no Drive: ' + renameCompErr);
      }
    }
  }

  // Propaga alterações nas solicitações vinculadas em 1 única leitura + escrita em lote
  const shouldSyncName = newName !== prevName;
  const shouldSyncDate = Boolean(body.propagateDate && newDate);
  const shouldPropStatus = Boolean(body.propagateRequestStatus && VALID_STATUS.indexOf(body.propagateRequestStatus) !== -1);
  const updatedRequests = [];

  if (shouldSyncName || shouldSyncDate || shouldPropStatus) {
    const cfg = getConfigMap_();
    const solSh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
    const allSolRows = readTable_(SH.SOLICITACOES);
    const now = nowIso_();
    const rowPatches = {};
    const statusEmailsToSend = [];

    allSolRows.forEach(function (r) {
      if (String(r.data['Lote ID']) !== batchId) return;
      const p = {};
      let changed = false;
      if (shouldSyncName) { p['Lote Nome'] = newName; changed = true; }
      if (shouldSyncDate) {
        p['Previsão Pagamento'] = newDate;
        changed = true;
        renameNfFileIfPresent_(r.data['NF Drive ID'], newDate, r.data['Razão Social ou Nome Completo'], r.data['Valor']);
      }
      if (shouldPropStatus && String(r.data['Status']) !== body.propagateRequestStatus) {
        p['Status'] = body.propagateRequestStatus;
        p['Atualizado em'] = now;
        changed = true;
        statusEmailsToSend.push({
          doc: r.data['CNPJ ou CPF'],
          id: String(r.data['ID']),
          status: body.propagateRequestStatus,
          declaredValue: Number(r.data['Valor'] || 0),
          paymentForecast: normDateStr_(shouldSyncDate ? newDate : (r.data['Previsão Pagamento'] || newDate || '')),
          weekRef: String(r.data['Semana Referência'] || ''),
          receiptUrl: String(r.data['Comprovante URL'] || '')
        });
      }
      if (changed) {
        rowPatches[r.rowIndex] = p;
        Object.keys(p).forEach(function (k) { r.data[k] = p[k]; });
        updatedRequests.push(formatRequestObj_(r.data));
      }
    });

    if (Object.keys(rowPatches).length > 0) {
      updateMultipleRowsBatch_(solSh, allSolRows, rowPatches);
    }

    // Enfileira e-mails de status em lote (sem travar o clique!)
    if (statusEmailsToSend.length > 0) {
      statusEmailsToSend.forEach(function (info) {
        try {
          const profRow = findRequesterRow_(info.doc);
          if (profRow) sendRequesterStatusEmail_(formatRequesterProfile_(profRow.data), info, cfg);
        } catch (e) {}
      });
    }
  }

  return {
    ok: true,
    batch: formatBatchObj_(row.data),
    updatedRequests: updatedRequests,
    config: getAdminConfig_(getConfigMap_())
  };
}

function handleAssignBatch_(body) {
  const sess = requireSession_(body.token, ['admin_temm']);
  const reqId = String(body.requestId || '');
  const targetBatchId = String(body.targetBatchId || '');
  const justification = String(body.justification || '').trim();

  const reqRow = findById_(SH.SOLICITACOES, 'ID', reqId);
  if (!reqRow) throw new Error('Solicitação não encontrada.');

  const prevBatchId = String(reqRow.data['Lote ID'] || '');
  const prevBatchName = String(reqRow.data['Lote Nome'] || '');

  if (prevBatchId && prevBatchId !== targetBatchId && !justification) {
    throw new Error('Informe uma justificativa obrigatória para alterar o lote desta solicitação.');
  }

  const cfg = getConfigMap_();
  let targetFolderId = cfg.pasta_sem_lote_id;
  let targetBatchName = '';
  let targetPaymentDate = normDateStr_(reqRow.data['Previsão Pagamento']);

  if (targetBatchId) {
    const batchRow = findById_(SH.LOTES, 'Lote ID', targetBatchId);
    if (!batchRow) throw new Error('Lote de destino não encontrado.');
    if (String(batchRow.data['Status']) === 'Fechado' && !body.forceClosed) {
      throw new Error('Este lote está fechado. Reabra o lote ou selecione um lote aberto.');
    }
    targetBatchName = String(batchRow.data['Nome'] || '');
    targetFolderId = String(batchRow.data['Pasta Drive ID'] || cfg.pasta_sem_lote_id);
    if (batchRow.data['Data Pagamento']) targetPaymentDate = normDateStr_(batchRow.data['Data Pagamento']);
  }

  const nfFileId = String(reqRow.data['NF Drive ID'] || '');
  if (nfFileId && targetFolderId) {
    try {
      DriveApp.getFileById(nfFileId).moveTo(DriveApp.getFolderById(targetFolderId));
    } catch (moveErr) { Logger.log('Aviso ao mover NF: ' + moveErr); }
  }
  if (nfFileId && targetPaymentDate) {
    renameNfFileIfPresent_(nfFileId, targetPaymentDate, reqRow.data['Razão Social ou Nome Completo'], reqRow.data['Valor']);
  }

  const now = nowIso_();
  const shSol = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  updateRowBatch_(shSol, reqRow, {
    'Lote ID': targetBatchId,
    'Lote Nome': targetBatchName,
    'Previsão Pagamento': targetPaymentDate,
    'Atualizado em': now
  });

  let historyEntry = null;
  if (prevBatchId !== targetBatchId) {
    const shHist = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.HIST_LOTES);
    const histObj = {
      'Hist ID': 'HST-' + Date.now(),
      'Data/Hora': now,
      'Solicitacao ID': reqId,
      'Solicitante': String(reqRow.data['Razão Social ou Nome Completo'] || ''),
      'Lote Anterior ID': prevBatchId,
      'Lote Anterior Nome': prevBatchName || 'Sem lote',
      'Lote Novo ID': targetBatchId,
      'Lote Novo Nome': targetBatchName || 'Sem lote',
      'Justificativa': justification || 'Alocação inicial no lote',
      'Responsável': sess.name,
      'Perfil': sess.role
    };
    appendObjRow_(shHist, histObj);
    historyEntry = formatBatchHistoryObj_(histObj);
  }

  return {
    ok: true,
    batchName: targetBatchName,
    paymentForecast: targetPaymentDate,
    request: formatRequestObj_(reqRow.data),
    historyEntry: historyEntry
  };
}

/**
 * Vincula várias solicitações a um lote em UMA única chamada (lote de escrita no Sheets).
 */
function handleAssignBatchBulk_(body) {
  const sess = requireSession_(body.token, ['admin_temm']);
  const ids = Array.isArray(body.requestIds) ? body.requestIds.map(String).filter(Boolean) : [];
  const targetBatchId = String(body.targetBatchId || '');
  const justification = String(body.justification || 'Vinculação em lote').trim();

  if (!ids.length) throw new Error('Selecione ao menos uma solicitação.');
  if (!targetBatchId) throw new Error('Informe o lote de destino.');

  const batchRow = findById_(SH.LOTES, 'Lote ID', targetBatchId);
  if (!batchRow) throw new Error('Lote de destino não encontrado.');
  if (String(batchRow.data['Status']) === 'Fechado' && !body.forceClosed) {
    throw new Error('Este lote está fechado. Reabra o lote ou selecione um lote aberto.');
  }

  const cfg = getConfigMap_();
  const targetBatchName = String(batchRow.data['Nome'] || '');
  const targetFolderId = String(batchRow.data['Pasta Drive ID'] || cfg.pasta_sem_lote_id);
  const targetPaymentDate = normDateStr_(batchRow.data['Data Pagamento']);
  let targetFolder = null;
  if (targetFolderId) {
    try { targetFolder = DriveApp.getFolderById(targetFolderId); } catch (e) {}
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const shSol = ss.getSheetByName(SH.SOLICITACOES);
  const allSolRows = readTable_(SH.SOLICITACOES);
  const idSet = {};
  ids.forEach(function (id) { idSet[id] = true; });

  const now = nowIso_();
  const rowPatches = {};
  const updatedRequests = [];
  const histRows = [];
  const historyEntries = [];
  let seq = 0;

  allSolRows.forEach(function (r) {
    const rid = String(r.data['ID']);
    if (!idSet[rid]) return;
    const prevBatchId = String(r.data['Lote ID'] || '');
    const prevBatchName = String(r.data['Lote Nome'] || '');
    const payDate = targetPaymentDate || normDateStr_(r.data['Previsão Pagamento']);

    const nfFileId = String(r.data['NF Drive ID'] || '');
    if (nfFileId && targetFolder) {
      try { DriveApp.getFileById(nfFileId).moveTo(targetFolder); } catch (e) {}
    }
    if (nfFileId && payDate) {
      renameNfFileIfPresent_(nfFileId, payDate, r.data['Razão Social ou Nome Completo'], r.data['Valor']);
    }

    const patch = {
      'Lote ID': targetBatchId,
      'Lote Nome': targetBatchName,
      'Previsão Pagamento': payDate,
      'Atualizado em': now
    };
    rowPatches[r.rowIndex] = patch;
    Object.keys(patch).forEach(function (k) { r.data[k] = patch[k]; });
    updatedRequests.push(formatRequestObj_(r.data));

    if (prevBatchId !== targetBatchId) {
      seq++;
      const hid = 'HST-' + (Date.now() + seq);
      const solName = String(r.data['Razão Social ou Nome Completo'] || '');
      histRows.push([
        hid, now, rid, solName,
        prevBatchId, prevBatchName || 'Sem lote',
        targetBatchId, targetBatchName || 'Sem lote',
        justification || 'Vinculação em lote',
        sess.name, sess.role
      ]);
      historyEntries.push({
        id: hid, date: now, requestId: rid, requesterName: solName,
        prevBatchId: prevBatchId, prevBatchName: prevBatchName || 'Sem lote',
        newBatchId: targetBatchId, newBatchName: targetBatchName || 'Sem lote',
        justification: justification || 'Vinculação em lote', by: sess.name, role: sess.role
      });
    }
  });

  if (Object.keys(rowPatches).length > 0) {
    updateMultipleRowsBatch_(shSol, allSolRows, rowPatches);
  }
  if (histRows.length > 0) {
    const shHist = ss.getSheetByName(SH.HIST_LOTES);
    shHist.getRange(shHist.getLastRow() + 1, 1, histRows.length, 11).setValues(histRows);
  }

  return {
    ok: true,
    count: updatedRequests.length,
    updatedRequests: updatedRequests,
    historyEntries: historyEntries
  };
}

/**
 * Garante que a subpasta do lote dentro de `Comprovantes de Pagamentos/` exista no Drive
 * (criando automaticamente para lotes antigos que ainda não possuíam a subpasta).
 */
function ensureBatchReceiptsFolder_(batchRow, cfg) {
  let receiptsFolder = null;
  const existingId = String(batchRow.data['Pasta Comprovantes ID'] || '').trim();
  if (existingId) {
    try {
      const f = DriveApp.getFolderById(existingId);
      if (f && !f.isTrashed()) receiptsFolder = f;
    } catch (e) { receiptsFolder = null; }
  }
  if (receiptsFolder) return receiptsFolder;

  const rootFolder = DriveApp.getFolderById(cfg.pasta_raiz_drive_id);
  const compParent = getOrCreateSubfolder_(rootFolder, cfg.pasta_comprovantes_id, 'Comprovantes de Pagamentos');
  if (!cfg.pasta_comprovantes_id) {
    setConfigValuesBatch_({ pasta_comprovantes_id: compParent.getId() });
    cfg.pasta_comprovantes_id = compParent.getId();
  }

  const name = String(batchRow.data['Nome'] || batchRow.data['Lote ID'] || 'Lote').trim();
  const paymentDate = normDateStr_(batchRow.data['Data Pagamento']);
  const folderName = sanitizeFilename_(name) + (paymentDate ? ' (' + fmtDateBr_(paymentDate).replace(/\//g, '-') + ')' : '');

  // Se já existir subpasta com exatamente esse nome em Comprovantes de Pagamentos, reaproveita
  const it = compParent.getFoldersByName(folderName);
  if (it.hasNext()) {
    receiptsFolder = it.next();
  } else {
    receiptsFolder = compParent.createFolder(folderName);
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const shLotes = ensureSheet_(ss, SH.LOTES, [
    'Lote ID', 'Nome', 'Data Pagamento', 'Semana Referência', 'Status',
    'Pasta Drive ID', 'Pasta Drive URL', 'Criado Por', 'Criado Em', 'Fechado Em',
    'Observações', 'Pasta Comprovantes ID', 'Pasta Comprovantes URL'
  ]);
  // Garante headers atualizados na referência da linha antes de gravar
  const freshHeaders = shLotes.getRange(1, 1, 1, shLotes.getLastColumn()).getValues()[0].map(String);
  batchRow.headers = freshHeaders;
  updateRowBatch_(shLotes, batchRow, {
    'Pasta Comprovantes ID': receiptsFolder.getId(),
    'Pasta Comprovantes URL': receiptsFolder.getUrl()
  });
  invalidateCache_(SH.LOTES);
  return receiptsFolder;
}

function extractDriveFileId_(url) {
  const s = String(url || '');
  const m1 = s.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m1) return m1[1];
  const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  return m2 ? m2[1] : '';
}

function collectLinkedReceiptIds_(allSolRows) {
  const used = {};
  (allSolRows || []).forEach(function (r) {
    const idCol = String(r.data['Comprovante Drive ID'] || '').trim();
    if (idCol) used[idCol] = String(r.data['ID'] || '');
    const idUrl = extractDriveFileId_(r.data['Comprovante URL']);
    if (idUrl) used[idUrl] = String(r.data['ID'] || '');
  });
  return used;
}

/**
 * Lista os arquivos presentes na pasta `Comprovantes de Pagamentos/<Lote>/` no Drive,
 * ocultando automaticamente todos os que já foram vinculados a algum pagamento.
 */
function handleListBatchReceiptFiles_(body) {
  requireSession_(body.token, ['admin_temm']);
  const batchId = String(body.batchId || '');
  const batchRow = findById_(SH.LOTES, 'Lote ID', batchId);
  if (!batchRow) throw new Error('Lote não encontrado.');

  const cfg = getConfigMap_();
  const folder = ensureBatchReceiptsFolder_(batchRow, cfg);
  const allSolRows = readTable_(SH.SOLICITACOES);
  const linkedMap = collectLinkedReceiptIds_(allSolRows);

  const availableFiles = [];
  let linkedCount = 0;
  let totalFiles = 0;

  const files = folder.getFiles();
  while (files.hasNext()) {
    const f = files.next();
    if (f.isTrashed()) continue;
    totalFiles++;
    const fid = f.getId();
    if (linkedMap[fid]) {
      linkedCount++;
      continue;
    }
    availableFiles.push({
      id: fid,
      name: f.getName(),
      url: f.getUrl(),
      mimeType: f.getMimeType(),
      size: f.getSize(),
      updatedAt: normDateTimeStr_(f.getLastUpdated())
    });
  }

  availableFiles.sort(function (a, b) {
    return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR', { sensitivity: 'base' });
  });

  return {
    ok: true,
    batch: formatBatchObj_(batchRow.data),
    availableFiles: availableFiles,
    linkedCount: linkedCount,
    totalFiles: totalFiles
  };
}

/**
 * Vincula em massa arquivos já presentes na pasta de comprovantes do lote aos respectivos pagamentos,
 * renomeia cada arquivo no padrão `DD-MM-AAAA - NOME - VALOR.<ext>`, ajusta compartilhamento,
 * grava tudo em 1 escrita em lote (`updateMultipleRowsBatch_`) e enfileira os e-mails de "Pago".
 */
function handleLinkBatchReceipts_(body) {
  requireSession_(body.token, ['admin_temm']);
  const batchId = String(body.batchId || '');
  const links = Array.isArray(body.links) ? body.links : [];
  if (!batchId) throw new Error('Lote não informado.');
  if (!links.length) throw new Error('Selecione ao menos um comprovante para vincular.');

  const batchRow = findById_(SH.LOTES, 'Lote ID', batchId);
  if (!batchRow) throw new Error('Lote não encontrado.');

  const cfg = getConfigMap_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const shSol = ss.getSheetByName(SH.SOLICITACOES);
  const allSolRows = readTable_(SH.SOLICITACOES);
  const alreadyLinked = collectLinkedReceiptIds_(allSolRows);

  const solById = {};
  allSolRows.forEach(function (r) { solById[String(r.data['ID'])] = r; });

  const markPaid = body.markPaid !== false;
  const batchPayDate = normDateStr_(batchRow.data['Data Pagamento']);
  const now = nowIso_();
  const usedInPayload = {};
  const rowPatches = {};
  const updatedRequests = [];
  const linkedFileIds = [];
  const paidEmailsToSend = [];

  links.forEach(function (item) {
    const reqId = String((item && item.requestId) || '').trim();
    const fileId = String((item && item.fileId) || '').trim();
    if (!reqId || !fileId) return;

    if (usedInPayload[fileId]) {
      throw new Error('O mesmo comprovante foi selecionado para mais de um pagamento.');
    }
    if (alreadyLinked[fileId] && alreadyLinked[fileId] !== reqId) {
      throw new Error('Um dos comprovantes selecionados já está vinculado à solicitação ' + alreadyLinked[fileId] + '.');
    }

    const reqRow = solById[reqId];
    if (!reqRow) throw new Error('Solicitação não encontrada: ' + reqId);

    const driveFile = DriveApp.getFileById(fileId);
    if (driveFile.isTrashed()) throw new Error('Arquivo de comprovante foi movido para a lixeira: ' + fileId);

    // Libera visualização via link para a Teacher/Fornecedor conseguir abrir no portal
    try {
      driveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (shareErr) {
      Logger.log('Aviso ao ajustar compartilhamento do comprovante: ' + shareErr);
    }

    // Renomeia o arquivo no padrão DD-MM-AAAA - NOME - VALOR.<ext>
    const payDate = normDateStr_(reqRow.data['Previsão Pagamento']) || batchPayDate || normDateStr_(reqRow.data['Data de Vencimento / Pagar até']);
    const ext = getExt_(driveFile.getName()) || 'pdf';
    const newFileName = buildReceiptFilename_(payDate, reqRow.data['Razão Social ou Nome Completo'], reqRow.data['Valor'], ext);
    try {
      driveFile.setName(newFileName);
    } catch (renErr) {
      Logger.log('Aviso ao renomear comprovante no Drive: ' + renErr);
    }

    const fileUrl = driveFile.getUrl();
    const prevStatus = String(reqRow.data['Status'] || '');
    const patch = {
      'Comprovante URL': fileUrl,
      'Comprovante Drive ID': fileId,
      'Atualizado em': now
    };
    if (markPaid) patch['Status'] = 'Pago';

    rowPatches[reqRow.rowIndex] = patch;
    Object.keys(patch).forEach(function (k) { reqRow.data[k] = patch[k]; });
    updatedRequests.push(formatRequestObj_(reqRow.data));
    linkedFileIds.push(fileId);
    usedInPayload[fileId] = reqId;
    alreadyLinked[fileId] = reqId;

    if (markPaid && prevStatus !== 'Pago') {
      paidEmailsToSend.push({
        doc: reqRow.data['CNPJ ou CPF'],
        id: reqId,
        status: 'Pago',
        declaredValue: Number(reqRow.data['Valor'] || 0),
        paymentForecast: payDate,
        weekRef: String(reqRow.data['Semana Referência'] || ''),
        receiptUrl: fileUrl
      });
    }
  });

  if (Object.keys(rowPatches).length > 0) {
    updateMultipleRowsBatch_(shSol, allSolRows, rowPatches);
  }

  // Opcional: marca o lote como Pago se solicitado e todas as solicitações dele estiverem pagas
  if (body.markBatchPaid) {
    const batchItems = allSolRows.filter(function (r) { return String(r.data['Lote ID']) === batchId; });
    const allPaid = batchItems.length > 0 && batchItems.every(function (r) { return String(r.data['Status']) === 'Pago'; });
    if (allPaid && String(batchRow.data['Status']) !== 'Pago') {
      const shLotes = ss.getSheetByName(SH.LOTES);
      updateRowBatch_(shLotes, batchRow, { 'Status': 'Pago', 'Fechado Em': now });
      invalidateCache_(SH.LOTES);
    }
  }

  // Enfileira e-mails de "Pago" sem travar a resposta
  paidEmailsToSend.forEach(function (info) {
    try {
      const profRow = findRequesterRow_(info.doc);
      if (profRow) sendRequesterStatusEmail_(formatRequesterProfile_(profRow.data), info, cfg);
    } catch (e) {}
  });

  return {
    ok: true,
    count: updatedRequests.length,
    updatedRequests: updatedRequests,
    linkedFileIds: linkedFileIds,
    batch: formatBatchObj_(batchRow.data),
    config: getAdminConfig_(getConfigMap_())
  };
}

function handleUploadReceipt_(body) {
  requireSession_(body.token, ['admin_temm']);
  const reqId = String(body.requestId || '');
  const file = body.file;
  if (!file || !file.base64 || !file.name) throw new Error('Selecione o arquivo do comprovante.');

  const reqRow = findById_(SH.SOLICITACOES, 'ID', reqId);
  if (!reqRow) throw new Error('Solicitação não encontrada.');

  const cfg = getConfigMap_();
  let folder = null;
  const reqBatchId = String(reqRow.data['Lote ID'] || '');
  if (reqBatchId) {
    const bRow = findById_(SH.LOTES, 'Lote ID', reqBatchId);
    if (bRow) {
      try { folder = ensureBatchReceiptsFolder_(bRow, cfg); } catch (e) { folder = null; }
    }
  }
  if (!folder) {
    const rootFolder = DriveApp.getFolderById(cfg.pasta_raiz_drive_id);
    folder = getOrCreateSubfolder_(rootFolder, cfg.pasta_comprovantes_id, 'Comprovantes de Pagamentos');
  }

  const ext = getExt_(file.name) || 'pdf';
  const payDate = normDateStr_(reqRow.data['Previsão Pagamento']) || normDateStr_(reqRow.data['Data de Vencimento / Pagar até']);
  const saved = saveBase64File_(
    folder, file.base64, file.mimeType || 'application/pdf',
    buildReceiptFilename_(payDate, reqRow.data['Razão Social ou Nome Completo'], reqRow.data['Valor'], ext)
  );

  const shSol = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  const markPaid = body.markPaid !== false;
  const patch = {
    'Comprovante URL': saved.url,
    'Comprovante Drive ID': saved.id,
    'Atualizado em': nowIso_()
  };
  if (markPaid) patch['Status'] = 'Pago';
  updateRowBatch_(shSol, reqRow, patch);

  if (markPaid) {
    try {
      const profRow = findRequesterRow_(reqRow.data['CNPJ ou CPF']);
      if (profRow) {
        sendRequesterStatusEmail_(formatRequesterProfile_(profRow.data), {
          id: reqId, status: 'Pago',
          declaredValue: Number(reqRow.data['Valor'] || 0),
          paymentForecast: payDate,
          weekRef: String(reqRow.data['Semana Referência'] || ''),
          receiptUrl: saved.url
        }, cfg);
      }
    } catch (e) {}
  }

  return { ok: true, receiptUrl: saved.url, request: formatRequestObj_(reqRow.data) };
}

/* ════════════════════════════════════════════════════════════════════════════
   8. ADMIN: USUÁRIOS, PERMISSÕES GRANULARES, RESET DE PIN ALEATÓRIO E CONFIG
   ════════════════════════════════════════════════════════════════════════════ */
function handleSaveInternalUser_(body) {
  requireSession_(body.token, ['admin_temm']);
  const email = String(body.email || '').trim().toLowerCase();
  const name = String(body.name || '').trim();
  const rawRole = String(body.role || 'empresa_coord');
  const role = rawRole === 'admin_temm' ? 'admin_temm' : (rawRole === 'empresa_socia' ? 'empresa_socia' : 'empresa_coord');
  const pin = String(body.pin || '').trim();
  const linkedDoc = onlyDigits_(body.linkedDoc || '');
  const notifyEmail = Boolean(body.notifyEmail);
  const active = body.active !== false;
  let perms;
  if (role === 'admin_temm') {
    perms = { canCoordView: true, verSolicitacoes: true, conferirAulas: true, verLotes: true, verPagamentos: true, verComprovantes: true };
  } else if (role === 'empresa_socia') {
    perms = Object.assign(
      {}, DEFAULT_PERMS,
      { canCoordView: true, verSolicitacoes: true, conferirAulas: false, verLotes: true, verPagamentos: true, verComprovantes: true },
      body.permissions || {}
    );
  } else {
    perms = Object.assign({}, DEFAULT_PERMS, { canCoordView: true }, body.permissions || {});
  }

  if (!email || email.indexOf('@') === -1) throw new Error('E-mail inválido.');
  if (!name) throw new Error('Informe o nome.');

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.USUARIOS);
  const rows = readTable_(SH.USUARIOS);
  const existing = rows.find(function (r) { return String(r.data['Email'] || '').trim().toLowerCase() === email; });
  let createdAt = nowIso_();

  if (existing) {
    const patch = {
      'Nome': name,
      'Perfil': role,
      'Permissoes JSON': JSON.stringify(perms),
      'CPF CNPJ Vinculado': linkedDoc,
      'Recebe Resumo Email': notifyEmail,
      'Ativo': active
    };
    if (pin.length >= 4) patch['PIN Hash'] = hashPin_(pin);
    updateRowBatch_(sh, existing, patch);
    createdAt = String(existing.data['Criado Em'] || createdAt);
  } else {
    if (pin.length < 4) throw new Error('Defina um PIN de pelo menos 4 caracteres para o novo usuário.');
    appendObjRow_(sh, {
      'Email': email,
      'Nome': name,
      'Perfil': role,
      'PIN Hash': hashPin_(pin),
      'Trocar PIN?': false,
      'Permissoes JSON': JSON.stringify(perms),
      'CPF CNPJ Vinculado': linkedDoc,
      'Recebe Resumo Email': notifyEmail,
      'Ativo': active,
      'Criado Em': createdAt
    });
  }
  invalidateCache_(SH.USUARIOS);

  return {
    ok: true,
    internalUser: {
      email: email, name: name, role: role, linkedDoc: linkedDoc,
      permissions: perms, notifyEmail: notifyEmail, active: active, createdAt: createdAt
    }
  };
}

function handleDeleteInternalUser_(body) {
  const sess = requireSession_(body.token, ['admin_temm']);
  const email = String(body.email || '').trim().toLowerCase();
  if (email === sess.email) throw new Error('Você não pode excluir o próprio usuário logado.');
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.USUARIOS);
  const rows = readTable_(SH.USUARIOS);
  const existing = rows.find(function (r) { return String(r.data['Email'] || '').trim().toLowerCase() === email; });
  if (!existing) throw new Error('Usuário não encontrado.');
  sh.deleteRow(existing.rowIndex);
  invalidateCache_(SH.USUARIOS);
  return { ok: true, email: email };
}

function handleAdminUpdateRequester_(body) {
  requireSession_(body.token, ['admin_temm']);
  const doc = onlyDigits_(body.doc);
  const row = findRequesterRow_(doc);
  if (!row) throw new Error('Solicitante não encontrado.');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ensureSheet_(ss, SH.SOLICITANTES, [
    'CNPJ ou CPF', 'Tipo', 'Razão Social ou Nome Completo', 'PIN Hash', 'Trocar PIN?',
    'Email', 'Telefone DDD', 'Chave PIX', 'Tipo Conta PIX', 'Justificativa PIX PF',
    'Chave PIX Anterior', 'PIX Alterado Em', 'PIX Alterado Pendente?',
    'Meio Pagamento Padrão', 'Forma Pagamento Padrão', 'Valor Hora', 'Valor Hora Travado',
    'Prefs Email JSON', 'Permissoes JSON', 'Ativo', 'Criado Em', 'Atualizado Em',
    'Cargo', 'Cargo Gerencial'
  ]);
  row.headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);

  const patch = { 'Atualizado Em': nowIso_() };
  if (body.name) patch['Razão Social ou Nome Completo'] = String(body.name).trim();
  if ((Array.isArray(body.cargos) && body.cargos.length) || (body.cargo !== undefined && String(body.cargo).trim())) {
    const cn = normalizeCargos_(body.cargos, body.cargo, body.tipo);
    patch['Cargo'] = cn.cargoStr;
    patch['Tipo'] = cn.tipo;
  } else if (body.tipo) {
    patch['Tipo'] = body.tipo === 'fornecedor' ? 'fornecedor' : 'teacher';
  }
  if (body.managerRole !== undefined) {
    const mr = String(body.managerRole || '').trim();
    patch['Cargo Gerencial'] = (mr === 'empresa_socia' || mr === 'empresa_coord') ? mr : '';
  }
  if (body.hourlyRate !== undefined) patch['Valor Hora'] = Number(body.hourlyRate || 0);
  if (body.rateLocked !== undefined) patch['Valor Hora Travado'] = Boolean(body.rateLocked);
  if (body.active !== undefined) patch['Ativo'] = Boolean(body.active);
  if (body.permissions !== undefined) {
    patch['Permissoes JSON'] = JSON.stringify(Object.assign({}, DEFAULT_PERMS, body.permissions));
  }
  if (body.resetPin && String(body.resetPin).trim().length >= 4) {
    patch['PIN Hash'] = hashPin_(body.resetPin);
    patch['Trocar PIN?'] = body.forceChangePin !== false;
  }

  updateRowBatch_(sh, row, patch);
  invalidateCache_(SH.SOLICITANTES);
  return { ok: true, requester: formatRequesterProfile_(row.data) };
}

function handleAdminResetRequesterPin_(body) {
  requireSession_(body.token, ['admin_temm']);
  const doc = onlyDigits_(body.doc);
  const row = findRequesterRow_(doc);
  if (!row) throw new Error('Solicitante não encontrado.');

  const tempPin = String(Math.floor(100000 + Math.random() * 900000));
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITANTES);
  updateRowBatch_(sh, row, {
    'PIN Hash': hashPin_(tempPin),
    'Trocar PIN?': true,
    'Atualizado Em': nowIso_()
  });
  invalidateCache_(SH.SOLICITANTES);

  return {
    ok: true,
    tempPin: tempPin,
    name: String(row.data['Razão Social ou Nome Completo'] || ''),
    phone: String(row.data['Telefone DDD'] || '')
  };
}

function handleSaveConfig_(body) {
  requireSession_(body.token, ['admin_temm']);
  const updates = body.config || {};
  const pairs = {};

  if (Array.isArray(updates.categories)) pairs.categorias_json = JSON.stringify(updates.categories.map(String).filter(Boolean));
  if (Array.isArray(updates.requesterRoles)) {
    const cleaned = updates.requesterRoles.map(function (s) { return String(s || '').trim(); }).filter(Boolean);
    if (!cleaned.some(function (s) { return s.toLowerCase() === 'teacher'; })) cleaned.unshift('Teacher');
    pairs.cargos_solicitante_json = JSON.stringify(cleaned);
  }
  if (Array.isArray(updates.payMethods)) pairs.meios_pagamento_json = JSON.stringify(updates.payMethods.map(String).filter(Boolean));
  if (Array.isArray(updates.payForms)) pairs.formas_pagamento_json = JSON.stringify(updates.payForms.map(String).filter(Boolean));
  if (updates.notifyEmailActive !== undefined) pairs.notificar_email_ativo = updates.notifyEmailActive ? 'true' : 'false';
  if (updates.asyncEmailActive !== undefined) pairs.envio_email_assincrono = updates.asyncEmailActive ? 'true' : 'false';
  if (updates.notifyEmails !== undefined) pairs.emails_notificacao = String(updates.notifyEmails).trim();
  if (updates.niboEmailTo !== undefined) pairs.email_destino_nibo = String(updates.niboEmailTo).trim();
  if (updates.brevoSenderEmail !== undefined) pairs.brevo_sender_email = String(updates.brevoSenderEmail).trim();
  if (updates.brevoSenderName !== undefined) pairs.brevo_sender_name = String(updates.brevoSenderName).trim();
  if (updates.whatsappSupport !== undefined) pairs.whatsapp_suporte = onlyDigits_(updates.whatsappSupport);
  if (updates.lockHourlyRate !== undefined) pairs.trava_valor_hora_teacher = updates.lockHourlyRate ? 'true' : 'false';
  if (updates.companyName !== undefined) pairs.nome_empresa = String(updates.companyName).trim();
  if (updates.rootDriveFolderId !== undefined && String(updates.rootDriveFolderId).trim()) {
    pairs.pasta_raiz_drive_id = String(updates.rootDriveFolderId).trim();
  }

  if (Object.keys(pairs).length > 0) setConfigValuesBatch_(pairs);

  return { ok: true, config: getAdminConfig_(getConfigMap_()) };
}

function handleProcessEmailQueueNow_(body) {
  requireSession_(body.token, ['admin_temm']);
  const res = processarFilaEmails();
  return { ok: true, sent: res.sent, failed: res.failed, pending: res.pending };
}

/* ════════════════════════════════════════════════════════════════════════════
   9. E-MAILS VIA BREVO API v3 + FILA ASSÍNCRONA (NÃO TRAVA OS CLIQUES NO PORTAL)
   - Configure BREVO_API_KEY em: Configurações do projeto → Propriedades do script.
   - Remetente padrão: regis.sousa@temmgestao.com (ajustável em Configurações).
   ════════════════════════════════════════════════════════════════════════════ */
const BREVO_API_URL_ = 'https://api.brevo.com/v3/smtp/email';

function stripHtmlToText_(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h1|h2|h3|li)>/gi, '\n')
    .replace(/<\/td>/gi, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Envia e-mail transacional via Brevo API v3 (quando BREVO_API_KEY estiver configurada
 * nas Propriedades do script). Para notificações em fila sem chave ainda, faz fallback
 * seguro para MailApp com corpo texto+HTML.
 */
function sendPortalEmail_(cfg, opts) {
  const c = cfg || getConfigMap_();
  const rawTo = String(opts.to || '').trim();
  const toEmails = rawTo.split(/[,;]+/).map(function (e) { return e.trim(); }).filter(Boolean);
  if (!toEmails.length) throw new Error('Destinatário de e-mail vazio.');

  const subject = String(opts.subject || '');
  const htmlBody = String(opts.htmlBody || '');
  const textBody = opts.textBody ? String(opts.textBody) : stripHtmlToText_(htmlBody);
  const attachments = Array.isArray(opts.attachments) ? opts.attachments : [];

  const apiKey = String(PropertiesService.getScriptProperties().getProperty('BREVO_API_KEY') || '').trim();
  const senderEmail = String(c.brevo_sender_email || DEFAULT_CONFIG.brevo_sender_email || INITIAL_ADMIN_EMAIL).trim();
  const senderName = String(c.brevo_sender_name || DEFAULT_CONFIG.brevo_sender_name || 'Temm Gestão · Portal de Pagamentos').trim();

  if (apiKey) {
    const payload = {
      sender: { name: senderName, email: senderEmail },
      to: toEmails.map(function (em) { return { email: em }; }),
      subject: subject,
      htmlContent: htmlBody,
      textContent: textBody
    };
    if (attachments.length) {
      payload.attachment = attachments.map(function (att) {
        const b = att.blob || att;
        let nm = String(att.name || (b.getName ? b.getName() : 'documento.pdf')).trim();
        if (!/\.pdf$/i.test(nm)) nm = nm.replace(/\.[^.]+$/, '') + '.pdf';
        return {
          name: nm,
          content: Utilities.base64Encode(b.getBytes())
        };
      });
    }
    const resp = UrlFetchApp.fetch(BREVO_API_URL_, {
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      headers: {
        'api-key': apiKey,
        'accept': 'application/json'
      },
      payload: JSON.stringify(payload)
    });
    const code = resp.getResponseCode();
    if (code < 200 || code >= 300) {
      throw new Error('Erro no envio via Brevo (HTTP ' + code + '): ' + String(resp.getContentText() || '').slice(0, 240));
    }
    return { provider: 'brevo', code: code };
  }

  if (opts.requireBrevo) {
    throw new Error('Chave da API do Brevo não configurada. No Apps Script, abra Configurações do projeto → Propriedades do script e adicione a propriedade BREVO_API_KEY.');
  }

  const mailOpts = {
    to: toEmails.join(','),
    subject: subject,
    body: textBody,
    htmlBody: htmlBody
  };
  if (attachments.length) {
    mailOpts.attachments = attachments.map(function (att) { return att.blob || att; });
  }
  MailApp.sendEmail(mailOpts);
  return { provider: 'mailapp' };
}

function enqueueOrSendEmail_(cfg, to, subject, htmlBody) {
  if (!to) return;
  const asyncWanted = cfg && cfg.envio_email_assincrono !== undefined ? isTrue_(cfg.envio_email_assincrono) : true;
  const triggerReady = PropertiesService.getScriptProperties().getProperty('EMAIL_QUEUE_TRIGGER_READY') === 'true';

  if (asyncWanted && triggerReady) {
    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      let sh = ss.getSheetByName(SH.FILA_EMAILS);
      if (!sh) {
        sh = ensureSheet_(ss, SH.FILA_EMAILS, ['Email ID', 'Criado Em', 'Para', 'Assunto', 'HTML', 'Status', 'Tentativas', 'Erro', 'Enviado Em']);
      }
      const nextRow = sh.getLastRow() + 1;
      sh.getRange(nextRow, 1, 1, 9).setValues([[
        'EML-' + Date.now() + '-' + Math.floor(100 + Math.random() * 900),
        nowIso_(), String(to), String(subject), String(htmlBody),
        'Pendente', 0, '', ''
      ]]);
      return;
    } catch (qErr) {
      Logger.log('Fallback envio imediato de e-mail: ' + qErr);
    }
  }

  sendPortalEmail_(cfg, { to: String(to), subject: String(subject), htmlBody: String(htmlBody) });
}

/**
 * Executada automaticamente pelo gatilho de tempo a cada 1 minuto (instalado por setupPlanilhaInicial).
 * Envia até 20 e-mails pendentes por rodada (via Brevo API quando configurado) sem travar o portal.
 */
function processarFilaEmails() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return { sent: 0, failed: 0, pending: 0 };
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(SH.FILA_EMAILS);
    if (!sh || sh.getLastRow() < 2) return { sent: 0, failed: 0, pending: 0 };

    const cfg = getConfigMap_();
    const range = sh.getRange(2, 1, sh.getLastRow() - 1, 9);
    const values = range.getValues();
    let sent = 0, failed = 0, pending = 0, dirty = false;
    const maxPerRun = 20;

    for (let i = 0; i < values.length; i++) {
      const status = String(values[i][5] || '');
      if (status !== 'Pendente') continue;
      if (sent + failed >= maxPerRun) { pending++; continue; }

      const to = String(values[i][2] || '').trim();
      const subject = String(values[i][3] || '');
      const html = String(values[i][4] || '');
      const tries = Number(values[i][6] || 0) + 1;
      values[i][6] = tries;

      if (!to) {
        values[i][5] = 'Erro';
        values[i][7] = 'Destinatário vazio';
        failed++; dirty = true;
        continue;
      }

      try {
        sendPortalEmail_(cfg, { to: to, subject: subject, htmlBody: html });
        values[i][5] = 'Enviado';
        values[i][7] = '';
        values[i][8] = nowIso_();
        sent++; dirty = true;
      } catch (e) {
        values[i][7] = String(e.message || e).slice(0, 200);
        values[i][5] = tries >= 3 ? 'Erro' : 'Pendente';
        failed++; dirty = true;
      }
    }

    if (dirty) range.setValues(values);
    return { sent: sent, failed: failed, pending: pending };
  } finally {
    lock.releaseLock();
  }
}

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
  const subject = '[Portal Pagamentos] Nova solicitação: ' + info.name + ' · ' + fmtMoney_(info.declaredValue)
    + (info.pixChanged ? ' [PIX ALTERADO]' : '')
    + (info.noNfException ? ' [SEM NF]' : '')
    + (hasDiff ? ' [DIVERGÊNCIA]' : '');

  const html = '' +
    '<div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;color:#10233e;border:1px solid #dce6ef;border-radius:14px;overflow:hidden;">' +
      '<div style="background:#071a34;color:#ffffff;padding:20px 24px;">' +
        '<div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#00cdd4;font-weight:bold;">TEMM GESTÃO · PORTAL DE PAGAMENTOS</div>' +
        '<h2 style="margin:6px 0 0;font-size:20px;">Nova Solicitação Recebida</h2>' +
      '</div>' +
      '<div style="padding:22px 24px;background:#ffffff;">' +
        (info.pixChanged ? '<div style="background:#fff1f2;border:1px solid #fda4af;border-radius:10px;padding:12px 14px;margin-bottom:12px;color:#9f1239;font-size:13px;"><strong>ATENÇÃO: Chave PIX alterada!</strong><br>Anterior: <code>' + info.prevPixKey + '</code> → Nova: <code>' + info.pixKey + '</code></div>' : '') +
        (info.noNfException ? '<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:12px 14px;margin-bottom:12px;color:#92400e;font-size:13px;"><strong>Solicitação enviada SEM Nota Fiscal (Exceção)</strong><br>Aguardando validação.' + (info.noNfReason ? '<br>Motivo: ' + info.noNfReason : '') + '</div>' : '') +
        '<table style="width:100%;border-collapse:collapse;font-size:13.5px;">' +
          '<tr><td style="padding:7px 0;color:#64748b;width:42%;">Protocolo</td><td style="padding:7px 0;font-weight:bold;">' + info.id + (info.createdByAdmin ? ' (lançado por ' + info.createdByAdmin + ')' : '') + '</td></tr>' +
          '<tr><td style="padding:7px 0;color:#64748b;">Solicitante</td><td style="padding:7px 0;font-weight:bold;">' + info.name + ' (' + info.doc + ')</td></tr>' +
          '<tr><td style="padding:7px 0;color:#64748b;">Categorias</td><td style="padding:7px 0;">' + info.categories.join(', ') + '</td></tr>' +
          (info.weekRef ? '<tr><td style="padding:7px 0;color:#64748b;">Período / Semana</td><td style="padding:7px 0;">' + (info.monthRef ? info.monthRef + ' · ' : '') + formatWeekDisplay_(info.weekRef) + (info.isRetroactive ? ' <strong style="color:#b45309;">(Retroativa — Quarta original: ' + fmtDateBr_(info.originalDueWed) + ')</strong>' : '') + '</td></tr>' : '') +
          '<tr><td style="padding:7px 0;color:#64748b;">Vencimento / Previsão</td><td style="padding:7px 0;">' + fmtDateBr_(info.dueDate) + '</td></tr>' +
          '<tr><td style="padding:7px 0;color:#64748b;">Valor Informado</td><td style="padding:7px 0;font-weight:bold;font-size:15px;color:#1559e8;">' + fmtMoney_(info.declaredValue) + '</td></tr>' +
          (info.lessonsCount > 0 ?
            '<tr><td style="padding:7px 0;color:#64748b;">Aulas Lançadas</td><td style="padding:7px 0;">' + info.lessonsCount + ' aulas (' + info.totalHours + 'h total · ' + info.indivHours + 'h Indiv. / ' + info.turmaHours + 'h Turma)</td></tr>' +
            '<tr><td style="padding:7px 0;color:#64748b;">Valor Calculado</td><td style="padding:7px 0;font-weight:bold;color:' + (hasDiff ? '#e11d48' : '#059669') + ';">' + fmtMoney_(info.calcValue) + (hasDiff ? ' (Divergência: ' + fmtMoney_(info.diffValue) + ')' : ' (Confere)') + '</td></tr>'
          : '') +
          '<tr><td style="padding:7px 0;color:#64748b;">Pagamento / PIX</td><td style="padding:7px 0;">' + info.payMethod + ' · ' + info.pixKey + ' <strong>(Conta ' + info.pixAccountType + ')</strong>' + (info.pixAccountType === 'PF' ? '<br><span style="color:#b45309;">Justificativa PF: ' + info.pixPfReason + '</span>' : '') + '</td></tr>' +
        '</table>' +
        (info.nfUrl ? '<div style="margin-top:20px;"><a href="' + info.nfUrl + '" style="display:inline-block;background:#1559e8;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:bold;font-size:13px;">Abrir Nota Fiscal (PDF no Drive) ↗</a></div>' : '') +
      '</div>' +
    '</div>';

  enqueueOrSendEmail_(cfg, recipients.join(','), subject, html);
}

function sendRequesterStatusEmail_(profile, info, cfgOpt) {
  if (!profile || !profile.email) return;
  const prefs = Object.assign({}, DEFAULT_EMAIL_PREFS, profile.emailPrefs || {});
  const st = info.status;

  if (st === 'Enviado' && !prefs.onReceived) return;
  if ((st === 'Em conferência' || st === 'Lançado') && !prefs.onReviewed) return;
  if (st === 'Agendado' && !prefs.onScheduled) return;
  if (st === 'Pago' && !prefs.onPaid) return;

  let headline = 'Atualização da sua solicitação';
  let bodyNote = '';
  if (st === 'Enviado') {
    headline = 'Recebemos sua solicitação de pagamento';
    bodyNote = info.hitClosedBatch
      ? 'Atenção: o lote do dia ' + fmtDateBr_(info.dueDate) + ' já estava fechado (pagamentos agendados). Sua solicitação entrará no próximo fluxo — até a quarta-feira da próxima semana, podendo ser validada para o lote de exceção na sexta-feira.'
      : 'Sua solicitação foi recebida e entrará na fila de conferência do financeiro.';
  } else if (st === 'Em conferência' || st === 'Lançado') {
    headline = 'Sua solicitação está ' + st.toLowerCase();
    bodyNote = 'O financeiro já analisou os dados da sua solicitação. Acompanhe os próximos passos no portal.';
  } else if (st === 'Agendado') {
    headline = 'Pagamento agendado!';
    bodyNote = 'Seu pagamento está agendado com previsão para <strong>' + fmtDateBr_(info.paymentForecast) + '</strong>.';
  } else if (st === 'Pago') {
    headline = 'Pagamento realizado!';
    bodyNote = 'O banco processa os pagamentos a partir das <strong>05h até as 07h</strong>. A atualização completa aqui no portal e o anexo do comprovante podem ser concluídos <strong>até as 17h</strong>.';
  }

  const html = '' +
    '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#10233e;border:1px solid #dce6ef;border-radius:14px;overflow:hidden;">' +
      '<div style="background:#071a34;color:#ffffff;padding:20px 24px;">' +
        '<div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#00cdd4;font-weight:bold;">TEMM GESTÃO · PORTAL DE PAGAMENTOS</div>' +
        '<h2 style="margin:6px 0 0;font-size:19px;">' + headline + '</h2>' +
      '</div>' +
      '<div style="padding:22px 24px;background:#ffffff;font-size:14px;line-height:1.55;">' +
        '<p style="margin:0 0 12px;">Olá, <strong>' + profile.name + '</strong>!</p>' +
        '<p style="margin:0 0 14px;">' + bodyNote + '</p>' +
        '<div style="background:#f8fbfe;border:1px solid #dce6ef;border-radius:10px;padding:12px 14px;font-size:13px;">' +
          '<strong>Protocolo:</strong> ' + info.id + '<br>' +
          '<strong>Status atual:</strong> ' + st + '<br>' +
          '<strong>Valor:</strong> ' + fmtMoney_(info.declaredValue) + '<br>' +
          (info.paymentForecast ? '<strong>Previsão de pagamento:</strong> ' + fmtDateBr_(info.paymentForecast) + '<br>' : '') +
        '</div>' +
        (info.receiptUrl ? '<div style="margin-top:16px;"><a href="' + info.receiptUrl + '" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:bold;font-size:13px;">Abrir Comprovante de Pagamento ↗</a></div>' : '') +
        '<p style="margin:18px 0 0;font-size:12px;color:#64748b;">Você pode alterar suas preferências de aviso por e-mail a qualquer momento na aba "Meu Cadastro" do portal.</p>' +
      '</div>' +
    '</div>';

  enqueueOrSendEmail_(cfgOpt || getConfigMap_(), profile.email, '[Portal Pagamentos] ' + headline + ' · ' + info.id, html);
}

/* ════════════════════════════════════════════════════════════════════════════
   10. CACHE (RAM + CacheService), ESCRITA EM LOTE E HELPERS DE PLANILHA/DRIVE
   ════════════════════════════════════════════════════════════════════════════ */
const CACHED_SHEETS_ = {
  'Lotes': true,
  'Solicitantes': true,
  'Usuarios_Internos': true
};

function cacheKeyFor_(name) { return 'tbl_v2_' + name; }

function invalidateCache_(name) {
  delete EXEC_CACHE_['tbl_' + name];
  if (name === SH.CONFIG) delete EXEC_CACHE_['cfg_map'];
  try {
    const cache = CacheService.getScriptCache();
    if (name === SH.CONFIG) cache.remove('cfg_map_v2');
    else cache.remove(cacheKeyFor_(name));
  } catch (e) {}
}

function invalidateAllCaches_() {
  resetExecCache_();
  try {
    CacheService.getScriptCache().removeAll([
      'cfg_map_v2',
      cacheKeyFor_(SH.LOTES),
      cacheKeyFor_(SH.SOLICITANTES),
      cacheKeyFor_(SH.USUARIOS)
    ]);
  } catch (e) {}
}

function getBatchSummaries_() {
  const closedSet = {};
  const openBatches = [];
  readTable_(SH.LOTES).forEach(function (r) {
    const st = String(r.data['Status'] || '');
    const dt = normDateStr_(r.data['Data Pagamento']).slice(0, 10);
    if (dt && (st === 'Fechado' || st === 'Pago')) closedSet[dt] = true;
    if (st === 'Aberto') {
      openBatches.push({
        id: String(r.data['Lote ID'] || ''),
        name: String(r.data['Nome'] || ''),
        paymentDate: normDateStr_(r.data['Data Pagamento']),
        weekRef: String(r.data['Semana Referência'] || ''),
        obs: String(r.data['Observações'] || '')
      });
    }
  });
  openBatches.sort(function (a, b) {
    return String(a.paymentDate || '9999-99-99').localeCompare(String(b.paymentDate || '9999-99-99'));
  });
  return { closedBatchDates: Object.keys(closedSet), openBatches: openBatches };
}

function getClosedBatchDates_() { return getBatchSummaries_().closedBatchDates; }
function getOpenBatchesPublic_() { return getBatchSummaries_().openBatches; }

function attachDetailsToRequests_(reqs) {
  const reqIds = {};
  reqs.forEach(function (q) { reqIds[q.id] = true; });
  const lessonsByReq = {};
  readTable_(SH.AULAS).forEach(function (r) {
    const rid = String(r.data['Solicitacao ID'] || '');
    if (reqIds[rid]) {
      if (!lessonsByReq[rid]) lessonsByReq[rid] = [];
      lessonsByReq[rid].push(formatLessonObj_(r.data));
    }
  });
  const histByReq = {};
  readTable_(SH.HIST_LOTES).forEach(function (r) {
    const rid = String(r.data['Solicitacao ID'] || '');
    if (reqIds[rid]) {
      if (!histByReq[rid]) histByReq[rid] = [];
      histByReq[rid].push(formatBatchHistoryObj_(r.data));
    }
  });
  reqs.forEach(function (q) {
    q.lessons = lessonsByReq[q.id] || [];
    q.batchHistory = histByReq[q.id] || [];
  });
}

function saveBase64File_(folder, base64Data, mimeType, filename) {
  const cleanB64 = String(base64Data).replace(/^data:[^;]+;base64,/, '');
  const bytes = Utilities.base64Decode(cleanB64);
  const blob = Utilities.newBlob(bytes, mimeType, filename);
  const file = folder.createFile(blob);
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return { id: file.getId(), url: file.getUrl() };
}

function sanitizeFilename_(s) {
  return String(s || 'arquivo').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
}
function buildNfFilename_(payDate, personName, value) {
  return buildReceiptFilename_(payDate, personName, value, 'pdf');
}
function buildReceiptFilename_(payDate, personName, value, ext) {
  const dtBr = fmtDateBr_(payDate);
  const datePart = dtBr ? dtBr.replace(/\//g, '-') : 'SEM-DATA';
  const namePart = String(personName || 'SOLICITANTE')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .slice(0, 60);
  const num = Number(value || 0);
  const valPart = Math.abs(num - Math.round(num)) < 0.005
    ? String(Math.round(num))
    : num.toFixed(2).replace('.', ',');
  const cleanExt = String(ext || 'pdf').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'pdf';
  return datePart + ' - ' + namePart + ' - ' + valPart + '.' + cleanExt;
}
function renameNfFileIfPresent_(nfFileId, payDate, personName, value) {
  const id = String(nfFileId || '').trim();
  if (!id) return;
  try {
    DriveApp.getFileById(id).setName(buildNfFilename_(payDate, personName, value));
  } catch (e) {
    Logger.log('Aviso ao renomear NF no Drive: ' + e);
  }
}
function getExt_(filename) {
  const m = String(filename || '').match(/\.([a-zA-Z0-9]+)$/);
  return m ? m[1].toLowerCase() : '';
}
function round2_(n) { return Math.round(Number(n || 0) * 100) / 100; }
function isTrue_(v) {
  if (v === true) return true;
  const s = String(v || '').trim().toLowerCase();
  return s === 'true' || s === 'sim' || s === '1';
}

function readTable_(sheetName) {
  const execKey = 'tbl_' + sheetName;
  if (EXEC_CACHE_[execKey]) return EXEC_CACHE_[execKey];

  const useScriptCache = Boolean(CACHED_SHEETS_[sheetName]);
  if (useScriptCache) {
    try {
      const raw = CacheService.getScriptCache().get(cacheKeyFor_(sheetName));
      if (raw) {
        const parsed = JSON.parse(raw);
        const rowsFromCache = parsed.rows.map(function (item) {
          return { rowIndex: item.rowIndex, headers: parsed.headers, data: item.data };
        });
        EXEC_CACHE_[execKey] = rowsFromCache;
        return rowsFromCache;
      }
    } catch (e) {}
  }

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) {
    EXEC_CACHE_[execKey] = [];
    return [];
  }
  const values = sh.getDataRange().getValues();
  const headers = values[0].map(String);
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      const v = values[i][c];
      obj[headers[c]] = (v instanceof Date && !isNaN(v.getTime())) ? normDateTimeStr_(v) : v;
    }
    rows.push({ rowIndex: i + 1, headers: headers, data: obj });
  }

  EXEC_CACHE_[execKey] = rows;
  if (useScriptCache) {
    try {
      const payload = JSON.stringify({
        headers: headers,
        rows: rows.map(function (r) { return { rowIndex: r.rowIndex, data: r.data }; })
      });
      if (payload.length < 90000) {
        CacheService.getScriptCache().put(cacheKeyFor_(sheetName), payload, CACHE_TTL_SECONDS);
      }
    } catch (e) {}
  }
  return rows;
}

function findById_(sheetName, idCol, idVal) {
  return readTable_(sheetName).find(function (r) { return String(r.data[idCol]) === String(idVal); }) || null;
}

function findRequesterRow_(doc) {
  return readTable_(SH.SOLICITANTES).find(function (r) { return sameDoc_(r.data['CNPJ ou CPF'], doc); }) || null;
}

/**
 * Grava TODOS os campos alterados de uma linha em 1 única escrita (setValues) no Sheets.
 */
function updateRowBatch_(sh, row, patchObj) {
  if (!patchObj || !Object.keys(patchObj).length) return;
  const headers = row.headers;
  Object.keys(patchObj).forEach(function (k) {
    row.data[k] = patchObj[k];
  });
  const valuesRow = headers.map(function (h) {
    const v = row.data[h] !== undefined ? row.data[h] : '';
    return TEXT_COLS_[h] ? String(v === null ? '' : v) : v;
  });
  const formatsRow = headers.map(function (h) { return TEXT_COLS_[h] ? '@' : 'General'; });
  const range = sh.getRange(row.rowIndex, 1, 1, headers.length);
  range.setNumberFormats([formatsRow]);
  range.setValues([valuesRow]);
}

/**
 * Grava alterações em múltiplas linhas de uma tabela em blocos contíguos (1 setValues por faixa).
 */
function updateMultipleRowsBatch_(sh, tableRows, patchesByRowIndex) {
  const rowNums = Object.keys(patchesByRowIndex).map(Number).sort(function (a, b) { return a - b; });
  if (!rowNums.length || !tableRows.length) return;
  const headers = tableRows[0].headers;
  const byIdx = {};
  tableRows.forEach(function (r) { byIdx[r.rowIndex] = r; });

  const minRow = rowNums[0];
  const maxRow = rowNums[rowNums.length - 1];
  const numRows = maxRow - minRow + 1;
  const range = sh.getRange(minRow, 1, numRows, headers.length);
  const matrix = range.getValues();
  const formats = range.getNumberFormats();

  rowNums.forEach(function (rNum) {
    const rel = rNum - minRow;
    const patch = patchesByRowIndex[rNum];
    const rowObj = byIdx[rNum];
    Object.keys(patch).forEach(function (colName) {
      const cIdx = headers.indexOf(colName);
      if (cIdx !== -1) {
        const val = patch[colName];
        if (TEXT_COLS_[colName]) {
          formats[rel][cIdx] = '@';
          matrix[rel][cIdx] = String(val === undefined || val === null ? '' : val);
        } else {
          matrix[rel][cIdx] = val;
        }
        if (rowObj) rowObj.data[colName] = val;
      }
    });
  });

  range.setNumberFormats(formats);
  range.setValues(matrix);
}

function setCellByName_(sh, headers, rowIndex, colName, value) {
  const idx = headers.indexOf(colName);
  if (idx !== -1) {
    const cell = sh.getRange(rowIndex, idx + 1);
    if (TEXT_COLS_[colName]) {
      cell.setNumberFormat('@');
      cell.setValue(String(value === undefined || value === null ? '' : value));
    } else {
      cell.setValue(value);
    }
  }
}

function getConfigMap_() {
  if (EXEC_CACHE_['cfg_map']) return EXEC_CACHE_['cfg_map'];
  try {
    const cached = CacheService.getScriptCache().get('cfg_map_v2');
    if (cached) {
      const parsed = JSON.parse(cached);
      EXEC_CACHE_['cfg_map'] = parsed;
      return parsed;
    }
  } catch (e) {}

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.CONFIG);
  const map = Object.assign({}, DEFAULT_CONFIG);
  if (sh && sh.getLastRow() >= 2) {
    const vals = sh.getDataRange().getValues();
    for (let i = 1; i < vals.length; i++) {
      const k = String(vals[i][0] || '').trim();
      if (k) map[k] = String(vals[i][1] === undefined ? '' : vals[i][1]);
    }
  }

  EXEC_CACHE_['cfg_map'] = map;
  try {
    CacheService.getScriptCache().put('cfg_map_v2', JSON.stringify(map), CACHE_TTL_SECONDS);
  } catch (e) {}
  return map;
}

function setConfigValuesBatch_(pairsObj) {
  const keys = Object.keys(pairsObj || {});
  if (!keys.length) return;
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.CONFIG);
  const lastRow = sh.getLastRow();
  const existingVals = lastRow >= 2 ? sh.getRange(2, 1, lastRow - 1, 2).getValues() : [];
  const keyToRelIdx = {};
  for (let i = 0; i < existingVals.length; i++) {
    const k = String(existingVals[i][0] || '').trim();
    if (k) keyToRelIdx[k] = i;
  }

  const newRows = [];
  let updatedExisting = false;
  keys.forEach(function (k) {
    const valStr = String(pairsObj[k] === undefined || pairsObj[k] === null ? '' : pairsObj[k]);
    if (keyToRelIdx[k] !== undefined) {
      existingVals[keyToRelIdx[k]][1] = valStr;
      updatedExisting = true;
    } else {
      newRows.push([k, valStr]);
    }
  });

  if (updatedExisting && existingVals.length > 0) {
    sh.getRange(2, 1, existingVals.length, 2).setValues(existingVals);
  }
  if (newRows.length > 0) {
    sh.getRange(sh.getLastRow() + 1, 1, newRows.length, 2).setValues(newRows);
  }
  invalidateCache_(SH.CONFIG);
}

function setConfigValue_(key, value) {
  const obj = {};
  obj[key] = value;
  setConfigValuesBatch_(obj);
}

function safeParseJson_(s, fallback) {
  try { return JSON.parse(s); } catch (e) { return fallback; }
}

function getPublicConfig_(cfg) {
  const summary = getBatchSummaries_();
  const roles = safeParseJson_(cfg.cargos_solicitante_json, JSON.parse(DEFAULT_CONFIG.cargos_solicitante_json));
  return {
    companyName: cfg.nome_empresa || DEFAULT_CONFIG.nome_empresa,
    categories: safeParseJson_(cfg.categorias_json, JSON.parse(DEFAULT_CONFIG.categorias_json)),
    requesterRoles: Array.isArray(roles) && roles.length ? roles : JSON.parse(DEFAULT_CONFIG.cargos_solicitante_json),
    payMethods: safeParseJson_(cfg.meios_pagamento_json, JSON.parse(DEFAULT_CONFIG.meios_pagamento_json)),
    payForms: safeParseJson_(cfg.formas_pagamento_json, JSON.parse(DEFAULT_CONFIG.formas_pagamento_json)),
    lockHourlyRate: isTrue_(cfg.trava_valor_hora_teacher),
    pixPjAlert: cfg.alerta_pix_pj || DEFAULT_CONFIG.alerta_pix_pj,
    whatsappSupport: onlyDigits_(cfg.whatsapp_suporte || DEFAULT_CONFIG.whatsapp_suporte),
    closedBatchDates: summary.closedBatchDates,
    openBatches: summary.openBatches,
    currentOpenBatch: summary.openBatches.length ? summary.openBatches[0] : null
  };
}

function getAdminConfig_(cfg) {
  return Object.assign(getPublicConfig_(cfg), {
    notifyEmailActive: isTrue_(cfg.notificar_email_ativo),
    asyncEmailActive: cfg.envio_email_assincrono !== undefined ? isTrue_(cfg.envio_email_assincrono) : true,
    emailQueueTriggerReady: PropertiesService.getScriptProperties().getProperty('EMAIL_QUEUE_TRIGGER_READY') === 'true',
    notifyEmails: cfg.emails_notificacao || '',
    niboEmailTo: cfg.email_destino_nibo || '',
    niboEmailProvider: cfg.provedor_email_nibo || 'brevo',
    brevoSenderEmail: cfg.brevo_sender_email || DEFAULT_CONFIG.brevo_sender_email,
    brevoSenderName: cfg.brevo_sender_name || DEFAULT_CONFIG.brevo_sender_name,
    brevoConfigured: Boolean(String(PropertiesService.getScriptProperties().getProperty('BREVO_API_KEY') || '').trim()),
    rootDriveFolderId: cfg.pasta_raiz_drive_id || ''
  });
}

function formatRequesterProfile_(d) {
  const rawTipo = String(d['Tipo'] || 'teacher');
  const cn = normalizeCargos_(null, d['Cargo'], rawTipo);
  const perms = Object.assign({}, DEFAULT_PERMS, safeParseJson_(d['Permissoes JSON'], {}));
  let managerRole = String(d['Cargo Gerencial'] || '').trim();
  if (!managerRole && perms.canCoordView) managerRole = 'empresa_coord';
  return {
    doc: onlyDigits_(d['CNPJ ou CPF']),
    tipo: cn.tipo,
    cargo: cn.cargoStr,
    cargos: cn.cargos,
    managerRole: managerRole,
    name: String(d['Razão Social ou Nome Completo'] || ''),
    mustChangePin: isTrue_(d['Trocar PIN?']),
    email: String(d['Email'] || ''),
    phone: String(d['Telefone DDD'] || ''),
    pixKey: String(d['Chave PIX'] || ''),
    pixAccountType: String(d['Tipo Conta PIX'] || 'PJ'),
    pixPfReason: String(d['Justificativa PIX PF'] || ''),
    previousPixKey: String(d['Chave PIX Anterior'] || ''),
    pixChangedAt: normDateTimeStr_(d['PIX Alterado Em']),
    pixChangePending: isTrue_(d['PIX Alterado Pendente?']),
    defaultPayMethod: String(d['Meio Pagamento Padrão'] || 'PIX'),
    defaultPayForm: String(d['Forma Pagamento Padrão'] || 'Quarta-feira (Padrão Semanal)'),
    hourlyRate: Number(d['Valor Hora'] || 0),
    rateLocked: isTrue_(d['Valor Hora Travado']),
    emailPrefs: Object.assign({}, DEFAULT_EMAIL_PREFS, safeParseJson_(d['Prefs Email JSON'], {})),
    permissions: perms,
    active: isTrue_(d['Ativo'])
  };
}

function formatRequestObj_(d) {
  const reqType = String(d['Tipo Solicitante'] || 'teacher');
  const cn = normalizeCargos_(null, d['Cargo Solicitante'], reqType);
  const extraItems = safeParseJson_(d['Itens Extras JSON'], []);
  const cleanExtras = Array.isArray(extraItems) ? extraItems : [];
  const extrasTotal = d['Valor Extras'] !== '' && d['Valor Extras'] !== undefined
    ? Number(d['Valor Extras'] || 0)
    : round2_(cleanExtras.reduce(function (s, it) { return s + Number(it && it.value || 0); }, 0));
  const totalHours = Number(d['Total Horas'] || 0);
  const indivHours = Number(d['Horas Individual'] || 0);
  const turmaHours = Number(d['Horas Turma'] || 0);
  const calcValue = Number(d['Valor Calculado Aulas'] || 0);
  const lessonsCalcBase = Math.max(0, round2_(calcValue - extrasTotal));
  const indivValue = d['Valor Individual'] !== '' && d['Valor Individual'] !== undefined
    ? Number(d['Valor Individual'] || 0)
    : (totalHours > 0 ? round2_(lessonsCalcBase * (indivHours / totalHours)) : 0);
  const turmaValue = d['Valor Turma'] !== '' && d['Valor Turma'] !== undefined
    ? Number(d['Valor Turma'] || 0)
    : (totalHours > 0 ? round2_(lessonsCalcBase * (turmaHours / totalHours)) : 0);

  return {
    id: String(d['ID'] || ''),
    createdAt: normDateTimeStr_(d['Carimbo de data/hora']),
    categories: String(d['Categoria'] || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean),
    requesterName: String(d['Razão Social ou Nome Completo'] || ''),
    doc: onlyDigits_(d['CNPJ ou CPF']),
    requesterType: cn.tipo,
    requesterCargo: cn.cargoStr,
    requesterCargos: cn.cargos,
    weekRef: formatWeekDisplay_(d['Semana Referência'] || ''),
    monthRef: String(d['Mês Referência'] || ''),
    isRetroactive: isTrue_(d['Semana Retroativa?']),
    originalDueWed: normDateStr_(d['Quarta Original Prevista']),
    serviceDate: normDateStr_(d['Data do Serviço ou Pedido']),
    dueDate: normDateStr_(d['Data de Vencimento / Pagar até']),
    description: String(d['Descrição do Serviço'] || ''),
    declaredValue: Number(d['Valor'] || 0),
    calcValue: calcValue,
    diffValue: Number(d['Divergência'] || 0),
    totalHours: totalHours,
    indivHours: indivHours,
    turmaHours: turmaHours,
    indivValue: indivValue,
    turmaValue: turmaValue,
    extraItems: cleanExtras,
    extrasTotal: extrasTotal,
    lessonsCount: Number(d['Qtd Aulas'] || 0),
    payMethod: String(d['Meio de Pagamento'] || ''),
    payForm: String(d['Forma de Pagamento'] || ''),
    pixKey: String(d['Chave PIX'] || ''),
    pixAccountType: String(d['Tipo Conta PIX'] || 'PJ'),
    pixPfReason: String(d['Justificativa PIX PF'] || ''),
    pixChanged: isTrue_(d['PIX Alterado?']),
    prevPixKey: String(d['Chave PIX Anterior'] || ''),
    pixChangedAt: normDateTimeStr_(d['PIX Alterado Em']),
    pixValidated: String(d['PIX Validado?'] || 'OK'),
    observations: String(d['Observações'] || ''),
    contactPhone: String(d['Contato para eventuais dúvidas'] || ''),
    boletoUrl: String(d['Anexo Boleto ou PIX QR Code'] || ''),
    nfUrl: String(d['Nota Fiscal - Anexar aqui:'] || ''),
    evidenceUrl: String(d['Evidencia URL'] || ''),
    evidenceName: String(d['Evidencia Nome'] || ''),
    noNfException: isTrue_(d['Sem NF (Exceção)?']),
    noNfReason: String(d['Motivo Sem NF'] || ''),
    noNfApproval: String(d['Validação Sem NF'] || (isTrue_(d['Sem NF (Exceção)?']) ? 'Aguardando validação' : 'Não aplicável')),
    email: String(d['Endereço de e-mail'] || ''),
    launchedNibo: isTrue_(d['Lançado no Nibo?']),
    niboEmailSent: isTrue_(d['Email Nibo Enviado?']),
    niboEmailSentAt: normDateTimeStr_(d['Email Nibo Enviado Em']),
    status: String(d['Status'] || 'Enviado'),
    batchId: String(d['Lote ID'] || ''),
    batchName: formatWeekDisplay_(d['Lote Nome'] || ''),
    paymentForecast: normDateStr_(d['Previsão Pagamento']),
    receiptUrl: String(d['Comprovante URL'] || ''),
    receiptFileId: String(d['Comprovante Drive ID'] || ''),
    coordStatus: String(d['Conferência Coordenadora'] || 'Pendente'),
    coordObs: String(d['Obs Coordenadora'] || ''),
    createdByAdmin: String(d['Criado Por Admin'] || ''),
    updatedAt: normDateTimeStr_(d['Atualizado em'])
  };
}

function formatLessonObj_(d) {
  return {
    id: String(d['Aula ID'] || ''),
    requestId: String(d['Solicitacao ID'] || ''),
    date: normDateStr_(d['Data Aula']),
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
    name: formatWeekDisplay_(d['Nome'] || ''),
    paymentDate: normDateStr_(d['Data Pagamento']),
    weekRef: formatWeekDisplay_(d['Semana Referência'] || ''),
    status: String(d['Status'] || 'Aberto'),
    folderId: String(d['Pasta Drive ID'] || ''),
    folderUrl: String(d['Pasta Drive URL'] || ''),
    receiptsFolderId: String(d['Pasta Comprovantes ID'] || ''),
    receiptsFolderUrl: String(d['Pasta Comprovantes URL'] || ''),
    createdBy: String(d['Criado Por'] || ''),
    createdAt: normDateTimeStr_(d['Criado Em']),
    closedAt: normDateTimeStr_(d['Fechado Em']),
    obs: String(d['Observações'] || '')
  };
}

function formatBatchHistoryObj_(d) {
  return {
    id: String(d['Hist ID'] || ''),
    date: normDateTimeStr_(d['Data/Hora']),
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

/**
 * Função auxiliar para executar manualmente no editor do Apps Script caso precise
 * autorizar o escopo UrlFetchApp (script.external_request) e testar a chave do Brevo.
 */
function autorizarBrevo() {
  const key = String(PropertiesService.getScriptProperties().getProperty('BREVO_API_KEY') || '').trim();
  if (!key) throw new Error('Propriedade BREVO_API_KEY não encontrada nas Propriedades do script.');
  const resp = UrlFetchApp.fetch('https://api.brevo.com/v3/account', {
    headers: { 'api-key': key, 'accept': 'application/json' },
    muteHttpExceptions: true
  });
  Logger.log('Brevo HTTP ' + resp.getResponseCode() + ': ' + resp.getContentText());
  return { code: resp.getResponseCode(), body: resp.getContentText() };
}

