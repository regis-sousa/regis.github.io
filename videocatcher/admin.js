const loginCard = document.getElementById('loginCard');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('loginForm');
const adminPass = document.getElementById('adminPass');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');

const createForm = document.getElementById('createForm');
const emailInput = document.getElementById('emailInput');
const planSelect = document.getElementById('planSelect');
const devicesInput = document.getElementById('devicesInput');
const noteInput = document.getElementById('noteInput');
const createdBanner = document.getElementById('createdBanner');
const createdEmailEl = document.getElementById('createdEmail');
const createdCodeEl = document.getElementById('createdCode');
const copyCodeBtn = document.getElementById('copyCodeBtn');
const copyMsgBtn = document.getElementById('copyMsgBtn');

const searchInput = document.getElementById('searchInput');
const statusFilter = document.getElementById('statusFilter');
const licensesBody = document.getElementById('licensesBody');

let adminToken = sessionStorage.getItem('vc_admin_token') || '';
let lastCreated = null;

function formatDate(ts) {
  if (!ts) return 'Vitalício';
  return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const API_BASE = (window.VIDEOCATCHER_API_URL || "").replace(/\/+$/, "");

async function api(url, opts = {}) {
  url = API_BASE + url;
  const resp = await fetch(url, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(adminToken ? { 'x-admin-token': adminToken } : {}),
      ...(opts.headers || {}),
    },
  });
  const data = await resp.json().catch(() => ({}));
  if (resp.status === 401) {
    adminToken = '';
    sessionStorage.removeItem('vc_admin_token');
    showLogin();
    throw new Error(data.error || 'Sessão expirada');
  }
  if (!resp.ok) throw new Error(data.error || 'Erro na requisição');
  return data;
}

function showLogin() {
  loginCard.classList.remove('hidden');
  dashboard.classList.add('hidden');
  logoutBtn.classList.add('hidden');
}

function showDashboard() {
  loginCard.classList.add('hidden');
  dashboard.classList.remove('hidden');
  logoutBtn.classList.remove('hidden');
  loadLicenses();
}

async function loadLicenses() {
  const q = encodeURIComponent(searchInput.value.trim());
  const st = encodeURIComponent(statusFilter.value);
  const data = await api(`/api/admin/licenses?search=${q}&status=${st}`);
  const list = data.licenses || [];

  // Estatísticas globais (busca tudo sem filtro se filtrado)
  const allData = q || st !== 'all' ? await api('/api/admin/licenses') : data;
  const all = allData.licenses || [];
  document.getElementById('statTotal').textContent = String(all.length);
  document.getElementById('statActive').textContent = String(all.filter((l) => l.effectiveStatus === 'active').length);
  document.getElementById('statLifetime').textContent = String(all.filter((l) => l.isLifetime && l.effectiveStatus === 'active').length);
  document.getElementById('statExpired').textContent = String(all.filter((l) => l.effectiveStatus !== 'active').length);

  if (!list.length) {
    licensesBody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:24px;">Nenhuma assinatura encontrada.</td></tr>`;
    return;
  }

  licensesBody.innerHTML = list
    .map((l) => {
      const badgeClass =
        l.effectiveStatus === 'active'
          ? 'badge-active'
          : l.effectiveStatus === 'expired'
            ? 'badge-expired'
            : 'badge-revoked';
      const badgeLabel =
        l.effectiveStatus === 'active' ? 'Ativa' : l.effectiveStatus === 'expired' ? 'Expirada' : 'Revogada';

      return `
        <tr>
          <td>
            <div style="font-weight:600;">${escapeHtml(l.email)}</div>
            ${l.note ? `<div style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(l.note)}</div>` : ''}
          </td>
          <td><code>${escapeHtml(l.code)}</code></td>
          <td>${escapeHtml(l.planLabel)}</td>
          <td>${escapeHtml(formatDate(l.expiresAt))}</td>
          <td>${l.devices?.length || 0}/${l.maxDevices}</td>
          <td><span class="badge ${badgeClass}">${badgeLabel}</span></td>
          <td>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" data-copy="${escapeHtml(l.code)}">Copiar</button>
              ${!l.isLifetime ? `<button class="btn btn-outline btn-sm" data-renew="${escapeHtml(l.code)}" data-days="30">+30d</button>` : ''}
              <button class="btn btn-outline btn-sm" data-toggle="${escapeHtml(l.code)}" data-next="${l.status === 'revoked' ? 'active' : 'revoked'}">
                ${l.status === 'revoked' ? 'Reativar' : 'Revogar'}
              </button>
              <button class="btn btn-outline btn-sm" style="color:var(--red);" data-del="${escapeHtml(l.code)}">Excluir</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  licensesBody.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigator.clipboard.writeText(btn.dataset.copy);
      btn.textContent = 'Copiado!';
      setTimeout(() => (btn.textContent = 'Copiar'), 1200);
    });
  });

  licensesBody.querySelectorAll('[data-renew]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/admin/licenses/${encodeURIComponent(btn.dataset.renew)}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'renew', days: Number(btn.dataset.days) }),
      });
      loadLicenses();
    });
  });

  licensesBody.querySelectorAll('[data-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/admin/licenses/${encodeURIComponent(btn.dataset.toggle)}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'status', status: btn.dataset.next }),
      });
      loadLicenses();
    });
  });

  licensesBody.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm(`Excluir a assinatura ${btn.dataset.del}?`)) return;
      await api(`/api/admin/licenses/${encodeURIComponent(btn.dataset.del)}`, { method: 'DELETE' });
      loadLicenses();
    });
  });
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.classList.add('hidden');
  try {
    const data = await api('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password: adminPass.value }),
    });
    adminToken = data.token;
    sessionStorage.setItem('vc_admin_token', adminToken);
    adminPass.value = '';
    showDashboard();
  } catch (err) {
    loginError.textContent = err.message;
    loginError.classList.remove('hidden');
  }
});

logoutBtn.addEventListener('click', () => {
  adminToken = '';
  sessionStorage.removeItem('vc_admin_token');
  showLogin();
});

createForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await api('/api/admin/licenses', {
      method: 'POST',
      body: JSON.stringify({
        email: emailInput.value.trim(),
        plan: planSelect.value,
        maxDevices: Number(devicesInput.value) || 2,
        note: noteInput.value.trim(),
      }),
    });
    lastCreated = data.license;
    createdEmailEl.textContent = lastCreated.email;
    createdCodeEl.textContent = lastCreated.code;
    createdBanner.classList.remove('hidden');
    emailInput.value = '';
    noteInput.value = '';
    loadLicenses();
  } catch (err) {
    alert(err.message);
  }
});

copyCodeBtn.addEventListener('click', () => {
  if (!lastCreated) return;
  navigator.clipboard.writeText(lastCreated.code);
  copyCodeBtn.textContent = 'Copiado!';
  setTimeout(() => (copyCodeBtn.textContent = 'Copiar código'), 1400);
});

copyMsgBtn.addEventListener('click', () => {
  if (!lastCreated) return;
  const validade = lastCreated.isLifetime ? 'Vitalício (sem expiração)' : `Válido até ${formatDate(lastCreated.expiresAt)}`;
  const msg = `Sua assinatura VideoCatcher Pro (${lastCreated.planLabel}) está pronta!\n\nE-mail: ${lastCreated.email}\nCódigo: ${lastCreated.code}\nValidade: ${validade}\n\nPara ativar: abra a extensão VideoCatcher → aba Ajustes → Plano & Assinatura → cole seu e-mail e código e clique em Ativar.`;
  navigator.clipboard.writeText(msg);
  copyMsgBtn.textContent = 'Mensagem copiada!';
  setTimeout(() => (copyMsgBtn.textContent = 'Copiar mensagem p/ cliente'), 1600);
});

searchInput.addEventListener('input', () => loadLicenses());
statusFilter.addEventListener('change', () => loadLicenses());

if (adminToken) {
  showDashboard();
} else {
  showLogin();
}
