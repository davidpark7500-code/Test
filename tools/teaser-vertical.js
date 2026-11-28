// 10-second vertical (1080x1920) teaser for CONTINUE? built from the 4K clips, with the film's own pixel font.
// Usage: node tools/teaser-vertical.js <out.mp4>
const { chromium } = require('playwright'); const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.resolve(__dirname, '..'), V2 = path.join(ROOT, 'continue/v2'), OUT = path.resolve(process.argv[2] || 'teaser.mp4');
const FPS = 25, W = 1080, H = 1920, T = 10;
const ff = a => { const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]); if (r.status) throw new Error(r.stderr.toString()); };
// [clip, src-in, duration, crop-center (fraction of width)]
const SHOTS = [['05-quarter-to-sun', 0.6, 2.3, 0.50], ['14-tower-rooftop', 1.0, 1.0, 0.72], ['16-empty-seat', 1.0, 2.0, 0.47],
  ['BLACK', 0, 1.2], ['24-maya-umbrella-arrives', 2.0, 1.7, 0.38], ['BLACK', 0, 1.8]];
const SP = fs.mkdtempSync(path.join(os.tmpdir(), 'teaser-')), list = [];
SHOTS.forEach(([id, sin, d, cx], i) => {
  const seg = path.join(SP, `s${i}.mp4`), N = Math.round(d * FPS);
  const enc = ['-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-frames:v', String(N), seg];
  if (id === 'BLACK') ff(['-f', 'lavfi', '-i', `color=black:s=${W}x${H}:r=${FPS}`, ...enc]);
  else ff(['-ss', String(sin), '-i', path.join(V2, 'clips4k', id + '.mp4'), '-vf', `fps=${FPS},crop=ih*9/16:ih:clip(${cx}*iw-ih*9/32\\,0\\,iw-ih*9/16):0,scale=${W}:${H}:flags=lanczos,tpad=stop_mode=clone:stop_duration=${d}`, ...enc]);
  list.push(`file '${seg}'`);
});
fs.writeFileSync(path.join(SP, 'l.txt'), list.join('\n'));
ff(['-f', 'concat', '-safe', '0', '-i', path.join(SP, 'l.txt'), '-c', 'copy', path.join(SP, 'base.mp4')]);
// soundtrack: the 1994 lullaby, the GAME OVER jingle, then the finale swell; a coin at CONTINUE?
const A = path.join(V2, 'audio'), jingle = [[67, .18], [66, .18], [65, .18], [64, .5]];
let jt = 5.35, jexpr = [];
for (const [n, d] of jingle) { const f = 440 * Math.pow(2, (n - 69) / 12); jexpr.push(`between(t,${jt.toFixed(2)},${(jt + d).toFixed(2)})*0.09*sgn(sin(2*PI*${f.toFixed(2)}*t))*exp(-3*(t-${jt.toFixed(2)}))`); jt += d; }
ff(['-i', path.join(A, 'cues/c11.mp3'), '-i', path.join(A, 'cues/c81.mp3'), '-i', path.join(A, 'sfx/coin-hand.mp3'),
  '-f', 'lavfi', '-i', `aevalsrc='${jexpr.join('+')}':s=44100:d=${T}`,
  '-filter_complex',
  `[0:a]aresample=44100,aformat=channel_layouts=stereo,atrim=4:9.6,asetpts=PTS-STARTPTS,volume=-1dB,afade=t=in:d=0.4,afade=t=out:st=5.0:d=0.6[a0];` +
  `[1:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:3.9,asetpts=PTS-STARTPTS,volume=1dB,afade=t=in:d=0.9,afade=t=out:st=3.2:d=0.7,adelay=6300|6300[a1];` +
  `[2:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0.95:1.65,asetpts=PTS-STARTPTS,volume=4dB,adelay=8250|8250[a2];` +
  `[3:a]aformat=channel_layouts=stereo[a3];` +
  `[a0][a1][a2][a3]amix=inputs=4:normalize=0,apad,atrim=0:${T},loudnorm=I=-14:TP=-1.5:LRA=11[o]`, '-map', '[o]', path.join(SP, 'a.wav')]);
const srvRoot = ROOT, http = require('http');
const srv = http.createServer((q, r) => { const f = path.join(srvRoot, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(srvRoot) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200); fs.createReadStream(f).pipe(r); });
srv.listen(0, async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.setContent(`<html><body><canvas id=c width=216 height=384></canvas><script src="http://127.0.0.1:${srv.address().port}/continue/v2/font.js"></script></body></html>`);
  await p.waitForFunction(() => typeof drawText === 'function');
  await p.evaluate(() => {
    const c = document.getElementById('c'), L = c.getContext('2d'), LW = 216, LH = 384;
    const wpx = (s, sc) => s.length * 6 * sc - sc;
    const txt = (s, y, col, sc, a = 1) => { L.save(); L.globalAlpha = a; const x = Math.round((LW - wpx(s, sc)) / 2); drawText(L, s, x + sc, y + sc, 'rgba(0,0,0,.85)', sc); drawText(L, s, x, y, col, sc); L.restore(); };
    const box = (y0, h, a) => { L.save(); L.globalAlpha = a * .78; L.fillStyle = '#0b0b1e'; L.fillRect(10, y0, LW - 20, h); L.globalAlpha = a; L.strokeStyle = '#f4f4f4'; L.lineWidth = 1; L.strokeRect(10.5, y0 + .5, LW - 21, h - 1); L.restore(); };
    const fade = (t, t0, t1) => Math.max(0, Math.min(1, (t - t0) * 6, (t1 - t) * 6));
    window.__ov = t => {
      L.clearRect(0, 0, LW, LH);
      txt('YEAR ' + (t < 2.3 ? '1994' : t < 6.5 ? '2019' : '2020'), 10, '#f4f4f4', 1, t < 8.2 ? 1 : 0);
      let a = fade(t, .15, 2.25); if (a) { box(282, 46, a); txt("I'LL MAKE YOU", 290, '#fff', 2, a); txt('PROUD, DAD.', 310, '#fff', 2, a); }
      a = fade(t, 2.35, 3.28); if (a) { box(292, 30, a); txt('$40,000,000', 300, '#ffd23f', 2, a); }
      a = fade(t, 3.45, 5.25); if (a) { box(282, 46, a); txt('...HE SAID', 290, '#fff', 2, a); txt("HE'D COME.", 310, '#fff', 2, a); }
      if (t >= 5.3 && t < 6.5) txt('GAME OVER', 170, '#ff3b3b', 3, Math.min(1, (t - 5.3) * 8));
      if (t >= 8.2) { const k = t - 8.2; txt('CONTINUE?', 150, '#ffd23f', 3, Math.min(1, k * 8)); if (k > .5) txt('AN 8-BIT STORY', 190, '#fff', 2, Math.min(1, (k - .5) * 4)); if (k > 1.0 && Math.floor(k * 3) % 2 === 0) txt('INSERT COIN', 340, '#bbb', 1); }
      return c.toDataURL('image/png');
    };
  });
  const enc = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-i', path.join(SP, 'base.mp4'), '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', '-i', path.join(SP, 'a.wav'),
    '-filter_complex', `[1]scale=${W}:${H}:flags=neighbor[o];[0][o]overlay=format=auto[v]`, '-map', '[v]', '-map', '2:a', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '256k', '-t', String(T), '-movflags', '+faststart', OUT], { stdio: ['pipe', 'ignore', 'inherit'] });
  for (let f = 0; f < T * FPS; f++) { const d = await p.evaluate(t => window.__ov(t), f / FPS); if (!enc.stdin.write(Buffer.from(d.split(',')[1], 'base64'))) await new Promise(r => enc.stdin.once('drain', r)); }
  enc.stdin.end(); await new Promise(r => enc.on('close', r)); await b.close(); srv.close(); console.log('done', OUT);
});
