import type { AudioSettings } from '../audio/settings';
import type { AudioSystem } from '../systems/AudioSystem';
import './audio-controls.css';
import { aplicarDesignSystem } from './design-system';

/** Always accessible in title, village, shops and a joust. */
export class AudioControls {
  private readonly root = document.createElement('details');

  constructor(container: HTMLElement, audio: AudioSystem) {
    this.root.id = 'audio-settings';
    const labels = { master: 'Geral', music: 'Música', sfx: 'Efeitos', ambience: 'Torcida e ambiente', ui: 'Interface', voice: 'Vozes' };
    const settings = audio.configuracao;
    this.root.innerHTML = `<summary aria-label="Configurações de áudio">Áudio</summary>
      <div class="audio-panel"><strong>Áudio</strong>
        <label class="audio-mute"><input type="checkbox" data-audio="muted" ${settings.muted ? 'checked' : ''}> Silenciar tudo</label>
        ${Object.entries(labels).map(([key, label]) => `<label>${label}<output data-volume="${key}">${Math.round(settings[key as keyof typeof labels] * 100)}%</output><input type="range" min="0" max="100" step="1" value="${Math.round(settings[key as keyof typeof labels] * 100)}" data-audio="${key}" aria-label="Volume ${label.toLowerCase()}"></label>`).join('')}
      </div>`;
    // Keep all settings interaction out of combat input, including keyboard shortcuts.
    for (const event of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'keydown', 'keyup']) this.root.addEventListener(event, (e) => e.stopPropagation());
    this.root.addEventListener('input', (event) => {
      const input = event.target as HTMLInputElement;
      const key = input.dataset.audio as keyof AudioSettings | undefined;
      if (!key) return;
      if (key === 'muted') audio.configurar({ muted: input.checked });
      else {
        audio.configurar({ [key]: Number(input.value) / 100 });
        this.root.querySelector<HTMLOutputElement>(`[data-volume="${key}"]`)!.value = `${input.value}%`;
      }
    });
    aplicarDesignSystem(this.root);
    container.appendChild(this.root);
  }

  dispose(): void { this.root.remove(); }
}
