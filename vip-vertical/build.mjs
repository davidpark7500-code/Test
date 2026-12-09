// Builds build/vip-vertical.html (preview player + render target) and build/vo.wav (narration track).
//   node build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const D = path.dirname(new URL(import.meta.url).pathname), B = path.join(D, 'build');
const rd = f => fs.readFileSync(path.join(D, f), 'utf8');
const b64 = f => fs.readFileSync(path.join(D, f)).toString('base64');
fs.mkdirSync(path.join(B, 'vo'), { recursive: true });
const w = {}; new Function('window', rd('src/content.js'))(w); const C = w.CONTENT;

// 1. speed up each narration clip and measure it
const durs = C.scenes.map((s, i) => {
  const out = path.join(B, 'vo', `vo${i + 1}.wav`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(D, 'assets/vo', s.vo), '-af', `atempo=${C.tempo},aresample=48000`, '-ac', '1', out]);
  return parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]).toString());
});
// 2. same timeline as engine.js
let acc = 0; const voStarts = [];
C.scenes.forEach((s, i) => { const pre = i === 0 ? C.lead : 0.15; voStarts.push(acc + pre); acc += pre + durs[i] + C.gap + (i === C.scenes.length - 1 ? C.tail : 0); });
const DUR = acc;
const inputs = durs.flatMap((_, i) => ['-i', path.join(B, 'vo', `vo${i + 1}.wav`)]);
const filt = durs.map((_, i) => `[${i}]adelay=${Math.round(voStarts[i] * 1000)}[a${i}]`).join(';') + ';' + durs.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${durs.length}:normalize=0,apad,atrim=0:${DUR.toFixed(3)}`;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filt, '-ar', '48000', path.join(B, 'vo.wav')]);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(B, 'vo.wav'), '-b:a', '96k', path.join(B, 'vo.mp3')]);

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Longevity VIP · 60-second vertical</title>
<style>
@font-face{font-family:'DM Serif Display';src:url(data:font/woff2;base64,${b64('assets/fonts/dmserif-400.woff2')}) format('woff2');font-weight:400}
@font-face{font-family:'Carlito';src:url(data:font/woff2;base64,${b64('assets/fonts/carlito-400.woff2')}) format('woff2');font-weight:400}
@font-face{font-family:'Carlito';src:url(data:font/woff2;base64,${b64('assets/fonts/carlito-700.woff2')}) format('woff2');font-weight:700}
body{margin:0;background:#111;color:#eee;font:15px system-ui;display:flex;justify-content:center}
.stage{padding:16px;display:flex;flex-direction:column;align-items:center;gap:10px}
canvas{height:82vh;aspect-ratio:9/16;border-radius:14px;background:#000}
.bar{display:flex;gap:10px;align-items:center;width:min(46vh,100%)}#seek{flex:1}
button{font:inherit;padding:6px 12px;border-radius:8px;border:0;cursor:pointer}
body.render{display:block;background:#000}body.render .stage{padding:0}body.render .bar,body.render .note{display:none}
body.render canvas{height:1920px;width:1080px;border-radius:0}
</style></head><body><div class="stage">
<canvas id="c" width="1080" height="1920" aria-label="Longevity VIP vertical video"></canvas>
<div class="bar"><button id="play">▶ Play</button><input id="seek" type="range" min="0" step="0.01" value="0" aria-label="Seek"><span id="time"></span></div>
<div class="note">Space plays or pauses; arrows step 1 s.</div></div>
<script>window.VO_DURS=${JSON.stringify(durs)};window.QR_SRC='data:image/png;base64,${b64('assets/qr.png')}';window.MUSIC_SRC='data:audio/mpeg;base64,${b64('assets/music/music-a.mp3')}';window.PHOTO_SRC='data:image/jpeg;base64,${b64('assets/family.jpg')}';window.VO_SRC='data:audio/mpeg;base64,${fs.readFileSync(path.join(B, 'vo.mp3')).toString('base64')}';</script>
<script>${rd('src/content.js')}</script>
<script>${rd('src/engine.js')}</script>
<script>${rd('src/audio.js')}</script>
<script>
(() => {
const E = window.ENGINE, cv = document.getElementById('c'); E.init(cv);
if (location.search.includes('render')) document.body.classList.add('render');
const seek = document.getElementById('seek'), tm = document.getElementById('time'), pb = document.getElementById('play');
seek.max = E.DUR; const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
let t = 0, playing = false, ac = null, mus = null, vo = null, srcs = [], t0 = 0, off = 0;
function draw() { E.render(t); seek.value = t; tm.textContent = mmss(t) + ' / ' + mmss(E.DUR); }
async function play() {
  if (!ac) ac = new AudioContext();
  if (!mus) { pb.textContent = '…'; mus = await ac.decodeAudioData(await (await fetch(window.MUSIC_SRC)).arrayBuffer()); vo = await ac.decodeAudioData(await (await fetch(window.VO_SRC)).arrayBuffer()); }
  if (t >= E.DUR - 0.05) t = 0;
  const g = ac.createGain(); g.gain.value = 0.3; g.connect(ac.destination);
  srcs = [[mus, g], [vo, ac.destination]].map(([b, dst]) => { const s = ac.createBufferSource(); s.buffer = b; s.connect(dst); s.start(0, t); return s; });
  off = t; t0 = ac.currentTime; playing = true; pb.textContent = '❚❚ Pause'; loop();
}
function pause() { srcs.forEach(s => { try { s.stop(); } catch (e) {} }); srcs = []; playing = false; pb.textContent = '▶ Play'; }
function loop() { if (!playing) return; t = off + (ac.currentTime - t0); if (t >= E.DUR) { t = E.DUR; draw(); pause(); return; } draw(); requestAnimationFrame(loop); }
const toggle = () => playing ? pause() : play(), jump = v => { const was = playing; pause(); t = Math.max(0, Math.min(E.DUR, v)); draw(); if (was) play(); };
pb.onclick = toggle; cv.onclick = toggle; seek.oninput = () => jump(parseFloat(seek.value));
addEventListener('keydown', e => { if (e.code === 'Space') { e.preventDefault(); toggle(); } if (e.code === 'ArrowRight') jump(t + 1); if (e.code === 'ArrowLeft') jump(t - 1); });
window.__ready = E.ready().then(() => { draw(); return true; });
window.__render = x => E.render(x);
window.__audioB64 = async () => { const b = window.AUDIO.toWav(await window.AUDIO.renderAudio()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
})();
</script></body></html>`;
fs.writeFileSync(path.join(B, 'vip-vertical.html'), html);
console.log(`built build/vip-vertical.html  (${(html.length / 1024).toFixed(0)} KB)  duration ${DUR.toFixed(1)}s  narration ${durs.map(d => d.toFixed(1)).join(' + ')}`);
