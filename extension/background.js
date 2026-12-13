// Hive Cinema — service de fond de l'extension.
// Associe l'onglet d'une salle (l'app) à l'onglet du site de streaming ouvert pour elle, et fait
// passer les messages entre les deux : commandes de l'app vers la vidéo, état de la vidéo vers l'app.
//
// Les liens sont gardés dans chrome.storage.session : le service de fond s'endort souvent et
// perd ses variables, mais pas ce stockage (vidé à la fermeture du navigateur).

const KEY = 'links'; // { [siteTabId]: { roomTabId, frameId, area } }

const getLinks = async () => (await chrome.storage.session.get(KEY))[KEY] ?? {};
const setLinks = (links) => chrome.storage.session.set({ [KEY]: links });
const siteOf = (links, roomTabId) => Object.keys(links).find((id) => links[id].roomTabId === roomTabId);
const toRoom = (roomTabId, payload) => chrome.tabs.sendMessage(roomTabId, { to: 'hive', payload }).catch(() => {});

/** Injecte le script de synchronisation dans toutes les fenêtres de l'onglet (le lecteur est souvent dans un cadre). */
const inject = (tabId) => chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['site.js'] }).catch(() => {});

chrome.runtime.onMessage.addListener((message, sender) => {
  const tabId = sender.tab?.id;
  if (tabId == null || !message) return;

  (async () => {
    const links = await getLinks();

    // ----- Messages venus de l'app (onglet de la salle)
    if (message.from === 'hive') {
      const current = siteOf(links, tabId);
      if (message.type === 'open') {
        // Un seul onglet de site par salle : on réutilise celui qui existe s'il est encore ouvert.
        if (current) {
          const alive = await chrome.tabs.get(Number(current)).catch(() => null);
          if (alive) {
            await chrome.tabs.update(alive.id, { active: true });
            toRoom(tabId, { type: 'linked' });
            return;
          }
          delete links[current];
        }
        const tab = await chrome.tabs.create({ url: message.url, openerTabId: tabId, active: true });
        links[tab.id] = { roomTabId: tabId, frameId: null, area: 0 };
        await setLinks(links);
        toRoom(tabId, { type: 'linked' });
      } else if (message.type === 'cmd' && current) {
        // La commande va à la fenêtre qui porte la vidéo principale (ou à toutes tant qu'on ne la connaît pas)
        const link = links[current];
        const options = link.frameId == null ? undefined : { frameId: link.frameId };
        chrome.tabs.sendMessage(Number(current), { to: 'site', cmd: message.cmd, pos: message.pos }, options).catch(() => {});
      } else if (message.type === 'close' && current) {
        delete links[current];
        await setLinks(links);
      }
      return;
    }

    // ----- Messages venus du site (état de la vidéo)
    if (message.from === 'site' && links[tabId]) {
      const link = links[tabId];
      const frameId = sender.frameId ?? 0;
      // Plusieurs vidéos possibles (publicités, aperçus) : on suit la plus grande.
      if (link.frameId == null || message.area > link.area || frameId === link.frameId) {
        if (link.frameId !== frameId || Math.abs(link.area - message.area) > 1) {
          link.frameId = frameId;
          link.area = message.area;
          await setLinks(links);
        }
        toRoom(link.roomTabId, { type: 'state', playing: message.playing, pos: message.pos, duration: message.duration });
      }
    }
  })();
});

// Le site change de page (choix d'un épisode, connexion…) : on réinjecte le script.
chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== 'complete') return;
  const links = await getLinks();
  if (!links[tabId]) return;
  links[tabId].frameId = null;
  links[tabId].area = 0;
  await setLinks(links);
  inject(tabId);
});

// Un cadre se charge après coup dans un onglet lié (lecteur intégré) : on l'équipe aussi.
chrome.webNavigation?.onCompleted?.addListener(async (details) => {
  if (details.frameId === 0) return;
  const links = await getLinks();
  if (links[details.tabId]) chrome.scripting.executeScript({ target: { tabId: details.tabId, frameIds: [details.frameId] }, files: ['site.js'] }).catch(() => {});
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const links = await getLinks();
  if (links[tabId]) {
    toRoom(links[tabId].roomTabId, { type: 'closed' });
    delete links[tabId];
    await setLinks(links);
    return;
  }
  // La salle se ferme : on oublie son lien (l'onglet du site reste ouvert, simplement non synchronisé).
  const site = siteOf(links, tabId);
  if (site) {
    delete links[site];
    await setLinks(links);
  }
});
