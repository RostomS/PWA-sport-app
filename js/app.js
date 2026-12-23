/* app.js — Bootstrap : enregistre le service worker, charge l'état, lance l'UI. */
window.APP_VERSION = '33';
(async function () {
  // Service worker (offline) + mise à jour automatique transparente.
  if ('serviceWorker' in navigator) {
    try {
      // Ne pas interrompre une saisie lors du changement de version.
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || window.updateReady) return;
        const notice = document.createElement('button');
        notice.className = 'btn primary update-notice';
        notice.textContent = 'Mise à jour prête · Recharger';
        notice.addEventListener('click', () => location.reload());
        document.body.appendChild(notice);
        window.updateReady = true;
      });
      const reg = await navigator.serviceWorker.register('sw.js');
      reg.update().catch(() => {});
    } catch (e) { /* offline non bloquant */ }
  }
  try {
    await Store.load();
    UI.init();
  } catch (err) {
    console.error(err);
    document.getElementById('boot').innerHTML =
      '<div style="text-align:center;padding:24px"><p>Impossible de démarrer le stockage local.</p><p style="opacity:.7;font-size:13px">' + (err && err.message ? err.message : err) + '</p><button onclick="location.reload()" style="margin-top:12px;padding:10px 16px;border-radius:12px;border:0;background:#F1EDE6;color:#111;font-weight:700">Réessayer</button></div>';
  }
})();
