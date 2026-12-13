/* Google Wallet — bouton permanent, aucune clé privée dans le navigateur. */
(() => {
  'use strict';
  const API = 'https://carte-de-fideliter.apero-nuit-du-66.workers.dev';
  const CLIENT_KEY = 'adn66_loyalty_client_id';
  let enabled = false;
  let busy = false;
  let statusTimer;
  let displayedClient = '';
  const el = id => document.getElementById(id);
  function client() { try { return localStorage.getItem(CLIENT_KEY) || ''; } catch { return ''; } }
  function status(text, expire = 0) {
    clearTimeout(statusTimer);
    const node = el('walletStatus');
    if (!node) return;
    node.textContent = text;
    if (expire) statusTimer = setTimeout(() => { node.textContent = ''; }, expire);
  }
  function refresh() {
    const cid = client();
    const panel = el('walletPanel');
    if (!panel) return;
    panel.hidden = !enabled || !cid;
    if (cid !== displayedClient) {
      displayedClient = cid;
      status('');
    }
    const button = el('btnWalletAdd');
    if (button) { button.hidden = false; button.style.display = 'block'; }
    // Compatibility if an older HTML version is temporarily cached.
    for (const id of ['btnWalletConfirm', 'btnWalletAnother']) {
      const old = el(id);
      if (old) { old.hidden = true; old.style.display = 'none'; }
    }
  }
  async function add() {
    if (busy || !enabled) return;
    const cid = client();
    const button = el('btnWalletAdd');
    if (!cid || !button) return;
    busy = true;
    button.disabled = true;
    status('Préparation de votre carte…');
    let target = null;
    try { target = window.open('about:blank', '_blank'); } catch (_) {}
    if (target) { try { target.opener = null; } catch (_) {} }
    try {
      const response = await fetch(API + '/wallet/save', {
        method: 'POST', headers: { authorization: 'Bearer ' + cid, 'content-type': 'application/json' },
        body: '{}', cache: 'no-store', signal: AbortSignal.timeout(30000),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'unavailable');
      const url = new URL(data.save_url);
      if (url.origin !== 'https://pay.google.com' || !url.pathname.startsWith('/gp/v/save/')) throw new Error('invalid_url');
      if (client() !== cid) { if (target) target.close(); return; }
      status('');
      if (target) target.location.replace(url.href);
      else window.location.assign(url.href);
    } catch (error) {
      if (target) target.close();
      if (client() === cid) status(error.message === 'wallet_not_configured'
        ? 'L’ajout à Google Wallet sera bientôt disponible.'
        : 'Google Wallet est momentanément indisponible. Réessayez dans quelques instants.', 8000);
    } finally {
      busy = false;
      button.disabled = false;
      refresh();
    }
  }
  window.adn66Wallet = { refresh };
  async function init() {
    const button = el('btnWalletAdd');
    if (!el('walletPanel') || !button) return;
    button.addEventListener('click', add);
    window.addEventListener('storage', refresh);
    window.addEventListener('pageshow', refresh);
    try {
      const response = await fetch(API + '/wallet/config', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      const data = await response.json();
      enabled = response.ok && data.enabled === true;
    } catch (_) { enabled = false; }
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
