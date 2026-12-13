/* Google Wallet — aucune clé privée ni identifiant émetteur dans le navigateur. */
(() => {
  'use strict';
  const API = 'https://carte-de-fideliter.apero-nuit-du-66.workers.dev';
  const CLIENT_KEY = 'adn66_loyalty_client_id';
  let enabled = false;
  let pendingClient = '';
  try { pendingClient = sessionStorage.getItem('adn66_wallet_pending') || ''; } catch (_) {}
  let busy = false;
  const el = id => document.getElementById(id);
  function client() { try { return localStorage.getItem(CLIENT_KEY) || ''; } catch { return ''; } }
  function confirmed(cid) { try { return localStorage.getItem('adn66_wallet_confirmed_' + cid) === '1'; } catch { return false; } }
  function refresh() {
    const cid = client();
    const panel = el('walletPanel');
    if (!panel) return;
    panel.hidden = !enabled || !cid;
    const saved = confirmed(cid);
    el('btnWalletAdd').hidden = saved;
    // Le style inline display du bouton ne doit pas annuler l’attribut hidden.
    el('btnWalletAdd').style.display = saved ? 'none' : 'block';
    el('btnWalletAnother').hidden = !saved;
    el('btnWalletConfirm').hidden = pendingClient !== cid || !cid || saved;
    if (saved) el('walletStatus').textContent = 'Carte ajoutée selon votre confirmation sur ce navigateur.';
    else if (pendingClient !== cid) el('walletStatus').textContent = '';
  }
  async function add() {
    if (busy) return;
    const cid = client();
    if (!cid) return;
    busy = true;
    const button = el('btnWalletAdd');
    button.disabled = true;
    el('btnWalletAnother').disabled = true;
    el('walletStatus').textContent = 'Préparation de votre carte…';
    // Ouvrir depuis le clic pour éviter le blocage des fenêtres après un appel réseau.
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
      pendingClient = cid;
      try { sessionStorage.setItem('adn66_wallet_pending', cid); } catch (_) {}
      el('walletStatus').textContent = 'Validez l’ajout dans Google Wallet, puis confirmez ici.';
      el('btnWalletConfirm').hidden = false;
      if (target) target.location.replace(url.href);
      else window.location.assign(url.href);
    } catch (error) {
      if (target) target.close();
      el('walletStatus').textContent = error.message === 'wallet_not_configured'
        ? 'L’ajout à Google Wallet sera bientôt disponible.'
        : 'Google Wallet est momentanément indisponible. Réessayez dans quelques instants.';
    } finally {
      busy = false;
      button.disabled = false;
      el('btnWalletAnother').disabled = false;
    }
  }
  window.adn66Wallet = { refresh };
  async function init() {
    if (!el('walletPanel')) return;
    el('btnWalletAdd').addEventListener('click', add);
    el('btnWalletAnother').addEventListener('click', add);
    el('btnWalletConfirm').addEventListener('click', () => {
      const cid = client();
      if (!cid || cid !== pendingClient) return;
      try { localStorage.setItem('adn66_wallet_confirmed_' + cid, '1'); } catch (_) {}
      pendingClient = '';
      try { sessionStorage.removeItem('adn66_wallet_pending'); } catch (_) {}
      refresh();
    });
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
