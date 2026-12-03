// Baixa modelos gratuitos do Sketchfab direto para assets-raw/models/<categoria>/.
//
// Uso:   node scripts/baixar-sketchfab.mjs <categoria> <uid|link> [uid|link…]
// Ex.:   node scripts/baixar-sketchfab.mjs armaduras 2353f53f8bd04a9ab7b036a007daf7fc
//
// Precisa da chave de API da SUA conta Sketchfab (sketchfab.com/settings/password → "API Token")
// na variável de ambiente SKETCHFAB_TOKEN ou numa linha SKETCHFAB_TOKEN=... do .env.
//   PowerShell:  $env:SKETCHFAB_TOKEN = "sua-chave"
//
// Só aceita licenças que servem para o jogo (CC0 e CC-BY). NC, ND e SA são recusadas.
// O GLB do Sketchfab já traz autor e licença dentro do arquivo: `npm run creditos` os lê.
import fs from 'node:fs';
import path from 'node:path';

const LICENCAS_OK = new Set(['cc0', 'by']);
// A chave também pode ficar no .env da raiz (o git ignora esse arquivo).
if (!process.env.SKETCHFAB_TOKEN && fs.existsSync('.env')) process.loadEnvFile('.env');
const [categoria, ...alvos] = process.argv.slice(2);
const token = process.env.SKETCHFAB_TOKEN;
if (!categoria || alvos.length === 0) {
  console.error('Uso: node scripts/baixar-sketchfab.mjs <categoria> <uid|link> [uid|link…]');
  process.exit(1);
}
if (!token) {
  console.error('Falta a chave: defina SKETCHFAB_TOKEN (sketchfab.com/settings/password → API Token).');
  process.exit(1);
}

const pasta = path.join('assets-raw', 'models', categoria);
fs.mkdirSync(pasta, { recursive: true });

const uidDe = (s) => (s.match(/([0-9a-f]{32})/i) ?? [])[1];
const nomeArquivo = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60);

for (const alvo of alvos) {
  const uid = uidDe(alvo);
  if (!uid) { console.error(`✗ não achei o id em "${alvo}"`); continue; }
  const info = await (await fetch(`https://api.sketchfab.com/v3/models/${uid}`)).json();
  const licenca = info.license?.slug ?? '?';
  const titulo = info.name ?? uid;
  if (!info.isDownloadable) { console.error(`✗ ${titulo}: o autor não liberou download`); continue; }
  if (!LICENCAS_OK.has(licenca)) { console.error(`✗ ${titulo}: licença ${info.license?.label ?? licenca} não serve`); continue; }

  const resp = await fetch(`https://api.sketchfab.com/v3/models/${uid}/download`, { headers: { Authorization: `Token ${token}` } });
  if (!resp.ok) { console.error(`✗ ${titulo}: download recusado (${resp.status}) — confira a chave`); continue; }
  const links = await resp.json();
  const glb = links.glb ?? links.gltf;
  if (!glb?.url) { console.error(`✗ ${titulo}: sem GLB/glTF disponível`); continue; }
  const ext = links.glb ? '.glb' : '.zip';
  let destino = path.join(pasta, nomeArquivo(titulo) + ext);
  const uidJa = (d) => { try { return JSON.parse(fs.readFileSync(d.replace(/\.(glb|zip)$/, '.json'), 'utf8')).uid; } catch { return null; } };
  // Mesmo título de outro autor: o nome do arquivo ganha o começo do id.
  if (fs.existsSync(destino) && uidJa(destino) !== uid) destino = path.join(pasta, `${nomeArquivo(titulo)}_${uid.slice(0, 6)}${ext}`);
  if (fs.existsSync(destino)) { console.log(`= ${titulo}: já baixado (${destino})`); continue; }

  const arq = await fetch(glb.url);
  fs.writeFileSync(destino, Buffer.from(await arq.arrayBuffer()));
  fs.writeFileSync(destino.replace(/\.(glb|zip)$/, '.json'), JSON.stringify({
    title: titulo, author: info.user?.displayName, authorUrl: info.user?.profileUrl,
    license: info.license?.label, source: info.viewerUrl, uid, faces: info.faceCount, baixadoEm: new Date().toISOString().slice(0, 10),
  }, null, 2));
  console.log(`✓ ${titulo} (${(fs.statSync(destino).size / 1e6).toFixed(1)} MB) → ${destino}`);
}
