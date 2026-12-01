// Regenera assets-raw/CREDITS.md lendo os metadados que o Sketchfab grava
// dentro de cada .glb (asset.extras: title, author, license, source).
// Uso: npm run creditos
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('assets-raw/models');
const OUT = path.resolve('assets-raw/CREDITS.md');
const RESTRICTED = /(-ND|-NC)/i;

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function readGltfJson(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const header = Buffer.alloc(20);
    fs.readSync(fd, header, 0, 20, 0);
    if (header.toString('ascii', 0, 4) !== 'glTF') return null;
    const length = header.readUInt32LE(12);
    const json = Buffer.alloc(length);
    fs.readSync(fd, json, 0, length, 20);
    return JSON.parse(json.toString('utf8'));
  } finally {
    fs.closeSync(fd);
  }
}

const clean = (value) => String(value ?? '').replace(/\|/g, '/').trim();
const stripUrl = (value) => clean(value).replace(/\s*\(https?:[^)]*\)/, '');
const urlOf = (value) => (/\((https?:[^)]*)\)/.exec(value ?? '') ?? [])[1] ?? '';

const rows = [];
for (const file of walk(ROOT).filter((f) => f.toLowerCase().endsWith('.glb')).sort()) {
  const json = readGltfJson(file);
  const extras = json?.asset?.extras ?? {};
  const license = stripUrl(extras.license) || 'desconhecida';
  const restricted = RESTRICTED.test(license);
  const rel = path.relative(ROOT, file).split(path.sep);
  rows.push({
    file: rel.at(-1),
    folder: rel.slice(0, -1).join('/'),
    title: clean(extras.title) || '—',
    author: stripUrl(extras.author) || '—',
    authorUrl: urlOf(extras.author),
    license: restricted ? `⚠️ ${license}` : license,
    licenseUrl: urlOf(extras.license),
    source: clean(extras.source),
  });
}

const link = (text, url) => (url ? `[${text}](${url})` : text);
const lines = [
  '# Créditos dos modelos 3D',
  '',
  'Gerado automaticamente por `npm run creditos` a partir dos metadados de cada `.glb`.',
  'Rode de novo sempre que adicionar ou remover um modelo.',
  '',
  '- **CC-BY**: pode usar e modificar, mas o crédito ao autor é obrigatório (tela de créditos do jogo).',
  '- **CC0**: domínio público, crédito opcional (damos mesmo assim).',
  '- ⚠️ **ND** (proíbe modificar) ou **NC** (proíbe uso comercial): não usar no jogo.',
  '  Ficam em `assets-raw/models/_descartados/`.',
  '',
  '| Arquivo | Pasta | Título | Autor | Licença | Link |',
  '|---|---|---|---|---|---|',
  ...rows.map(
    (r) =>
      `| \`${r.file}\` | ${r.folder} | ${r.title} | ${link(r.author, r.authorUrl)} | ${link(r.license, r.licenseUrl)} | ${r.source ? link('Sketchfab', r.source) : '—'} |`,
  ),
  '',
];
fs.writeFileSync(OUT, lines.join('\n'), 'utf8');
console.log(`CREDITS.md: ${rows.length} modelos, ${rows.filter((r) => r.license.startsWith('⚠️')).length} com restrição.`);
