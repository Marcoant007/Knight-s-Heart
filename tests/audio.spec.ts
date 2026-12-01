import { expect, test, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { AUDIO_CATALOG, CUE_IDS, audioFiles, sceneCues, type AudioManifest } from '../src/audio/catalog';
import { crossedContacts, markersFromHeights } from '../src/audio/hoofContacts';
import { sanitizeAudioSettings, DEFAULT_AUDIO_SETTINGS } from '../src/audio/settings';
import type {} from './audio-harness';

const manifest = JSON.parse(readFileSync('public/audio/manifest.json', 'utf8')) as AudioManifest;
async function harness(page: Page): Promise<void> {
  await page.goto('/tests/audio-harness.html');
  await page.waitForFunction(() => !!window.audioHarness);
}
async function unlock(page: Page): Promise<void> {
  await page.locator('#gesture').click();
  await expect.poll(() => page.evaluate(() => window.audioHarness.audio.diagnostico().loops)).toBe(1);
}

test('manifesto identifica arquivos reais, variações e procedência sem arquivos fictícios', () => {
  expect(manifest.assets).toHaveLength(CUE_IDS.flatMap(audioFiles).length);
  expect(new Set(manifest.assets.map((asset) => asset.file)).size).toBe(manifest.assets.length);
  expect(readdirSync('public/audio').filter((file) => file.endsWith('.mp3')).sort()).toEqual(manifest.assets.map((asset) => asset.file).sort());
  for (const id of CUE_IDS) expect(AUDIO_CATALOG[id].variants).toBeGreaterThanOrEqual(2);
  for (const asset of manifest.assets) {
    expect(asset.status).toBe('ready');
    expect(asset.author).toBeTruthy();
    expect(asset.source).toMatch(/^https:\/\/elevenlabs.io\//);
    expect(asset.license).toContain('https://elevenlabs.io/creative-terms');
    const data = readFileSync(`public/audio/${asset.file}`);
    expect(data.length).toBe(asset.bytes);
    expect(createHash('sha256').update(data).digest('hex')).toBe(asset.sha256);
    expect(asset.purpose).toBeTruthy();
  }
  expect(sceneCues('treino')).not.toContain('crowd');
  expect(sceneCues('arena')).toContain('crowd');
  expect(sceneCues('armaria')).toContain('smithy');
  expect(sceneCues('ferraria')).toContain('woodshop');
});

test('contatos acompanham o relógio da animação, inclusive volta do loop e câmera lenta', () => {
  const marks = [{ phase: 0, hoof: 0 }, { phase: 0.25, hoof: 1 }, { phase: 0.5, hoof: 2 }, { phase: 0.75, hoof: 3 }];
  expect(crossedContacts(0.95, 0.1, marks)).toEqual([0]);
  expect(crossedContacts(0.1, 0, marks)).toEqual([]);
  expect(crossedContacts(0.1, 0.8, marks)).toEqual([1, 2, 3]);
  expect(crossedContacts(0.1, 0.08, marks)).toEqual([]);
  expect(crossedContacts(0.1, 1.2, marks)).toEqual([1, 2, 3, 0, 1]);
  expect(markersFromHeights([[1, 0.5, 0, 0, 0.5, 1]])).toEqual([{ phase: 2 / 6, hoof: 0 }]);
  expect(markersFromHeights([[0, 0, 0, 0]])).toEqual([]);
});

test('configuração corrompida é validada e volumes permanecem entre zero e um', () => {
  expect(sanitizeAudioSettings(null)).toEqual(DEFAULT_AUDIO_SETTINGS);
  expect(sanitizeAudioSettings({ master: 9, music: -2, sfx: NaN, ui: '1', muted: true })).toEqual({ ...DEFAULT_AUDIO_SETTINGS, master: 1, music: 0, muted: true });
});

test('todos os MP3 decodificam, têm sinal e duração correspondente ao manifesto', async ({ page }) => {
  await harness(page);
  const results = await page.evaluate(async () => {
    const context = new OfflineAudioContext(2, 44100, 44100);
    const manifest = await (await fetch('/audio/manifest.json')).json() as AudioManifest;
    return Promise.all(manifest.assets.map(async (asset) => {
      const response = await fetch(`/audio/${asset.file}`);
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      let peak = 0;
      let sum = 0;
      for (const sample of buffer.getChannelData(0)) { peak = Math.max(peak, Math.abs(sample)); sum += sample * sample; }
      return { file: asset.file, duration: buffer.duration, target: asset.recommendedSeconds, peak, rms: Math.sqrt(sum / buffer.length) };
    }));
  });
  for (const result of results) {
    expect(Math.abs(result.duration - result.target), result.file).toBeLessThan(0.15);
    expect(result.peak, result.file).toBeGreaterThan(0.005);
    expect(result.rms, result.file).toBeGreaterThan(0.0001);
  }
});

test('autoplay fica bloqueado até gesto e uma retomada negada pode ser tentada novamente', async ({ page }) => {
  await harness(page);
  expect(await page.evaluate(() => window.audioHarness.audio.diagnostico().state)).toBe('locked');
  await page.evaluate(() => window.audioHarness.denyResume());
  await page.locator('#gesture').click();
  expect(await page.evaluate(() => window.audioHarness.audio.diagnostico().voices)).toBe(0);
  await unlock(page);
  expect(await page.evaluate(() => window.audioHarness.contexts.length)).toBe(1);
});

test('cache compartilha buffers e libera sons da cena anterior', async ({ page }) => {
  await harness(page);
  const audioRequests: string[] = [];
  page.on('request', (request) => { if (request.url().endsWith('.mp3')) audioRequests.push(request.url()); });
  await unlock(page);
  await page.evaluate(async () => { await window.audioHarness.scene('arena'); await window.audioHarness.scene('arena'); });
  expect(audioRequests.filter((url) => url.includes('horse_hoof_dirt_01'))).toHaveLength(1);
  const arena = await page.evaluate(() => window.audioHarness.audio.diagnostico());
  expect(arena.buffers).toBeGreaterThan(30);
  await page.evaluate(async () => window.audioHarness.scene('estabulo'));
  await expect.poll(() => page.evaluate(() => window.audioHarness.audio.diagnostico().loops)).toBe(1);
  const stable = await page.evaluate(() => window.audioHarness.audio.diagnostico());
  expect(stable.buffers).toBeLessThan(arena.buffers!);
  expect(stable.missing).toEqual([]);
  expect(stable.bytes).toBeLessThan(arena.bytes!);
});

test('troca rápida de cena cancela respostas antigas e não ressuscita loops', async ({ page }) => {
  await harness(page);
  await unlock(page);
  await page.route('**/audio/amb_arena_*.mp3', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.continue().catch(() => {});
  });
  await page.evaluate(async () => {
    const old = window.audioHarness.scene('arena');
    await window.audioHarness.scene('armaria');
    await old;
  });
  await expect.poll(() => page.evaluate(() => window.audioHarness.audio.diagnostico().loops)).toBe(1);
  const diag = await page.evaluate(() => window.audioHarness.audio.diagnostico());
  expect(diag.scene).toBe('armaria');
  expect(diag.pending).toBe(0);
  expect(diag.buffers).toBe(sceneCues('armaria').flatMap(audioFiles).length);
});

test('impacto usa madeira, metal e grave no mesmo instante e posição', async ({ page }) => {
  await harness(page);
  await unlock(page);
  await page.evaluate(() => window.audioHarness.scene('arena'));
  const result = await page.evaluate(() => {
    const h = window.audioHarness;
    const context = h.contexts[0];
    const before = context.starts.length;
    h.bus.emit('lance_hit', { atacante: 'jogador', golpe: { razao: 1 } as never, ponto: { x: 8, y: 2, z: -4 }, direcao: { x: 0, y: 0, z: 1 } });
    const starts = context.starts.slice(before);
    return { times: starts.map((start) => start.time), offsets: starts.map((start) => start.offset), buffers: starts.map((start) => start.buffer?.duration), panners: context.panners.slice(-3).map((panner) => panner.panningModel) };
  });
  expect(result.times).toHaveLength(3);
  expect(new Set(result.times).size).toBe(1);
  expect(result.offsets).toEqual([0, 0, 0]);
  expect(result.buffers.every((duration) => duration! > 0.2)).toBe(true);
  expect(result.panners).toEqual(['HRTF', 'HRTF', 'HRTF']);
});

test('cascos só tocam nos contatos; velocidade controla intensidade; variações não repetem', async ({ page }) => {
  await harness(page);
  await unlock(page);
  await page.evaluate(() => window.audioHarness.scene('arena'));
  const result = await page.evaluate(async () => {
    const h = window.audioHarness;
    const context = h.contexts[0];
    const start = context.starts.length;
    for (let i = 0; i < 10; i += 1) h.frame(16, []);
    const withoutContact = context.starts.length - start;
    h.frame(0, [1]);
    const idle = context.starts.length - start;
    const buffers: AudioBuffer[] = [];
    const levels: number[] = [];
    const rates: number[] = [];
    for (const speed of [2, 16, 16, 16, 16, 16]) {
      h.frame(speed, [1]);
      buffers.push(context.starts.at(-1)!.buffer!);
      rates.push(context.starts.at(-1)!.rate);
      // AudioParam automation is applied by the audio rendering thread.
      await new Promise((resolve) => setTimeout(resolve, 25));
      levels.push(context.gains.at(-1)!.gain.value);
    }
    return { withoutContact, idle, repeated: buffers.slice(1).some((buffer, index) => buffer === buffers[index]), levels, rates };
  });
  expect(result.withoutContact).toBe(0);
  expect(result.idle).toBe(0);
  expect(result.repeated).toBe(false);
  expect(result.levels[1]).toBeGreaterThan(result.levels[0] * 2);
  expect(result.rates.every((rate) => rate > 0.9 && rate < 1.1)).toBe(true);
});

test('listener segue a câmera e os dois emissores seguem os cavalos', async ({ page }) => {
  await harness(page);
  await unlock(page);
  await page.evaluate(() => {
    const h = window.audioHarness;
    h.camera.position.set(4, 3, -8);
    h.player.position.set(2, 1, 10);
    h.opponent.position.set(-2, 1, -30);
    h.frame(0);
  });
  await expect.poll(() => page.evaluate(() => Math.round(window.audioHarness.contexts[0].listener.positionZ.value))).toBe(-8);
  expect(await page.evaluate(() => window.audioHarness.contexts[0].panners.slice(0, 2).map((panner) => Math.round(panner.positionZ.value)))).toEqual([10, -30]);
});

test('volumes independentes e mute persistem depois de recarregar', async ({ page }) => {
  await harness(page);
  await page.getByLabel('Configurações de áudio').click();
  await page.getByRole('slider', { name: 'Volume efeitos', exact: true }).fill('23');
  await page.getByLabel('Silenciar tudo').check();
  await page.reload();
  await page.waitForFunction(() => !!window.audioHarness);
  await page.getByLabel('Configurações de áudio').click();
  await expect(page.getByRole('slider', { name: 'Volume efeitos', exact: true })).toHaveValue('23');
  await expect(page.getByLabel('Silenciar tudo')).toBeChecked();
  await unlock(page);
  const settings = await page.evaluate(() => ({ settings: window.audioHarness.audio.configuracao, master: window.audioHarness.contexts[0].gains[0].gain.value }));
  expect(settings.settings).toMatchObject({ sfx: 0.23, ambience: 0.6, music: 0.65, muted: true });
  expect(settings.master).toBe(0);
});

test('arquivo ausente não derruba o jogo e fallback fica restrito aos efeitos', async ({ page }) => {
  await harness(page);
  await page.route('**/audio/horse_hoof_dirt_*.mp3', (route) => route.fulfill({ status: 404, body: '' }));
  await unlock(page);
  await page.evaluate(() => window.audioHarness.scene('arena'));
  const result = await page.evaluate(() => {
    const h = window.audioHarness;
    const before = h.contexts[0].starts.length;
    h.frame(12, [1]);
    const start = h.contexts[0].starts.at(-1)!;
    return { added: h.contexts[0].starts.length - before, duration: start.buffer?.duration, diagnostics: h.audio.diagnostico() };
  });
  expect(result.added).toBe(1);
  expect(result.duration).toBeCloseTo(0.16, 2);
  expect(result.diagnostics.missing).toHaveLength(4);
  expect(result.diagnostics.missingCues).toContain('hoof');
});

test('manifesto planejado não faz requisições para arquivos inexistentes', async ({ page }) => {
  await harness(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { version: 1, assets: [{ cue: 'hoof', file: 'horse_hoof_dirt_01.mp3', status: 'planned' }] } }));
  const requests: string[] = [];
  page.on('request', (request) => { if (request.url().endsWith('.mp3')) requests.push(request.url()); });
  await page.locator('#gesture').click();
  await page.evaluate(() => window.audioHarness.audio.destravar());
  await page.evaluate(() => window.audioHarness.scene('arena'));
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => window.audioHarness.audio.diagnostico().loops)).toBe(0);
});

test('compressor contém um impacto em três camadas sem clipping no render offline', async ({ page }) => {
  await harness(page);
  const result = await page.evaluate(async () => {
    const h = window.audioHarness;
    const context = new OfflineAudioContext(2, 44100 * 2, 44100);
    const mixer = h.createAudioMixer(context, h.DEFAULT_AUDIO_SETTINGS);
    for (const [id, level] of [['wood', 0.63], ['metal', 0.585], ['thud', 0.765]] as const) {
      const cue = h.AUDIO_CATALOG[id];
      const bytes = await (await fetch(`/audio/${cue.id}_01.mp3`)).arrayBuffer();
      const source = context.createBufferSource();
      source.buffer = h.prepareBuffer(context, await context.decodeAudioData(bytes), cue);
      const gain = context.createGain(); gain.gain.value = cue.gain * level;
      source.connect(gain).connect(mixer.channels.get('sfx')!);
      source.start(0.05);
    }
    const result = await context.startRendering();
    let peak = 0;
    for (const sample of result.getChannelData(0)) peak = Math.max(peak, Math.abs(sample));
    return { peak, compressorThreshold: mixer.compressor.threshold.value };
  });
  expect(result.peak).toBeGreaterThan(0.05);
  expect(result.peak).toBeLessThan(1);
  expect(result.compressorThreshold).toBeLessThan(0);
});

test('cavalo GLB produz contatos a partir do próprio clipe e congela com dt zero', async ({ page }) => {
  await harness(page);
  const result = await page.evaluate(async () => {
    const horse = await window.audioHarness.horse();
    const contacts: number[] = [];
    for (let i = 0; i < 120; i += 1) { horse.atualizar(1 / 60, 8); contacts.push(...horse.contatosCascos); }
    horse.atualizar(0, 8);
    const stopped = [...horse.contatosCascos];
    horse.dispose();
    return { contacts, stopped };
  });
  expect(result.contacts.length).toBeGreaterThan(10);
  expect(new Set(result.contacts).size).toBe(4);
  expect(result.stopped).toEqual([]);
});

test('dispose interrompe fontes, limpa cache, fecha contexto e remove eventos', async ({ page }) => {
  await harness(page);
  await unlock(page);
  await page.evaluate(() => window.audioHarness.scene('arena'));
  await page.evaluate(() => { window.audioHarness.dispose(); window.audioHarness.bus.emit('purchase', { itemId: 'test', preco: 1 }); });
  await expect.poll(() => page.evaluate(() => window.audioHarness.contexts[0].state)).toBe('closed');
  await page.locator('#gesture').click();
  const result = await page.evaluate(() => ({ contexts: window.audioHarness.contexts.length, diag: window.audioHarness.audio.diagnostico() }));
  expect(result.contexts).toBe(1);
  expect(result.diag).toMatchObject({ voices: 0, buffers: 0, pending: 0 });
});
