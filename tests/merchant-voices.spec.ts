import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { MERCHANT_IDS, MERCHANT_LINES, MERCHANT_VOICES, type MerchantVoiceManifest } from '../src/audio/merchantCatalog';
import type {} from './audio-harness';
import { MerchantSpeechPolicy } from '../src/ui/MerchantSpeechPolicy';

test('as 12 vozes em inglês e os quatro sprites são reais e têm procedência', async () => {
  const manifest = JSON.parse(readFileSync('public/audio/voices/manifest.json', 'utf8')) as MerchantVoiceManifest;
  expect(manifest.assets).toHaveLength(MERCHANT_IDS.length * MERCHANT_LINES.length);
  expect(new Set(MERCHANT_IDS.map((id) => MERCHANT_VOICES[id].voiceId)).size).toBe(4);
  for (const asset of manifest.assets) {
    expect(asset.status).toBe('ready');
    expect(asset.file).toMatch(/_en\.mp3$/);
    expect(asset.text).toBe(MERCHANT_VOICES[asset.loja].lines[asset.line]);
    expect(asset.text).toBeTruthy();
    const bytes = readFileSync(`public/audio/voices/${asset.file}`);
    expect(bytes.length).toBe(asset.bytes);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(asset.sha256);
  }
  for (const id of MERCHANT_IDS) {
    const file = `public/ui/lojistas/expressoes/${id}.webp`;
    const info = await sharp(file).metadata();
    expect(info).toMatchObject({ width: 1024, height: 512, hasAlpha: true });
    const left = await sharp(file).extract({ left: 0, top: 0, width: 512, height: 512 }).raw().toBuffer();
    const right = await sharp(file).extract({ left: 512, top: 0, width: 512, height: 512 }).raw().toBuffer();
    expect(left.equals(right)).toBe(false);
  }
});

test('saudações e tentativas sem dinheiro não se repetem a cada clique ou reentrada', () => {
  const policy = new MerchantSpeechPolicy();
  expect(policy.allow('estabulo', 'saudacao', 0)).toBe(true);
  expect(policy.allow('estabulo', 'saudacao', 10_000)).toBe(false);
  expect(policy.allow('armaria', 'saudacao', 1000)).toBe(false);
  expect(policy.allow('estabulo', 'sem_moedas', 8000)).toBe(true);
  expect(policy.allow('estabulo', 'sem_moedas', 9000)).toBe(false);
  expect(policy.allow('estabulo', 'sem_moedas', 28_000)).toBe(true);
  expect(policy.allow('estabulo', 'saudacao', 90_000)).toBe(true);
});

test('compra pode responder à saudação, mas compras seguidas respeitam o intervalo', () => {
  const policy = new MerchantSpeechPolicy();
  expect(policy.allow('armaria', 'saudacao', 0)).toBe(true);
  expect(policy.allow('armaria', 'compra', 500)).toBe(true);
  expect(policy.allow('armaria', 'compra', 1000)).toBe(false);
  expect(policy.allow('armaria', 'compra', 10_500)).toBe(true);
});

test('todos os jargões decodificam como voz audível', async ({ page }) => {
  await page.goto('/tests/audio-harness.html');
  const results = await page.evaluate(async () => {
    const context = new OfflineAudioContext(2, 44100, 44100);
    const manifest = await (await fetch('/audio/voices/manifest.json')).json() as MerchantVoiceManifest;
    return Promise.all(manifest.assets.map(async (asset) => {
      const buffer = await context.decodeAudioData(await (await fetch(`/audio/voices/${asset.file}`)).arrayBuffer());
      let sum = 0;
      for (const sample of buffer.getChannelData(0)) sum += sample * sample;
      return { file: asset.file, seconds: buffer.duration, rms: Math.sqrt(sum / buffer.length) };
    }));
  });
  for (const result of results) {
    expect(result.seconds, result.file).toBeGreaterThan(1);
    expect(result.seconds, result.file).toBeLessThan(12);
    expect(result.rms, result.file).toBeGreaterThan(0.002);
  }
});

test('só a última fala toca e a troca de cena libera a voz e os buffers', async ({ page }) => {
  await page.goto('/tests/audio-harness.html');
  await page.waitForFunction(() => !!window.audioHarness);
  await page.locator('#gesture').click();
  await page.evaluate(() => window.audioHarness.scene('estabulo'));
  await expect.poll(() => page.evaluate(() => window.audioHarness.audio.diagnostico().merchantVoice?.pending)).toBe(0);
  const result = await page.evaluate(async () => {
    const h = window.audioHarness;
    const played: number[] = [];
    const off = h.bus.on('merchant_voice', (event) => { if (event.state === 'playing') played.push(event.sequence); });
    h.bus.emit('merchant_speech', { loja: 'estabulo', line: 'saudacao', sequence: 1 });
    h.bus.emit('merchant_speech', { loja: 'estabulo', line: 'compra', sequence: 2 });
    await new Promise((resolve) => setTimeout(resolve, 150));
    const active = h.audio.diagnostico().merchantVoice?.active;
    await h.scene('titulo');
    off();
    return { played, active, after: h.audio.diagnostico().merchantVoice };
  });
  expect(result.active).toBe(true);
  expect(result.played).toContain(2);
  expect(result.played).not.toContain(1);
  expect(result.after).toEqual({ active: false, buffers: 0, pending: 0 });
});
