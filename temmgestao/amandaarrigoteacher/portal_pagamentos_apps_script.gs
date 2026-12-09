/**
 * ============================================================================
 * TEMM GESTÃO — PORTAL DE PAGAMENTOS (AMANDA ARRIGO TEACHER)
 * Backend Google Apps Script (Custo Zero: Sheets + Drive + Gmail/MailApp)
 * ============================================================================
 *
 * COMO IMPLANTAR / ATUALIZAR:
 * 1. Abra sua Planilha Google → Extensões → Apps Script.
 * 2. Cole todo este arquivo em Code.gs e ajuste INITIAL_ADMIN_* abaixo.
 * 3. Execute a função `setupPlanilhaInicial` (garante todas as abas, colunas
 *    novas sem apagar dados existentes, e a subpasta `Lotes/` no Drive).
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
  emails_notificacao: INITIAL_ADMIN_EMAIL,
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
   1. SETUP INICIAL / MIGRAÇÃO SEGURA DE COLUNAS E PASTAS DO DRIVE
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
    'Atualizado Em'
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

  // Estrutura de pastas no Google Drive (cada lote dentro de Lotes/)
  const cfg = getConfigMap_();
  let rootFolder;
  if (cfg.pasta_raiz_drive_id) {
    try { rootFolder = DriveApp.getFolderById(cfg.pasta_raiz_drive_id); } catch (e) { rootFolder = null; }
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

  Object.keys(DEFAULT_CONFIG).forEach(function (k) {
    if (cfg[k] === undefined || cfg[k] === '') {
      if (k !== 'pasta_raiz_drive_id' && k !== 'pasta_lotes_id' && k !== 'pasta_sem_lote_id' && k !== 'pasta_comprovantes_id' && k !== 'pasta_boletos_id') {
        setConfigValue_(k, DEFAULT_CONFIG[k]);
      }
    }
  });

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
  }

  Logger.log('Setup concluído! Pasta raiz: ' + rootFolder.getUrl() + ' | Lotes: ' + subLotes.getUrl());
}

/**
 * Cria a aba ou adiciona apenas colunas novas que ainda não existam na linha 1
 * (preserva 100% dos dados existentes quando você atualiza o Code.gs!).
 */
function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#071a34')
      .setFontColor('#ffffff');
    sh.setFrozenRows(1);
    return sh;
  }
  const existing = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  headers.forEach(function (h) {
    if (existing.indexOf(h) === -1) {
      const col = sh.getLastColumn() + 1;
      sh.getRange(1, col).setValue(h).setFontWeight('bold').setBackground('#071a34').setFontColor('#ffffff');
      existing.push(h);
    }
  });
  return sh;
}

function appendObjRow_(sh, obj) {
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const textCols = {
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
    'Data Aula': true
  };
  const nextRow = sh.getLastRow() + 1;
  const row = headers.map(function (h) {
    const v = obj[h] !== undefined ? obj[h] : '';
    return textCols[h] ? String(v) : v;
  });
  headers.forEach(function (h, idx) {
    if (textCols[h]) sh.getRange(nextRow, idx + 1).setNumberFormat('@');
  });
  sh.getRange(nextRow, 1, 1, headers.length).setValues([row]);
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
  const lock = LockService.getScriptLock();
  let acquired = false;
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '');

    const isMutation = [
      'registerRequester', 'updateRequesterProfile', 'changeOwnPin',
      'submitRequest', 'adminSubmitRequest', 'updateRequest', 'validatePixChange',
      'createBatch', 'updateBatch', 'assignBatch', 'uploadReceipt',
      'saveInternalUser', 'deleteInternalUser', 'adminUpdateRequester',
      'adminResetRequesterPin', 'saveConfig', 'coordReview'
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

      /* Exclusivo Admin Temm */
      case 'adminSubmitRequest':     return jsonOut_(handleAdminSubmitRequest_(body));
      case 'updateRequest':          return jsonOut_(handleUpdateRequest_(body));
      case 'validatePixChange':      return jsonOut_(handleValidatePixChange_(body));
      case 'createBatch':            return jsonOut_(handleCreateBatch_(body));
      case 'updateBatch':            return jsonOut_(handleUpdateBatch_(body));
      case 'assignBatch':            return jsonOut_(handleAssignBatch_(body));
      case 'uploadReceipt':          return jsonOut_(handleUploadReceipt_(body));
      case 'saveInternalUser':       return jsonOut_(handleSaveInternalUser_(body));
      case 'deleteInternalUser':     return jsonOut_(handleDeleteInternalUser_(body));
      case 'adminUpdateRequester':   return jsonOut_(handleAdminUpdateRequester_(body));
      case 'adminResetRequesterPin': return jsonOut_(handleAdminResetRequesterPin_(body));
      case 'saveConfig':             return jsonOut_(handleSaveConfig_(body));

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
  if (sess.role === 'empresa_coord' || perms.canCoordView) {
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
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITANTES);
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
    'Atualizado Em': now
  };

  appendObjRow_(sh, rowData);
  SpreadsheetApp.flush();

  const profile = formatRequesterProfile_(rowData);
  const sessObj = { role: 'requester', doc: doc, name: name, tipo: tipo, mustChangePin: false, permissions: profile.permissions };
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
  const perms = role === 'admin_temm'
    ? { canCoordView: true, verSolicitacoes: true, conferirAulas: true, verLotes: true, verPagamentos: true, verComprovantes: true }
    : Object.assign({}, DEFAULT_PERMS, { canCoordView: true, verSolicitacoes: true, conferirAulas: true }, safeParseJson_(found.data['Permissoes JSON'], {}));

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
    setCellByName_(sh, row.headers, row.rowIndex, 'PIN Hash', hashPin_(newPin));
    setCellByName_(sh, row.headers, row.rowIndex, 'Trocar PIN?', false);
    setCellByName_(sh, row.headers, row.rowIndex, 'Atualizado Em', nowIso_());
  } else {
    const rows = readTable_(SH.USUARIOS);
    const found = rows.find(function (r) { return String(r.data['Email'] || '').trim().toLowerCase() === sess.email; });
    if (!found) throw new Error('Usuário não encontrado.');
    const sh = ss.getSheetByName(SH.USUARIOS);
    setCellByName_(sh, found.headers, found.rowIndex, 'PIN Hash', hashPin_(newPin));
    setCellByName_(sh, found.headers, found.rowIndex, 'Trocar PIN?', false);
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
  const headers = row.headers;
  const rIdx = row.rowIndex;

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
  // Detecta troca de Chave PIX e marca alerta pendente para o financeiro!
  const pixChanged = Boolean(oldPix && newPix && oldPix !== newPix);
  if (pixChanged) {
    setCellByName_(sh, headers, rIdx, 'Chave PIX Anterior', oldPix);
    setCellByName_(sh, headers, rIdx, 'PIX Alterado Em', now);
    setCellByName_(sh, headers, rIdx, 'PIX Alterado Pendente?', true);
  }

  setCellByName_(sh, headers, rIdx, 'Razão Social ou Nome Completo', name);
  setCellByName_(sh, headers, rIdx, 'Email', email);
  setCellByName_(sh, headers, rIdx, 'Telefone DDD', phone);
  setCellByName_(sh, headers, rIdx, 'Chave PIX', newPix);
  setCellByName_(sh, headers, rIdx, 'Tipo Conta PIX', pixAccountType);
  setCellByName_(sh, headers, rIdx, 'Justificativa PIX PF', pixPfReason);
  setCellByName_(sh, headers, rIdx, 'Meio Pagamento Padrão', defaultPayMethod);
  setCellByName_(sh, headers, rIdx, 'Forma Pagamento Padrão', defaultPayForm);
  setCellByName_(sh, headers, rIdx, 'Valor Hora', hourlyRate);
  if (body.emailPrefs) {
    setCellByName_(sh, headers, rIdx, 'Prefs Email JSON', JSON.stringify(Object.assign({}, DEFAULT_EMAIL_PREFS, body.emailPrefs)));
  }
  if (body.newPin && String(body.newPin).trim().length >= 4) {
    setCellByName_(sh, headers, rIdx, 'PIN Hash', hashPin_(body.newPin));
    setCellByName_(sh, headers, rIdx, 'Trocar PIN?', false);
  }
  setCellByName_(sh, headers, rIdx, 'Atualizado Em', now);
  SpreadsheetApp.flush();

  const updated = findRequesterRow_(sess.doc);
  return { ok: true, pixChanged: pixChanged, profile: formatRequesterProfile_(updated ? updated.data : row.data) };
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
    // Atualiza também no cadastro do solicitante mantendo rastro
    const shSolCad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITANTES);
    setCellByName_(shSolCad, reqProfileRow.headers, reqProfileRow.rowIndex, 'Chave PIX Anterior', prevPixKey);
    setCellByName_(shSolCad, reqProfileRow.headers, reqProfileRow.rowIndex, 'Chave PIX', pixKey);
    setCellByName_(shSolCad, reqProfileRow.headers, reqProfileRow.rowIndex, 'PIX Alterado Em', now);
    setCellByName_(shSolCad, reqProfileRow.headers, reqProfileRow.rowIndex, 'PIX Alterado Pendente?', true);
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

  const lessonsInput = Array.isArray(body.lessons) ? body.lessons : [];
  if (profile.tipo === 'teacher' && lessonsInput.length === 0) {
    throw new Error('A relação de aulas é obrigatória para Teachers. Lance ao menos uma aula.');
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

  const weekLabel = String(body.weekRef || '');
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

  // Verifica se já existe lote FECHADO ou PAGO para a data escolhida
  const closedDates = getClosedBatchDates_();
  const hitClosedBatch = Boolean(dueDate && closedDates.indexOf(dueDate) !== -1);

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const shSol = ss.getSheetByName(SH.SOLICITACOES);
  appendObjRow_(shSol, {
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
    'Atualizado em': now
  });

  if (parsedLessons.length > 0) {
    const shAulas = ss.getSheetByName(SH.AULAS);
    parsedLessons.forEach(function (l, i) {
      shAulas.appendRow([
        reqId + '-A' + (i + 1), reqId, profile.doc, profile.name, weekLabel,
        l.date, l.type, l.durationMin, l.durationHours, l.rate, l.value, l.obs
      ]);
    });
  }

  // 1) E-mail resumo para o Financeiro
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

  // 2) E-mail de confirmação para o Solicitante (se habilitado nas preferências dele)
  try {
    sendRequesterStatusEmail_(profile, {
      id: reqId, status: 'Enviado', declaredValue: declaredValue,
      paymentForecast: paymentForecast, weekRef: weekLabel,
      noNfException: noNfException, hitClosedBatch: hitClosedBatch, dueDate: dueDate
    });
  } catch (reqEmailErr) {
    Logger.log('Aviso e-mail solicitante: ' + reqEmailErr);
  }

  return {
    ok: true,
    id: reqId,
    nfUrl: savedNf.url,
    hitClosedBatch: hitClosedBatch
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

  const prevStatus = String(row.data['Status'] || 'Enviado');
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  if (body.status !== undefined) {
    if (VALID_STATUS.indexOf(body.status) === -1) throw new Error('Status inválido.');
    setCellByName_(sh, row.headers, row.rowIndex, 'Status', body.status);
  }
  if (body.launchedNibo !== undefined) {
    setCellByName_(sh, row.headers, row.rowIndex, 'Lançado no Nibo?', body.launchedNibo ? 'Sim' : 'Não');
  }
  if (body.paymentForecast !== undefined) {
    const newFc = normDateStr_(body.paymentForecast);
    setCellByName_(sh, row.headers, row.rowIndex, 'Previsão Pagamento', newFc);
    renameNfFileIfPresent_(row.data['NF Drive ID'], newFc, row.data['Razão Social ou Nome Completo'], row.data['Valor']);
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

  // Notifica solicitante por e-mail se mudou de status e estiver habilitado nas preferências dele
  if (body.status && body.status !== prevStatus) {
    try {
      const reqProfRow = findRequesterRow_(row.data['CNPJ ou CPF']);
      if (reqProfRow) {
        sendRequesterStatusEmail_(formatRequesterProfile_(reqProfRow.data), {
          id: reqId,
          status: body.status,
          declaredValue: Number(row.data['Valor'] || 0),
          paymentForecast: normDateStr_(body.paymentForecast !== undefined ? body.paymentForecast : row.data['Previsão Pagamento']),
          weekRef: String(row.data['Semana Referência'] || ''),
          receiptUrl: String(row.data['Comprovante URL'] || '')
        });
      }
    } catch (e) { Logger.log('Aviso e-mail mudança de status: ' + e); }
  }

  return { ok: true };
}

function handleValidatePixChange_(body) {
  requireSession_(body.token, ['admin_temm']);
  const reqId = String(body.requestId || '');
  const row = findById_(SH.SOLICITACOES, 'ID', reqId);
  if (!row) throw new Error('Solicitação não encontrada.');

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  setCellByName_(sh, row.headers, row.rowIndex, 'PIX Validado?', 'Validado ✓');
  setCellByName_(sh, row.headers, row.rowIndex, 'Atualizado em', nowIso_());

  // Limpa flag pendente no cadastro do solicitante para próximas solicitações
  const reqProfRow = findRequesterRow_(row.data['CNPJ ou CPF']);
  if (reqProfRow) {
    const shCad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITANTES);
    setCellByName_(shCad, reqProfRow.headers, reqProfRow.rowIndex, 'PIX Alterado Pendente?', false);
  }
  return { ok: true };
}

/* ════════════════════════════════════════════════════════════════════════════
   7. GESTÃO DE LOTES + SUBPASTA LOTES/ NO DRIVE + HISTÓRICO
   ════════════════════════════════════════════════════════════════════════════ */
function handleCreateBatch_(body) {
  const sess = requireSession_(body.token, ['admin_temm']);
  const name = String(body.name || '').trim();
  const paymentDate = normDateStr_(body.paymentDate);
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
  appendObjRow_(sh, {
    'Lote ID': batchId,
    'Nome': name,
    'Data Pagamento': paymentDate,
    'Semana Referência': weekRef,
    'Status': 'Aberto',
    'Pasta Drive ID': batchFolder.getId(),
    'Pasta Drive URL': batchFolder.getUrl(),
    'Criado Por': sess.name,
    'Criado Em': nowIso_(),
    'Fechado Em': '',
    'Observações': obs
  });

  return {
    ok: true,
    batch: {
      id: batchId, name: name, paymentDate: paymentDate, weekRef: weekRef,
      status: 'Aberto', folderId: batchFolder.getId(), folderUrl: batchFolder.getUrl()
    }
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

  if (body.name && newName !== prevName) setCellByName_(sh, row.headers, row.rowIndex, 'Nome', newName);
  if (body.paymentDate && newDate !== prevDate) setCellByName_(sh, row.headers, row.rowIndex, 'Data Pagamento', newDate);
  if (body.weekRef !== undefined) setCellByName_(sh, row.headers, row.rowIndex, 'Semana Referência', String(body.weekRef));
  if (body.obs !== undefined) setCellByName_(sh, row.headers, row.rowIndex, 'Observações', String(body.obs));
  if (body.status) {
    setCellByName_(sh, row.headers, row.rowIndex, 'Status', newStatus);
    if (newStatus === 'Fechado' || newStatus === 'Pago') {
      setCellByName_(sh, row.headers, row.rowIndex, 'Fechado Em', nowIso_());
    }
  }

  // Renomeia a pasta correspondente no Google Drive sempre que Nome ou Data de Pagamento forem alterados
  const folderId = String(row.data['Pasta Drive ID'] || '');
  if (folderId && (newName !== prevName || newDate !== prevDate)) {
    try {
      const folderName = sanitizeFilename_(newName) + (newDate ? ' (' + fmtDateBr_(newDate).replace(/\//g, '-') + ')' : '');
      DriveApp.getFolderById(folderId).setName(folderName);
    } catch (renameErr) {
      Logger.log('Aviso ao renomear pasta do lote no Drive: ' + renameErr);
    }
  }

  // Atualiza Lote Nome (e Previsão Pagamento se solicitado) em todas as solicitações vinculadas a este lote
  const shouldSyncName = newName !== prevName;
  const shouldSyncDate = Boolean(body.propagateDate && newDate);
  if (shouldSyncName || shouldSyncDate) {
    const solSh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
    readTable_(SH.SOLICITACOES).forEach(function (r) {
      if (String(r.data['Lote ID']) === batchId) {
        if (shouldSyncName) setCellByName_(solSh, r.headers, r.rowIndex, 'Lote Nome', newName);
        if (shouldSyncDate) {
          setCellByName_(solSh, r.headers, r.rowIndex, 'Previsão Pagamento', newDate);
          renameNfFileIfPresent_(r.data['NF Drive ID'], newDate, r.data['Razão Social ou Nome Completo'], r.data['Valor']);
        }
      }
    });
  }

  if (body.propagateRequestStatus && VALID_STATUS.indexOf(body.propagateRequestStatus) !== -1) {
    const solSh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
    readTable_(SH.SOLICITACOES).forEach(function (r) {
      if (String(r.data['Lote ID']) === batchId && String(r.data['Status']) !== body.propagateRequestStatus) {
        setCellByName_(solSh, r.headers, r.rowIndex, 'Status', body.propagateRequestStatus);
        setCellByName_(solSh, r.headers, r.rowIndex, 'Atualizado em', nowIso_());
        try {
          const profRow = findRequesterRow_(r.data['CNPJ ou CPF']);
          if (profRow) {
            sendRequesterStatusEmail_(formatRequesterProfile_(profRow.data), {
              id: String(r.data['ID']),
              status: body.propagateRequestStatus,
              declaredValue: Number(r.data['Valor'] || 0),
              paymentForecast: normDateStr_(r.data['Previsão Pagamento'] || newDate || ''),
              weekRef: String(r.data['Semana Referência'] || ''),
              receiptUrl: String(r.data['Comprovante URL'] || '')
            });
          }
        } catch (e) {}
      }
    });
  }

  SpreadsheetApp.flush();
  return { ok: true };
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

  const shSol = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Lote ID', targetBatchId);
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Lote Nome', targetBatchName);
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Previsão Pagamento', targetPaymentDate);
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Atualizado em', nowIso_());

  if (prevBatchId !== targetBatchId) {
    const shHist = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.HIST_LOTES);
    shHist.appendRow([
      'HST-' + Date.now(), nowIso_(), reqId,
      String(reqRow.data['Razão Social ou Nome Completo'] || ''),
      prevBatchId, prevBatchName || 'Sem lote',
      targetBatchId, targetBatchName || 'Sem lote',
      justification || 'Alocação inicial no lote',
      sess.name, sess.role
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
    folder, file.base64, file.mimeType || 'application/pdf',
    sanitizeFilename_(reqRow.data['Razão Social ou Nome Completo']) + '_' + reqId + '_Comprovante.' + ext
  );

  const shSol = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITACOES);
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Comprovante URL', saved.url);
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Comprovante Drive ID', saved.id);
  const markPaid = body.markPaid !== false;
  if (markPaid) setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Status', 'Pago');
  setCellByName_(shSol, reqRow.headers, reqRow.rowIndex, 'Atualizado em', nowIso_());

  if (markPaid) {
    try {
      const profRow = findRequesterRow_(reqRow.data['CNPJ ou CPF']);
      if (profRow) {
        sendRequesterStatusEmail_(formatRequesterProfile_(profRow.data), {
          id: reqId, status: 'Pago',
          declaredValue: Number(reqRow.data['Valor'] || 0),
          paymentForecast: String(reqRow.data['Previsão Pagamento'] || ''),
          weekRef: String(reqRow.data['Semana Referência'] || ''),
          receiptUrl: saved.url
        });
      }
    } catch (e) {}
  }

  return { ok: true, receiptUrl: saved.url };
}

/* ════════════════════════════════════════════════════════════════════════════
   8. ADMIN: USUÁRIOS, PERMISSÕES GRANULARES, RESET DE PIN ALEATÓRIO E CONFIG
   ════════════════════════════════════════════════════════════════════════════ */
function handleSaveInternalUser_(body) {
  requireSession_(body.token, ['admin_temm']);
  const email = String(body.email || '').trim().toLowerCase();
  const name = String(body.name || '').trim();
  const role = String(body.role || 'empresa_coord') === 'admin_temm' ? 'admin_temm' : 'empresa_coord';
  const pin = String(body.pin || '').trim();
  const linkedDoc = onlyDigits_(body.linkedDoc || '');
  const notifyEmail = Boolean(body.notifyEmail);
  const active = body.active !== false;
  const perms = role === 'admin_temm'
    ? { canCoordView: true, verSolicitacoes: true, conferirAulas: true, verLotes: true, verPagamentos: true, verComprovantes: true }
    : Object.assign({}, DEFAULT_PERMS, { canCoordView: true }, body.permissions || {});

  if (!email || email.indexOf('@') === -1) throw new Error('E-mail inválido.');
  if (!name) throw new Error('Informe o nome.');

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.USUARIOS);
  const rows = readTable_(SH.USUARIOS);
  const existing = rows.find(function (r) { return String(r.data['Email'] || '').trim().toLowerCase() === email; });

  if (existing) {
    setCellByName_(sh, existing.headers, existing.rowIndex, 'Nome', name);
    setCellByName_(sh, existing.headers, existing.rowIndex, 'Perfil', role);
    setCellByName_(sh, existing.headers, existing.rowIndex, 'Permissoes JSON', JSON.stringify(perms));
    setCellByName_(sh, existing.headers, existing.rowIndex, 'CPF CNPJ Vinculado', linkedDoc);
    if (pin.length >= 4) setCellByName_(sh, existing.headers, existing.rowIndex, 'PIN Hash', hashPin_(pin));
    setCellByName_(sh, existing.headers, existing.rowIndex, 'Recebe Resumo Email', notifyEmail);
    setCellByName_(sh, existing.headers, existing.rowIndex, 'Ativo', active);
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
      'Criado Em': nowIso_()
    });
  }
  return { ok: true };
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
  if (body.permissions !== undefined) {
    setCellByName_(sh, row.headers, row.rowIndex, 'Permissoes JSON', JSON.stringify(Object.assign({}, DEFAULT_PERMS, body.permissions)));
  }
  if (body.resetPin && String(body.resetPin).trim().length >= 4) {
    setCellByName_(sh, row.headers, row.rowIndex, 'PIN Hash', hashPin_(body.resetPin));
    setCellByName_(sh, row.headers, row.rowIndex, 'Trocar PIN?', body.forceChangePin !== false);
  }
  setCellByName_(sh, row.headers, row.rowIndex, 'Atualizado Em', nowIso_());
  return { ok: true };
}

function handleAdminResetRequesterPin_(body) {
  requireSession_(body.token, ['admin_temm']);
  const doc = onlyDigits_(body.doc);
  const row = findRequesterRow_(doc);
  if (!row) throw new Error('Solicitante não encontrado.');

  const tempPin = String(Math.floor(100000 + Math.random() * 900000));
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.SOLICITANTES);
  setCellByName_(sh, row.headers, row.rowIndex, 'PIN Hash', hashPin_(tempPin));
  setCellByName_(sh, row.headers, row.rowIndex, 'Trocar PIN?', true);
  setCellByName_(sh, row.headers, row.rowIndex, 'Atualizado Em', nowIso_());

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

  if (Array.isArray(updates.categories)) setConfigValue_('categorias_json', JSON.stringify(updates.categories.map(String).filter(Boolean)));
  if (Array.isArray(updates.payMethods)) setConfigValue_('meios_pagamento_json', JSON.stringify(updates.payMethods.map(String).filter(Boolean)));
  if (Array.isArray(updates.payForms)) setConfigValue_('formas_pagamento_json', JSON.stringify(updates.payForms.map(String).filter(Boolean)));
  if (updates.notifyEmailActive !== undefined) setConfigValue_('notificar_email_ativo', updates.notifyEmailActive ? 'true' : 'false');
  if (updates.notifyEmails !== undefined) setConfigValue_('emails_notificacao', String(updates.notifyEmails).trim());
  if (updates.whatsappSupport !== undefined) setConfigValue_('whatsapp_suporte', onlyDigits_(updates.whatsappSupport));
  if (updates.lockHourlyRate !== undefined) setConfigValue_('trava_valor_hora_teacher', updates.lockHourlyRate ? 'true' : 'false');
  if (updates.companyName !== undefined) setConfigValue_('nome_empresa', String(updates.companyName).trim());
  if (updates.rootDriveFolderId !== undefined && String(updates.rootDriveFolderId).trim()) {
    setConfigValue_('pasta_raiz_drive_id', String(updates.rootDriveFolderId).trim());
  }

  return { ok: true, config: getAdminConfig_(getConfigMap_()) };
}

/* ════════════════════════════════════════════════════════════════════════════
   9. E-MAILS AUTOMÁTICOS (RESUMO FINANCEIRO + AVISOS DE STATUS AO SOLICITANTE)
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
  const subject = '[Portal Pagamentos] Nova solicitação: ' + info.name + ' · ' + fmtMoney_(info.declaredValue)
    + (info.pixChanged ? ' 🔑 PIX ALTERADO' : '')
    + (info.noNfException ? ' ⚠ SEM NF' : '')
    + (hasDiff ? ' ⚠ DIVERGÊNCIA' : '');

  const html = '' +
    '<div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;color:#10233e;border:1px solid #dce6ef;border-radius:14px;overflow:hidden;">' +
      '<div style="background:#071a34;color:#ffffff;padding:20px 24px;">' +
        '<div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#00cdd4;font-weight:bold;">TEMM GESTÃO · PORTAL DE PAGAMENTOS</div>' +
        '<h2 style="margin:6px 0 0;font-size:20px;">Nova Solicitação Recebida</h2>' +
      '</div>' +
      '<div style="padding:22px 24px;background:#ffffff;">' +
        (info.pixChanged ? '<div style="background:#fff1f2;border:1px solid #fda4af;border-radius:10px;padding:12px 14px;margin-bottom:12px;color:#9f1239;font-size:13px;"><strong>🔑 ATENÇÃO: Chave PIX alterada!</strong><br>Anterior: <code>' + info.prevPixKey + '</code> → Nova: <code>' + info.pixKey + '</code></div>' : '') +
        (info.noNfException ? '<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:12px 14px;margin-bottom:12px;color:#92400e;font-size:13px;"><strong>⚠ Solicitação enviada SEM Nota Fiscal (Exceção)</strong><br>Aguardando validação.' + (info.noNfReason ? '<br>Motivo: ' + info.noNfReason : '') + '</div>' : '') +
        '<table style="width:100%;border-collapse:collapse;font-size:13.5px;">' +
          '<tr><td style="padding:7px 0;color:#64748b;width:42%;">Protocolo</td><td style="padding:7px 0;font-weight:bold;">' + info.id + (info.createdByAdmin ? ' (lançado por ' + info.createdByAdmin + ')' : '') + '</td></tr>' +
          '<tr><td style="padding:7px 0;color:#64748b;">Solicitante</td><td style="padding:7px 0;font-weight:bold;">' + info.name + ' (' + info.doc + ')</td></tr>' +
          '<tr><td style="padding:7px 0;color:#64748b;">Categorias</td><td style="padding:7px 0;">' + info.categories.join(', ') + '</td></tr>' +
          (info.weekRef ? '<tr><td style="padding:7px 0;color:#64748b;">Período / Semana</td><td style="padding:7px 0;">' + (info.monthRef ? info.monthRef + ' · ' : '') + info.weekRef + (info.isRetroactive ? ' <strong style="color:#b45309;">(Retroativa — Quarta original: ' + fmtDateBr_(info.originalDueWed) + ')</strong>' : '') + '</td></tr>' : '') +
          '<tr><td style="padding:7px 0;color:#64748b;">Vencimento / Previsão</td><td style="padding:7px 0;">' + fmtDateBr_(info.dueDate) + '</td></tr>' +
          '<tr><td style="padding:7px 0;color:#64748b;">Valor Informado</td><td style="padding:7px 0;font-weight:bold;font-size:15px;color:#1559e8;">' + fmtMoney_(info.declaredValue) + '</td></tr>' +
          (info.lessonsCount > 0 ?
            '<tr><td style="padding:7px 0;color:#64748b;">Aulas Lançadas</td><td style="padding:7px 0;">' + info.lessonsCount + ' aulas (' + info.totalHours + 'h total · ' + info.indivHours + 'h Indiv. / ' + info.turmaHours + 'h Turma)</td></tr>' +
            '<tr><td style="padding:7px 0;color:#64748b;">Valor Calculado</td><td style="padding:7px 0;font-weight:bold;color:' + (hasDiff ? '#e11d48' : '#059669') + ';">' + fmtMoney_(info.calcValue) + (hasDiff ? ' (Divergência: ' + fmtMoney_(info.diffValue) + ')' : ' (Confere ✓)') + '</td></tr>'
          : '') +
          '<tr><td style="padding:7px 0;color:#64748b;">Pagamento / PIX</td><td style="padding:7px 0;">' + info.payMethod + ' · ' + info.pixKey + ' <strong>(Conta ' + info.pixAccountType + ')</strong>' + (info.pixAccountType === 'PF' ? '<br><span style="color:#b45309;">Justificativa PF: ' + info.pixPfReason + '</span>' : '') + '</td></tr>' +
        '</table>' +
        (info.nfUrl ? '<div style="margin-top:20px;"><a href="' + info.nfUrl + '" style="display:inline-block;background:#1559e8;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:bold;font-size:13px;">Abrir Nota Fiscal (PDF no Drive) ↗</a></div>' : '') +
      '</div>' +
    '</div>';

  MailApp.sendEmail({ to: recipients.join(','), subject: subject, htmlBody: html });
}

function sendRequesterStatusEmail_(profile, info) {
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
    headline = 'Recebemos sua solicitação de pagamento ✓';
    bodyNote = info.hitClosedBatch
      ? 'Atenção: o lote do dia ' + fmtDateBr_(info.dueDate) + ' já estava fechado (pagamentos agendados). Sua solicitação entrará no próximo fluxo — até a quarta-feira da próxima semana, podendo ser validada para o lote de exceção na sexta-feira.'
      : 'Sua solicitação foi recebida e entrará na fila de conferência do financeiro.';
  } else if (st === 'Em conferência' || st === 'Lançado') {
    headline = 'Sua solicitação está ' + st.toLowerCase();
    bodyNote = 'O financeiro já analisou os dados da sua solicitação. Acompanhe os próximos passos no portal.';
  } else if (st === 'Agendado') {
    headline = 'Pagamento agendado! 📅';
    bodyNote = 'Seu pagamento está agendado com previsão para <strong>' + fmtDateBr_(info.paymentForecast) + '</strong>.';
  } else if (st === 'Pago') {
    headline = 'Pagamento realizado! ✅';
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

  MailApp.sendEmail({
    to: profile.email,
    subject: '[Portal Pagamentos] ' + headline + ' · ' + info.id,
    htmlBody: html
  });
}

/* ════════════════════════════════════════════════════════════════════════════
   10. HELPERS DE PLANILHA, DRIVE E FORMATADORES
   ════════════════════════════════════════════════════════════════════════════ */
function getClosedBatchDates_() {
  const dates = {};
  readTable_(SH.LOTES).forEach(function (r) {
    const st = String(r.data['Status'] || '');
    const dt = normDateStr_(r.data['Data Pagamento']).slice(0, 10);
    if (dt && (st === 'Fechado' || st === 'Pago')) dates[dt] = true;
  });
  return Object.keys(dates);
}

function getOpenBatchesPublic_() {
  const list = [];
  readTable_(SH.LOTES).forEach(function (r) {
    const st = String(r.data['Status'] || '');
    if (st === 'Aberto') {
      list.push({
        id: String(r.data['Lote ID'] || ''),
        name: String(r.data['Nome'] || ''),
        paymentDate: normDateStr_(r.data['Data Pagamento']),
        weekRef: String(r.data['Semana Referência'] || ''),
        obs: String(r.data['Observações'] || '')
      });
    }
  });
  list.sort(function (a, b) {
    return String(a.paymentDate || '9999-99-99').localeCompare(String(b.paymentDate || '9999-99-99'));
  });
  return list;
}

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
  return datePart + ' - ' + namePart + ' - ' + valPart + '.pdf';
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
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return [];
  const values = sh.getDataRange().getValues();
  const headers = values[0].map(String);
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const obj = {};
    for (let c = 0; c < headers.length; c++) obj[headers[c]] = values[i][c];
    rows.push({ rowIndex: i + 1, headers: headers, data: obj });
  }
  return rows;
}

function findById_(sheetName, idCol, idVal) {
  return readTable_(sheetName).find(function (r) { return String(r.data[idCol]) === String(idVal); }) || null;
}

function findRequesterRow_(doc) {
  return readTable_(SH.SOLICITANTES).find(function (r) { return sameDoc_(r.data['CNPJ ou CPF'], doc); }) || null;
}

function setCellByName_(sh, headers, rowIndex, colName, value) {
  const idx = headers.indexOf(colName);
  if (idx !== -1) {
    const cell = sh.getRange(rowIndex, idx + 1);
    const textCols = {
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
      'Data Aula': true
    };
    if (textCols[colName]) {
      cell.setNumberFormat('@');
      cell.setValue(String(value === undefined || value === null ? '' : value));
    } else {
      cell.setValue(value);
    }
  }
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
  const openBatches = getOpenBatchesPublic_();
  return {
    companyName: cfg.nome_empresa || DEFAULT_CONFIG.nome_empresa,
    categories: safeParseJson_(cfg.categorias_json, JSON.parse(DEFAULT_CONFIG.categorias_json)),
    payMethods: safeParseJson_(cfg.meios_pagamento_json, JSON.parse(DEFAULT_CONFIG.meios_pagamento_json)),
    payForms: safeParseJson_(cfg.formas_pagamento_json, JSON.parse(DEFAULT_CONFIG.formas_pagamento_json)),
    lockHourlyRate: isTrue_(cfg.trava_valor_hora_teacher),
    pixPjAlert: cfg.alerta_pix_pj || DEFAULT_CONFIG.alerta_pix_pj,
    whatsappSupport: onlyDigits_(cfg.whatsapp_suporte || DEFAULT_CONFIG.whatsapp_suporte),
    closedBatchDates: getClosedBatchDates_(),
    openBatches: openBatches,
    currentOpenBatch: openBatches.length ? openBatches[0] : null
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
    permissions: Object.assign({}, DEFAULT_PERMS, safeParseJson_(d['Permissoes JSON'], {})),
    active: isTrue_(d['Ativo'])
  };
}

function formatRequestObj_(d) {
  return {
    id: String(d['ID'] || ''),
    createdAt: normDateTimeStr_(d['Carimbo de data/hora']),
    categories: String(d['Categoria'] || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean),
    requesterName: String(d['Razão Social ou Nome Completo'] || ''),
    doc: onlyDigits_(d['CNPJ ou CPF']),
    requesterType: String(d['Tipo Solicitante'] || 'teacher'),
    weekRef: String(d['Semana Referência'] || ''),
    monthRef: String(d['Mês Referência'] || ''),
    isRetroactive: isTrue_(d['Semana Retroativa?']),
    originalDueWed: normDateStr_(d['Quarta Original Prevista']),
    serviceDate: normDateStr_(d['Data do Serviço ou Pedido']),
    dueDate: normDateStr_(d['Data de Vencimento / Pagar até']),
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
    pixChanged: isTrue_(d['PIX Alterado?']),
    prevPixKey: String(d['Chave PIX Anterior'] || ''),
    pixChangedAt: normDateTimeStr_(d['PIX Alterado Em']),
    pixValidated: String(d['PIX Validado?'] || 'OK'),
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
    paymentForecast: normDateStr_(d['Previsão Pagamento']),
    receiptUrl: String(d['Comprovante URL'] || ''),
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
    name: String(d['Nome'] || ''),
    paymentDate: normDateStr_(d['Data Pagamento']),
    weekRef: String(d['Semana Referência'] || ''),
    status: String(d['Status'] || 'Aberto'),
    folderId: String(d['Pasta Drive ID'] || ''),
    folderUrl: String(d['Pasta Drive URL'] || ''),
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
