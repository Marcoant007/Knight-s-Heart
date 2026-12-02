import type { AudioSystem } from '../systems/AudioSystem';
import './abertura.css';

const CHAVE_SESSAO = 'knights-heart.abertura-vista';
/** Used only when the audio is unavailable: the visuals keep the same rhythm in silence. */
const GRITO_PADRAO = 2.645;
/** Seconds after the explosion: logo on screen, then the menu is revealed. */
const LOGO_ATE = 2.7;
const SAIDA = 1.1;
const SAIDA_RAPIDA = 0.45;

/** Opening plays once per browser session; `?abertura` forces it, `?semAbertura` (and automated tests) skip it. */
export function deveMostrarAbertura(): boolean {
  const q = new URLSearchParams(location.search);
  if (q.has('abertura')) return true;
  if (q.has('semAbertura') || navigator.webdriver) return false;
  try { return sessionStorage.getItem(CHAVE_SESSAO) !== '1'; } catch { return false; }
}
function marcarVista(): void { try { sessionStorage.setItem(CHAVE_SESSAO, '1'); } catch { /* private mode */ } }

type Fase = 'espera' | 'grito' | 'explosao' | 'saida' | 'fim';
type Particula = { x: number; y: number; vx: number; vy: number; vida: number; max: number; tam: number; tipo: 0 | 1 | 2; fase: number; arrasto: number; gravidade: number };
const CORES: Array<[number, number, number]> = [[255, 206, 110], [255, 118, 38], [222, 196, 160]]; // ouro, brasa, poeira
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const suave = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

function sprite([r, g, b]: [number, number, number]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g2 = c.getContext('2d')!;
  const grad = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(255,255,240,1)`);
  grad.addColorStop(0.18, `rgba(${r},${g},${b},0.95)`);
  grad.addColorStop(0.5, `rgba(${r},${g},${b},0.28)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  g2.fillStyle = grad;
  g2.fillRect(0, 0, 64, 64);
  return c;
}

/**
 * Cinematic opening over the real main menu: dark screen, the cry, the
 * player's own 3D knight emerging as a backlit silhouette, the theme bursting
 * in with the logo, gold sparks, embers, dust and a short camera shake, then
 * the menu. Every beat reads the audio clock, so picture and sound stay locked.
 */
export class Abertura {
  private readonly el = document.createElement('div');
  private readonly app = document.getElementById('app');
  private readonly contraluz = document.createElement('div');
  private readonly canvas = document.createElement('canvas');
  private readonly g = this.canvas.getContext('2d');
  private readonly sprites = CORES.map(sprite);
  private readonly particulas: Particula[] = [];
  private readonly calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private fase: Fase = 'espera';
  private relogio: () => number = () => performance.now() / 1000;
  private inicio = 0;
  private explosao = Infinity;
  private saidaEm = Infinity;
  private duracaoSaida = SAIDA;
  private ultimo = performance.now();
  private acumulado = 0;
  private raf = 0;
  private escala = 1;

  private readonly teclas = (e: KeyboardEvent) => {
    if (this.fase === 'fim') return;
    // The menu underneath must never receive these keys.
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (this.fase === 'espera') { if (e.key === 'Escape') this.pular(); else void this.iniciar(); }
    else if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') this.pular();
  };
  private readonly toque = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('.abertura-pular')) return;
    if (this.fase === 'espera') void this.iniciar();
  };
  private readonly redimensionar = () => {
    this.escala = Math.min(1.5, devicePixelRatio || 1);
    this.canvas.width = Math.round(innerWidth * this.escala);
    this.canvas.height = Math.round(innerHeight * this.escala);
  };

  constructor(private readonly audio: AudioSystem) {
    void this.audio.reservarAbertura();
    this.el.className = 'abertura';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Abertura do jogo');
    this.el.innerHTML = `
      <div class="abertura-flash"></div>
      <div class="abertura-logo" aria-hidden="true">
        <span class="abertura-sobre">Torneios da Coroa</span>
        <strong class="abertura-titulo">Knight's Heart</strong>
        <span class="abertura-filete"></span>
      </div>
      <p class="abertura-convite">Pressione qualquer tecla ou toque para começar</p>
      <button type="button" class="abertura-pular">Pular abertura <span aria-hidden="true">›</span></button>`;
    this.canvas.className = 'abertura-particulas';
    this.el.prepend(this.canvas);
    this.contraluz.className = 'abertura-contraluz';
    document.getElementById('fundo')?.append(this.contraluz);
    this.el.querySelector('.abertura-pular')!.addEventListener('click', () => this.pular());
    this.el.addEventListener('pointerdown', this.toque);
    window.addEventListener('keydown', this.teclas, true);
    window.addEventListener('resize', this.redimensionar);
    this.app?.classList.add('kh-abertura');
    document.getElementById('telas')?.setAttribute('inert', '');
    this.definir(0, 0, 0);
    document.body.append(this.el);
    this.redimensionar();
    this.raf = requestAnimationFrame(this.quadro);
  }

  /** Painting brightness, knight brightness and the golden rim around the silhouette. */
  private definir(fundo: number, cavaleiro: number, aro: number): void {
    const s = this.app?.style;
    s?.setProperty('--ab-fundo', fundo.toFixed(3));
    s?.setProperty('--ab-cav', cavaleiro.toFixed(3));
    s?.setProperty('--ab-aro', aro.toFixed(3));
  }

  private async iniciar(): Promise<void> {
    this.fase = 'grito';
    marcarVista();
    this.el.classList.add('iniciada');
    const explosao = await this.audio.iniciarAbertura();
    if ((this.fase as Fase) !== 'grito') {
      // Skipped while the audio was still starting.
      if (explosao !== null) this.audio.pularAbertura();
      return;
    }
    if (explosao === null) {
      const agora = performance.now() / 1000;
      this.inicio = agora;
      this.explosao = agora + GRITO_PADRAO;
    } else {
      this.relogio = () => this.audio.relogio;
      this.inicio = this.audio.relogio;
      this.explosao = explosao;
    }
  }

  pular(): void {
    if (this.fase === 'saida' || this.fase === 'fim') return;
    marcarVista();
    if (this.fase === 'espera') this.audio.cancelarAbertura();
    else this.audio.pularAbertura();
    this.sair(SAIDA_RAPIDA);
  }

  private explodir(): void {
    this.fase = 'explosao';
    this.el.classList.add('explodiu');
    if (!this.calmo) {
      this.app?.classList.add('kh-tremor');
      window.setTimeout(() => this.app?.classList.remove('kh-tremor'), 700);
    }
    // Burst of gold from the logo.
    const logo = this.el.querySelector('.abertura-logo')!.getBoundingClientRect();
    const cx = logo.left + logo.width / 2 || innerWidth / 2;
    const cy = logo.top + logo.height / 2 || innerHeight * 0.44;
    for (let i = 0; i < (this.calmo ? 50 : 170); i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const vel = 180 + Math.random() * 620;
      this.particulas.push({ x: cx + (Math.random() - 0.5) * 240, y: cy + (Math.random() - 0.5) * 50, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel * 0.6 - 120, vida: 0, max: 1.1 + Math.random() * 1.5, tam: 2 + Math.random() * 4, tipo: Math.random() < 0.8 ? 0 : 1, fase: Math.random() * 6, arrasto: 2.4, gravidade: 140 });
    }
  }

  private sair(duracao: number): void {
    this.fase = 'saida';
    this.duracaoSaida = duracao;
    this.saidaEm = performance.now() / 1000;
    this.el.style.setProperty('--ab-saida', `${duracao}s`);
    this.el.classList.add('saindo');
    this.app?.classList.add('kh-abertura-saida');
    this.app?.classList.remove('kh-tremor');
    document.getElementById('telas')?.removeAttribute('inert');
    this.definir(1, 1, 0);
  }

  private emitir(tipo: 0 | 1 | 2, quantidade: number): void {
    const w = innerWidth;
    const h = innerHeight;
    for (let i = 0; i < quantidade; i += 1) {
      if (tipo === 1) this.particulas.push({ x: Math.random() * w, y: h + 10, vx: (Math.random() - 0.5) * 30, vy: -(50 + Math.random() * 110), vida: 0, max: 2.5 + Math.random() * 3, tam: 1.2 + Math.random() * 2.6, tipo, fase: Math.random() * 6, arrasto: 0.2, gravidade: -8 });
      else if (tipo === 2) this.particulas.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 14, vy: -4 - Math.random() * 8, vida: 0, max: 6 + Math.random() * 6, tam: 14 + Math.random() * 30, tipo, fase: Math.random() * 6, arrasto: 0, gravidade: 0 });
      else this.particulas.push({ x: Math.random() * w, y: -10, vx: (Math.random() - 0.5) * 20, vy: 30 + Math.random() * 50, vida: 0, max: 3 + Math.random() * 3, tam: 1 + Math.random() * 2, tipo, fase: Math.random() * 6, arrasto: 0.3, gravidade: 6 });
    }
  }

  private readonly quadro = (ms: number) => {
    if (this.fase === 'fim') return;
    const dt = Math.min(0.05, (ms - this.ultimo) / 1000);
    this.ultimo = ms;
    const agora = this.relogio();
    let brilho = 1;

    if (this.fase === 'grito' || this.fase === 'explosao') {
      const e = agora - this.explosao;
      if (e < 0) {
        // The cry: from darkness, a warm backlight rises behind the silhouette.
        const p = this.inicio ? clamp((agora - this.inicio) / Math.max(0.1, this.explosao - this.inicio)) : 0;
        this.definir(0.025 * p, 0, 0.95 * Math.pow(p, 1.3));
        this.contraluz.style.opacity = Math.pow(p, 1.5).toFixed(3);
        this.contraluz.style.transform = `scale(${(0.55 + 0.55 * p).toFixed(3)})`;
      } else {
        if (this.fase === 'grito') this.explodir();
        // The theme hits: light floods back, the knight steps out of the shadow.
        this.definir(0.03 + 0.5 * suave(e / 0.9), suave(e / 1.1), 0.95 * (1 - suave(e / 0.8)));
        this.contraluz.style.opacity = (1 - 0.65 * suave(e / 1.5)).toFixed(3);
        if (e > LOGO_ATE) this.sair(SAIDA);
      }
    } else if (this.fase === 'saida') {
      const s = (performance.now() / 1000 - this.saidaEm) / this.duracaoSaida;
      brilho = 1 - clamp(s);
      this.contraluz.style.opacity = (Number(this.contraluz.style.opacity || 0) * 0.9).toFixed(3);
      if (s >= 1) { this.encerrar(); return; }
    }

    // Particles: dust always, embers grow with the cry, glitter falls after the burst.
    this.acumulado += dt;
    const p = this.fase === 'grito' && this.inicio ? clamp((agora - this.inicio) / Math.max(0.1, this.explosao - this.inicio)) : 0;
    const taxaBrasa = this.fase === 'espera' ? 3 : this.fase === 'grito' ? 6 + 46 * p : this.fase === 'explosao' ? 34 : 0;
    const taxaOuro = this.fase === 'explosao' ? 22 : 0;
    const fator = this.calmo ? 0.3 : 1;
    if (Math.random() < taxaBrasa * fator * dt) this.emitir(1, 1 + Math.floor(taxaBrasa * fator * dt));
    if (Math.random() < taxaOuro * fator * dt) this.emitir(0, 1 + Math.floor(taxaOuro * fator * dt));
    if (this.particulas.filter((q) => q.tipo === 2).length < (this.calmo ? 10 : 26) && this.fase !== 'saida') this.emitir(2, 1);
    this.desenhar(dt, brilho);
    this.raf = requestAnimationFrame(this.quadro);
  };

  private desenhar(dt: number, brilho: number): void {
    const g = this.g;
    if (!g) return;
    const k = this.escala;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.globalCompositeOperation = 'lighter';
    for (let i = this.particulas.length - 1; i >= 0; i -= 1) {
      const q = this.particulas[i];
      q.vida += dt;
      if (q.vida >= q.max || q.y < -60 || q.y > innerHeight + 60) { this.particulas.splice(i, 1); continue; }
      const freio = Math.exp(-q.arrasto * dt);
      q.vx *= freio;
      q.vy = q.vy * freio + q.gravidade * dt;
      q.x += (q.vx + (q.tipo === 1 ? Math.sin(q.vida * 2.3 + q.fase) * 18 : 0)) * dt;
      q.y += q.vy * dt;
      const t = q.vida / q.max;
      const entrada = clamp(q.vida / (q.tipo === 2 ? 1.5 : 0.12));
      let a = entrada * (1 - t) * brilho;
      if (q.tipo === 1) a *= 0.65 + 0.35 * Math.sin(q.vida * 18 + q.fase);
      if (q.tipo === 2) a *= 0.09;
      if (a <= 0.004) continue;
      g.globalAlpha = Math.min(1, a);
      const r = q.tam * k * (q.tipo === 2 ? 1 : 3);
      g.drawImage(this.sprites[q.tipo], q.x * k - r, q.y * k - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
  }

  private encerrar(): void {
    this.fase = 'fim';
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.teclas, true);
    window.removeEventListener('resize', this.redimensionar);
    this.el.remove();
    this.contraluz.remove();
    this.app?.classList.remove('kh-abertura', 'kh-tremor');
    for (const v of ['--ab-fundo', '--ab-cav', '--ab-aro']) this.app?.style.removeProperty(v);
    window.setTimeout(() => this.app?.classList.remove('kh-abertura-saida'), 1000);
    document.getElementById('telas')?.removeAttribute('inert');
    document.querySelector<HTMLButtonElement>('#telas button.principal')?.focus({ preventScroll: true });
  }

  dispose(): void { if (this.fase !== 'fim') this.encerrar(); }
}
