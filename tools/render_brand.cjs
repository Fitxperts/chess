// Иконки и картинка для ссылок в стиле «ночная доска»: public/icon.svg → icon-192/512.png, bot-avatar.png; og.png.
// Запуск: node tools/render_brand.cjs (нужен playwright). Шрифты — свои, из public/fonts.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const svg = fs.readFileSync(path.join(ROOT, 'public/icon.svg'), 'utf8');
const font = f => 'data:font/woff2;base64,' + fs.readFileSync(path.join(ROOT, 'public/fonts', f)).toString('base64');
const FACES = `@font-face{font-family:Onest;font-weight:100 900;src:url(${font('onest-cyrillic-wght-normal.woff2')});unicode-range:U+0400-045F}
@font-face{font-family:Onest;font-weight:100 900;src:url(${font('onest-latin-wght-normal.woff2')});unicode-range:U+0000-00FF,U+2000-206F}
@font-face{font-family:Unbounded;font-weight:200 900;src:url(${font('unbounded-cyrillic-wght-normal.woff2')});unicode-range:U+0400-045F}
@font-face{font-family:Unbounded;font-weight:200 900;src:url(${font('unbounded-latin-wght-normal.woff2')});unicode-range:U+0000-00FF,U+2000-206F}`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [name, size, round] of [['icon-192.png', 192, true], ['icon-512.png', 512, true], ['icon-maskable.png', 512, false], ['../docs/brand/bot-avatar.png', 640, false]]) {
    const s = round ? svg : svg.replace('rx="22"', 'rx="0"');   // аватар Telegram сам обрезает в круг
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:transparent">${s.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
    await p.screenshot({ path: path.join(ROOT, 'public', name), omitBackground: true });
  }
  let board = '';
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) board += `<i class="${(r + f) % 2 ? 'd' : 'l'}${r === 3 && f === 4 ? ' g' : ''}"></i>`;
  await p.setViewportSize({ width: 1200, height: 630 });
  await p.setContent(`<html><head><style>${FACES}
    body{margin:0;width:1200px;height:630px;background:radial-gradient(110% 90% at 85% 0%,#1E2A4D,#0C1222 60%);color:#EDE6D6;font-family:Onest;display:flex;align-items:center;gap:64px;padding:0 80px;box-sizing:border-box;overflow:hidden}
    .bd{position:relative;width:400px;height:400px;display:grid;grid-template-columns:repeat(8,1fr);border-radius:18px;overflow:hidden;box-shadow:0 30px 80px -30px #000,0 0 0 1px #26324F;flex:0 0 auto}
    .bd i.l{background:#C9D2EA}.bd i.d{background:#6E7FB0}.bd i.g{background:#9DB0FF;box-shadow:inset 0 0 0 6px #EDE6D6}
    .bd svg{position:absolute;left:115px;top:115px;width:170px;height:170px;filter:drop-shadow(0 18px 30px rgba(0,0,0,.55))}
    h1{font-family:Unbounded;font-weight:700;font-size:84px;letter-spacing:-2px;margin:0 0 18px;line-height:1}
    p{font-size:30px;line-height:1.35;color:#C3C9DA;margin:0 0 30px;max-width:560px}
    .t{display:flex;gap:12px;flex-wrap:wrap}.t span{border:1px solid #2C3A63;background:#131B30;border-radius:999px;padding:9px 18px;font-size:22px;color:#9DB0FF}
  </style></head><body><div class="bd">${board}${svg}</div><div><h1>Вслепую</h1><p>Шахматы без доски — в голове. От координат до партии с движком голосом.</p>
  <div class="t"><span>5000+ задач</span><span>RU · EN · UZ</span><span>бесплатно</span></div></div></body></html>`);
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(ROOT, 'public/og.png') });
  await b.close();
})();
