const { chromium } = require('playwright'); const fs = require('fs');
const [,, img, out, mode] = process.argv;
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const font = fs.readFileSync('/home/user/Test/continue/v2/font.js', 'utf8');
  const data = 'data:image/png;base64,' + fs.readFileSync(img).toString('base64');
  await p.setContent(`<canvas id=c width=1280 height=720></canvas><script>${font}</script>`);
  const url = await p.evaluate(async ({ data, mode }) => {
    const c = document.getElementById('c'), L = c.getContext('2d');
    const im = new Image(); im.src = data; await im.decode();
    L.imageSmoothingQuality = 'high';
    if (mode === 'A') { L.drawImage(im, 0, 0, 1280, 720); }
    else L.drawImage(im, 0, 0, 1280, 720);
    // darken the text side so the gold reads at phone size
    const g = L.createLinearGradient(mode === 'A' ? 560 : 0, 0, mode === 'A' ? 1280 : 1280, 0);
    if (mode === 'A') { const r = L.createRadialGradient(960, 520, 40, 960, 520, 420); r.addColorStop(0, 'rgba(10,8,30,.62)'); r.addColorStop(1, 'rgba(10,8,30,0)'); L.fillStyle = r; L.fillRect(0, 0, 1280, 720); }
    else { const g2 = L.createLinearGradient(0, 470, 0, 720); g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,.8)'); L.fillStyle = g2; L.fillRect(0, 0, 1280, 720); }
    const W = (s, sc) => s.length * 6 * sc - sc;
    const T = (s, x, y, col, sc) => { for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,1],[-1,1],[1,-1]]) drawText(L, s, x + dx * sc, y + dy * sc, '#0b0b1e', sc); drawText(L, s, x + sc, y + sc * 1.5, 'rgba(0,0,0,.6)', sc); drawText(L, s, x, y, col, sc); };
    if (mode === 'A') {
      const sc = 11, s = 'CONTINUE?', x = 1280 - 40 - W(s, sc); T(s, x, 440, '#ffd23f', sc);
      const s2 = 'AN 8-BIT STORY', sc2 = 5; T(s2, x + (W(s, sc) - W(s2, sc2)) / 2, 545, '#ffffff', sc2);
    } else {
      const sc = 10, s = 'CONTINUE?'; T(s, (1280 - W(s, sc)) / 2, 560, '#ffd23f', sc);
    }
    return c.toDataURL('image/jpeg', .93);
  }, { data, mode });
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); await b.close();
})();
