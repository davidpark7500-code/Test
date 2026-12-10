// Vertical (1080x1920) motion-graphics engine. Deterministic: render(t) draws frame at time t.
// Words/numbers come from src/content.js; narration lengths from window.VO_DURS (set by build.mjs).
(() => {
const C = window.CONTENT, W = 1080, H = 1920, FPS = 30;
const COL = { cream: '#F5F1EE', card: '#FFFDFB', blue: '#385299', navy: '#1D2955', text: '#3F3F3F', soft: '#5A5A66', amber: '#F2B045', light: '#D5DCF0', tint: '#EEF1F8' };
const SERIF = "'DM Serif Display', Georgia, serif", SANS = "'Carlito', 'Calibri', sans-serif";

// ---------- timeline ----------
const durs = window.VO_DURS;
const scenes = C.scenes, starts = [], voStarts = [], lens = [];
let acc = 0;
scenes.forEach((s, i) => {
  const pre = i === 0 ? C.lead : 0.15;
  starts.push(acc); voStarts.push(acc + pre);
  const len = pre + durs[i] + C.gap + (i === scenes.length - 1 ? C.tail : 0);
  lens.push(len); acc += len;
});
const DUR = acc;
function cueAt(i, word) {
  const s = scenes[i], k = s.text.toLowerCase().indexOf(word.toLowerCase());
  if (k < 0) throw new Error(`cue "${word}" not in scene ${i + 1} narration`);
  return voStarts[i] - starts[i] + (k / s.text.length) * durs[i] - 0.15; // local time, slightly ahead of the word
}

// ---------- helpers ----------
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const easeOut = x => 1 - Math.pow(1 - clamp(x), 3);
const easeBack = x => { x = clamp(x); const c = 1.5; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const prog = (lt, t0, d = 0.6) => clamp((lt - t0) / d);
let ctx, qrImg, photoImg;

function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function card(x, y, w, h, r, fill, shadow = true) {
  ctx.save();
  if (shadow) { ctx.shadowColor = 'rgba(29,41,85,0.12)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14; }
  rrect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); ctx.restore();
}
function font(size, family = SANS, weight = 400) { return `${weight} ${size}px ${family}`; }
function wrap(str, maxW) {
  const words = str.split(' '), lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line); return lines;
}
// draws (wrapped) text; y = first baseline; returns total height
function text(str, x, y, o = {}) {
  ctx.save();
  ctx.font = font(o.size || 40, o.family || SANS, o.weight || 400);
  ctx.fillStyle = o.color || COL.text; ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = (o.ls || 0) + 'px';
  const lines = o.maxW ? wrap(str, o.maxW) : [str], lh = (o.size || 40) * (o.lh || 1.15);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  ctx.restore(); return lines.length * lh;
}
function lines(str, size, family, maxW, weight = 400) { ctx.save(); ctx.font = font(size, family, weight); const n = wrap(str, maxW).length; ctx.restore(); return n; }
// fade-up arrival
function arrive(lt, t0, fn, dy = 40, d = 0.6) {
  const p = prog(lt, t0, d); if (p <= 0) return;
  ctx.save(); ctx.globalAlpha *= easeOut(p); ctx.translate(0, (1 - easeOut(p)) * dy); fn(p); ctx.restore();
}
function pop(lt, t0, cx, cy, fn, d = 0.5) {
  const p = prog(lt, t0, d); if (p <= 0) return;
  const s = 0.6 + 0.4 * easeBack(p);
  ctx.save(); ctx.globalAlpha *= easeOut(p * 1.6); ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy); fn(p); ctx.restore();
}

const ICONS = {
  phone: ['M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z', 'M12 18h.01'],
  gift: ['M20 12v10H4V12', 'M2 7h20v5H2z', 'M12 22V7', 'M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z', 'M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z'],
  call: ['M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z'],
  users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  calendar: ['M8 2v4', 'M16 2v4', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', 'M3 10h18'],
  activity: ['M22 12h-4l-3 9L9 3l-3 9H2'],
  target: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z', 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'],
  heart: ['M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'],
  check: ['M20 6 9 17l-5-5'],
  down: ['M6 9l6 6 6-6'],
};
const PATHS = {}; for (const k in ICONS) PATHS[k] = ICONS[k].map(d => new Path2D(d));
function icon(name, cx, cy, size, color, lw = 2) {
  ctx.save(); ctx.translate(cx - size / 2, cy - size / 2); ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  PATHS[name].forEach(p => ctx.stroke(p)); ctx.restore();
}

// ---------- backgrounds ----------
function blob(x, y, r, color, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color.replace('A', a)); g.addColorStop(1, color.replace('A', 0));
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function background(kind, t) {
  if (kind === 'navy') {
    ctx.fillStyle = COL.navy; ctx.fillRect(0, 0, W, H);
    blob(200 + 80 * Math.sin(t * 0.21), 350 + 60 * Math.cos(t * 0.17), 900, 'rgba(56,82,153,A)', 0.75);
    blob(950 + 70 * Math.cos(t * 0.19), 1100 + 90 * Math.sin(t * 0.13), 850, 'rgba(98,76,160,A)', 0.45);
    blob(300 + 60 * Math.sin(t * 0.15), 1750 + 50 * Math.cos(t * 0.2), 700, 'rgba(242,176,69,A)', 0.16);
  } else {
    ctx.fillStyle = COL.cream; ctx.fillRect(0, 0, W, H);
    blob(950 + 60 * Math.sin(t * 0.2), 250 + 50 * Math.cos(t * 0.16), 700, 'rgba(56,82,153,A)', 0.09);
    blob(120 + 60 * Math.cos(t * 0.18), 1650 + 60 * Math.sin(t * 0.14), 750, 'rgba(242,176,69,A)', 0.13);
  }
}
const dark = s => s.bg === 'navy';
function eyebrow(str, y, s, lt, t0 = 0.15, align = 'left', x = 80) {
  arrive(lt, t0, () => text(str, x, y, { size: 32, weight: 700, ls: 6, color: dark(s) ? COL.amber : COL.blue, align }));
}

// ---------- scenes ----------
const DRAW = {
  hook(s, lt, i) {
    eyebrow(s.eyebrow, 640, s, lt, 0.1, 'center', W / 2);
    const p = prog(lt, 0.25, 1.0);
    // glow
    ctx.save(); ctx.globalAlpha = easeOut(p) * (0.85 + 0.15 * Math.sin(lt * 2)); blob(W / 2, 880, 520, 'rgba(242,176,69,A)', 0.22); ctx.restore();
    pop(lt, 0.25, W / 2, 880, () => {
      const v = Math.round(s.big * easeOut(clamp((lt - 0.25) / 0.8)));
      text('$' + v, W / 2, 1010, { size: 400, family: SERIF, color: '#FFFFFF', align: 'center' });
    }, 0.7);
    arrive(lt, 0.7, () => text(s.unit, W / 2, 1160, { size: 110, family: SERIF, color: COL.light, align: 'center' }));
    const c = cueAt(i, s.subCue);
    arrive(lt, c, () => {
      text(s.sub, W / 2, 1360, { size: 60, color: '#FFFFFF', align: 'center', weight: 700 });
      icon('down', W / 2, 1460 + 10 * Math.sin(lt * 5), 64, COL.amber, 2.5);
    });
  },

  amway(s, lt, i) {
    ctx.save(); ctx.translate(0, 70);
    eyebrow(s.eyebrow, 330, s, lt);
    arrive(lt, 0.3, () => text(s.title, 80, 430, { size: 82, family: SERIF, color: COL.navy, maxW: 920 }));
    s.rows.forEach((r, k) => {
      const y = 520 + k * 200, t0 = cueAt(i, r.cue);
      const p = prog(lt, t0, 0.6); if (p <= 0) return;
      ctx.save(); ctx.globalAlpha = easeOut(p); ctx.translate((1 - easeOut(p)) * 80, 0);
      card(80, y, 920, 176, 32, COL.card);
      pop(lt, t0 + 0.05, 180, y + 88, () => { ctx.beginPath(); ctx.arc(180, y + 88, 70, 0, Math.PI * 2); ctx.fillStyle = COL.blue; ctx.fill();
        text(r.value, 180, y + 110, { size: 62, family: SERIF, color: '#fff', align: 'center' }); });
      const n = lines(r.label, 46, SANS, 620);
      text(r.label, 290, y + 88 + 16 - (n - 1) * 26, { size: 46, color: COL.text, maxW: 620 });
      ctx.restore();
    });
    const tc = cueAt(i, s.total.cue);
    arrive(lt, tc, () => {
      card(80, 1150, 920, 260, 36, COL.navy);
      text(s.total.pre, 130, 1235, { size: 44, color: COL.light, weight: 700 });
      const v = Math.round(s.total.value * easeOut(clamp((lt - tc - 0.1) / 0.9)));
      text('$' + v, 126, 1370, { size: 150, family: SERIF, color: COL.amber });
      text(s.total.post, 560, 1260, { size: 44, color: '#fff', maxW: 390, lh: 1.2 });
    });
    const mc = cueAt(i, s.multiple.cue);
    for (let k = 0; k < 5; k++) pop(lt, mc + k * 0.09, 130 + k * 78, 1500, () => {
      ctx.beginPath(); ctx.arc(130 + k * 78, 1500, 32, 0, Math.PI * 2); ctx.fillStyle = COL.amber; ctx.fill();
      text('$20', 130 + k * 78, 1509, { size: 24, color: COL.navy, weight: 700, align: 'center' });
    }, 0.4);
    arrive(lt, mc + 0.3, () => text(s.multiple.text, 540, 1518, { size: 58, family: SERIF, color: COL.navy }), 20);
    ctx.restore();
  },

  plus(s, lt, i) {
    eyebrow(s.eyebrow, 400, s, lt);
    arrive(lt, 0.25, () => text(s.title, 80, 500, { size: 86, family: SERIF, color: COL.navy, maxW: 920 }));
    let y = 600;
    s.cards.forEach((c) => {
      const h = c.hero ? 330 : 230, t0 = cueAt(i, c.cue);
      const yy = y;
      pop(lt, t0, W / 2, yy + h / 2, () => {
        card(80, yy, 920, h, 34, c.hero ? COL.navy : COL.card);
        text(c.value, 130, yy + (c.hero ? 130 : 145), { size: c.hero ? 96 : 104, family: SERIF, color: c.hero ? COL.amber : COL.blue });
        if (c.hero) {
          text(c.label, 130, yy + 215, { size: 56, family: SERIF, color: '#fff', maxW: 820 });
          text(c.note, 130, yy + 280, { size: 38, color: COL.light, maxW: 820 });
        } else {
          const n = lines(c.label, 44, SANS, 540);
          text(c.label, 400, yy + h / 2 + 15 - (n - 1) * 25, { size: 44, color: COL.text, maxW: 540 });
        }
      }, 0.55);
      y += h + 34;
    });
  },

  concierge(s, lt, i) {
    eyebrow(s.eyebrow, 320, s, lt);
    arrive(lt, 0.3, () => text(s.title, 80, 425, { size: 86, family: SERIF, color: '#fff', maxW: 920 }));
    s.rows.forEach((r, k) => {
      const y = 590 + k * 118, t0 = cueAt(i, r.cue);
      const p = prog(lt, t0, 0.55); if (p <= 0) return;
      ctx.save(); ctx.globalAlpha = easeOut(p); ctx.translate((1 - easeOut(p)) * -70, 0);
      ctx.beginPath(); ctx.arc(130, y + 46, 46, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.09)'; ctx.fill();
      icon(r.icon, 130, y + 46, 46, COL.amber, 2);
      text(r.label, 210, y + 62, { size: 50, color: '#fff', weight: 700 });
      ctx.restore();
    });
    // chips, laid out in rows and centred
    ctx.save(); ctx.font = font(40, SANS, 700); ctx.letterSpacing = '0px';
    const ws = s.chips.map(c => ctx.measureText(c.label).width + 64); ctx.restore();
    const rowsOf = []; let cur = [], cw = 0;
    ws.forEach((w, k) => { if (cw + w > 920 && cur.length) { rowsOf.push(cur); cur = []; cw = 0; } cur.push(k); cw += w + 20; });
    rowsOf.push(cur);
    rowsOf.forEach((row, ri) => {
      const total = row.reduce((a, k) => a + ws[k], 0) + (row.length - 1) * 20; let x = (W - total) / 2;
      row.forEach(k => {
        const c = s.chips[k], y = 1230 + ri * 104, xx = x;
        pop(lt, cueAt(i, c.cue), xx + ws[k] / 2, y + 40, () => {
          rrect(xx, y, ws[k], 82, 41); ctx.fillStyle = 'rgba(242,176,69,0.14)'; ctx.fill(); ctx.strokeStyle = COL.amber; ctx.lineWidth = 2.5; ctx.stroke();
          text(c.label, xx + ws[k] / 2, y + 55, { size: 40, weight: 700, color: '#fff', align: 'center' });
        }, 0.45);
        x += ws[k] + 20;
      });
    });
    const cc = cueAt(i, s.closer.cue);
    arrive(lt, cc, () => text(s.closer.text, W / 2, 1530, { size: 76, family: SERIF, color: COL.amber, align: 'center' }));
  },

  foryou(s, lt, i) {
    arrive(lt, 0.15, () => text(s.title, 80, 470, { size: 84, family: SERIF, color: COL.navy, maxW: 920 }));
    const titleLines = lines(s.title, 84, SERIF, 920), y0 = 470 + titleLines * 97 + 20;
    s.items.forEach((it, k) => {
      const y = y0 + k * 228, t0 = cueAt(i, it.cue);
      arrive(lt, t0, () => {
        card(80, y, 920, 200, 34, COL.card);
        ctx.beginPath(); ctx.arc(190, y + 100, 62, 0, Math.PI * 2); ctx.fillStyle = COL.tint; ctx.fill();
        icon(it.icon, 190, y + 100, 60, COL.blue, 2);
        const n = lines(it.label, 54, SERIF, 640);
        text(it.label, 290, y + 100 + 18 - (n - 1) * 31, { size: 54, family: SERIF, color: COL.navy, maxW: 640, lh: 1.1 });
      }, 50);
    });
    const cc = cueAt(i, s.closer.cue), yb = y0 + 3 * 228 + 30;
    pop(lt, cc, W / 2, yb + 70, (p) => {
      card(110, yb, 860, 140, 70, COL.navy);
      text(s.closer.text, W / 2, yb + 90, { size: 60, family: SERIF, color: '#fff', align: 'center' });
      const sw = clamp((lt - cc - 0.3) / 0.6);
      ctx.fillStyle = COL.amber; ctx.fillRect(W / 2 - 300, yb + 108, 600 * easeOut(sw), 5);
    });
  },

  cta(s, lt, i) {
    eyebrow(s.eyebrow, 245, s, lt, 0.1, 'center', W / 2);
    arrive(lt, 0.25, () => text(s.title, W / 2, 370, { size: 84, family: SERIF, color: '#fff', align: 'center', maxW: 940, lh: 1.05 }));
    // family photo with a slow push-in
    arrive(lt, 0.45, () => {
      const x = 80, y = 410, w = 920, h = 945, z = 1 + 0.04 * clamp(lt / lens[i]);
      ctx.save(); card(x, y, w, h, 36, COL.navy); rrect(x, y, w, h, 36); ctx.clip();
      if (photoImg) { const iw = photoImg.width, ih = photoImg.height, sc = Math.max(w / iw, h / ih) * z;
        ctx.drawImage(photoImg, x + (w - iw * sc) / 2, y + (h - ih * sc) * 0.3, iw * sc, ih * sc); }
      ctx.restore();
      rrect(x, y, w, h, 36); ctx.strokeStyle = COL.amber; ctx.lineWidth = 4; ctx.stroke();
    }, 50, 0.8);
    const uc = cueAt(i, s.urlCue);
    arrive(lt, uc, () => {
      card(80, 1385, 920, 360, 40, COL.card);
      if (qrImg) { ctx.drawImage(qrImg, 120, 1415, 205, 205); }
      text('SCAN OR VISIT', 365, 1460, { size: 30, color: COL.blue, weight: 700, ls: 4 });
      const nh = text(s.names, 365, 1525, { size: 50, family: SERIF, color: COL.navy, maxW: 600, lh: 1.05 });
      text(s.phone, 365, 1525 + nh + 8, { size: 40, color: COL.soft });
      // web address: navy band, colour-split words (edit the parts in content.js)
      card(110, 1640, 860, 82, 41, COL.navy);
      const UC = { amber: COL.amber, white: '#FFFFFF', light: '#D5DCF0' }, us = 62;
      ctx.save(); ctx.textBaseline = 'alphabetic';
      const ws = s.url.map(([t, c, k = 1]) => { ctx.font = font(us * k, SERIF, 400); return ctx.measureText(t).width; });
      let ux = W / 2 - ws.reduce((a, b) => a + b, 0) / 2;
      s.url.forEach(([t, c, k = 1], j) => { ctx.font = font(us * k, SERIF, 400); ctx.fillStyle = UC[c] || c; ctx.fillText(t, ux, 1699); ux += ws[j]; });
      ctx.restore();
      const sw = clamp((lt - uc - 0.4) / 0.7); ctx.fillStyle = COL.amber; ctx.fillRect(W / 2 - 300, 1732, 600 * easeOut(sw), 4);
    }, 60, 0.7);
    // first-month-free badge (words in content.js)
    if (s.free) pop(lt, cueAt(i, s.freeCue), 280, 466, () => {
      card(104, 428, 352, 78, 39, COL.amber);
      text(s.free, 280, 466, { size: 34, family: SERIF, color: COL.navy, align: 'center' });
      text(s.freeSub, 280, 492, { size: 20, weight: 700, color: COL.navy, align: 'center' });
    });
  },
};

function drawScene(i, lt) {
  const s = scenes[i];
  background(s.bg, starts[i] + lt);
  DRAW[s.type](s, lt, i);
}
function chrome(i, t) {
  // story-style progress segments
  const n = scenes.length, gapX = 10, w = (920 - gapX * (n - 1)) / n, d = dark(scenes[i]);
  for (let k = 0; k < n; k++) {
    const x = 80 + k * (w + gapX), f = clamp((t - starts[k]) / lens[k]);
    rrect(x, 130, w, 7, 4); ctx.fillStyle = d ? 'rgba(255,255,255,0.22)' : 'rgba(29,41,85,0.13)'; ctx.fill();
    if (f > 0) { rrect(x, 130, Math.max(7, w * f), 7, 4); ctx.fillStyle = d ? COL.amber : COL.blue; ctx.fill(); }
  }
}
function render(t) {
  t = clamp(t, 0, DUR - 1e-4);
  let i = 0; while (i < scenes.length - 1 && t >= starts[i + 1]) i++;
  const lt = t - starts[i], X = 0.45;
  ctx.save(); ctx.clearRect(0, 0, W, H);
  if (i > 0 && lt < X) {
    drawScene(i - 1, lens[i - 1] - 0.001 + lt);
    const p = easeOut(lt / X);
    ctx.save(); ctx.globalAlpha = p; ctx.translate(0, (1 - p) * 30); drawScene(i, lt); ctx.restore();
  } else drawScene(i, lt);
  // fade out at the very end
  if (t > DUR - 0.6) { ctx.fillStyle = `rgba(29,41,85,${clamp((t - (DUR - 0.6)) / 0.6)})`; ctx.fillRect(0, 0, W, H); }
  chrome(i, t);
  ctx.restore();
}
function cues() {
  const out = [];
  scenes.forEach((s, i) => {
    if (i > 0) out.push([starts[i] - 0.25, 'whoosh']);
    const t = k => starts[i] + cueAt(i, k);
    (s.rows || []).forEach(r => r.cue && out.push([t(r.cue) + 0.05, 'pop']));
    (s.cards || []).forEach(r => out.push([t(r.cue) + 0.05, 'pop']));
    (s.items || []).forEach(r => out.push([t(r.cue) + 0.05, 'pop']));
    (s.chips || []).forEach(r => out.push([t(r.cue) + 0.05, 'tick']));
    if (s.total) out.push([t(s.total.cue) + 0.1, 'chime']);
    if (s.urlCue) out.push([t(s.urlCue) + 0.1, 'chime']);
    if (s.type === 'hook') out.push([starts[i] + 0.3, 'chime']);
  });
  return out;
}

window.ENGINE = {
  W, H, FPS, DUR, scenes, starts, voStarts, cues,
  init(cv) { ctx = cv.getContext('2d'); },
  async ready() {
    await document.fonts.load(`400 80px 'DM Serif Display'`); await document.fonts.load(`700 40px 'Carlito'`); await document.fonts.load(`400 40px 'Carlito'`);
    if (window.QR_SRC) { qrImg = new Image(); qrImg.src = window.QR_SRC; await qrImg.decode(); }
    if (window.PHOTO_SRC) { photoImg = new Image(); photoImg.src = window.PHOTO_SRC; await photoImg.decode(); }
  },
  render,
};
})();
