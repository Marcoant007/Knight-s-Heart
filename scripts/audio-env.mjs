import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

let config;
async function audioEnv() {
  if (config) return config;
  let local = {};
  for (const name of ['.env', '.env.local']) {
    try { Object.assign(local, parseEnv(await readFile(new URL(`../${name}`, import.meta.url), 'utf8'))); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  config = local;
  return local;
}

/** Read only expected server-side settings; never use a VITE_ prefix for secrets. */
export async function audioApiKey() {
  const local = await audioEnv();
  return local.ELEVENLABS_AUDIO_API_KEY || local.ELEVENLABS_API_KEY || process.env.ELEVENLABS_AUDIO_API_KEY || process.env.ELEVENLABS_API_KEY;
}
export async function audioCreditLimit() {
  const local = await audioEnv();
  return Number(local.AUDIO_MAX_CREDITS ?? process.env.AUDIO_MAX_CREDITS ?? 16000);
}
