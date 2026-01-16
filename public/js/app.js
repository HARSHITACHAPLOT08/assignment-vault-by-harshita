(function () {
  const body = document.documentElement;
  const toggle = document.getElementById('themeToggle');

  function setTheme(mode) {
    body.setAttribute('data-theme', mode);
    if (toggle) {
      const icon = toggle.querySelector('.av-theme-icon');
      if (icon) {
        icon.textContent = mode === 'dark' ? '🌙' : '☀️';
        icon.setAttribute('data-mode', mode);
      }
    }
    try {
      localStorage.setItem('av-theme', mode);
    } catch (_) {}
  }

  if (toggle) {
    const stored = (function () {
      try {
        return localStorage.getItem('av-theme');
      } catch (_) {
        return null;
      }
    })();
    if (stored === 'light' || stored === 'dark') setTheme(stored);

    toggle.addEventListener('click', () => {
      const current = body.getAttribute('data-theme') || 'dark';
      setTheme(current === 'dark' ? 'light' : 'dark');
    });
  }

  const searchInput = document.getElementById('globalSearch');
  const subjectFilter = document.getElementById('subjectFilter');
  const typeFilter = document.getElementById('typeFilter');

  async function fetchAssignments() {
    if (!searchInput && !subjectFilter && !typeFilter) return;
    const params = new URLSearchParams();
    if (searchInput && searchInput.value.trim()) params.set('q', searchInput.value.trim());
    if (subjectFilter && subjectFilter.value) params.set('subject', subjectFilter.value);
    if (typeFilter && typeFilter.value) params.set('type', typeFilter.value);

    try {
      const res = await fetch('/api/assignments?' + params.toString());
      if (!res.ok) return;
      const data = await res.json();
      filterCardsOnClient(data.assignments || []);
    } catch (e) {
      console.error('Search/filter failed', e);
    }
  }

  function filterCardsOnClient(assignments) {
    const map = new Map(assignments.map((a) => [a.id, true]));
    const cards = document.querySelectorAll('[data-id]');
    cards.forEach((card) => {
      const id = card.getAttribute('data-id');
      const show = map.has(id);
      card.style.display = show ? '' : 'none';
    });
  }

  if (searchInput) {
    let timer;
    searchInput.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(fetchAssignments, 220);
    });
  }
  if (subjectFilter) subjectFilter.addEventListener('change', fetchAssignments);
  if (typeFilter) typeFilter.addEventListener('change', fetchAssignments);

  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('fileInput');
  if (dropzone && fileInput) {
    ['dragenter', 'dragover'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add('av-dropzone-active');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('av-dropzone-active');
      });
    });
    dropzone.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        fileInput.files = e.dataTransfer.files;
      }
    });
  }

  let inactivityTimer;
  const INACTIVITY_LIMIT_MS = 30 * 60 * 1000;

  function resetInactivity() {
    if (!INACTIVITY_LIMIT_MS) return;
    clearTimeout(inactivityTimer);
    inactivityTimer = setTimeout(() => {
      const form = document.createElement('form');
      form.method = 'POST';
      form.action = '/logout';
      document.body.appendChild(form);
      form.submit();
    }, INACTIVITY_LIMIT_MS);
  }

  ['click', 'keydown', 'mousemove', 'scroll'].forEach((evt) => {
    window.addEventListener(evt, resetInactivity);
  });
  resetInactivity();
})();
