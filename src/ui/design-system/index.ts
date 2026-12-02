/** Presentation adapters for the official kit. Existing actions and selectors stay intact. */
export function aplicarDesignSystem(root: HTMLElement): void {
  root.classList.add('kh-ui');
  root.querySelectorAll('.painel, .residencia-topo, .audio-panel').forEach(el => el.classList.add('kh-panel'));
  root.querySelectorAll('h1, h2, h3').forEach(el => el.classList.add('kh-heading'));
  root.querySelectorAll('.sobretitulo, .cerimonia-sobre').forEach(el => el.classList.add('kh-caption'));
  root.querySelectorAll('.lista-botoes').forEach(el => el.classList.add('kh-menu'));
  root.querySelectorAll('.moedas, .renome-chip').forEach(el => el.classList.add('kh-chip'));
  root.querySelectorAll('.cat-loja').forEach(el => el.classList.add('kh-nav'));
  root.querySelectorAll('.liga li').forEach(el => {
    el.classList.add('kh-opponent');
    el.classList.toggle('kh-opponent--locked', el.classList.contains('travado'));
    el.classList.toggle('kh-opponent--champion', el.classList.contains('campeao'));
    el.classList.toggle('kh-opponent--current', !!el.querySelector('.principal'));
  });
  root.querySelectorAll<HTMLButtonElement>('button.botao, button.seta-vila, button.botao-sair').forEach(botao);
}

/** SVG navigation with the original accessible name, event attributes and disabled state. */
function botao(button: HTMLButtonElement): void {
  const action = button.dataset.acao;
  const directional = button.classList.contains('seta-liga') || button.classList.contains('seta-vila')
    || button.classList.contains('botao-sair') || action === 'cat-loja' || action === 'ver-liga' || action === 'rolar';
  const back = button.classList.contains('voltar') || button.classList.contains('botao-sair')
    || (!button.closest('.menu') && !button.classList.contains('principal') && ['vila', 'menu', 'liga', 'ver-residencia'].includes(action ?? ''));
  if (directional || back) {
    const label = button.getAttribute('aria-label') || button.textContent?.trim() || 'Voltar';
    const previous = back || /anterior|esquerda/i.test(label) || button.dataset.dir === '-1';
    button.classList.add('kh-flag');
    button.classList.toggle('kh-flag--back', previous);
    button.setAttribute('aria-label', label); button.title = label;
    if (!button.querySelector('.kh-flag-label')) {
      const span = document.createElement('span');
      span.className = directional ? 'kh-sr-only' : 'kh-flag-label'; span.textContent = button.textContent?.trim() || label;
      button.replaceChildren(span);
    }
    return;
  }
  button.classList.add('kh-btn');
  button.classList.toggle('kh-btn--secondary', !button.classList.contains('principal'));
  button.classList.toggle('kh-btn--gold', button.classList.contains('principal') && ['vila', 'criar', 'confirmar-criacao', 'liga'].includes(action ?? ''));
  button.classList.toggle('kh-btn--small', button.classList.contains('pequeno'));
}
