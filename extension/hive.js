// Hive Cinema — script injecté dans la page de l'app (la salle).
// Il fait le lien entre l'app et l'extension : la page ne peut pas parler à l'extension directement,
// elle envoie donc des messages `window.postMessage`, que ce script relaie.
//
//   app  → extension : { source: 'hive-app', type: 'ping' | 'open' | 'cmd' | 'close', … }
//   extension → app  : { source: 'hive-ext', type: 'ready' | 'linked' | 'state' | 'closed', … }

const toApp = (message) => window.postMessage({ source: 'hive-ext', ...message }, window.location.origin);

window.addEventListener('message', (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  const data = event.data;
  if (!data || data.source !== 'hive-app') return;
  if (data.type === 'ping') {
    toApp({ type: 'ready', version: chrome.runtime.getManifest().version });
    return;
  }
  // open, cmd, close : c'est le service de fond qui connaît l'onglet du site lié à cette salle
  chrome.runtime.sendMessage({ from: 'hive', ...data }).catch(() => {});
});

chrome.runtime.onMessage.addListener((message) => {
  if (message && message.to === 'hive') toApp(message.payload);
});

// Signale la présence de l'extension dès le chargement (l'app peut aussi redemander par « ping »).
toApp({ type: 'ready', version: chrome.runtime.getManifest().version });
