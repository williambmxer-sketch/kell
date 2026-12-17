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
    // A hospedagem pode devolver o HTML da SPA no endereço da API.
    // O manifesto estático mantém a instalação disponível nesse cenário.
    link.dataset.tenantManifestRequest = saved.manifestUrl;
    link.href = '/manifest.webmanifest';
    document.head.appendChild(link);
    fetch(saved.manifestUrl, { headers: { Accept: 'application/manifest+json, application/json' } })
      .then(async response => {
        if (!response.ok || !/application\/(?:manifest\+json|json)/i.test(response.headers.get('content-type') || '')) return;
        const manifest = await response.json();
        if (manifest.id && manifest.start_url && Array.isArray(manifest.icons)) link.href = saved.manifestUrl;
      }).catch(() => { /* mantém o manifesto estático */ });
  } catch { /* armazenamento local indisponível */ }
})();
