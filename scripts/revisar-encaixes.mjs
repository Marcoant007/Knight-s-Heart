// Dev server required. Captures isolated contexts; never changes the player's save.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import sharp from 'sharp';

const folder = process.argv[2] ?? 'artifacts/captures/encaixes';
fs.mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage();
  await page.route('**/ferramentas/visualizar.html', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8">' }));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:5188/ferramentas/visualizar.html');
  const forms = await page.evaluate(async () => {
    const { ITENS, ELMOS_INICIAIS } = await import('/src/data/equipamentos.ts');
    const seen = new Set();
    return ITENS.filter(i => i.slot === 'elmo' && (i.categoria !== undefined || ELMOS_INICIAIS.includes(i.id))).filter(i => {
      const key = i.elmoDeCorpo ?? JSON.stringify({ ...i.modelo, tinta: undefined, cor: undefined });
      if (seen.has(key)) return false; seen.add(key); return true;
    }).map(i => ({ id: i.id, nome: i.nome }));
  });
  const selection = process.argv.slice(3);
  const armorReview = selection.some(x => x.startsWith('corpo:') || x.startsWith('armadura:'));
  const cases = selection.length ? selection.map(id => id.startsWith('corpo:') ? { corpo: id.slice(6), elmo: 'elmo-cruzado', nome: id.slice(6) } : id.startsWith('armadura:') ? { armadura: id.slice(9), elmo: 'elmo-01-8', nome: id.slice(9) } : { elmo: id, nome: id }) : forms.map(i => ({ elmo: i.id, nome: i.nome }));
  const reports = [], composites = [];
  for (let row = 0; row < cases.length; row++) {
    const { nome, ...options } = cases[row];
    const result = await page.evaluate(async options => (await import('/tests/equipment-review-harness.ts')).revisar(options), options);
    const id = options.armadura ?? options.corpo ?? options.elmo;
    for (const [name, data] of Object.entries(result.images)) {
      const bytes = Buffer.from(data.split(',')[1], 'base64');
      fs.writeFileSync(`${folder}/${id}-${name}.png`, bytes);
    }
    const views = armorReview ? ['frente', 'lado', 'costas', 'interior', 'corpo', 'perfil'] : ['frente', 'lado', 'costas', 'interior'];
    const label = Buffer.from(`<svg width="${views.length * 240}" height="28"><rect width="100%" height="100%" fill="#202328"/><text x="10" y="20" fill="white" font-family="sans-serif" font-size="16">${id} — ${nome}</text></svg>`);
    composites.push({ input: label, left: 0, top: row * 308 });
    for (let col = 0; col < views.length; col++) composites.push({ input: await sharp(Buffer.from(result.images[views[col]].split(',')[1], 'base64')).resize(240, 280).toBuffer(), left: col * 240, top: row * 308 + 28 });
    delete result.images; reports.push(result);
    console.log(JSON.stringify({ id, head: result.head.size, helmet: result.helmet.size, coverage: result.coverage.map(c => c.covered) }));
  }
  const cols = armorReview ? 6 : 4;
  await sharp({ create: { width: cols * 240, height: cases.length * 308, channels: 3, background: '#202328' } }).composite(composites).png().toFile(`${folder}/comparativo.png`);
  fs.writeFileSync(`${folder}/medidas.json`, JSON.stringify(reports, null, 2));
  if (errors.length) throw new Error([...new Set(errors)].join('\n'));
} finally { await browser.close(); }
