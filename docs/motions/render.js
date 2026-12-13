// Génère un MP4 1080p à partir de hive-motions.html (mode ?render=1) :
// 1. voix off par plan (edge-tts, voix neuronale), 2. durées des plans calées sur la voix,
// 3. captures image par image via Chrome headless (CDP), envoyées à ffmpeg, 4. mixage de la voix.
// Usage : node render.js <indexMotion> <fichierSortie.mp4> [voix]
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ffmpeg = require('./ff/node_modules/ffmpeg-static');
const MOTION = Number(process.argv[2] || 0);
const OUT = path.resolve(process.argv[3] || `motion-${MOTION + 1}.mp4`);
const VOICE = process.argv[4] || 'fr-FR-DeniseNeural';
const FPS = 25;
const W = 1920, H = 1080;
const PAGE = path.resolve('hive-motions.html');
const TMP = path.resolve('render');
fs.mkdirSync(TMP, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Les textes de voix off sont lus dans la page elle-même (source unique).
function readScenes() {
  const html = fs.readFileSync(PAGE, 'utf8');
  const src = html.match(/const MOTIONS = (\[[\s\S]*?\r?\n  \]);\r?\n/)[1];
  const stub = () => '';
  const MOTIONS = new Function('img', 'IMG', 'phones', 'seats', 'syncbar', 'duo', 'board', 'crowd', 'person', `return ${src};`)(stub, {}, stub, stub, stub, stub, stub, stub, stub);
  return MOTIONS[MOTION].scenes.map((s) => ({ dur: s.dur, vo: s.vo }));
}

function audioDuration(file) {
  try {
    execFileSync(ffmpeg, ['-i', file], { stdio: 'pipe' });
  } catch (e) {
    const m = String(e.stderr).match(/Duration: (\d+):(\d+):(\d+\.\d+)/);
    if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  }
  throw new Error('durée audio introuvable : ' + file);
}

async function tts(scenes) {
  const files = [];
  for (let i = 0; i < scenes.length; i++) {
    const f = path.join(TMP, `vo-${MOTION}-${i}-${VOICE}.mp3`);
    if (!fs.existsSync(f)) {
      execFileSync('python', ['-m', 'edge_tts', '--voice', VOICE, '--rate=-4%', '--text', scenes[i].vo, '--write-media', f], { stdio: 'pipe' });
    }
    files.push({ file: f, len: audioDuration(f) });
  }
  return files;
}

async function browser() {
  const port = 9411;
  const chrome = spawn(
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--mute-audio', '--allow-file-access-from-files', `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TEMP}/hive-render-${Date.now()}`, `--window-size=${W},${H}`, 'about:blank'],
    { stdio: 'ignore' },
  );
  let target;
  for (let i = 0; i < 30 && !target; i++) {
    await sleep(1000);
    target = await fetch(`http://localhost:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) pending.get(d.id)(d.result ?? d.error);
  };
  const send = (method, params = {}) => new Promise((resolve) => { id += 1; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }))?.result?.value;
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  return { chrome, send, evaluate };
}

(async () => {
  const scenes = readScenes();
  console.log(`motion ${MOTION + 1} · ${scenes.length} plans · voix ${VOICE}`);
  const voices = await tts(scenes);
  // Chaque plan dure au moins sa durée prévue, et au moins la voix + 0,7 s de respiration.
  const durs = scenes.map((s, i) => Math.max(s.dur, voices[i].len + 0.9));
  const total = durs.reduce((a, b) => a + b, 0);
  console.log('durées :', durs.map((d) => d.toFixed(1)).join(' '), '· total', total.toFixed(1), 's');

  const b = await browser();
  await b.send('Page.navigate', { url: `file:///${PAGE.replace(/\\/g, '/')}?render=1&m=${MOTION}` });
  await sleep(2500);
  await b.evaluate('document.fonts.ready.then(() => true)');
  await b.evaluate(`window.setDurations(${JSON.stringify(durs)}); true`);

  const videoOnly = path.join(TMP, `video-${MOTION}.mp4`);
  const enc = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-vcodec', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', videoOnly], { stdio: ['pipe', 'inherit', 'inherit'] });
  const frames = Math.ceil(total * FPS);
  const t0 = Date.now();
  for (let k = 0; k < frames; k++) {
    await b.evaluate(`window.seek(${(k / FPS).toFixed(4)}); true`);
    const r = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 93 });
    const buf = Buffer.from(r.data, 'base64');
    if (!enc.stdin.write(buf)) await new Promise((res) => enc.stdin.once('drain', res));
    if (k % 100 === 0) console.log(`image ${k}/${frames} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  enc.stdin.end();
  await new Promise((res) => enc.on('close', res));
  b.chrome.kill();

  // Mixage : chaque voix démarre 0,35 s après le début de son plan.
  const inputs = [];
  const filters = [];
  let at = 0;
  voices.forEach((v, i) => {
    inputs.push('-i', v.file);
    const ms = Math.round((at + 0.35) * 1000);
    filters.push(`[${i + 1}]adelay=${ms}|${ms}[a${i}]`);
    at += durs[i];
  });
  const mix = `${filters.join(';')};${voices.map((_, i) => `[a${i}]`).join('')}amix=inputs=${voices.length}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[aout]`;
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', videoOnly, ...inputs, '-filter_complex', mix, '-map', '0:v', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', OUT], { stdio: 'inherit' });
  console.log('fichier :', OUT, (fs.statSync(OUT).size / 1048576).toFixed(1), 'Mo');
})().catch((e) => { console.error('erreur :', e.message); process.exit(1); });
