/* ==========================================================================
   Arc UI Interactive Primitives for Finora
   - Gliding Highlight Dropdown Menus
   - Theme Manager (Light / Dark)
   - Toast Stack
   - Minimalist Brand SVG helper
   ========================================================================== */

(function () {
  const THEME_KEY = 'finora_theme';

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem(THEME_KEY, t);
    document.querySelectorAll('[data-theme-label]').forEach((el) => {
      el.textContent = t === 'dark' ? 'Tema escuro' : 'Tema claro';
    });
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) {
      applyTheme(saved);
    } else {
      applyTheme('light');
    }
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  }

  // Gliding Dropdown Menu controller (uiarc.dev style)
  function initDropdowns(root = document) {
    const dropdowns = root.querySelectorAll('.arc-dropdown');
    dropdowns.forEach((dd) => {
      if (dd.dataset.arcBound === '1') return;
      dd.dataset.arcBound = '1';

      const trigger = dd.querySelector('.arc-dropdown-trigger');
      const menu = dd.querySelector('.arc-dropdown-menu');
      if (!trigger || !menu) return;

      let highlight = menu.querySelector('.arc-dropdown-highlight');
      if (!highlight) {
        highlight = document.createElement('span');
        highlight.className = 'arc-dropdown-highlight';
        highlight.setAttribute('aria-hidden', 'true');
        menu.prepend(highlight);
      }

      const items = () => Array.from(menu.querySelectorAll('.arc-dropdown-item:not(:disabled)'));
      let hideTimer = null;

      function moveHighlight(item) {
        if (!item) return;
        clearTimeout(hideTimer);
        highlight.style.opacity = '1';
        highlight.style.transform = `translateY(${item.offsetTop}px)`;
        highlight.style.height = `${item.offsetHeight}px`;
        highlight.classList.toggle('is-danger', item.classList.contains('is-danger'));
      }

      function clearHighlight() {
        hideTimer = setTimeout(() => {
          highlight.style.opacity = '0';
        }, 70);
      }

      menu.addEventListener('pointermove', (e) => {
        const item = e.target.closest('.arc-dropdown-item:not(:disabled)');
        if (item && menu.contains(item)) {
          moveHighlight(item);
        }
      });

      menu.addEventListener('pointerleave', clearHighlight);

      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const wasOpen = dd.classList.contains('is-open');
        closeAllDropdowns();
        if (!wasOpen) {
          dd.classList.add('is-open');
          trigger.setAttribute('aria-expanded', 'true');
          highlight.style.opacity = '0';
        }
      });

      menu.addEventListener('click', (e) => {
        const item = e.target.closest('.arc-dropdown-item:not(:disabled)');
        if (item) {
          dd.classList.remove('is-open');
          trigger.setAttribute('aria-expanded', 'false');
        }
      });

      trigger.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
          if (!dd.classList.contains('is-open')) {
            e.preventDefault();
            closeAllDropdowns();
            dd.classList.add('is-open');
            trigger.setAttribute('aria-expanded', 'true');
            const first = items()[0];
            if (first) {
              first.focus();
              moveHighlight(first);
            }
          }
        }
      });

      menu.addEventListener('keydown', (e) => {
        const list = items();
        const idx = list.indexOf(document.activeElement);
        if (e.key === 'Escape') {
          e.preventDefault();
          dd.classList.remove('is-open');
          trigger.setAttribute('aria-expanded', 'false');
          trigger.focus();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          const next = list[(idx + 1) % list.length];
          if (next) {
            next.focus();
            moveHighlight(next);
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          const prev = list[(idx - 1 + list.length) % list.length];
          if (prev) {
            prev.focus();
            moveHighlight(prev);
          }
        }
      });
    });
  }

  function closeAllDropdowns() {
    document.querySelectorAll('.arc-dropdown.is-open').forEach((dd) => {
      dd.classList.remove('is-open');
      const trig = dd.querySelector('.arc-dropdown-trigger');
      if (trig) trig.setAttribute('aria-expanded', 'false');
    });
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.arc-dropdown')) {
      closeAllDropdowns();
    }
  });

  // Toast helper
  function toast(message, type = 'default') {
    let stack = document.querySelector('.arc-toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'arc-toast-stack';
      document.body.appendChild(stack);
    }
    const el = document.createElement('div');
    el.className = 'arc-toast';
    const dotColor =
      type === 'success'
        ? 'var(--success)'
        : type === 'danger'
        ? 'var(--danger)'
        : type === 'warning'
        ? 'var(--warning)'
        : 'var(--foreground)';
    el.innerHTML = `<span style="width:8px;height:8px;border-radius:50%;background:${dotColor};flex-shrink:0"></span><span>${message}</span>`;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  window.ArcUI = {
    initTheme,
    applyTheme,
    toggleTheme,
    initDropdowns,
    closeAllDropdowns,
    toast,
  };

  initTheme();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initDropdowns());
  } else {
    initDropdowns();
  }
})();
