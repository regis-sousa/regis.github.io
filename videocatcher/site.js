const buyModal = document.getElementById('buyModal');
const modalTitle = document.getElementById('modalTitle');
const modalDesc = document.getElementById('modalDesc');
const closeModalBtn = document.getElementById('closeModalBtn');
const modalCancelBtn = document.getElementById('modalCancelBtn');

// Configure aqui seus links reais de pagamento (Mercado Pago / Kiwify / Asaas / Stripe) quando publicar!
const CHECKOUT_URLS = {
  weekly: '',
  monthly: '',
  lifetime: '',
};

document.querySelectorAll('[data-buy]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const plan = btn.dataset.buy;
    const label = btn.dataset.label;
    const price = btn.dataset.price;

    if (CHECKOUT_URLS[plan]) {
      window.open(CHECKOUT_URLS[plan], '_blank', 'noopener');
      return;
    }

    modalTitle.textContent = `Plano ${label} — ${price}`;
    modalDesc.textContent =
      'Assim que o pagamento for confirmado, geramos o código de assinatura vinculado ao seu e-mail para ativar diretamente na extensão.';
    buyModal.classList.remove('hidden');
  });
});

function closeModal() {
  buyModal.classList.add('hidden');
}

closeModalBtn?.addEventListener('click', closeModal);
modalCancelBtn?.addEventListener('click', closeModal);
buyModal?.addEventListener('click', (e) => {
  if (e.target === buyModal) closeModal();
});
