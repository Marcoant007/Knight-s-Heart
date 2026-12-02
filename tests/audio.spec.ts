import { expect, test, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { AUDIO_CATALOG, CUE_IDS, audioFiles, sceneCues, type AudioCue, type AudioManifest } from '../src/audio/catalog';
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
  // Generated cues need takes to rotate; imported tracks are the author's chosen files.
  for (const id of CUE_IDS) expect(AUDIO_CATALOG[id].variants).toBeGreaterThanOrEqual((AUDIO_CATALOG[id] as AudioCue).arquivos ? 1 : 2);
  for (const asset of manifest.assets) {
    expect(asset.status).toBe('ready');
    expect(asset.author).toBeTruthy();
    if (asset.terceiros) {
      // Third-party material must say so plainly; it is never presented as ElevenLabs output.
      expect((AUDIO_CATALOG[asset.cue] as AudioCue).terceiros, asset.file).toBeTruthy();
      expect(asset.license).toContain('Substituir');
    } else {
      expect(asset.source).toMatch(/^https:\/\/elevenlabs.io\//);
      expect(asset.license).toContain('https://elevenlabs.io/creative-terms');
    }
    const data = readFileSync(`public/audio/${asset.file}`);
    expect(data.length).toBe(asset.bytes);
    expect(createHash('sha256').update(data).digest('hex')).toBe(asset.sha256);
    expect(asset.purpose).toBeTruthy();
  }
  expect(sceneCues('treino')).not.toContain('crowd');
  expect(sceneCues('arena')).toContain('crowd');
  expect(sceneCues('armaria')).toContain('smithy');
  expect(sceneCues('ferraria')).toContain('woodshop');
  // Long tracks are streamed, never decoded whole into the scene cache.
  expect(sceneCues('arena_royal')).not.toContain('musicBattle');
  expect(sceneCues('arena_royal')).not.toContain('crowdBed');
  expect(sceneCues('arena_royal')).toContain('roar');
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

test('impacto usa choque, madeira, metal e grave no mesmo instante e posição', async ({ page }) => {
  await harness(page);
  await unlock(page);
  await page.evaluate(() => window.audioHarness.scene('arena'));
  const result = await page.evaluate(() => {
    const h = window.audioHarness;
    const context = h.contexts[0];
    const before = context.starts.length;
    h.bus.emit('lance_hit', { atacante: 'jogador', golpe: { razao: 1 } as never, ponto: { x: 8, y: 2, z: -4 }, direcao: { x: 0, y: 0, z: 1 } });
    const starts = context.starts.slice(before);
    return { times: starts.map((start) => start.time), offsets: starts.map((start) => start.offset), buffers: starts.map((start) => start.buffer?.duration), panners: context.panners.slice(-4).map((panner) => panner.panningModel) };
  });
  // Four layers at the same instant; in the arena the crowd cheers a beat later.
  expect(result.times).toHaveLength(5);
  expect(new Set(result.times.slice(0, 4)).size).toBe(1);
  expect(result.times[4]).toBeGreaterThan(result.times[0] + 0.2);
  expect(result.offsets).toEqual([0, 0, 0, 0, 0]);
  expect(result.buffers.every((duration) => duration! > 0.2)).toBe(true);
  expect(result.panners).toEqual(['HRTF', 'HRTF', 'HRTF', 'HRTF']);
});

test('cascos só tocam nos contatos; velocidade controla intensidade; variações não repetem', async ({ page }) => {
  await harness(page);
  await unlock(page);
  await page.evaluate(() => window.audioHarness.scene('arena'));
  const result = await page.evaluate(async () => {
    const h = window.audioHarness;
    const context = h.contexts[0];
    const start = context.starts.length;
    // The 15 s gallop bed is continuous; only short hoof takes count as contacts.
    const curtos = () => context.starts.slice(start).filter((s) => (s.buffer?.duration ?? 0) < 5).length;
    for (let i = 0; i < 10; i += 1) h.frame(16, []);
    const withoutContact = curtos();
    h.frame(0, [1]);
    const idle = curtos();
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
    return { added: h.contexts[0].starts.slice(before).filter((s) => (s.buffer?.duration ?? 0) < 5).length, duration: start.buffer?.duration, diagnostics: h.audio.diagnostico() };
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

test('compressor contém um impacto em quatro camadas sem clipping no render offline', async ({ page }) => {
  await harness(page);
  const result = await page.evaluate(async () => {
    const h = window.audioHarness;
    const context = new OfflineAudioContext(2, 44100 * 2, 44100);
    const mixer = h.createAudioMixer(context, h.DEFAULT_AUDIO_SETTINGS);
    for (const [id, level] of [['impact', 0.95], ['wood', 0.45], ['metal', 0.45], ['thud', 0.63]] as const) {
      const cue = h.AUDIO_CATALOG[id];
      const bytes = await (await fetch(`/audio/${h.audioFiles(id)[0]}`)).arrayBuffer();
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

test('gatilhos duplicados viram um só e vinhetas não se empilham', async ({ page }) => {
  await harness(page);
  await unlock(page);
  await page.evaluate(() => window.audioHarness.scene('arena_royal'));
  const result = await page.evaluate(() => {
    const h = window.audioHarness;
    const context = h.contexts[0];
    const conta = (dur: number) => context.starts.filter((s) => Math.abs((s.buffer?.duration ?? 0) - dur) < 0.3).length;
    const compras = context.starts.length;
    h.bus.emit('purchase', { itemId: 'a', preco: 1 });
    h.bus.emit('purchase', { itemId: 'a', preco: 1 });
    const purchase = context.starts.length - compras;
    const vitoriasAntes = conta(8.05) + conta(9.04);
    for (let i = 0; i < 3; i += 1) h.bus.emit('partida_fim', { vitoria: true, empate: false, texto: '' });
    return { purchase, vitorias: conta(8.05) + conta(9.04) - vitoriasAntes };
  });
  expect(result.purchase).toBe(1);
  expect(result.vitorias).toBe(1);
});

test('impacto abafa música e torcida por um instante e depois devolve o volume', async ({ page }) => {
  await harness(page);
  await unlock(page);
  await page.evaluate(() => window.audioHarness.scene('arena_royal'));
  await page.evaluate(() => window.audioHarness.bus.emit('lance_hit', { atacante: 'jogador', golpe: { razao: 1 } as never, ponto: { x: 0, y: 2, z: 0 }, direcao: { x: 0, y: 0, z: 1 } }));
  await expect.poll(() => page.evaluate(() => window.audioHarness.audio.diagnostico().abafos.music!)).toBeLessThan(0.4);
  expect(await page.evaluate(() => window.audioHarness.audio.diagnostico().abafos.ambience!)).toBeLessThan(0.7);
  await expect.poll(() => page.evaluate(() => window.audioHarness.audio.diagnostico().abafos.music!), { timeout: 6000 }).toBeGreaterThan(0.9);
});

test('voz do lojista abafa o ambiente enquanto fala', async ({ page }) => {
  await harness(page);
  await unlock(page);
  await page.evaluate(() => window.audioHarness.bus.emit('merchant_voice', { loja: 'armaria', sequence: 1, state: 'playing', mouthOpen: true }));
  await expect.poll(() => page.evaluate(() => window.audioHarness.audio.diagnostico().abafos.ambience!)).toBeLessThan(0.5);
  await page.evaluate(() => window.audioHarness.bus.emit('merchant_voice', { loja: 'armaria', sequence: 1, state: 'ended', mouthOpen: false }));
  await expect.poll(() => page.evaluate(() => window.audioHarness.audio.diagnostico().abafos.ambience!)).toBeGreaterThan(0.9);
});

test('tema nos menus e batalha na arena, em streaming, sem reiniciar entre telas da arena', async ({ page }) => {
  await harness(page);
  await unlock(page);
  await expect.poll(() => page.evaluate(() => window.audioHarness.audio.diagnostico().musica?.playlist)).toBe('tema');
  await page.evaluate(async () => { await window.audioHarness.scene('arena'); });
  await expect.poll(() => page.evaluate(() => window.audioHarness.audio.diagnostico().musica?.playlist)).toBe('torneio');
  const faixa = await page.evaluate(() => window.audioHarness.audio.diagnostico().musica?.faixa);
  const starts = await page.evaluate(async () => {
    const h = window.audioHarness;
    const antes = h.contexts[0].starts.length;
    await h.scene('arena_royal');
    // Same stand loops: going from the pre-joust screen into the arena restarts nothing.
    return h.contexts[0].starts.slice(antes).filter((s) => s.buffer && s.buffer.duration > 5 && s.buffer.duration < 14).length;
  });
  expect(starts).toBe(0);
  const arena = await page.evaluate(() => window.audioHarness.audio.diagnostico());
  expect(arena.musica?.faixa).toBe(faixa);
  expect(arena.torcida?.playlist).toBe('arena');
  expect(arena.chavesLoop).toEqual(expect.arrayContaining(['arquibancada:0', 'arquibancada:1']));
  await page.evaluate(() => window.audioHarness.scene('vila'));
  const vila = await page.evaluate(() => window.audioHarness.audio.diagnostico());
  await expect.poll(() => page.evaluate(() => window.audioHarness.audio.diagnostico().musica?.playlist)).toBe('tema');
  expect(vila.torcida?.playlist).toBeNull();
});

test('galope acompanha o cavalo e é liberado quando a partida acaba', async ({ page }) => {
  await harness(page);
  await unlock(page);
  await page.evaluate(() => window.audioHarness.scene('arena_royal'));
  const durante = await page.evaluate(() => { const h = window.audioHarness; for (let i = 0; i < 5; i += 1) h.frame(14); return h.audio.diagnostico().chavesLoop; });
  expect(durante).toContain('galope:jogador');
  expect(durante).not.toContain('galope:oponente');
  const depois = await page.evaluate(() => { const h = window.audioHarness; h.idle(); return h.audio.diagnostico().chavesLoop; });
  expect(depois).not.toContain('galope:jogador');
  await page.evaluate(() => window.audioHarness.bus.emit('partida_fim', { vitoria: false, empate: false, texto: '' }));
  expect(await page.evaluate(() => window.audioHarness.audio.diagnostico().musica?.playlist)).toBeNull();
});

test('abertura: música começa na última amostra do grito, sem silêncio, e pular antecipa a música', async ({ page }) => {
  await harness(page);
  await page.evaluate(() => window.audioHarness.audio.reservarAbertura());
  await page.locator('#gesture').click();
  const r = await page.evaluate(async () => {
    const h = window.audioHarness;
    const explosao = (await h.audio.iniciarAbertura())!;
    const starts = h.contexts[0].starts;
    const grito = starts.find((s) => Math.abs((s.buffer?.duration ?? 0) - 2.645) < 0.1)!;
    const tema = starts.find((s) => (s.buffer?.duration ?? 0) > 100)!;
    const diag = h.audio.diagnostico();
    return { explosao, grito: grito.time, tema: tema.time, fimGrito: diag.abertura!.fimGrito, lane: diag.musica?.playlist };
  });
  // The theme is scheduled on the audio clock exactly where the cry stops being audible.
  expect(r.tema).toBeCloseTo(r.explosao, 6);
  expect(r.tema - r.grito).toBeCloseTo(r.fimGrito, 3);
  expect(r.fimGrito).toBeGreaterThan(2.5);
  expect(r.lane).toBeNull();
  const pulo = await page.evaluate(() => {
    const h = window.audioHarness;
    const antes = h.audio.relogio;
    const explosao = h.audio.pularAbertura()!;
    return { antes, explosao };
  });
  expect(pulo.explosao - pulo.antes).toBeLessThan(0.1);
});
