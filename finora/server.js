const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 8080;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const ALLOWED_ORIGINS = new Set([
  'https://regiss.me',
  'https://www.regiss.me',
  'https://finora-868436472824.us-east1.run.app',
  'https://finora-5viwnnnngq-ue.a.run.app',
  'http://localhost:8080',
  'http://localhost:8000',
  'http://localhost:3000',
]);

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req, maxBytes = 65536) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

async function handlePluggySync(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: err.message || 'Corpo inválido.' });
    return;
  }

  const clientId = String(body.clientId || '').trim();
  const clientSecret = String(body.clientSecret || '').trim();
  const rawItems = Array.isArray(body.itemIds) ? body.itemIds : [];
  const itemIds = rawItems.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 10);
  const from = String(body.from || '').trim();
  const to = String(body.to || '').trim();
  const forceRefresh = Boolean(body.forceRefresh);

  if (!clientId || !clientSecret) {
    sendJson(res, 400, { error: 'Informe seu Client ID e Client Secret do Pluggy Passport.' });
    return;
  }
  if (itemIds.length === 0) {
    sendJson(res, 400, { error: 'Informe pelo menos um Item ID de banco conectado no Pluggy Passport.' });
    return;
  }

  try {
    // 1. Authenticate with Pluggy API
    const authRes = await fetch('https://api.pluggy.ai/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId, clientSecret }),
    });
    const authData = await authRes.json().catch(() => ({}));
    if (!authRes.ok || !authData.apiKey) {
      sendJson(res, 401, {
        error: authData.message || 'Credenciais inválidas no Pluggy. Confira seu Client ID e Client Secret.',
      });
      return;
    }

    const apiKey = authData.apiKey;
    const headers = { 'X-API-KEY': apiKey, Accept: 'application/json' };
    const accounts = [];
    const transactions = [];
    const warnings = [];
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    // 2. Optionally trigger fresh bank sync (PATCH /items/{id}) and wait for Pluggy to finish
    if (forceRefresh) {
      await Promise.all(itemIds.map(async (itemId) => {
        try {
          const patchRes = await fetch(`https://api.pluggy.ai/items/${encodeURIComponent(itemId)}`, {
            method: 'PATCH',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          });
          if (!patchRes.ok) {
            const pErr = await patchRes.json().catch(() => ({}));
            const msg = String(pErr.message || '');
            if (/meupluggy/i.test(msg)) {
              if (!warnings.some((w) => w.includes('MeuPluggy'))) {
                warnings.push('Contas do MeuPluggy (Passport) não permitem atualização forçada via API. Os dados exibidos são os últimos sincronizados no MeuPluggy.');
              }
            } else {
              warnings.push(`Atualização no banco (${itemId.slice(0, 8)}...): ${msg || 'usando último cache disponível'}`);
            }
            return;
          }
          for (let attempt = 0; attempt < 10; attempt += 1) {
            await sleep(2500);
            const stRes = await fetch(`https://api.pluggy.ai/items/${encodeURIComponent(itemId)}`, { headers });
            if (!stRes.ok) break;
            const stJson = await stRes.json().catch(() => ({}));
            const st = String(stJson.status || '').toUpperCase();
            if (st === 'UPDATED' || st === 'OUTDATED' || st === 'LOGIN_ERROR' || st === 'WAITING_USER_INPUT') {
              if (st === 'LOGIN_ERROR' || st === 'WAITING_USER_INPUT') {
                warnings.push(`Item ${itemId.slice(0, 8)}...: banco solicitou reautenticação (${st}).`);
              }
              break;
            }
          }
        } catch (_) {
          warnings.push(`Atualização no banco (${itemId.slice(0, 8)}...): tempo excedido, exibindo último cache.`);
        }
      }));
    }

    // 3. Fetch accounts and transactions for each Item ID
    for (const itemId of itemIds) {
      const accUrl = `https://api.pluggy.ai/accounts?itemId=${encodeURIComponent(itemId)}`;
      const accRes = await fetch(accUrl, { headers });
      const accJson = await accRes.json().catch(() => ({}));
      if (!accRes.ok) {
        warnings.push(`Item ${itemId.slice(0, 8)}...: ${accJson.message || 'Erro ao buscar contas'}`);
        continue;
      }
      const itemAccounts = Array.isArray(accJson.results) ? accJson.results : [];
      for (const acc of itemAccounts) {
        accounts.push({
          id: acc.id,
          itemId,
          name: acc.name || acc.marketingName || 'Conta Open Finance',
          type: acc.type || 'BANK',
          subtype: acc.subtype || '',
          number: acc.number || '',
          balance: Number(acc.balance) || 0,
          currencyCode: acc.currencyCode || 'BRL',
        });

        let nextUrl = `https://api.pluggy.ai/v2/transactions?${new URLSearchParams({ accountId: acc.id }).toString()}`;
        let pageCount = 0;
        const rows = [];
        let txFailed = false;
        while (nextUrl && pageCount < 5) {
          const txRes = await fetch(nextUrl, { headers });
          const txJson = await txRes.json().catch(() => ({}));
          if (!txRes.ok) {
            if (rows.length === 0) {
              warnings.push(`Conta ${acc.name || acc.id}: ${txJson.message || 'Erro ao buscar extrato'}`);
              txFailed = true;
            }
            break;
          }
          if (Array.isArray(txJson.results)) rows.push(...txJson.results);
          if (typeof txJson.next === 'string' && txJson.next) {
            nextUrl = txJson.next.startsWith('http')
              ? txJson.next
              : `https://api.pluggy.ai${txJson.next.startsWith('/') ? '' : '/'}${txJson.next}`;
          } else if (typeof txJson.nextCursor === 'string' && txJson.nextCursor) {
            nextUrl = `https://api.pluggy.ai/v2/transactions?${new URLSearchParams({
              accountId: acc.id,
              after: txJson.nextCursor,
            }).toString()}`;
          } else {
            nextUrl = null;
          }
          pageCount += 1;
        }
        if (txFailed) continue;
        const validFrom = /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : '';
        const validTo = /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : '';
        for (const t of rows) {
          // Convert UTC timestamp to America/Sao_Paulo YYYY-MM-DD
          let dateStr = '';
          if (t.date) {
            const d = new Date(t.date);
            if (!Number.isNaN(d.getTime())) {
              dateStr = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'America/Sao_Paulo',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
              }).format(d);
            }
          }
          if (validFrom && dateStr && dateStr < validFrom) continue;
          if (validTo && dateStr && dateStr > validTo) continue;
          const rawAmount = Number(t.amount) || 0;
          const isCredit = acc.type === 'CREDIT'
            ? rawAmount < 0
            : (t.type === 'CREDIT' || rawAmount > 0);
          transactions.push({
            id: t.id,
            accountId: acc.id,
            accountName: acc.name || acc.marketingName || 'Conta',
            accountType: acc.type || 'BANK',
            date: dateStr,
            description: String(t.description || t.descriptionRaw || 'Movimentação bancária').trim(),
            amount: Math.abs(rawAmount),
            type: isCredit ? 'income' : 'expense',
            category: t.category || 'Open Finance',
            status: t.status || 'POSTED',
          });
        }
      }
    }

    transactions.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    sendJson(res, 200, {
      accounts,
      transactions,
      warnings,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Open Finance proxy error:', err.message);
    sendJson(res, 502, { error: 'Falha ao consultar a API da Pluggy. Tente novamente em instantes.' });
  }
}

async function handleTicketNotify(req, res) {
  const apiKey = String(process.env.BREVO_API_KEY || '').trim();
  if (!apiKey) {
    sendJson(res, 503, { error: 'BREVO_API_KEY não configurada no servidor.' });
    return;
  }
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: err.message || 'Corpo inválido.' });
    return;
  }

  const escHtml = (s) => String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const protocol = String(body.protocol || 'FIN-NOVO').trim().slice(0, 40);
  const category = String(body.category || 'Suporte').trim().slice(0, 60);
  const subject = String(body.subject || 'Novo chamado aberto').trim().slice(0, 160);
  const message = String(body.message || '').trim().slice(0, 2000);
  const userName = String(body.userName || 'Usuário Finora').trim().slice(0, 100);
  const userEmail = String(body.userEmail || '').trim().slice(0, 160);

  const senderEmail = String(process.env.BREVO_SENDER_EMAIL || 'contato@regiss.me').trim();
  const senderName = String(process.env.BREVO_SENDER_NAME || 'Finora Suporte').trim();
  const notifyTo = String(process.env.BREVO_NOTIFY_TO || 'contato@regiss.me').trim();

  const htmlContent = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8f8f9;color:#111114;border-radius:16px">
      <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:14px;padding:22px 24px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
          <span style="font-size:15px;font-weight:700;color:#111114">Finora</span>
          <span style="font-size:12px;font-weight:600;padding:3px 8px;border-radius:6px;background:#f1f2f4;color:#3f3f46">${escHtml(protocol)}</span>
        </div>
        <h2 style="margin:0 0 8px;font-size:18px;font-weight:600;color:#111114">Novo chamado aberto: ${escHtml(subject)}</h2>
        <p style="margin:0 0 16px;font-size:13px;color:#52525b">
          <strong>Categoria:</strong> ${escHtml(category)}<br/>
          <strong>Usuário:</strong> ${escHtml(userName)}${userEmail ? ` (${escHtml(userEmail)})` : ''}
        </p>
        <div style="padding:14px;border-radius:10px;background:#f8f8f9;border:1px solid #e5e7eb;font-size:13.5px;line-height:1.5;color:#18181b;white-space:pre-wrap">${escHtml(message || '(Sem mensagem adicional)')}</div>
        <div style="margin-top:20px">
          <a href="https://regiss.me/finora/admin/" style="display:inline-block;padding:10px 16px;border-radius:9px;background:#111114;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600">Abrir no Portal Admin</a>
        </div>
      </div>
    </div>
  `;

  try {
    const emailSubject = `[Finora ${protocol}] ${category}: ${subject}`;
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: notifyTo, name: 'Admin Finora' }],
        subject: emailSubject,
        htmlContent,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      console.error('Brevo API error:', resp.status, data);
      await logSentEmailToFirestore({
        type: 'ticket',
        senderName,
        senderEmail,
        toEmail: notifyTo,
        toName: 'Admin Finora',
        subject: emailSubject,
        htmlContent,
        status: 'error',
        error: data.message || `HTTP ${resp.status}`,
      });
      sendJson(res, 502, { error: data.message || `Erro Brevo HTTP ${resp.status}` });
      return;
    }
    await logSentEmailToFirestore({
      type: 'ticket',
      senderName,
      senderEmail,
      toEmail: notifyTo,
      toName: 'Admin Finora',
      subject: emailSubject,
      htmlContent,
      status: 'sent',
      messageId: data.messageId || '',
    });
    sendJson(res, 200, { ok: true, messageId: data.messageId || null });
  } catch (err) {
    console.error('Brevo request failed:', err.message);
    sendJson(res, 502, { error: 'Falha ao conectar com a API do Brevo.' });
  }
}

const FIREBASE_WEB_API_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyCK2wXZwg--dqhJVHSrRufkUM2nKUfDCRc';
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'responsible-decoder-2c43l';
const ADMIN_OWNER_EMAIL = 'regiss.contato@gmail.com';

async function verifyAdminBearer(req) {
  const authHeader = String(req.headers.authorization || '');
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) return { ok: false, status: 401, error: 'Token de autenticação ausente.' };
  try {
    const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    const data = await resp.json().catch(() => ({}));
    const user = Array.isArray(data.users) ? data.users[0] : null;
    if (!resp.ok || !user || !user.email) {
      return { ok: false, status: 401, error: 'Sessão inválida ou expirada.' };
    }
    if (String(user.email).toLowerCase() !== ADMIN_OWNER_EMAIL) {
      return { ok: false, status: 403, error: 'Apenas o administrador principal pode executar esta ação.' };
    }
    return { ok: true, user };
  } catch (err) {
    return { ok: false, status: 502, error: 'Falha ao validar sessão de administrador.' };
  }
}

async function getGcpAccessToken() {
  const resp = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
    headers: { 'Metadata-Flavor': 'Google' },
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.access_token) {
    throw new Error('Não foi possível obter credencial de serviço do Cloud Run.');
  }
  return data.access_token;
}

async function handleAdminResetPassword(req, res) {
  const check = await verifyAdminBearer(req);
  if (!check.ok) {
    sendJson(res, check.status, { error: check.error });
    return;
  }
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: 'Corpo JSON inválido.' });
    return;
  }
  const targetEmail = String(body.email || '').trim();
  if (!targetEmail) {
    sendJson(res, 400, { error: 'E-mail do usuário é obrigatório para redefinir a senha.' });
    return;
  }
  try {
    const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Firebase-Locale': 'pt-BR',
      },
      body: JSON.stringify({
        requestType: 'PASSWORD_RESET',
        email: targetEmail,
        continueUrl: 'https://regiss.me/finora/login/',
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      console.error('Firebase sendOobCode error:', resp.status, data);
      sendJson(res, 502, { error: (data.error && data.error.message) || `Erro ao enviar link de redefinição (HTTP ${resp.status})` });
      return;
    }
    sendJson(res, 200, { ok: true, email: data.email || targetEmail });
  } catch (err) {
    console.error('Admin password reset failed:', err.message);
    sendJson(res, 502, { error: err.message || 'Falha ao enviar link de redefinição de senha.' });
  }
}

async function handleAdminSendCredentials(req, res) {
  const check = await verifyAdminBearer(req);
  if (!check.ok) {
    sendJson(res, check.status, { error: check.error });
    return;
  }
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const senderEmail = (process.env.BREVO_SENDER_EMAIL || '').trim();
  const senderName = (process.env.BREVO_SENDER_NAME || 'Finora').trim();
  if (!apiKey || !senderEmail) {
    sendJson(res, 500, { error: 'Envio de e-mail não configurado no servidor (BREVO_API_KEY / BREVO_SENDER_EMAIL).' });
    return;
  }
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: 'Corpo JSON inválido.' });
    return;
  }
  const targetEmail = String(body.email || '').trim();
  const targetName = String(body.name || 'Usuário').trim();
  if (!targetEmail) {
    sendJson(res, 400, { error: 'E-mail de destino é obrigatório.' });
    return;
  }

  const escHtml = (s) => String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const loginUrl = 'https://regiss.me/finora/login/';
  const htmlContent = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8f8f9;color:#111114">
      <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;padding:26px">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;margin-bottom:8px">Finora · Segurança da Conta</div>
        <h2 style="margin:0 0 10px;font-size:19px;font-weight:700;color:#111114">Redefinição de senha solicitada</h2>
        <p style="margin:0 0 16px;font-size:13.5px;line-height:1.55;color:#52525b">
          Olá, <strong>${escHtml(targetName)}</strong>! A equipe do Finora iniciou uma redefinição de senha para a sua conta.
        </p>
        <div style="padding:16px;border-radius:12px;background:#f4f4f5;border:1px solid #e4e4e7;margin-bottom:16px">
          <div style="font-size:11.5px;color:#71717a;margin-bottom:4px">E-mail da conta</div>
          <div style="font-size:14px;font-weight:600;color:#111114;margin-bottom:10px">${escHtml(targetEmail)}</div>
          <div style="font-size:12px;line-height:1.5;color:#52525b">
            Verifique sua caixa de entrada (e spam) pelo e-mail automático de <strong>redefinição de senha</strong> para cadastrar sua nova senha com segurança.
          </div>
        </div>
        <div>
          <a href="${loginUrl}" style="display:inline-block;padding:11px 20px;border-radius:999px;background:#111114;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600">Acessar o Finora</a>
        </div>
      </div>
    </div>
  `;

  const emailSubject = 'Finora: Instruções para redefinição de senha';
  try {
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: targetEmail, name: targetName }],
        subject: emailSubject,
        htmlContent,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    const emailRecord = {
      type: 'credentials',
      senderName,
      senderEmail,
      toEmail: targetEmail,
      toName: targetName,
      subject: emailSubject,
      htmlContent,
      status: resp.ok ? 'sent' : 'error',
      messageId: data.messageId || '',
      error: resp.ok ? '' : (data.message || `HTTP ${resp.status}`),
      sentAt: new Date().toISOString(),
    };
    if (!resp.ok) {
      console.error('Brevo credentials error:', resp.status, data);
      sendJson(res, 502, { error: data.message || `Erro Brevo HTTP ${resp.status}`, emailRecord });
      return;
    }
    sendJson(res, 200, { ok: true, messageId: data.messageId || null, emailRecord });
  } catch (err) {
    console.error('Brevo credentials failed:', err.message);
    sendJson(res, 502, { error: 'Falha ao enviar e-mail com instruções.' });
  }
}

async function logSentEmailToFirestore(entry) {
  try {
    const gcpToken = await getGcpAccessToken();
    const strField = (v) => ({ stringValue: String(v || '') });
    const fields = {
      type: strField(entry.type || 'other'),
      senderName: strField(entry.senderName),
      senderEmail: strField(entry.senderEmail),
      toName: strField(entry.toName),
      toEmail: strField(entry.toEmail),
      subject: strField(entry.subject),
      htmlContent: strField(entry.htmlContent),
      status: strField(entry.status || 'sent'),
      messageId: strField(entry.messageId),
      error: strField(entry.error),
      sentAt: strField(new Date().toISOString()),
    };
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}/databases/finora-db/documents/sent_emails`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${gcpToken}`,
        },
        body: JSON.stringify({ fields }),
      }
    );
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.error('Failed to log sent email to Firestore:', resp.status, errText);
    }
  } catch (err) {
    console.error('logSentEmailToFirestore error:', err.message);
  }
}

async function handlePluggyTest(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: err.message || 'Corpo inválido.' });
    return;
  }
  const clientId = String(body.clientId || '').trim();
  const clientSecret = String(body.clientSecret || '').trim();
  const rawItems = Array.isArray(body.itemIds) ? body.itemIds : [];
  const itemIds = rawItems.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 10);

  if (!clientId || !clientSecret) {
    sendJson(res, 400, { error: 'Informe seu Client ID e Client Secret do Pluggy Passport.' });
    return;
  }

  try {
    const authRes = await fetch('https://api.pluggy.ai/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId, clientSecret }),
    });
    const authData = await authRes.json().catch(() => ({}));
    if (!authRes.ok || !authData.apiKey) {
      sendJson(res, 401, {
        error: authData.message || 'Credenciais inválidas no Pluggy. Confira seu Client ID e Client Secret.',
      });
      return;
    }

    const headers = { 'X-API-KEY': authData.apiKey, Accept: 'application/json' };
    const items = [];
    for (const itemId of itemIds) {
      try {
        const itRes = await fetch(`https://api.pluggy.ai/items/${encodeURIComponent(itemId)}`, { headers });
        const itData = await itRes.json().catch(() => ({}));
        if (!itRes.ok) {
          items.push({ itemId, ok: false, error: itData.message || `HTTP ${itRes.status}` });
        } else {
          items.push({
            itemId,
            ok: true,
            bankName: (itData.connector && itData.connector.name) || 'Banco conectado',
            status: itData.status || 'UPDATED',
            lastUpdatedAt: itData.lastUpdatedAt || itData.updatedAt || null,
          });
        }
      } catch (err) {
        items.push({ itemId, ok: false, error: err.message || 'Erro de rede' });
      }
    }

    sendJson(res, 200, { ok: true, items });
  } catch (err) {
    console.error('Pluggy test error:', err.message);
    sendJson(res, 502, { error: 'Falha ao conectar na API da Pluggy.' });
  }
}

async function getGcpAccessToken() {
  try {
    const r = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
      headers: { 'Metadata-Flavor': 'Google' },
    });
    if (!r.ok) return null;
    const d = await r.json();
    return d.access_token || null;
  } catch (e) {
    return null;
  }
}

function fromFsVal(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFsVal);
  if ('mapValue' in v) {
    const out = {};
    for (const [k, val] of Object.entries(v.mapValue.fields || {})) out[k] = fromFsVal(val);
    return out;
  }
  return null;
}

function toFsVal(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsVal) } };
  if (typeof v === 'object') {
    const fields = {};
    for (const [k, val] of Object.entries(v)) {
      if (val !== undefined) fields[k] = toFsVal(val);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(v) };
}

async function sendWhatsAppReply(toPhone, text) {
  const waToken = process.env.WHATSAPP_ACCESS_TOKEN || '';
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || '1448298738376661';
  if (!waToken || !phoneNumberId || !toPhone) return;
  try {
    const resp = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${waToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: toPhone,
        type: 'text',
        text: { body: text },
      }),
    });
    if (!resp.ok) {
      const errTxt = await resp.text();
      console.error('WhatsApp reply HTTP error:', resp.status, errTxt);
    } else {
      console.log('WhatsApp reply sent to:', toPhone);
    }
  } catch (e) {
    console.error('WhatsApp reply error:', e.message);
  }
}

function parseWhatsAppTxMessage(rawText, accounts) {
  const text = String(rawText || '').trim();
  const lower = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  if (/^(saldo|saldos|quanto tenho|extrato)$/i.test(lower)) {
    return { cmd: 'balance' };
  }

  const isIncome = /\b(recebi|ganhei|entrada|entrou|salario|freela|reembolso|pix recebido)\b/.test(lower);
  const isExpense = /\b(gastei|paguei|comprei|saida|saiu|despesa|pix enviado|conta|uber|99|ifood|mercado|almoco|jantar|lanche)\b/.test(lower);
  const valMatch = text.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{1,2}|\d+(?:[.,]\d{1,2})?)/i);
  if (!valMatch) return null;

  const rawNum = valMatch[1];
  const amount = rawNum.includes(',')
    ? Number(rawNum.replace(/\./g, '').replace(',', '.'))
    : Number(rawNum);
  if (!amount || amount <= 0) return null;

  const mainAccs = (accounts || []).filter((a) => !a.isSubaccount);
  let matchedAcc = null;
  for (const a of mainAccs) {
    const nm = String(a.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const bk = String(a.bank || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if ((nm && nm.length >= 2 && lower.includes(nm)) || (bk && bk.length >= 3 && lower.includes(bk))) {
      matchedAcc = a;
      break;
    }
  }
  if (!matchedAcc && mainAccs.length > 0) matchedAcc = mainAccs[0];

  let desc = text
    .replace(valMatch[0], '')
    .replace(/\b(gastei|paguei|comprei|recebi|ganhei|entrada|saida|saída|reais|r\$|no|na|do|da|pelo|pela|via|em|com)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (matchedAcc) {
    const escRe = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (matchedAcc.name) desc = desc.replace(new RegExp(`\\b${escRe(matchedAcc.name)}\\b`, 'i'), '').trim();
  }
  if (!desc) desc = isIncome ? 'Entrada via WhatsApp' : 'Saída via WhatsApp';
  desc = desc.charAt(0).toUpperCase() + desc.slice(1);

  let category = isIncome ? 'Outros' : 'Geral';
  if (/(uber|99|corrida|onibus|metro|combustivel|gasolina|estacionamento)/.test(lower)) category = 'Transporte';
  else if (/(almoco|jantar|lanche|ifood|rappi|mercado|supermercado|padaria|cafe|restaurante|comida)/.test(lower)) category = 'Alimentação';
  else if (/(farmacia|remedio|medico|consulta|exame|saude)/.test(lower)) category = 'Saúde';
  else if (/(aluguel|energia|luz|agua|internet|condominio|gas)/.test(lower)) category = 'Moradia';
  else if (/(netflix|spotify|prime|hbo|disney|apple|assinatura)/.test(lower)) category = 'Assinaturas';
  else if (isIncome && /(salario|adiantamento|holerite)/.test(lower)) category = 'Salário';
  else if (isIncome && /(freela|freelance|extra|venda)/.test(lower)) category = 'Renda Extra';

  return {
    cmd: 'tx',
    type: isIncome && !isExpense ? 'income' : 'expense',
    amount: Math.round(amount * 100) / 100,
    description: desc,
    category,
    account: matchedAcc,
  };
}

async function handleWhatsAppWebhook(req, res, urlObj) {
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || 'finora_whatsapp_2026';

  if (req.method === 'GET') {
    const mode = urlObj.searchParams.get('hub.mode');
    const token = urlObj.searchParams.get('hub.verify_token');
    const challenge = urlObj.searchParams.get('hub.challenge');
    if (mode === 'subscribe' && token === verifyToken && challenge) {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end(challenge);
      return;
    }
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  let body = {};
  try {
    body = await readJsonBody(req);
  } catch (e) {
    res.writeHead(200);
    res.end('OK');
    return;
  }

  try {
    const entry = body?.entry?.[0];
    const change = entry?.changes?.[0]?.value;
    const msg = change?.messages?.[0];
    if (!msg || msg.type !== 'text' || !msg.text?.body) return;

    const fromRaw = String(msg.from || '').replace(/\D/g, '');
    const fromTail = fromRaw.slice(-8);
    const textBody = String(msg.text.body || '').trim();
    console.log('WhatsApp incoming:', fromRaw, textBody);
    if (!fromTail || !textBody) return;

    const gcpToken = await getGcpAccessToken();
    if (!gcpToken) {
      console.error('WhatsApp webhook: failed to obtain GCP access token');
      return;
    }

    const projectId = process.env.GOOGLE_CLOUD_PROJECT || 'responsible-decoder-2c43l';
    const baseFs = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/finora-db/documents`;
    const listResp = await fetch(`${baseFs}/users?pageSize=200`, {
      headers: { Authorization: `Bearer ${gcpToken}`, 'x-goog-user-project': projectId },
    });
    if (!listResp.ok) {
      console.error('WhatsApp webhook: Firestore list users failed', listResp.status);
      return;
    }
    const listData = await listResp.json();
    const userDoc = (listData.documents || []).find((d) => {
      const ph = String(fromFsVal(d.fields?.phone) || '').replace(/\D/g, '');
      return ph.length >= 8 && ph.slice(-8) === fromTail;
    });
    if (!userDoc) {
      await sendWhatsAppReply(fromRaw, 'Seu número ainda não está cadastrado no Finora. Cadastre seu telefone em Meu Perfil no Finora.');
      return;
    }

    const accounts = fromFsVal(userDoc.fields?.accounts) || [];
    const transactions = fromFsVal(userDoc.fields?.transactions) || [];
    const parsed = parseWhatsAppTxMessage(textBody, accounts);
    if (!parsed) {
      await sendWhatsAppReply(fromRaw, 'Não entendi o lançamento. Exemplo:\n"gastei 35,90 almoço itau"\n"recebi 250 freela nubank"\nou envie "saldo".');
      return;
    }

    const fmtBr = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    if (parsed.cmd === 'balance') {
      const mainAccs = accounts.filter((a) => !a.isSubaccount);
      const lines = mainAccs.map((a) => `• ${a.name}: ${fmtBr(a.balance)}`);
      const total = mainAccs.reduce((s, a) => s + (Number(a.balance) || 0), 0);
      await sendWhatsAppReply(fromRaw, `Saldos atuais no Finora:\n${lines.join('\n')}\n\nTotal: ${fmtBr(total)}`);
      return;
    }

    const nowBr = new Date(Date.now() - 3 * 60 * 60 * 1000);
    const todayIso = nowBr.toISOString().slice(0, 10);
    const acc = parsed.account;
    if (acc) {
      acc.balance = Math.round(((Number(acc.balance) || 0) + (parsed.type === 'income' ? parsed.amount : -parsed.amount)) * 100) / 100;
    }

    transactions.unshift({
      id: `tx_wa_${Date.now().toString(36)}`,
      type: parsed.type,
      description: parsed.description,
      category: parsed.category,
      amount: parsed.amount,
      date: todayIso,
      accountId: acc ? acc.id : null,
      source: 'whatsapp',
    });

    const docUrl = `https://firestore.googleapis.com/v1/${userDoc.name}?updateMask.fieldPaths=accounts&updateMask.fieldPaths=transactions`;
    await fetch(docUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${gcpToken}`,
        'x-goog-user-project': projectId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          accounts: toFsVal(accounts),
          transactions: toFsVal(transactions),
        },
      }),
    });

    const tipoLabel = parsed.type === 'income' ? 'Entrada' : 'Saída';
    const accInfo = acc ? `${acc.name} (saldo: ${fmtBr(acc.balance)})` : 'Sem conta';
    await sendWhatsAppReply(
      fromRaw,
      `Registrado no Finora!\n${tipoLabel}: ${fmtBr(parsed.amount)}\nDescrição: ${parsed.description}\nCategoria: ${parsed.category}\nConta: ${accInfo}`
    );
  } catch (err) {
    console.error('WhatsApp webhook processing error:', err.message);
  } finally {
    if (!res.writableEnded) {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('EVENT_RECEIVED');
    }
  }
}

const server = http.createServer((req, res) => {
  setCorsHeaders(req, res);
  const urlObj = new URL(req.url || '/', 'http://localhost');
  let reqPath = decodeURIComponent(urlObj.pathname);

  if (reqPath === '/finora' || reqPath.startsWith('/finora/')) {
    reqPath = reqPath.slice('/finora'.length) || '/';
  }

  if (req.method === 'OPTIONS' && reqPath.startsWith('/api/')) {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'POST' && reqPath === '/api/openfinance/sync') {
    handlePluggySync(req, res);
    return;
  }

  if (req.method === 'POST' && reqPath === '/api/openfinance/test') {
    handlePluggyTest(req, res);
    return;
  }

  if (req.method === 'POST' && reqPath === '/api/notify/ticket') {
    handleTicketNotify(req, res);
    return;
  }

  if (req.method === 'POST' && reqPath === '/api/admin/reset-password') {
    handleAdminResetPassword(req, res);
    return;
  }

  if (req.method === 'POST' && reqPath === '/api/admin/send-credentials') {
    handleAdminSendCredentials(req, res);
    return;
  }

  if ((req.method === 'GET' || req.method === 'POST') && reqPath === '/api/whatsapp/webhook') {
    handleWhatsAppWebhook(req, res, urlObj);
    return;
  }

  // Redirect directory URLs without trailing slash so relative ../ links resolve properly
  if (reqPath === '/login' || reqPath === '/app' || reqPath === '/admin') {
    res.writeHead(301, { Location: `${reqPath}/${urlObj.search}` });
    res.end();
    return;
  }

  let filePath = path.normalize(path.join(ROOT, reqPath));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Finora server listening on port ${PORT}`);
});
