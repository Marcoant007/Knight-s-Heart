import type { AudioSettings } from '../audio/settings';
import type { AudioSystem } from '../systems/AudioSystem';
import './audio-controls.css';
import { aplicarDesignSystem } from './design-system';
import { icone } from './icones';

/** Always accessible in title, village, shops and a joust. */
export class AudioControls {
  private readonly root = document.createElement('details');
  private readonly outside = (event: PointerEvent) => {
    if (!this.root.contains(event.target as Node)) this.fechar();
  };
  private readonly escape = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && this.root.open) {
      event.preventDefault(); event.stopPropagation(); this.fechar(true);
    }
  };
  private readonly ajustarPainel = () => {
    if (!this.root.open || !this.root.classList.contains('audio-combate')) return;
    const hud = this.root.closest('#hud');
    const panel = this.root.querySelector<HTMLElement>('.audio-panel')!;
    const medidores = [...hud?.querySelectorAll<HTMLElement>('.medidor, .velocimetro') ?? []];
    if (!medidores.length) return;
    const limite = Math.min(...medidores.map(el => el.getBoundingClientRect().top));
    const livre = limite - panel.getBoundingClientRect().top - 12;
    if (livre < 80) { this.fechar(); return; }
    panel.style.setProperty('--audio-altura-livre', `${livre}px`);
  };

  constructor(container: HTMLElement, audio: AudioSystem) {
    this.root.id = 'audio-settings';
    const labels = { master: 'Geral', music: 'Música', sfx: 'Efeitos', ambience: 'Torcida e ambiente', ui: 'Interface', voice: 'Vozes' };
    const settings = audio.configuracao;
    this.root.innerHTML = `<summary aria-label="Configurações de áudio" title="Configurações de áudio"><span data-audio-icone>${icone(settings.muted ? 'silenciar' : 'voz')}</span><span class="audio-rotulo">Áudio</span></summary>
      <div class="audio-panel"><div class="audio-panel-topo"><h2>${icone('voz')} Áudio</h2><button type="button" class="audio-fechar" aria-label="Fechar painel de áudio">${icone('sair')}</button></div>
        <label class="audio-mute"><input type="checkbox" data-audio="muted" ${settings.muted ? 'checked' : ''}> Silenciar tudo</label>
        ${Object.entries(labels).map(([key, label]) => `<label>${label}<output data-volume="${key}">${Math.round(settings[key as keyof typeof labels] * 100)}%</output><input type="range" min="0" max="100" step="1" value="${Math.round(settings[key as keyof typeof labels] * 100)}" data-audio="${key}" aria-label="Volume ${label.toLowerCase()}"></label>`).join('')}
      </div>`;
    // Keep all settings interaction out of combat input, including keyboard shortcuts.
    for (const event of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'keydown', 'keyup']) this.root.addEventListener(event, (e) => e.stopPropagation());
    this.root.addEventListener('input', (event) => {
      const input = event.target as HTMLInputElement;
      const key = input.dataset.audio as keyof AudioSettings | undefined;
      if (!key) return;
      if (key === 'muted') {
        audio.configurar({ muted: input.checked });
        this.root.querySelector('[data-audio-icone]')!.innerHTML = icone(input.checked ? 'silenciar' : 'voz');
      }
      else {
        audio.configurar({ [key]: Number(input.value) / 100 });
        this.root.querySelector<HTMLOutputElement>(`[data-volume="${key}"]`)!.value = `${input.value}%`;
      }
    });
    this.root.querySelector('.audio-fechar')!.addEventListener('click', () => this.fechar(true));
    document.addEventListener('pointerdown', this.outside, true);
    document.addEventListener('keydown', this.escape, true);
    this.root.addEventListener('toggle', this.ajustarPainel);
    window.addEventListener('resize', this.ajustarPainel);
    aplicarDesignSystem(this.root);
    container.appendChild(this.root);
  }

  montar(container: HTMLElement, combate = false): void {
    this.fechar();
    this.root.classList.toggle('audio-combate', combate);
    this.root.querySelector<HTMLElement>('.audio-panel')!.style.removeProperty('--audio-altura-livre');
    if (this.root.parentElement !== container) container.appendChild(this.root);
  }

  fechar(focar = false): void {
    const aberto = this.root.open;
    this.root.open = false;
    if (aberto && focar) this.root.querySelector('summary')!.focus({ preventScroll: true });
  }

  dispose(): void {
    document.removeEventListener('pointerdown', this.outside, true);
    document.removeEventListener('keydown', this.escape, true);
    window.removeEventListener('resize', this.ajustarPainel);
    this.root.remove();
  }
}
