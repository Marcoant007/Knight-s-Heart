// Server-side only: never prints the API key or account identifying data.
import { audioApiKey } from './audio-env.mjs';
const key = await audioApiKey();
if (!key) throw new Error('ELEVENLABS_API_KEY ausente.');
try {
  const response = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
    headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(`ElevenLabs HTTP ${response.status}: ${body.detail?.status ?? body.detail?.code ?? 'erro'} — ${body.detail?.message ?? ''}`);
  }
  const data = await response.json();
  console.log(JSON.stringify({ tier: data.tier, used: data.character_count, limit: data.character_limit, remaining: data.character_limit - data.character_count }));
} catch (error) {
  console.error(error.message, error.cause?.code ?? '');
  process.exitCode = 1;
}
