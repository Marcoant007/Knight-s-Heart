import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { audioApiKey } from './audio-env.mjs';
import { MERCHANT_IDS, MERCHANT_LINES, MERCHANT_VOICES, merchantVoiceFile } from '../src/audio/merchantCatalog.ts';
const root = new URL('../public/audio/voices/', import.meta.url);
await mkdir(root, { recursive: true });
const path = new URL('manifest.json', root);
let old = { assets: [] };
try { old = JSON.parse(await readFile(path, 'utf8')); } catch { /* First generation. */ }
const assets = MERCHANT_IDS.flatMap((loja) => MERCHANT_LINES.map((line) => ({
  ...old.assets.find((a) => a.file === merchantVoiceFile(loja, line)),
  loja, line, file: merchantVoiceFile(loja, line), text: MERCHANT_VOICES[loja].lines[line],
  language: 'en',
  status: old.assets.find((a) => a.file === merchantVoiceFile(loja, line))?.status ?? 'planned',
})));
for (const asset of assets) {
  if (asset.status !== 'ready') continue;
  try {
    const data = await readFile(new URL(asset.file, root));
    if (createHash('sha256').update(data).digest('hex') !== asset.sha256 || old.assets.find((a) => a.file === asset.file)?.text !== asset.text) asset.status = 'planned';
  } catch { asset.status = 'planned'; }
}
const save = () => writeFile(path, `${JSON.stringify({ version: 1, assets }, null, 2)}\n`);
await save();
if (!process.argv.includes('--generate')) { console.log(`${assets.filter((a) => a.status === 'ready').length}/${assets.length} vozes prontas.`); process.exit(0); }
const key = await audioApiKey();
if (!key) throw new Error('Chave ElevenLabs ausente.');
const headers = { 'xi-api-key': key, 'Content-Type': 'application/json' };
const response = await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers, signal: AbortSignal.timeout(20000) });
if (!response.ok) throw new Error(`Saldo: HTTP ${response.status}`);
const subscription = await response.json();
let available = subscription.character_limit - subscription.character_count;
const maxCredits = 5000;
let spent = 0;
for (const asset of assets) {
  if (asset.status === 'ready') continue;
  const reserve = asset.text.length * 2;
  if (reserve > available || spent + reserve > maxCredits) throw new Error('Limite de créditos atingido; manifesto parcial salvo.');
  const voice = MERCHANT_VOICES[asset.loja];
  console.log(`Gerando ${asset.file} — ${voice.voiceName}...`);
  const result = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice.voiceId}?output_format=mp3_44100_128`, {
    method: 'POST', headers, signal: AbortSignal.timeout(120000),
    body: JSON.stringify({ text: asset.text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.28, use_speaker_boost: true, speed: 1.02 } }),
  });
  if (!result.ok) {
    const error = await result.json().catch(() => ({}));
    throw new Error(`Voz: HTTP ${result.status} — ${error.detail?.message ?? error.detail?.status ?? 'erro'}`);
  }
  const data = Buffer.from(await result.arrayBuffer());
  if (!result.headers.get('content-type')?.includes('audio/') || data.length < 512) throw new Error('Resposta de áudio inválida.');
  await writeFile(new URL(`${asset.file}.part`, root), data);
  await rename(new URL(`${asset.file}.part`, root), new URL(asset.file, root));
  const cost = Number(result.headers.get('character-cost') ?? asset.text.length);
  spent += cost; available -= cost;
  Object.assign(asset, { status: 'ready', sha256: createHash('sha256').update(data).digest('hex'), bytes: data.length,
    creditCost: cost, voiceId: voice.voiceId, voiceName: voice.voiceName, model: 'eleven_multilingual_v2',
    generatedAt: new Date().toISOString(), subscriptionTier: subscription.tier,
    author: "Knight's Heart — texto original; voz sintética ElevenLabs",
    source: 'https://elevenlabs.io/docs/api-reference/text-to-speech/convert',
    license: 'ElevenLabs; uso sujeito ao contrato e plano de geração. https://elevenlabs.io/terms-of-use',
  });
  await save();
  console.log(`Salvo ${data.length} bytes; ${cost} créditos.`);
}
console.log(`Vozes: ${assets.filter((a) => a.status === 'ready').length}/${assets.length}; ${spent} créditos.`);
