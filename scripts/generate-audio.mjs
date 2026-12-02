import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { AUDIO_CATALOG, CUE_IDS, audioFiles, fileSeconds } from '../src/audio/catalog.ts';
import { audioApiKey, audioCreditLimit } from './audio-env.mjs';

// This script alone uses the secret. Neither Vite nor the game calls ElevenLabs.
const root = fileURLToPath(new URL('../public/audio/', import.meta.url));
const manifestPath = `${root}/manifest.json`;
const key = await audioApiKey();
const generate = process.argv.includes('--generate');
const maxCredits = await audioCreditLimit();
const only = process.argv.find((arg) => arg.startsWith('--cue='))?.slice(6);
if (!Number.isFinite(maxCredits) || maxCredits < 0) throw new Error('AUDIO_MAX_CREDITS precisa ser um número positivo.');
if (only && !CUE_IDS.includes(only)) throw new Error('Cue desconhecido; consulte src/audio/catalog.ts.');
await mkdir(root, { recursive: true });
let old = { assets: [] };
try { old = JSON.parse(await readFile(manifestPath, 'utf8')); } catch { /* First run. */ }
const assets = CUE_IDS.flatMap((id) => audioFiles(id).map((file) => ({
  ...old.assets.find((entry) => entry.file === file), file, cue: id,
  recommendedSeconds: fileSeconds(id, file),
  purpose: AUDIO_CATALOG[id].purpose, prompt: AUDIO_CATALOG[id].prompt,
  channel: AUDIO_CATALOG[id].channel, loop: AUDIO_CATALOG[id].loop,
  status: old.assets.find((entry) => entry.file === file)?.status ?? 'planned',
})));
// Reconcile the manifest against disk, including the non-chargeable inventory command.
for (const asset of assets) {
  if (asset.status !== 'ready') continue;
  try {
    const data = await readFile(`${root}/${asset.file}`);
    if (data.length < 512 || data.length !== asset.bytes || createHash('sha256').update(data).digest('hex') !== asset.sha256) asset.status = 'planned';
  } catch { asset.status = 'planned'; }
}
// Imported cues (made by hand in ElevenLabs, see `arquivos` in the catalog) are never
// generated here: a file on disk is hashed and registered with its provenance.
for (const asset of assets) {
  const cue = AUDIO_CATALOG[asset.cue];
  if (!cue.arquivos || asset.status === 'ready') continue;
  try {
    const data = await readFile(`${root}/${asset.file}`);
    if (cue.terceiros) {
      Object.assign(asset, {
        status: 'ready', bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), generatedAt: new Date().toISOString(),
        author: cue.terceiros.autor, source: cue.terceiros.fonte, license: cue.terceiros.licenca, terceiros: true, requestId: null, creditCost: null,
      });
      console.warn(`ATENÇÃO: ${asset.file} é material de terceiros sem licença. Substitua antes de publicar.`);
      continue;
    }
    Object.assign(asset, {
      status: 'ready', bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'),
      generatedAt: new Date().toISOString(), author: "Knight's Heart — gerado pelo autor no ElevenLabs e importado",
      source: cue.channel === 'music' ? 'https://elevenlabs.io/music' : 'https://elevenlabs.io/sound-effects',
      license: 'ElevenLabs; sujeito ao contrato e ao plano de geração. https://elevenlabs.io/creative-terms',
      requestId: null, creditCost: null,
    });
  } catch { /* still missing on disk */ }
}
async function save() {
  await writeFile(manifestPath, `${JSON.stringify({ version: 1, assets }, null, 2)}\n`);
}
await save();
if (!generate) {
  console.log(`${assets.length} arquivos no manifesto. Use --generate para gerar apenas os ausentes.`);
  process.exit(0);
}
if (!key) throw new Error('ELEVENLABS_API_KEY ausente.');
const headers = { 'xi-api-key': key, 'Content-Type': 'application/json' };
const sub = await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers, signal: AbortSignal.timeout(20000) });
if (!sub.ok) throw new Error(`Consulta de créditos: HTTP ${sub.status}`);
const subscription = await sub.json();
let remaining = subscription.character_limit - subscription.character_count;
let spent = 0;
console.log(`Plano ${subscription.tier}; ${remaining} créditos disponíveis; limite desta execução ${maxCredits}.`);
for (const asset of assets) {
  if (only && asset.cue !== only) continue;
  if (asset.status === 'ready') continue;
  const cue = AUDIO_CATALOG[asset.cue];
  if (cue.arquivos) { console.log(`${asset.file} é importado: coloque o arquivo em public/audio/.`); continue; }
  // Conservative upper bound of 100 credits/second; never enable usage overages.
  const reserve = Math.ceil(cue.seconds * 100);
  if (reserve > remaining || spent + reserve > maxCredits) throw new Error(`Limite de créditos antes de ${asset.file}; manifesto parcial salvo.`);
  console.log(`Gerando ${asset.file} (${cue.seconds}s)...`);
  const response = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
    method: 'POST', headers, signal: AbortSignal.timeout(120000),
    body: JSON.stringify({ text: `${cue.prompt} Original sound for Knight's Heart. No electronic tones or synthetic game beeps.`, duration_seconds: cue.seconds, loop: cue.loop, prompt_influence: 0.45, model_id: 'eleven_text_to_sound_v2' }),
  });
  if (!response.ok) {
    // Do not retry chargeable requests automatically.
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`Geração de ${asset.file}: HTTP ${response.status} ${detail}`);
  }
  const data = Buffer.from(await response.arrayBuffer());
  if (!response.headers.get('content-type')?.includes('audio/') || data.length < 512) throw new Error(`Resposta de áudio inválida para ${asset.file}`);
  await writeFile(`${root}/${asset.file}.part`, data);
  await rename(`${root}/${asset.file}.part`, `${root}/${asset.file}`);
  const cost = Number(response.headers.get('character-cost') ?? reserve);
  spent += cost;
  remaining -= cost;
  Object.assign(asset, {
    status: 'ready', bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'),
    generatedAt: new Date().toISOString(), author: "Knight's Heart — direção sonora por prompts; geração ElevenLabs",
    source: 'https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert',
    license: 'ElevenLabs Sound Effects; sujeito ao contrato e ao plano de geração. https://elevenlabs.io/creative-terms',
    subscriptionTier: subscription.tier, requestId: response.headers.get('request-id'), creditCost: cost,
  });
  await save();
  console.log(`Salvo (${data.length} bytes; ${cost} créditos; total ${spent}).`);
}
console.log(`Concluído: ${assets.filter((a) => a.status === 'ready').length}/${assets.length}; ${spent} créditos nesta execução.`);
