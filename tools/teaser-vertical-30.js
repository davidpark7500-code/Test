// 30-second vertical (1080x1920) teaser for CONTINUE?, spoiler-free: it stops at the success and one hint of the cost.
// Built from the 4K clips, with the film's own pixel font. Usage: node tools/teaser-vertical-30.js <out.mp4>
const { chromium } = require('playwright'); const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const ROOT = path.resolve(__dirname, '..'), V2 = path.join(ROOT, 'continue/v2'), OUT = path.resolve(process.argv[2] || 'teaser-30.mp4');
const FPS = 25, W = 1080, H = 1920;
const opt = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; };
const BRAND = { handle: opt('--handle'), site: opt('--site') }; // optional social branding: --handle @name --site example.com
const ff = a => { const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]); if (r.status) throw new Error(r.stderr.toString()); };
// [clip, src-in, duration, crop-center (fraction of width)]
const SHOTS = [
  ['02-kid-waving', 0.3, 3.8, 0.42],        //  0.0  1994, the stand
  ['04-quarter-handoff', 0.0, 3.2, 0.47],   //  3.8  Dad, the first quarter
  ['05-quarter-to-sun', 0.6, 4.0, 0.50],    //  7.0  "I'll make you proud, Dad."
  ['BLACK', 0, 1.0],                        // 11.0  20 years later
  ['08-garage-night', 0.0, 2.6, 0.55],      // 12.0  new quest
  ['12-newborn-maya', 1.0, 2.2, 0.38],      // 14.6  player 2
  ['13-its-working', 1.0, 2.0, 0.36],       // 16.8  it's working
  ['14-tower-rooftop', 1.0, 2.6, 0.72],     // 18.8  $40,000,000
  ['17-maya-searching', 1.0, 2.8, 0.45],    // 21.4  the hint: she's looking for someone
  ['BLACK', 0, 2.4],                        // 24.2  tagline
  ['BLACK', 0, 3.4]];                       // 26.6  title
const T = SHOTS.reduce((a, s) => a + s[2], 0);
const SP = fs.mkdtempSync(path.join(os.tmpdir(), 'teaser30-')), list = [];
SHOTS.forEach(([id, sin, d, cx], i) => {
  const seg = path.join(SP, `s${i}.mp4`), N = Math.round(d * FPS);
  const enc = ['-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-frames:v', String(N), seg];
  if (id === 'BLACK') ff(['-f', 'lavfi', '-i', `color=black:s=${W}x${H}:r=${FPS}`, ...enc]);
  else ff(['-ss', String(sin), '-i', path.join(V2, 'clips4k', id + '.mp4'), '-vf', `fps=${FPS},crop=ih*9/16:ih:clip(${cx}*iw-ih*9/32\\,0\\,iw-ih*9/16):0,scale=${W}:${H}:flags=lanczos,tpad=stop_mode=clone:stop_duration=${d}`, ...enc]);
  list.push(`file '${seg}'`);
});
fs.writeFileSync(path.join(SP, 'l.txt'), list.join('\n'));
ff(['-f', 'concat', '-safe', '0', '-i', path.join(SP, 'l.txt'), '-c', 'copy', path.join(SP, 'base.mp4')]);
// soundtrack: lullaby -> driving synth -> the lonely clock -> finale swell under the title
const A = path.join(V2, 'audio'), C = f => path.join(A, 'cues', f), X = f => path.join(A, 'sfx', f);
const cue = (i, a, b, at, g, fi, fo) => `[${i}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=${a}:${b},asetpts=PTS-STARTPTS,volume=${g}dB,afade=t=in:d=${fi},afade=t=out:st=${(b - a - fo).toFixed(2)}:d=${fo},adelay=${Math.round(at * 1000)}|${Math.round(at * 1000)}[a${i}];`;
ff(['-i', C('c11.mp3'), '-i', C('c21.mp3'), '-i', C('c32.mp3'), '-i', C('c81.mp3'), '-i', X('coin-hand.mp3'), '-i', X('typing-laptop.mp3'), '-i', X('coin-hand.mp3'),
  '-filter_complex',
  cue(0, 0, 12.0, 0, -1, .6, 1.2) + cue(1, 24, 35.5, 11.0, -3, 1.0, 2.0) + cue(2, 0, 6.0, 21.2, 5, 1.5, 1.5) + cue(3, 0, 3.8, 26.2, 1, .9, .8) +
  cue(4, .95, 1.65, 4.75, 3, 0, .2) + cue(5, 0, 2.4, 12.1, -9, .05, .4) + cue(6, .95, 1.65, 26.55, 3, 0, .2) +
  `[a0][a1][a2][a3][a4][a5][a6]amix=inputs=7:normalize=0,apad,atrim=0:${T},loudnorm=I=-14:TP=-1.5:LRA=11[o]`, '-map', '[o]', path.join(SP, 'a.wav')]);
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200); fs.createReadStream(f).pipe(r); });
srv.listen(0, async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.setContent(`<html><body><canvas id=c width=216 height=384></canvas><script src="http://127.0.0.1:${srv.address().port}/continue/v2/font.js"></script></body></html>`);
  await p.waitForFunction(() => typeof drawText === 'function');
  await p.evaluate(B => {
    FONT['§'] = '.###. #...# #.### #.#.# #.### #.... .####'.split(' ').map(r => [...r].reduce((v, c) => v * 2 + (c === '#' ? 1 : 0), 0));
    const HANDLE = (B.handle || '').toUpperCase().replace(/@/g, '§'), SITE = (B.site || '').toUpperCase();
    const c = document.getElementById('c'), L = c.getContext('2d'), LW = 216;
    const wpx = (s, sc) => s.length * 6 * sc - sc;
    const txt = (s, y, col, sc, a = 1) => { L.save(); L.globalAlpha = a; const x = Math.round((LW - wpx(s, sc)) / 2); drawText(L, s, x + sc, y + sc, 'rgba(0,0,0,.85)', sc); drawText(L, s, x, y, col, sc); L.restore(); };
    const box = (y0, h, a) => { L.save(); L.globalAlpha = a * .78; L.fillStyle = '#0b0b1e'; L.fillRect(10, y0, LW - 20, h); L.globalAlpha = a; L.strokeStyle = '#f4f4f4'; L.lineWidth = 1; L.strokeRect(10.5, y0 + .5, LW - 21, h - 1); L.restore(); };
    const fade = (t, t0, t1, k = 4) => Math.max(0, Math.min(1, (t - t0) * k, (t1 - t) * k));
    window.__ov = t => {
      L.clearRect(0, 0, 216, 384);
      const yr = t < 11 ? '1994' : t >= 12 && t < 14.6 ? '2014' : t >= 14.6 && t < 18.8 ? '2016' : t >= 18.8 && t < 24.2 ? '2019' : '';
      if (yr) txt('YEAR ' + yr, 10, '#f4f4f4', 1);
      let a = fade(t, .5, 3.4); if (a) { box(40, 34, a); txt('STAGE 1', 45, '#ffd23f', 2, a); txt('THE LEMONADE STAND', 63, '#fff', 1, a); }
      a = fade(t, 7.4, 10.8); if (a) { box(282, 46, a); txt("I'LL MAKE YOU", 290, '#fff', 2, a); txt('PROUD, DAD.', 310, '#fff', 2, a); }
      a = fade(t, 11.05, 11.95, 6); if (a) txt('20 YEARS LATER', 186, '#fff', 1, a);
      a = fade(t, 12.3, 14.5); if (a) { box(40, 34, a); txt('NEW QUEST', 45, '#ffd23f', 2, a); txt('BUILD A COMPANY', 63, '#fff', 1, a); }
      a = fade(t, 14.8, 16.7); if (a) { box(282, 30, a); txt('PLAYER 2 HAS JOINED', 293, '#7dff8a', 1, a); }
      a = fade(t, 19.1, 21.3); if (a) { box(282, 46, a); txt('HIGH SCORE', 289, '#fff', 1, a); txt('$40,000,000', 304, '#ffd23f', 2, a); }
      a = fade(t, 24.5, 26.5, 3); if (a) { txt('EVERY LEVEL', 172, '#fff', 2, a); txt('COSTS SOMETHING.', 194, '#fff', 2, a); }
      if (HANDLE && t > .6 && t < 26.6) { L.save(); L.globalAlpha = .42; drawText(L, HANDLE, 216 - 4 - wpx(HANDLE, 1) + 1, 377 + 1, 'rgba(0,0,0,.85)', 1); drawText(L, HANDLE, 216 - 4 - wpx(HANDLE, 1), 377, '#fff', 1); L.restore(); }
      if (HANDLE && t >= 27.6) { const a = Math.min(1, (t - 27.6) * 4); txt(HANDLE, 230, '#ffd23f', 2, a); if (SITE) txt(SITE, 252, '#ffd23f', 1, a); }
      if (t >= 26.6) { const k = t - 26.6; txt('CONTINUE?', 150, '#ffd23f', 3, Math.min(1, k * 6)); if (k > .6) txt('AN 8-BIT STORY', 190, '#fff', 2, Math.min(1, (k - .6) * 4)); if (k > 1.2 && Math.floor(k * 3) % 2 === 0) txt('INSERT COIN', 340, '#bbb', 1); }
      return c.toDataURL('image/png');
    };
  }, BRAND);
  const enc = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-i', path.join(SP, 'base.mp4'), '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', '-i', path.join(SP, 'a.wav'),
    '-filter_complex', `[1]scale=${W}:${H}:flags=neighbor[o];[0][o]overlay=format=auto[v]`, '-map', '[v]', '-map', '2:a', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '256k', '-t', String(T), '-movflags', '+faststart', OUT], { stdio: ['pipe', 'ignore', 'inherit'] });
  for (let f = 0; f < Math.round(T * FPS); f++) { const d = await p.evaluate(t => window.__ov(t), f / FPS); if (!enc.stdin.write(Buffer.from(d.split(',')[1], 'base64'))) await new Promise(r => enc.stdin.once('drain', r)); }
  enc.stdin.end(); await new Promise(r => enc.on('close', r)); await b.close(); srv.close(); console.log('done', OUT, T.toFixed(1) + 's');
});
