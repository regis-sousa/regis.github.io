const API_BASE = (window.VIDEOCATCHER_API_URL || '').replace(/\/+$/, '');

const buyModal = document.getElementById('buyModal');
const modalTitle = document.getElementById('modalTitle');
const modalDesc = document.getElementById('modalDesc');
const closeModalBtn = document.getElementById('closeModalBtn');

const stepFormEl = document.getElementById('checkoutStepForm');
const stepPixEl = document.getElementById('checkoutStepPix');
const stepApprovedEl = document.getElementById('checkoutStepApproved');

const buyerEmailInput = document.getElementById('buyerEmail');
const checkoutErrorEl = document.getElementById('checkoutError');
const payPixBtn = document.getElementById('payPixBtn');
const payCardBtn = document.getElementById('payCardBtn');

const pixQrImg = document.getElementById('pixQrImg');
const pixCopyInput = document.getElementById('pixCopyInput');
const copyPixBtn = document.getElementById('copyPixBtn');

const approvedCodeEl = document.getElementById('approvedCode');
const copyApprovedCodeBtn = document.getElementById('copyApprovedCodeBtn');
const approvedMetaEl = document.getElementById('approvedMeta');

let selectedPlan = null;
let pollTimer = null;

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function showStep(step) {
  stepFormEl.classList.toggle('hidden', step !== 'form');
  stepPixEl.classList.toggle('hidden', step !== 'pix');
  stepApprovedEl.classList.toggle('hidden', step !== 'approved');
}

function showError(msg) {
  if (!msg) {
    checkoutErrorEl.classList.add('hidden');
    checkoutErrorEl.textContent = '';
    return;
  }
  checkoutErrorEl.textContent = msg;
  checkoutErrorEl.classList.remove('hidden');
}

function openCheckoutForPlan(plan, label, price) {
  stopPolling();
  selectedPlan = { plan, label, price };
  modalTitle.textContent = `Plano ${label} — ${price}`;
  modalDesc.textContent =
    'Informe seu e-mail abaixo. Ele será vinculado à sua assinatura e receberá uma cópia do código assim que o pagamento for confirmado.';
  showError('');
  showStep('form');
  buyModal.classList.remove('hidden');
  setTimeout(() => buyerEmailInput?.focus(), 80);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showApprovedState(data) {
  stopPolling();
  modalTitle.textContent = `VideoCatcher Pro — ${data.planLabel || 'Ativo'}`;
  approvedCodeEl.textContent = data.code;

  const validade = data.isLifetime
    ? 'Vitalício (sem expiração)'
    : data.expiresAt
      ? `Válido até ${new Date(data.expiresAt).toLocaleDateString('pt-BR')}`
      : 'Ativo';

  approvedMetaEl.innerHTML = `
    E-mail vinculado: <strong>${escapeHtml(data.email || '')}</strong><br/>
    Validade: <strong>${escapeHtml(validade)}</strong><br/>
    ${
      data.emailSent
        ? '✓ Também enviamos uma cópia deste código para o seu e-mail.'
        : 'Guarde este código com cuidado (copie acima).'
    }
  `;
  showStep('approved');
  buyModal.classList.remove('hidden');
}

function startOrderPolling(orderId, token) {
  stopPolling();

  async function checkOnce() {
    try {
      const resp = await fetch(
        `${API_BASE}/api/checkout/status/${encodeURIComponent(orderId)}?token=${encodeURIComponent(token)}`
      );
      const data = await resp.json();
      if (!data.ok) return;

      if (data.status === 'approved' && data.code) {
        sessionStorage.removeItem('vc_pending_order');
        showApprovedState(data);
      } else if (data.status === 'rejected' || data.status === 'cancelled') {
        stopPolling();
        sessionStorage.removeItem('vc_pending_order');
        showStep('form');
        showError('O pagamento foi cancelado ou recusado. Você pode tentar novamente.');
      }
    } catch {
      // ignora erro momentâneo de rede e tenta novamente no próximo ciclo
    }
  }

  checkOnce();
  pollTimer = setInterval(checkOnce, 3000);
}

async function handlePixCheckout() {
  const email = buyerEmailInput.value.trim();
  if (!email || !email.includes('@')) {
    showError('Digite um e-mail válido para continuar.');
    buyerEmailInput.focus();
    return;
  }
  showError('');
  payPixBtn.disabled = true;
  payCardBtn.disabled = true;
  payPixBtn.textContent = 'Gerando QR Code Pix...';

  try {
    const resp = await fetch(`${API_BASE}/api/checkout/pix`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, plan: selectedPlan.plan }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) {
      throw new Error(data.error || 'Não foi possível gerar o Pix.');
    }

    pixQrImg.parentElement.classList.remove('hidden');
    pixCopyInput.closest('.field').classList.remove('hidden');
    pixQrImg.src = data.qrCodeBase64 ? `data:image/png;base64,${data.qrCodeBase64}` : '';
    pixCopyInput.value = data.qrCode || '';
    sessionStorage.setItem(
      'vc_pending_order',
      JSON.stringify({ orderId: data.orderId, token: data.accessToken })
    );
    showStep('pix');
    startOrderPolling(data.orderId, data.accessToken);
  } catch (err) {
    showError(err.message);
  } finally {
    payPixBtn.disabled = false;
    payCardBtn.disabled = false;
    payPixBtn.textContent = 'Pagar com Pix (código na hora)';
  }
}

async function handleCardCheckout() {
  const email = buyerEmailInput.value.trim();
  if (!email || !email.includes('@')) {
    showError('Digite um e-mail válido para continuar.');
    buyerEmailInput.focus();
    return;
  }
  showError('');
  payPixBtn.disabled = true;
  payCardBtn.disabled = true;
  payCardBtn.textContent = 'Abrindo Mercado Pago...';

  try {
    const resp = await fetch(`${API_BASE}/api/checkout/card`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, plan: selectedPlan.plan }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok || !data.checkoutUrl) {
      throw new Error(data.error || 'Não foi possível iniciar o pagamento com cartão.');
    }

    sessionStorage.setItem(
      'vc_pending_order',
      JSON.stringify({ orderId: data.orderId, token: data.accessToken })
    );
    window.location.href = data.checkoutUrl;
  } catch (err) {
    showError(err.message);
    payPixBtn.disabled = false;
    payCardBtn.disabled = false;
    payCardBtn.textContent = 'Pagar com Cartão (Mercado Pago)';
  }
}

document.querySelectorAll('[data-buy]').forEach((btn) => {
  btn.addEventListener('click', () => {
    openCheckoutForPlan(btn.dataset.buy, btn.dataset.label, btn.dataset.price);
  });
});

payPixBtn?.addEventListener('click', handlePixCheckout);
payCardBtn?.addEventListener('click', handleCardCheckout);

copyPixBtn?.addEventListener('click', () => {
  if (!pixCopyInput.value) return;
  navigator.clipboard.writeText(pixCopyInput.value);
  copyPixBtn.textContent = 'Copiado!';
  setTimeout(() => (copyPixBtn.textContent = 'Copiar Pix'), 1500);
});

copyApprovedCodeBtn?.addEventListener('click', () => {
  navigator.clipboard.writeText(approvedCodeEl.textContent);
  copyApprovedCodeBtn.textContent = 'Código copiado!';
  setTimeout(() => (copyApprovedCodeBtn.textContent = 'Copiar código'), 1600);
});

function closeModal() {
  stopPolling();
  buyModal.classList.add('hidden');
}

closeModalBtn?.addEventListener('click', closeModal);
buyModal?.addEventListener('click', (e) => {
  if (e.target === buyModal) closeModal();
});

// Se o cliente voltou do Mercado Pago (Cartão) com ?order=...&token=..., verifica automaticamente e mostra o código!
(() => {
  const qp = new URLSearchParams(window.location.search);
  const orderId = qp.get('order');
  const token = qp.get('token');
  if (orderId && token) {
    modalTitle.textContent = 'Confirmando seu pagamento...';
    showStep('pix');
    pixQrImg.parentElement.classList.add('hidden');
    pixCopyInput.closest('.field').classList.add('hidden');
    buyModal.classList.remove('hidden');
    startOrderPolling(orderId, token);
    window.history.replaceState({}, '', window.location.pathname);
  }
})();
