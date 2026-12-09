// Builds "Every Member Is a Door" — membership team training deck.
//   node build-deck.js   ->  Every-Member-Is-a-Door.pptx
const pptxgen = require('pptxgenjs');
const React = require('react');
const ReactDOMServer = require('react-dom/server');
const sharp = require('sharp');
const lu = require('react-icons/lu');
const { applyTheme } = require('/root/.claude/skills/synced/5ade06c0-16f8-4a67-a343-c6a17929dde4_aede8384-aef9-4da2-a8ad-0e16fda6453e/pptx/scripts/apply_theme.js');

const OUT = 'Every-Member-Is-a-Door.pptx';
const HEX = { cream: 'F5F1EE', card: 'FFFDFB', blue: '385299', navy: '1D2955', text: '3F3F3F', soft: '5A5A66', amber: 'F2B045', light: 'D5DCF0' };
const THEME = {
  name: 'Amway Membership Training',
  headFontFace: 'DM Serif Display', bodyFontFace: 'Calibri',
  colors: { dk1: HEX.text, lt1: HEX.card, dk2: HEX.navy, lt2: HEX.cream, accent1: HEX.blue, accent2: HEX.amber, accent3: HEX.soft, accent4: HEX.light, accent5: 'E07A5F', accent6: '6B4C9A', hlink: HEX.blue, folHlink: HEX.navy },
};

const W = 13.333, H = 7.5, M = 0.7, CW = W - 2 * M;

// ── assets ──────────────────────────────────────────────────────────────────
async function iconPng(name, color, px = 256) {
  const Comp = lu[name];
  if (!Comp) throw new Error('missing icon ' + name);
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(Comp, { color: '#' + color, size: px, strokeWidth: 1.75 }));
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return 'image/png;base64,' + buf.toString('base64');
}
async function darkBg() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080">
  <defs>
    <radialGradient id="a" cx="20%" cy="24%" r="55%"><stop offset="0" stop-color="#4668C8" stop-opacity=".55"/><stop offset="1" stop-color="#4668C8" stop-opacity="0"/></radialGradient>
    <radialGradient id="b" cx="82%" cy="28%" r="50%"><stop offset="0" stop-color="#7854B4" stop-opacity=".45"/><stop offset="1" stop-color="#7854B4" stop-opacity="0"/></radialGradient>
    <radialGradient id="c" cx="68%" cy="100%" r="45%"><stop offset="0" stop-color="#E88A3C" stop-opacity=".30"/><stop offset="1" stop-color="#E88A3C" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1920" height="1080" fill="#1D2955"/><rect width="1920" height="1080" fill="url(#a)"/><rect width="1920" height="1080" fill="url(#b)"/><rect width="1920" height="1080" fill="url(#c)"/></svg>`;
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return 'image/png;base64,' + buf.toString('base64');
}

(async () => {
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE';
  pres.title = 'Every Member Is a Door';
  pres.subject = 'Amway Membership team training';
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  const C = pres.SchemeColor;
  const BG_DARK = await darkBg();
  const ICON = {};
  const ic = async (n, col) => (ICON[n + col] ||= await iconPng(n, col));

  // ── layouts ───────────────────────────────────────────────────────────────
  const eyebrowPh = (x, y, w, color, align = 'left') => ({ placeholder: { options: { name: 'eyebrow', type: 'body', x, y, w, h: 0.4, fontSize: 13, bold: true, charSpacing: 4, color, align, valign: 'top', margin: 0 }, text: '' } });
  const num = color => ({ x: W - M - 1.0, y: H - 0.5, w: 1.0, h: 0.3, fontSize: 10, color, align: 'right' });

  pres.defineSlideMaster({
    title: 'Light Content',
    background: { color: C.background2 },
    objects: [
      eyebrowPh(M, 0.5, CW, C.accent1),
      { placeholder: { options: { name: 'title', type: 'title', x: M, y: 0.82, w: CW, h: 0.95, fontFace: THEME.headFontFace, fontSize: 38, color: C.accent1, align: 'left', valign: 'top', margin: 0 }, text: '' } },
    ],
    slideNumber: num(C.accent3),
  });
  pres.defineSlideMaster({
    title: 'Dark Content',
    background: { data: BG_DARK },
    objects: [
      eyebrowPh(M, 0.5, CW, C.accent2),
      { placeholder: { options: { name: 'title', type: 'title', x: M, y: 0.82, w: CW, h: 0.95, fontFace: THEME.headFontFace, fontSize: 38, color: C.background1, align: 'left', valign: 'top', margin: 0 }, text: '' } },
    ],
    slideNumber: num(C.accent4),
  });
  pres.defineSlideMaster({
    title: 'Dark Statement',
    background: { data: BG_DARK },
    objects: [
      eyebrowPh(1.2, 2.0, W - 2.4, C.accent2, 'center'),
      { placeholder: { options: { name: 'title', type: 'title', x: 1.2, y: 2.45, w: W - 2.4, h: 1.9, fontFace: THEME.headFontFace, fontSize: 50, color: C.background1, align: 'center', valign: 'middle', margin: 0 }, text: '' } },
      { placeholder: { options: { name: 'body', type: 'body', x: 1.8, y: 4.55, w: W - 3.6, h: 1.2, fontSize: 22, color: C.accent4, align: 'center', valign: 'top', margin: 0 }, text: '' } },
    ],
  });
  pres.defineSlideMaster({
    title: 'Dark Title',
    background: { data: BG_DARK },
    objects: [
      eyebrowPh(M, 2.0, 7.4, C.accent2),
      { placeholder: { options: { name: 'title', type: 'title', x: M, y: 2.4, w: 7.4, h: 2.1, fontFace: THEME.headFontFace, fontSize: 60, color: C.background1, align: 'left', valign: 'top', margin: 0 }, text: '' } },
      { placeholder: { options: { name: 'body', type: 'body', x: M, y: 4.65, w: 6.6, h: 1.3, fontSize: 20, color: C.accent4, valign: 'top', margin: 0 }, text: '' } },
    ],
  });

  // ── helpers ───────────────────────────────────────────────────────────────
  const shadow = () => ({ type: 'outer', color: HEX.navy, opacity: 0.12, blur: 14, offset: 4, angle: 90 });
  const card = (s, x, y, w, h, fill = C.background1, name = 'Card', sh = true) =>
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.2, fill: { color: fill }, line: { type: 'none' }, shadow: sh ? shadow() : undefined, objectName: name });
  const glass = (s, x, y, w, h, name = 'Glass card') =>
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.2, fill: { color: C.background1, transparency: 92 }, line: { color: C.accent4, transparency: 75, width: 1 }, objectName: name });
  const disc = async (s, iconName, cx, cy, d, bg, fgHex, bgTransp = 0, tintFg) => {
    if (bgTransp) fgHex = tintFg || HEX.blue;
    s.addShape(pres.shapes.OVAL, { x: cx - d / 2, y: cy - d / 2, w: d, h: d, fill: { color: bg, transparency: bgTransp }, line: { type: 'none' }, objectName: 'Icon circle' });
    const k = d * 0.52;
    s.addImage({ data: await ic(iconName, fgHex), x: cx - k / 2, y: cy - k / 2, w: k, h: k, altText: iconName.replace(/^Lu/, '') + ' icon' });
  };
  const t = (s, text, o) => s.addText(text, { isTextBox: true, margin: 0, valign: 'top', ...o });
  const slide = (master, section) => pres.addSlide({ masterName: master, sectionTitle: section });
  const head = (s, eyebrow, title) => { s.addText(eyebrow, { placeholder: 'eyebrow' }); s.addText(title, { placeholder: 'title' }); };
  const banner = async (s, y, text, hl, h = 0.85) => {
    card(s, M, y, CW, h, C.text2, 'Banner');
    const runs = hl && text.includes(hl)
      ? text.split(hl).flatMap((p, i, a) => i < a.length - 1 ? [{ text: p, options: {} }, { text: hl, options: { color: C.accent2, bold: true } }] : [{ text: p, options: {} }]).filter(r => r.text)
      : [{ text, options: {} }];
    t(s, runs, { x: M + 0.4, y, w: CW - 0.8, h, fontSize: 22, color: C.background1, align: 'center', valign: 'middle' });
  };

  // ══ SECTION: OPEN ══════════════════════════════════════════════════════════
  pres.addSection({ title: 'Open' });

  // 1 Title
  let s = slide('Dark Title', 'Open');
  s.addText('TEAM TRAINING · AMWAY MEMBERSHIP', { placeholder: 'eyebrow' });
  s.addText('Every Member\nIs a Door', { placeholder: 'title' });
  s.addText('How memberships grow our team, attract wellness-minded leaders, and multiply the impact we were built to make.', { placeholder: 'body' });
  s.addShape(pres.shapes.OVAL, { x: 8.75, y: 1.35, w: 4.4, h: 4.4, fill: { color: C.accent2, transparency: 86 }, line: { color: C.accent2, transparency: 55, width: 1.5 }, objectName: 'Halo' });
  await disc(s, 'LuDoorOpen', 10.95, 3.55, 3.0, C.accent2, HEX.navy);
  s.addNotes(`Welcome, everybody. Tonight is not a sales training. Tonight is about impact, and about the single easiest door we've ever been handed to reach more people. By the end, I want every one of you to see a membership the way I do: not as a sale, but as a door. Behind every door is a person whose life gets better, and sometimes behind that door is your next leader.`);

  // 2 Hook
  s = slide('Dark Statement', 'Open');
  s.addText('THE TRUTH', { placeholder: 'eyebrow' });
  s.addText('Nobody here got into this to sell energy drinks.', { placeholder: 'title' });
  s.addText('We got into this to change lives. Memberships are how we change more of them, faster.', { placeholder: 'body' });
  s.addNotes(`Raise your hand if you got into this business because you dreamed of selling energy drinks. [pause] Exactly. Nobody. We're here because we want freedom, we want to help people, and we want to build something bigger than ourselves. So let's stop treating sales like the goal. Sales are the vehicle. Impact is the destination. And memberships are the fastest vehicle Amway has ever handed us.`);

  // 3 Scoreboard
  s = slide('Light Content', 'Open');
  head(s, 'THE NEW SCOREBOARD', 'Impact is a headcount');
  const score = [
    ['LuHeart', '1 customer', 'One life better today.'],
    ['LuRepeat', '1 member', 'One life better every single month.'],
    ['LuUsers', '1 partner', 'Lives multiplied far beyond what you could ever reach alone.'],
  ];
  const sw = (CW - 0.8) / 3;
  for (const [i, [icn, big, txt]] of score.entries()) {
    const x = M + i * (sw + 0.4);
    card(s, x, 2.15, sw, 3.25);
    await disc(s, icn, x + 0.95, 2.95, 1.0, C.accent1, HEX.card);
    t(s, big, { x: x + 0.5, y: 3.7, w: sw - 1.0, h: 0.7, fontFace: THEME.headFontFace, fontSize: 34, color: C.accent1 });
    t(s, txt, { x: x + 0.5, y: 4.4, w: sw - 1.0, h: 0.85, fontSize: 17, color: C.accent3 });
  }
  await banner(s, 5.75, 'Stop counting sales. Start counting people.', 'Start counting people.');
  s.addNotes(`Here's the shift. From tonight, we don't count sales. We count people. One customer is one life better today. One member is one life better every single month, because they're saving money, never running out, and carrying one less thing. And one partner? That's where it explodes, because now there are two of you changing lives. When you sign a member, you're not closing a sale. You're adding a name to your impact list.`);

  // 4 The offer
  s = slide('Light Content', 'Open');
  head(s, 'THE OFFER IN 30 SECONDS', '$20 a month. Up to $100 back.');
  card(s, M, 2.1, 5.2, 4.55, C.text2, 'Hero stat card');
  t(s, 'UP TO', { x: M + 0.5, y: 2.55, w: 4.2, h: 0.4, fontSize: 14, bold: true, charSpacing: 4, color: C.accent2 });
  t(s, '5×', { x: M + 0.5, y: 2.9, w: 4.2, h: 1.9, fontFace: THEME.headFontFace, fontSize: 120, color: C.accent2 });
  t(s, 'her $20 back, every month she places a $150+ qualifying online order', { x: M + 0.5, y: 4.95, w: 4.2, h: 1.2, fontSize: 20, color: C.background1 });
  const perks = [['LuTag', '$40', 'off her qualifying order'], ['LuTruck', '$10', 'free ground shipping + priority processing'], ['LuGift', 'Up to $50', 'free product, every month']];
  for (const [i, [icn, big, txt]] of perks.entries()) {
    const y = 2.1 + i * 1.2, x = M + 5.6;
    card(s, x, y, CW - 5.6, 1.0);
    await disc(s, icn, x + 0.6, y + 0.5, 0.66, C.accent1, HEX.card);
    t(s, big, { x: x + 1.15, y: y + 0.18, w: 2.0, h: 0.65, fontFace: THEME.headFontFace, fontSize: 30, color: C.accent1, valign: 'middle' });
    t(s, txt, { x: x + 3.15, y: y + 0.18, w: CW - 5.6 - 3.4, h: 0.65, fontSize: 18, color: C.text1, valign: 'middle' });
  }
  t(s, [{ text: 'Plus ', options: {} }, { text: '$10 off', options: { bold: true } }, { text: ' GLP-1 & Cellular Health Support · ', options: {} }, { text: '50% off', options: { bold: true } }, { text: ' Valdura Health App · ', options: {} }, { text: 'more rewards', options: { bold: true } }, { text: ' all year', options: {} }],
    { x: M + 5.6, y: 5.72, w: CW - 5.6, h: 0.55, fontSize: 14, color: C.accent3 });
  t(s, 'The easiest yes you will ever offer.', { x: M + 5.6, y: 6.3, w: CW - 5.6, h: 0.45, fontFace: THEME.headFontFace, fontSize: 22, color: C.accent1 });
  s.addNotes(`Thirty seconds, that's all this takes to explain. Twenty dollars a month. Every month she places a qualifying online order of a hundred fifty dollars or more, she gets forty off, free shipping with priority processing, and a free product worth up to fifty dollars. That's up to a hundred dollars back for a twenty-dollar membership: up to five times her money. Plus savings on GLP-1 and Cellular Health solutions, half off the Valdura app, and more rewards all year. Who says no to that? This is the easiest yes you will ever offer.`);

  // ══ SECTION: THE CHAIN ═════════════════════════════════════════════════════
  pres.addSection({ title: 'The Chain' });

  // 5 Section divider
  s = slide('Dark Statement', 'The Chain');
  s.addText('PART ONE · THE CHAIN', { placeholder: 'eyebrow' });
  s.addText('How one member becomes a movement', { placeholder: 'title' });
  s.addText('Six links between a $20 yes and the biggest impact of your life.', { placeholder: 'body' });
  s.addNotes(`So how does a twenty-dollar membership turn into a bigger team and a bigger impact? There's a chain. Six links. Once you see it, you'll never look at a member the same way again.`);

  // 6 Six links
  s = slide('Light Content', 'The Chain');
  head(s, 'THE CHAIN', 'From member to movement in six links');
  const links = [
    ['LuUserCheck', 'Member', 'Says yes to $20'],
    ['LuCalendarCheck', 'Rhythm', 'Orders every month'],
    ['LuShieldCheck', 'Trust', 'Sees the results herself'],
    ['LuMessageCircleQuestion', 'Questions', '"How does this work for you?"'],
    ['LuHandshake', 'Partner', 'Joins your team'],
    ['LuSparkles', 'Impact', 'Starts her own chain'],
  ];
  const lw = CW / 6;
  for (const [i, [icn, lab, txt]] of links.entries()) {
    const cx = M + lw * i + lw / 2;
    if (i < 5) s.addShape(pres.shapes.LINE, { x: cx + 0.62, y: 3.05, w: lw - 1.24, h: 0, line: { color: C.accent1, width: 2.5, endArrowType: 'triangle' }, objectName: 'Arrow' });
    await disc(s, icn, cx, 3.05, 1.15, i === 5 ? C.accent2 : C.accent1, i === 5 ? HEX.navy : HEX.card);
    t(s, String(i + 1), { x: cx - 0.6, y: 3.85, w: 1.2, h: 0.35, fontSize: 13, bold: true, color: C.accent3, align: 'center', charSpacing: 3 });
    t(s, lab, { x: cx - lw / 2 + 0.05, y: 4.15, w: lw - 0.1, h: 0.55, fontFace: THEME.headFontFace, fontSize: 26, color: C.accent1, align: 'center' });
    t(s, txt, { x: cx - lw / 2 + 0.15, y: 4.7, w: lw - 0.3, h: 0.7, fontSize: 16, color: C.accent3, align: 'center' });
  }
  await banner(s, 5.65, 'Customers first. Some become partners. Partners multiply our impact.', 'Partners multiply our impact.');
  s.addNotes(`Here it is. Link one: she says yes to twenty dollars. Link two: now she orders every month, so she has a rhythm with you. Link three: month after month she sees the value with her own eyes, and that's trust no pitch can buy. Link four: she starts asking questions. "How do you always have these? Does this work for you?" Link five: some of those members become partners. Link six: that partner starts her own chain. Say it with me: Customers first. Some become partners. Partners multiply our impact.`);

  // 7 Rhythm
  s = slide('Light Content', 'The Chain');
  head(s, 'LINKS 1–2 · RHYTHM', 'One sale is a moment. A member is a relationship.');
  t(s, '12×', { x: M, y: 2.2, w: 4.6, h: 2.0, fontFace: THEME.headFontFace, fontSize: 132, color: C.accent1 });
  t(s, 'more reasons to connect every year than a one-time buyer gives you', { x: M, y: 4.3, w: 4.4, h: 1.1, fontSize: 21, color: C.text1 });
  const months = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const gx = M + 5.2, gw = CW - 5.2;
  card(s, gx, 2.15, gw, 3.9);
  t(s, 'A MEMBER\'S YEAR', { x: gx + 0.5, y: 2.5, w: 4, h: 0.4, fontSize: 13, bold: true, charSpacing: 4, color: C.accent1 });
  const cell = (gw - 1.0 - 5 * 0.25) / 6;
  for (const [i, m] of months.entries()) {
    const x = gx + 0.5 + (i % 6) * (cell + 0.25), y = 3.05 + Math.floor(i / 6) * 1.35;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: cell, h: 1.1, rectRadius: 0.14, fill: { color: C.accent1 }, line: { type: 'none' }, objectName: 'Month' });
    t(s, m, { x, y: y + 0.12, w: cell, h: 0.45, fontSize: 18, bold: true, color: C.background1, align: 'center' });
    s.addImage({ data: await ic('LuCheck', HEX.amber), x: x + cell / 2 - 0.18, y: y + 0.6, w: 0.36, h: 0.36, altText: 'check icon' });
  }
  t(s, 'Every order is a reason to connect, check in, and care.', { x: M, y: 6.2, w: CW, h: 0.5, fontFace: THEME.headFontFace, fontSize: 24, color: C.accent1 });
  s.addNotes(`A one-time buyer gives you one conversation a year, maybe. A member gives you twelve. Twelve check-ins. Twelve "how are you loving it?" moments. Twelve chances to care about her goals. Relationships are built in repetition, and the membership builds that repetition in for you automatically. You don't have to invent a reason to call. The order is the reason.`);

  // 8 Trust → questions
  s = slide('Light Content', 'The Chain');
  head(s, 'LINKS 3–4 · TRUST', 'You stop pitching. They start asking.');
  const qs = ['"How do you always have this stuff on hand?"', '"Wait, you actually get paid for this?"', '"Could someone like me do what you do?"'];
  for (const [i, q] of qs.entries()) {
    const x = M + (i % 2) * 0.9, y = 2.15 + i * 1.4;
    card(s, x, y, 6.6, 1.1);
    await disc(s, 'LuMessageCircle', x + 0.6, y + 0.55, 0.7, C.accent1, HEX.card, 85);
    t(s, q, { x: x + 1.15, y, w: 5.25, h: 1.1, fontSize: 21, italic: true, color: C.text1, valign: 'middle' });
  }
  card(s, M + 8.0, 2.15, CW - 8.0, 3.9, C.text2, 'Statement card');
  t(s, 'The best prospect you will ever meet is a happy member who already sold herself.', { x: M + 8.45, y: 2.55, w: CW - 8.9, h: 2.6, fontFace: THEME.headFontFace, fontSize: 25, color: C.background1, valign: 'top' });
  t(s, 'NO PITCH REQUIRED', { x: M + 8.45, y: 5.5, w: CW - 8.9, h: 0.4, fontSize: 13, bold: true, charSpacing: 4, color: C.accent2 });
  s.addNotes(`Here's the magic. When someone has saved money for three, four, five months, when she's never run out, when she feels better, she starts asking YOU questions. "How do you always have this stuff?" "Wait, you get paid for this?" "Could someone like me do this?" You never had to pitch. You never had to convince. The product, the savings and your care did the work. The best prospect you will ever meet is a happy member who already sold herself.`);

  // ══ SECTION: THE PEOPLE ════════════════════════════════════════════════════
  pres.addSection({ title: 'The People' });

  // 9 Wellness = leadership
  s = slide('Light Content', 'The People');
  head(s, 'WHO WALKS THROUGH THE DOOR', 'Wellness people are leadership people');
  const traits = [
    ['LuHeartPulse', 'They invest in themselves', 'Gyms, apps, supplements: they back their goals with money.'],
    ['LuCalendarCheck', 'They follow through', 'Monthly habits are their whole lifestyle.'],
    ['LuMegaphone', 'They talk about what works', 'Their friends constantly ask what they’re doing.'],
    ['LuSprout', 'They think long-term', 'Longevity people play the long game, in health and in business.'],
  ];
  const tw = (8.2 - 0.35) / 2;
  for (const [i, [icn, h1, txt]] of traits.entries()) {
    const x = M + (i % 2) * (tw + 0.35), y = 2.15 + Math.floor(i / 2) * 2.1;
    card(s, x, y, tw, 1.92);
    await disc(s, icn, x + 0.65, y + 0.62, 0.8, C.accent1, HEX.card);
    t(s, h1, { x: x + 1.25, y: y + 0.32, w: tw - 1.5, h: 0.6, fontSize: 20, bold: true, color: C.text1, valign: 'middle' });
    t(s, txt, { x: x + 0.4, y: y + 1.08, w: tw - 0.75, h: 0.7, fontSize: 16, color: C.accent3 });
  }
  card(s, M + 8.55, 2.15, CW - 8.55, 3.95, C.text2, 'Statement card');
  t(s, 'That’s not a customer list.', { x: M + 9.0, y: 2.6, w: CW - 9.45, h: 1.1, fontFace: THEME.headFontFace, fontSize: 28, color: C.background1 });
  t(s, 'That’s your future leadership team.', { x: M + 9.0, y: 3.85, w: CW - 9.45, h: 1.6, fontFace: THEME.headFontFace, fontSize: 28, color: C.accent2 });
  s.addNotes(`Now think about WHO signs up for a monthly wellness membership. People who invest in themselves. People who follow through. People who talk about what's working, so their friends are always asking. People who think long-term, because that's what longevity is. Read that list again. Investing, following through, influencing, thinking long-term. That's not a description of a customer. That's a description of a leader. Every wellness member you sign could be the next leader on your team.`);

  // 10 Money already moving (dark)
  s = slide('Dark Content', 'The People');
  head(s, 'THE MONEY IS ALREADY MOVING', 'Americans already pay for convenience');
  const stats = [['~200M', 'Americans use Amazon Prime'], ['$111', 'a month on subscriptions, up 23% in a year'], ['$252', 'a year on subscriptions people don’t even use']];
  const stw = (CW - 0.8) / 3;
  for (const [i, [big, lab]] of stats.entries()) {
    const x = M + i * (stw + 0.4);
    glass(s, x, 2.15, stw, 2.9);
    t(s, big, { x: x + 0.45, y: 2.45, w: stw - 0.9, h: 1.4, fontFace: THEME.headFontFace, fontSize: 64, color: C.accent2 });
    t(s, lab, { x: x + 0.45, y: 3.95, w: stw - 0.9, h: 0.9, fontSize: 19, color: C.accent4 });
  }
  t(s, 'We’re not asking for new money. We’re giving it a better home.', { x: M, y: 5.45, w: CW, h: 0.7, fontFace: THEME.headFontFace, fontSize: 30, color: C.background1 });
  t(s, 'Sources: CIRP estimate, Jan 2026 (Amazon Prime). CNET 2026 subscription survey, via WFSB.', { x: M, y: 6.45, w: 9, h: 0.35, fontSize: 11, color: C.accent4 });
  s.addNotes(`And here's why this is so easy. People are ALREADY paying for convenience. About two hundred million Americans use Amazon Prime. The average American spends a hundred and eleven dollars a month on subscriptions, up twenty-three percent in one year, and wastes two hundred fifty-two dollars a year on subscriptions they don't even use. We're not asking anyone for new money. We're giving money they're already spending a better home, with someone they know, who actually cares about their goals.`);

  // 11 Unshakable
  s = slide('Light Content', 'The People');
  head(s, 'WHY IT LASTS', 'A team built on members is unshakable');
  const colW = (CW - 0.4) / 2;
  card(s, M, 2.15, colW, 4.1);
  t(s, 'RECRUIT-ONLY TEAM', { x: M + 0.5, y: 2.5, w: colW - 1, h: 0.4, fontSize: 14, bold: true, charSpacing: 4, color: C.accent3 });
  const bad = ['Runs on hype', 'Burns through its warm market', 'Shrinks the moment recruiting slows'];
  for (const [i, b] of bad.entries()) {
    await disc(s, 'LuX', M + 0.85, 3.35 + i * 0.85, 0.55, C.accent3, HEX.card, 80, HEX.soft);
    t(s, b, { x: M + 1.35, y: 3.1 + i * 0.85, w: colW - 1.8, h: 0.5, fontSize: 21, color: C.accent3, valign: 'middle' });
  }
  const rx = M + colW + 0.4;
  card(s, rx, 2.15, colW, 4.1, C.text2, 'Member-first card');
  t(s, 'MEMBER-FIRST TEAM', { x: rx + 0.5, y: 2.5, w: colW - 1, h: 0.4, fontSize: 14, bold: true, charSpacing: 4, color: C.accent2 });
  const good = ['Runs on real orders, every month', 'Builds a base of happy, loyal customers', 'Grows from people who already love it'];
  for (const [i, g] of good.entries()) {
    await disc(s, 'LuCheck', rx + 0.85, 3.35 + i * 0.85, 0.55, C.accent2, HEX.navy);
    t(s, g, { x: rx + 1.35, y: 3.1 + i * 0.85, w: colW - 1.8, h: 0.5, fontSize: 21, bold: true, color: C.background1, valign: 'middle' });
  }
  t(s, 'Build on bedrock, not on hype.', { x: M, y: 6.45, w: CW, h: 0.5, fontFace: THEME.headFontFace, fontSize: 24, color: C.accent1 });
  s.addNotes(`We've all seen teams built on hype. They burn hot, burn through their warm market, and the moment recruiting slows down, they shrink. A member-first team is different. It runs on real orders every single month. It's built on happy customers who stay. And it grows from people who already love what we do. That's bedrock. That's how you build something that's still standing in ten years.`);

  // 12 Multiplier
  s = slide('Light Content', 'The People');
  head(s, 'THE MULTIPLIER', 'Watch what one IBO can start');
  const steps = [['1', 'YOU', 'decide memberships matter'], ['10', 'MEMBERS', 'say yes to $20'], ['2', 'PARTNERS', 'come from those members'], ['20', 'MORE MEMBERS', 'signed by your partners']];
  const mw = 2.15, gap = (8.4 - 4 * mw) / 3;
  for (const [i, [n, lab, txt]] of steps.entries()) {
    const x = M + i * (mw + gap);
    card(s, x, 2.25, mw, 3.0);
    t(s, n, { x, y: 2.5, w: mw, h: 1.3, fontFace: THEME.headFontFace, fontSize: 68, color: C.accent1, align: 'center' });
    t(s, lab, { x, y: 3.85, w: mw, h: 0.4, fontSize: 13, bold: true, charSpacing: 3, color: C.accent1, align: 'center' });
    t(s, txt, { x: x + 0.2, y: 4.3, w: mw - 0.4, h: 0.8, fontSize: 15, color: C.accent3, align: 'center' });
    if (i < 3) s.addImage({ data: await ic('LuChevronRight', HEX.blue), x: x + mw + gap / 2 - 0.18, y: 3.57, w: 0.36, h: 0.36, altText: 'arrow' });
  }
  card(s, M + 8.85, 2.25, CW - 8.85, 3.0, C.text2, 'Result card');
  t(s, '30', { x: M + 8.85, y: 2.45, w: CW - 8.85, h: 1.5, fontFace: THEME.headFontFace, fontSize: 96, color: C.accent2, align: 'center' });
  t(s, 'lives better every month, and 3 business owners instead of 1', { x: M + 9.2, y: 4.05, w: CW - 9.55, h: 1.0, fontSize: 18, color: C.background1, align: 'center' });
  await banner(s, 5.6, 'Now imagine every person in this room doing it.', 'every person in this room');
  t(s, 'Illustration of the multiplier, not a forecast.', { x: M, y: 6.6, w: 6, h: 0.3, fontSize: 11, color: C.accent3 });
  s.addNotes(`Let's do the math on impact. One of you decides memberships matter. You sign ten members. Two of those members fall in love with it and become partners. Each of them signs ten members of their own. That's thirty people living better every single month, and three business owners where there used to be one. Now look around this room. Imagine every single person here doing that. That's not a team. That's a movement.`);

  // ══ SECTION: GO ════════════════════════════════════════════════════════════
  pres.addSection({ title: 'Go' });

  // 13 What to say
  s = slide('Light Content', 'Go');
  head(s, 'WHAT TO SAY', 'Lead with care. The door opens itself.');
  const says = [
    ['LuShoppingBag', 'TO A CUSTOMER', '"I found a way to save you money on what you already buy, and you’ll never run out again."'],
    ['LuHeartPulse', 'TO A WELLNESS FRIEND', '"You’re already investing in your health. This makes it easier, and pays you back up to five times over."'],
    ['LuCoffee', 'WHEN THEY ASK', '"I’d love to show you how this works for me. Coffee this week?"'],
  ];
  const yw = (CW - 0.8) / 3;
  for (const [i, [icn, lab, q]] of says.entries()) {
    const x = M + i * (yw + 0.4);
    card(s, x, 2.15, yw, 3.55);
    await disc(s, icn, x + 0.85, 2.9, 0.9, i === 2 ? C.accent2 : C.accent1, i === 2 ? HEX.navy : HEX.card);
    t(s, lab, { x: x + 0.45, y: 3.6, w: yw - 0.9, h: 0.4, fontSize: 13, bold: true, charSpacing: 3, color: C.accent1 });
    t(s, q, { x: x + 0.45, y: 4.0, w: yw - 0.9, h: 1.6, fontSize: 18, italic: true, color: C.text1 });
  }
  await banner(s, 5.95, 'Serve first. Listen for the question. Then open the door.', 'Then open the door.', 0.8);
  s.addNotes(`You don't need a script that sounds like a script. You need care. To a customer: "I found a way to save you money on what you already buy, and you'll never run out again." To a wellness friend: "You're already investing in your health. This makes it easier, and pays you back up to five times over." And when they ask how it works for you, and they will, "I'd love to show you. Coffee this week?" Serve first. Listen for the question. Then open the door.`);

  // 14 Launch incentives
  s = slide('Light Content', 'Go');
  head(s, 'THE CLOCK IS RUNNING', 'Launch incentives are live right now');
  const inc = [
    ['LuPlane', 'Top 20 trip to Ada, Michigan', 'All expenses paid for the 20 IBOs with the most members ordering $150+: top 10 Platinum and above, top 10 below.'],
    ['LuBadgeDollarSign', 'Full retail profit until Dec 31', 'Retail profit on member orders figured on the full $150, not $110. Amway covers the $40.'],
    ['LuTrophy', 'Invictus team incentive', 'Running now. Details from Invictus Leadership. Let’s win it together.'],
  ];
  for (const [i, [icn, h1, txt]] of inc.entries()) {
    const x = M + i * (yw + 0.4);
    card(s, x, 2.15, yw, 4.1);
    await disc(s, icn, x + 0.85, 2.95, 1.0, C.accent1, HEX.card);
    t(s, h1, { x: x + 0.45, y: 3.7, w: yw - 0.9, h: 1.0, fontFace: THEME.headFontFace, fontSize: 25, color: C.accent1 });
    t(s, txt, { x: x + 0.45, y: 4.75, w: yw - 0.9, h: 1.4, fontSize: 16, color: C.text1 });
  }
  t(s, 'Every member you sign before December 31 counts twice: for her, and for you.', { x: M, y: 6.45, w: CW, h: 0.5, fontFace: THEME.headFontFace, fontSize: 22, color: C.accent1 });
  s.addNotes(`And Amway is pouring fuel on this fire. The top twenty IBOs with the most members ordering a hundred fifty or more win an all-expenses-paid trip to Ada, Michigan: top ten Platinum and above, top ten below Platinum. Through December thirty-first, your retail profit on member orders is figured on the full hundred fifty, not a hundred ten. Amway covers the forty. And the Invictus team incentive is running right now. The clock is ticking. Every member you sign before December thirty-first counts twice.`);

  // 15 Mission
  s = slide('Light Content', 'Go');
  head(s, 'YOUR MISSION', 'Open 5 doors before December 31');
  const mission = [
    ['LuListChecks', 'List 20 wellness-minded people you already know'],
    ['LuPlay', 'Share Sarah’s story video with every one of them'],
    ['LuDoorOpen', 'Offer the membership: $20 in, up to $100 back'],
    ['LuEar', 'Follow up every month, and listen for the question'],
  ];
  for (const [i, [icn, txt]] of mission.entries()) {
    const y = 2.15 + i * 1.07;
    card(s, M, y, 7.9, 0.9);
    t(s, String(i + 1), { x: M + 0.3, y, w: 0.6, h: 0.9, fontFace: THEME.headFontFace, fontSize: 32, color: C.accent1, valign: 'middle', align: 'center' });
    s.addImage({ data: await ic(icn, HEX.blue), x: M + 1.05, y: y + 0.24, w: 0.42, h: 0.42, altText: icn.replace(/^Lu/, '') + ' icon' });
    t(s, txt, { x: M + 1.75, y, w: 5.95, h: 0.9, fontSize: 20, color: C.text1, valign: 'middle' });
  }
  card(s, M + 8.3, 2.15, CW - 8.3, 4.1, C.text2, 'Goal card');
  s.addShape(pres.shapes.OVAL, { x: M + 8.3 + (CW - 8.3) / 2 - 1.1, y: 2.55, w: 2.2, h: 2.2, fill: { color: C.accent2 }, line: { type: 'none' }, objectName: 'Goal circle' });
  t(s, '5', { x: M + 8.3, y: 2.55, w: CW - 8.3, h: 2.2, fontFace: THEME.headFontFace, fontSize: 110, color: C.text2, align: 'center', valign: 'middle' });
  t(s, 'members each. Then watch what happens to this room.', { x: M + 8.7, y: 4.95, w: CW - 9.1, h: 1.0, fontSize: 19, bold: true, color: C.background1, align: 'center' });
  s.addNotes(`Here's your mission. Five doors before December thirty-first. Step one: tonight, list twenty wellness-minded people you already know. Step two: send every one of them Sarah's story. Step three: offer the membership, twenty dollars in, up to a hundred back. Step four: follow up every month, and listen for the question. Five members each. If everyone in this room does it, we'll be a completely different team by January. Who's in?`);

  // 16 Close
  s = slide('Dark Statement', 'Go');
  s.addText('REMEMBER THIS', { placeholder: 'eyebrow' });
  s.addText('Every member is a door. Open more doors.', { placeholder: 'title' });
  s.addText('Customers first. Some become partners. Partners multiply our impact.', { placeholder: 'body' });
  s.addNotes(`Let's close where we started. Every member is a door. Behind every door is a person whose life gets better, and sometimes, your next leader, your next partner, your next best friend in this business. Customers first. Some become partners. Partners multiply our impact. Now go open some doors.`);

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log('wrote', OUT);
})().catch(e => { console.error(e); process.exit(1); });
