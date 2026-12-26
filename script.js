(function () {
  'use strict';

  document.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    return false;
  });

  document.addEventListener('dragstart', function (e) {
    if (e.target && e.target.tagName === 'IMG') {
      e.preventDefault();
      return false;
    }
  });

  document.addEventListener('keydown', function (e) {
    const key = (e.key || '').toLowerCase();
    const isCtrlOrCmd = e.ctrlKey || e.metaKey;

    if (
      key === 'f12' ||
      (isCtrlOrCmd && key === 'u') ||
      (isCtrlOrCmd && key === 's') ||
      (isCtrlOrCmd && key === 'p') ||
      (isCtrlOrCmd && e.shiftKey && ['i', 'j', 'c', 'k'].includes(key))
    ) {
      e.preventDefault();
      e.stopPropagation();
      return false;
    }
  }, true);

  const STORAGE_LINKS_KEY = 'portal_ryzzi_links_v2';
  const STORAGE_SESSION_KEY = 'portal_ryzzi_session_v1';
  const STORAGE_VANTA_KEY = 'portal_ryzzi_vanta_enabled_v1';

  const AUTH_USER = 'asril';
  const AUTH_PASS = '272011';

  const DEFAULT_THUMBNAIL = '';

  let vantaEffect = null;
  let vantaEnabled = localStorage.getItem(STORAGE_VANTA_KEY) !== 'false';
  let currentTab = 'home';
  let photoMode = 'file';
  let pendingPhotoData = '';
  let rnInstances = [];
  let confirmCallback = null;

  function runLoadingAnimation() {
    const screen = document.getElementById('loading-screen');
    const fill = document.getElementById('loading-bar-fill');
    if (!screen || !fill) return;

    let progress = 0;
    const timer = setInterval(() => {
      progress += Math.floor(Math.random() * 18) + 12;
      if (progress >= 100) {
        progress = 100;
        fill.style.width = '100%';
        clearInterval(timer);
        setTimeout(() => {
          screen.classList.add('hidden-loader');
          setTimeout(() => screen.remove(), 650);
        }, 280);
      } else {
        fill.style.width = progress + '%';
      }
    }, 110);
  }

  function registerPWA() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  function loadLinks() {
    try {
      const raw = localStorage.getItem(STORAGE_LINKS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveLinks(links) {
    try {
      localStorage.setItem(STORAGE_LINKS_KEY, JSON.stringify(links));
      return true;
    } catch (e) {
      showToast('Penyimpanan penuh! Coba gunakan gambar yang lebih kecil atau pakai link gambar.', 'error');
      return false;
    }
  }

  function normalizeUrl(input) {
    const trimmed = (input || '').trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return 'https://' + trimmed;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    const colorClass =
      type === 'error'
        ? 'border-white/35 bg-neutral-950/95 text-white'
        : type === 'success'
        ? 'border-white/40 bg-neutral-900/95 text-white'
        : 'border-white/25 bg-neutral-950/90 text-neutral-100';

    toast.className = `pointer-events-auto px-4 py-3 rounded-2xl border backdrop-blur-xl shadow-2xl text-xs sm:text-sm font-medium text-center transition-all duration-300 opacity-0 translate-y-3 ${colorClass}`;
    toast.textContent = message;
    container.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.remove('opacity-0', 'translate-y-3');
    });

    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => toast.remove(), 320);
    }, 2800);
  }

  function openConfirmModal(title, message, onConfirm) {
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-message').textContent = message;
    confirmCallback = onConfirm;
    document.getElementById('confirm-modal').classList.remove('hidden');
  }

  function closeConfirmModal() {
    document.getElementById('confirm-modal').classList.add('hidden');
    confirmCallback = null;
  }

  function initVanta() {
    const el = document.getElementById('vanta-bg');
    if (!el) return;
    if (!vantaEnabled) {
      el.classList.add('disabled');
      return;
    }
    el.classList.remove('disabled');
    if (vantaEffect) return;
    try {
      if (window.VANTA && window.VANTA.NET) {
        vantaEffect = window.VANTA.NET({
          el: '#vanta-bg',
          mouseControls: true,
          touchControls: true,
          gyroControls: false,
          minHeight: 200.0,
          minWidth: 200.0,
          scale: 1.0,
          scaleMobile: 1.0,
          color: 0xffffff,
          backgroundColor: 0x0a0a0a,
          points: 10.0,
          maxDistance: 22.0,
          spacing: 18.0
        });
      }
    } catch (err) {}
  }

  function updateVantaToggleUI() {
    const btn = document.getElementById('toggle-vanta');
    const knob = document.getElementById('toggle-vanta-knob');
    const el = document.getElementById('vanta-bg');
    if (!btn || !knob || !el) return;

    btn.setAttribute('aria-checked', String(vantaEnabled));
    if (vantaEnabled) {
      btn.classList.add('bg-white');
      btn.classList.remove('bg-neutral-800');
      knob.classList.add('translate-x-5', 'bg-[#0a0a0a]');
      knob.classList.remove('translate-x-0.5', 'bg-white');
      el.classList.remove('disabled');
      initVanta();
    } else {
      btn.classList.remove('bg-white');
      btn.classList.add('bg-neutral-800');
      knob.classList.remove('translate-x-5', 'bg-[#0a0a0a]');
      knob.classList.add('translate-x-0.5', 'bg-white');
      el.classList.add('disabled');
    }
  }

  function initMagneticTitles() {
    const titles = document.querySelectorAll('.magnetic-title');
    titles.forEach((titleEl) => {
      const text = titleEl.getAttribute('data-magnetic-text') || titleEl.textContent || 'PORTAL RYZZI';
      titleEl.innerHTML = '';
      Array.from(text).forEach((ch) => {
        const span = document.createElement('span');
        span.className = 'magnetic-char' + (ch === ' ' ? ' space' : '');
        span.textContent = ch === ' ' ? '\u00A0' : ch;
        titleEl.appendChild(span);
      });
    });

    const handlePointer = (clientX, clientY) => {
      document.querySelectorAll('.magnetic-char:not(.space)').forEach((char) => {
        const rect = char.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = clientX - cx;
        const dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        const radius = 140;

        if (dist < radius) {
          const force = (1 - dist / radius) * 14;
          const angle = Math.atan2(dy, dx);
          const tx = Math.cos(angle) * force;
          const ty = Math.sin(angle) * force;
          const scale = 1 + (1 - dist / radius) * 0.14;
          char.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(2)})`;
          char.style.filter = 'drop-shadow(0 0 18px rgba(255, 255, 255, 0.45))';
        } else {
          char.style.transform = 'translate3d(0, 0, 0) scale(1)';
          char.style.filter = 'drop-shadow(0 0 12px rgba(255, 255, 255, 0.16))';
        }
      });
    };

    window.addEventListener('mousemove', (e) => handlePointer(e.clientX, e.clientY));
    window.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches && e.touches[0]) {
          handlePointer(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: true }
    );
    window.addEventListener('mouseleave', () => {
      document.querySelectorAll('.magnetic-char').forEach((char) => {
        char.style.transform = 'translate3d(0, 0, 0) scale(1)';
      });
    });
  }

  function triggerRoughNotation() {
    rnInstances.forEach((inst) => {
      try { inst.remove(); } catch (e) {}
    });
    rnInstances = [];

    if (!window.RoughNotation || !window.RoughNotation.annotate) return;

    const { annotate, annotationGroup } = window.RoughNotation;
    const creator = document.getElementById('rn-creator');
    const school = document.getElementById('rn-school');
    const dateEl = document.getElementById('rn-date');
    const purpose = document.getElementById('rn-purpose');

    if (!creator || !school || !dateEl || !purpose) return;

    const a1 = annotate(creator, {
      type: 'highlight',
      color: 'rgba(255, 255, 255, 0.22)',
      animationDuration: 700,
      multiline: true
    });
    const a2 = annotate(school, {
      type: 'underline',
      color: '#e5e5e5',
      strokeWidth: 2.5,
      animationDuration: 650
    });
    const a3 = annotate(dateEl, {
      type: 'box',
      color: '#ffffff',
      strokeWidth: 2,
      padding: 4,
      animationDuration: 700
    });
    const a4 = annotate(purpose, {
      type: 'highlight',
      color: 'rgba(229, 229, 229, 0.2)',
      animationDuration: 750,
      multiline: true
    });

    rnInstances = [a1, a2, a3, a4];
    setTimeout(() => {
      try {
        const ag = annotationGroup(rnInstances);
        ag.show();
      } catch (e) {}
    }, 120);
  }

  function showView(viewId) {
    ['view-splash', 'view-login', 'view-app'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', id !== viewId);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (window.lucide) window.lucide.createIcons();
  }

  function switchTab(tabName) {
    currentTab = tabName;
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('hidden', panel.id !== `tab-${tabName}`);
    });

    document.querySelectorAll('.nav-pill-btn').forEach((btn) => {
      const isActive = btn.getAttribute('data-tab') === tabName;
      btn.classList.toggle('active', isActive);
      if (isActive && btn.scrollIntoView) {
        btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });

    renderAll();
    if (tabName === 'about') {
      triggerRoughNotation();
    }
    if (window.lucide) window.lucide.createIcons();
  }

  function renderAll() {
    const links = loadLinks();
    renderHome(links);
    renderAbout(links);
    renderSettings(links);
    if (window.lucide) window.lucide.createIcons();
  }

  function renderHome(links) {
    const query = (document.getElementById('home-search').value || '').trim().toLowerCase();
    const filtered = links.filter(
      (item) =>
        (item.title || '').toLowerCase().includes(query) ||
        (item.about || '').toLowerCase().includes(query)
    );

    const countBadge = document.getElementById('home-count-badge');
    countBadge.textContent = `${links.length} Link Tersimpan`;

    const grid = document.getElementById('home-links-grid');
    const empty = document.getElementById('home-empty');

    if (filtered.length === 0) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');

    grid.innerHTML = filtered
      .map((item) => {
        const safeUrl = normalizeUrl(item.url);
        const thumb = item.photo || DEFAULT_THUMBNAIL;
        const mediaHtml = thumb
          ? `<img
                src="${escapeHtml(thumb)}"
                alt="${escapeHtml(item.title)}"
                loading="lazy"
                onerror="this.parentElement.innerHTML='<div class=\\'w-full h-full flex items-center justify-center text-neutral-500 text-xs\\'>Tanpa Foto</div>'"
                class="card-thumb-img transition-transform duration-500 group-hover:scale-105"
              />`
          : `<div class="w-full h-full flex items-center justify-center text-neutral-500 text-xs">Tanpa Foto</div>`;

        return `
          <a
            href="${escapeHtml(safeUrl)}"
            target="_blank"
            rel="noopener noreferrer"
            class="portal-card rounded-3xl overflow-hidden flex flex-col group"
          >
            <div class="relative aspect-video w-full overflow-hidden bg-neutral-900">
              ${mediaHtml}
              <div class="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-transparent to-transparent opacity-80"></div>
              <div class="absolute top-3 right-3 w-8 h-8 rounded-xl bg-black/60 backdrop-blur-md border border-white/25 flex items-center justify-center text-white group-hover:bg-white group-hover:text-[#0a0a0a] transition">
                <i data-lucide="arrow-up-right" class="w-4 h-4"></i>
              </div>
            </div>
            <div class="p-5 flex-1 flex flex-col">
              <h3 class="font-display font-bold text-lg text-white group-hover:text-neutral-200 transition line-clamp-1 mb-1.5">
                ${escapeHtml(item.title)}
              </h3>
              <p class="text-xs sm:text-sm text-neutral-400 leading-relaxed line-clamp-2 flex-1">
                ${escapeHtml(item.about)}
              </p>
              <div class="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-neutral-400">
                <span class="truncate max-w-[82%]">${escapeHtml(safeUrl.replace(/^https?:\/\//i, ''))}</span>
                <span class="font-semibold text-white">Buka</span>
              </div>
            </div>
          </a>
        `;
      })
      .join('');
  }

  function renderAbout(links) {
    document.getElementById('about-total-links').textContent = String(links.length);
    document.getElementById('about-badge-count').textContent = `${links.length} item`;

    const list = document.getElementById('about-links-list');
    if (links.length === 0) {
      list.innerHTML = `<p class="text-sm text-neutral-400 italic">Belum ada link yang diposting.</p>`;
      return;
    }

    list.innerHTML = links
      .map(
        (item) => `
          <a href="${escapeHtml(normalizeUrl(item.url))}" target="_blank" rel="noopener noreferrer"
             class="flex items-center gap-3.5 p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/30 transition">
            <div class="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-white/20 bg-neutral-900 flex items-center justify-center text-[10px] text-neutral-500">
              ${
                item.photo
                  ? `<img src="${escapeHtml(item.photo)}" alt="${escapeHtml(item.title)}" onerror="this.remove()" class="list-thumb-img" />`
                  : 'LINK'
              }
            </div>
            <div class="min-w-0 flex-1">
              <div class="font-display font-bold text-sm text-white truncate">${escapeHtml(item.title)}</div>
              <div class="text-xs text-neutral-400 truncate">${escapeHtml(item.about)}</div>
            </div>
            <i data-lucide="external-link" class="w-4 h-4 text-neutral-300 shrink-0"></i>
          </a>
        `
      )
      .join('');
  }

  function renderSettings(links) {
    document.getElementById('settings-total-links').textContent = `${links.length} link tersimpan permanen`;
    const list = document.getElementById('settings-links-list');

    if (links.length === 0) {
      list.innerHTML = `<p class="text-sm text-neutral-500 italic">Tidak ada link tersimpan.</p>`;
      return;
    }

    list.innerHTML = links
      .map(
        (item) => `
          <div class="flex items-center gap-3 p-3 rounded-2xl bg-white/5 border border-white/10">
            <div class="w-11 h-11 rounded-xl overflow-hidden shrink-0 bg-neutral-900 border border-white/15 flex items-center justify-center text-[10px] text-neutral-500">
              ${
                item.photo
                  ? `<img src="${escapeHtml(item.photo)}" alt="${escapeHtml(item.title)}" onerror="this.remove()" class="list-thumb-img" />`
                  : 'LINK'
              }
            </div>
            <div class="min-w-0 flex-1">
              <div class="font-semibold text-sm text-white truncate">${escapeHtml(item.title)}</div>
              <div class="text-[11px] text-neutral-400 truncate">${escapeHtml(normalizeUrl(item.url))}</div>
            </div>
            <button
              type="button"
              data-delete-id="${escapeHtml(item.id)}"
              class="btn-delete-link p-2 rounded-xl bg-white/10 hover:bg-white hover:text-[#0a0a0a] border border-white/20 text-neutral-200 transition shrink-0"
              title="Hapus link"
            >
              <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>
          </div>
        `
      )
      .join('');

    list.querySelectorAll('.btn-delete-link').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-delete-id');
        const target = loadLinks().find((l) => l.id === id);
        openConfirmModal(
          'Hapus Link?',
          `Link "${target ? target.title : 'ini'}" akan dihapus permanen dari Home.`,
          () => {
            const updated = loadLinks().filter((l) => l.id !== id);
            saveLinks(updated);
            renderAll();
            showToast('Link berhasil dihapus.', 'success');
          }
        );
      });
    });
  }

  function setPhotoPreview(src) {
    pendingPhotoData = src || '';
    const wrap = document.getElementById('photo-preview-wrap');
    const img = document.getElementById('photo-preview-img');
    if (pendingPhotoData) {
      img.src = pendingPhotoData;
      wrap.classList.remove('hidden');
    } else {
      img.src = '';
      wrap.classList.add('hidden');
    }
  }

  function setPhotoMode(mode) {
    photoMode = mode;
    const btnFile = document.getElementById('photo-mode-file');
    const btnUrl = document.getElementById('photo-mode-url');
    const wrapFile = document.getElementById('photo-input-file-wrap');
    const wrapUrl = document.getElementById('photo-input-url-wrap');

    if (mode === 'file') {
      btnFile.className = 'px-4 py-1.5 rounded-xl text-xs font-semibold bg-white text-[#0a0a0a] transition';
      btnUrl.className = 'px-4 py-1.5 rounded-xl text-xs font-semibold text-neutral-400 hover:text-white transition';
      wrapFile.classList.remove('hidden');
      wrapUrl.classList.add('hidden');
    } else {
      btnUrl.className = 'px-4 py-1.5 rounded-xl text-xs font-semibold bg-white text-[#0a0a0a] transition';
      btnFile.className = 'px-4 py-1.5 rounded-xl text-xs font-semibold text-neutral-400 hover:text-white transition';
      wrapUrl.classList.remove('hidden');
      wrapFile.classList.add('hidden');
    }
  }

  function bindEvents() {
    document.getElementById('btn-go-login').addEventListener('click', () => {
      showView('view-login');
    });

    document.getElementById('btn-back-splash').addEventListener('click', () => {
      showView('view-splash');
    });

    document.getElementById('toggle-password').addEventListener('click', () => {
      const input = document.getElementById('login-pass');
      const icon = document.querySelector('#toggle-password i');
      if (input.type === 'password') {
        input.type = 'text';
        if (icon) icon.setAttribute('data-lucide', 'eye-off');
      } else {
        input.type = 'password';
        if (icon) icon.setAttribute('data-lucide', 'eye');
      }
      if (window.lucide) window.lucide.createIcons();
    });

    document.getElementById('login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const user = (document.getElementById('login-user').value || '').trim();
      const pass = (document.getElementById('login-pass').value || '').trim();
      const form = document.getElementById('login-form');

      if (user === AUTH_USER && pass === AUTH_PASS) {
        localStorage.removeItem(STORAGE_SESSION_KEY);
        sessionStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify({ loggedIn: true, user: AUTH_USER }));
        document.getElementById('login-pass').value = '';
        showView('view-app');
        switchTab('home');
        showToast('Selamat datang kembali di PORTAL RYZZI!', 'success');
      } else {
        form.classList.remove('shake');
        void form.offsetWidth;
        form.classList.add('shake');
        showToast('User atau Password salah! Silakan coba lagi.', 'error');
      }
    });

    document.querySelectorAll('.nav-pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
    });

    document.getElementById('quick-go-posting').addEventListener('click', () => switchTab('posting'));
    document.querySelectorAll('[data-goto-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-goto-tab')));
    });

    document.getElementById('home-search').addEventListener('input', () => renderHome(loadLinks()));

    document.getElementById('photo-mode-file').addEventListener('click', () => setPhotoMode('file'));
    document.getElementById('photo-mode-url').addEventListener('click', () => setPhotoMode('url'));

    document.getElementById('post-photo-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        showToast('Pilih file gambar (JPG, PNG, WEBP).', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setPhotoPreview(String(reader.result || ''));
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('post-photo-url').addEventListener('input', (e) => {
      const val = (e.target.value || '').trim();
      if (val) setPhotoPreview(normalizeUrl(val));
      else setPhotoPreview('');
    });

    document.getElementById('photo-preview-clear').addEventListener('click', () => {
      document.getElementById('post-photo-file').value = '';
      document.getElementById('post-photo-url').value = '';
      setPhotoPreview('');
    });

    document.getElementById('posting-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = (document.getElementById('post-title').value || '').trim();
      const about = (document.getElementById('post-about').value || '').trim();
      const rawLink = (document.getElementById('post-link').value || '').trim();
      const url = normalizeUrl(rawLink);

      if (!title || !about || !url) {
        showToast('Lengkapi Judul Utama, Tentang, dan Link Tujuan.', 'error');
        return;
      }

      const newItem = {
        id: 'link-' + Date.now(),
        title,
        about,
        url,
        photo: pendingPhotoData || DEFAULT_THUMBNAIL,
        createdAt: new Date().toISOString()
      };

      const links = loadLinks();
      links.unshift(newItem);
      if (saveLinks(links)) {
        document.getElementById('posting-form').reset();
        setPhotoPreview('');
        showToast(`"${title}" berhasil diposting ke Home!`, 'success');
        switchTab('home');
      }
    });

    document.getElementById('toggle-vanta').addEventListener('click', () => {
      vantaEnabled = !vantaEnabled;
      localStorage.setItem(STORAGE_VANTA_KEY, String(vantaEnabled));
      updateVantaToggleUI();
    });

    document.getElementById('btn-reset-all').addEventListener('click', () => {
      openConfirmModal(
        'Hapus Semua Link?',
        'Semua link yang tersimpan akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.',
        () => {
          saveLinks([]);
          renderAll();
          showToast('Semua link berhasil dihapus.', 'success');
        }
      );
    });

    document.getElementById('btn-logout').addEventListener('click', () => {
      openConfirmModal('Keluar dari Portal?', 'Kamu akan kembali ke halaman awal Portal Ryzzi.', () => {
        sessionStorage.removeItem(STORAGE_SESSION_KEY);
        localStorage.removeItem(STORAGE_SESSION_KEY);
        showView('view-splash');
        showToast('Berhasil logout.', 'info');
      });
    });

    const clearAuthSession = () => {
      try {
        sessionStorage.removeItem(STORAGE_SESSION_KEY);
        localStorage.removeItem(STORAGE_SESSION_KEY);
      } catch (e) {}
    };
    window.addEventListener('beforeunload', clearAuthSession);
    window.addEventListener('pagehide', clearAuthSession);

    document.getElementById('confirm-cancel').addEventListener('click', closeConfirmModal);
    document.getElementById('confirm-ok').addEventListener('click', () => {
      const cb = confirmCallback;
      closeConfirmModal();
      if (cb) cb();
    });
    document.getElementById('confirm-modal').addEventListener('click', (e) => {
      if (e.target.id === 'confirm-modal') closeConfirmModal();
    });
  }

  window.addEventListener('DOMContentLoaded', () => {
    registerPWA();
    initMagneticTitles();
    bindEvents();
    updateVantaToggleUI();
    renderAll();

    try {
      localStorage.removeItem(STORAGE_SESSION_KEY);
      const session = JSON.parse(sessionStorage.getItem(STORAGE_SESSION_KEY) || 'null');
      if (session && session.loggedIn) {
        showView('view-app');
        switchTab('home');
      } else {
        showView('view-splash');
      }
    } catch (e) {
      showView('view-splash');
    }

    if (window.lucide) window.lucide.createIcons();
    runLoadingAnimation();
  });

  window.addEventListener('load', () => {
    initVanta();
  });
})();
