// O manifesto precisa estar presente antes de o navegador avaliar a instalação.
(() => {
  // O navegador pode oferecer a instalação antes de o React carregar.
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    window.__kellPwaPrompt = event;
  });
  window.addEventListener('appinstalled', () => { delete window.__kellPwaPrompt; });
  const match = /^\/oficina\/([0-9a-f-]{36})\/?$/i.exec(location.pathname);
  if (!match) return;
  try {
    const saved = JSON.parse(localStorage.getItem(`kell:pwa:${match[1].toLowerCase()}`) || 'null');
    if (!saved || typeof saved.manifestUrl !== 'string' ||
        !saved.manifestUrl.startsWith('/api/pwa-manifest?')) return;
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.crossOrigin = 'anonymous';
    link.dataset.tenantPwa = 'true';
    link.href = saved.manifestUrl;
    document.head.appendChild(link);
  } catch { /* armazenamento local indisponível */ }
})();
