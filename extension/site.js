// Hive Cinema — script injecté dans l'onglet du site de streaming lié à une salle (toutes ses fenêtres).
// Il repère la vidéo principale de la page, applique les commandes de la salle (lecture, pause, position)
// et renvoie l'état de la vidéo. Il ne lit ni ne transmet rien d'autre de la page.

(() => {
  if (window.__hiveSite) return; // déjà en place (réinjection après navigation)
  window.__hiveSite = true;

  /** @type {HTMLVideoElement | null} */
  let video = null;
  let lastSent = 0;
  /** Vrai pendant qu'on applique une commande de la salle : ses effets ne sont pas renvoyés comme une action locale. */
  let applying = false;

  const area = (v) => {
    const r = v.getBoundingClientRect();
    return Math.max(0, r.width) * Math.max(0, r.height);
  };

  /** La plus grande vidéo visible de cette fenêtre (les publicités et aperçus sont plus petits). */
  const pick = () => {
    let best = null;
    for (const v of document.querySelectorAll('video')) {
      if (area(v) < 200 * 110) continue;
      if (!best || area(v) > area(best)) best = v;
    }
    return best;
  };

  const send = (force) => {
    if (!video) return;
    const now = Date.now();
    if (!force && now - lastSent < 900) return;
    lastSent = now;
    chrome.runtime
      .sendMessage({ from: 'site', playing: !video.paused && !video.ended, pos: video.currentTime, duration: Number.isFinite(video.duration) ? video.duration : null, area: area(video) })
      .catch(() => {});
  };

  const onEvent = () => send(true);
  const onTime = () => send(false);
  const EVENTS = ['play', 'playing', 'pause', 'seeked', 'ended', 'loadedmetadata'];

  const attach = (next) => {
    if (next === video) return;
    if (video) {
      EVENTS.forEach((e) => video.removeEventListener(e, onEvent));
      video.removeEventListener('timeupdate', onTime);
    }
    video = next;
    if (video) {
      EVENTS.forEach((e) => video.addEventListener(e, onEvent));
      video.addEventListener('timeupdate', onTime);
      send(true);
    }
  };

  // Les lecteurs créent souvent leur vidéo après le chargement, ou la remplacent entre deux épisodes.
  attach(pick());
  setInterval(() => attach(pick()), 1500);

  chrome.runtime.onMessage.addListener((message) => {
    if (!message || message.to !== 'site' || !video) return;
    applying = true;
    try {
      if (message.cmd === 'seek' && typeof message.pos === 'number' && Math.abs(video.currentTime - message.pos) > 0.5) video.currentTime = message.pos;
      if (message.cmd === 'play') video.play().catch(() => {});
      if (message.cmd === 'pause') video.pause();
    } finally {
      setTimeout(() => {
        applying = false;
      }, 300);
    }
  });

})();
