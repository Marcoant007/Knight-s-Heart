# Knight's Heart — Troféus 3D

80 modelos GLB estáticos, criados proceduralmente para o jogo. 16 famílias × 5 graus. Os primeiros cinco temas seguem as ligas visíveis no jogo; os demais são temas sugeridos, não nomes confirmados das ligas.

## Integração

1. Copie a pasta `models/` e `manifest.json` para a pasta pública de assets do jogo.
2. Associe o `index` (1–80) do manifesto ao índice global de cada troféu existente. Se o jogo usa índices iniciando em zero, converta explicitamente. Não altere o progresso já salvo.
3. Carregue os GLB pelo `GLTFLoader` usado pelo projeto. Cada arquivo contém uma cena com malhas agrupadas por material PBR, sem dependências de texturas externas.
4. Todos têm altura total de 1 unidade, base em Y=0, eixo vertical +Y e frente +Z. Ajuste a escala e câmera no visualizador. Use iluminação ambiente/hemisférica e direcional, preferencialmente ambiente de reflexão para metais. Não simplifique as malhas.
5. Para a grade de 80 troféus, reutilize o renderizador existente; carregue modelos sob demanda e mantenha cache. Não crie 80 contextos WebGL. A renderização detalhada pode ser feita somente para o troféu selecionado.

Exemplo (ajuste o caminho à estrutura existente):
```js
const manifest = await fetch('/assets/trophies/manifest.json').then(r => r.json());
const trophy = manifest.trophies.find(t => t.index === trophyIndex);
const gltf = await loader.loadAsync('/assets/trophies/' + trophy.file);
const model = gltf.scene;
model.scale.setScalar(1.0);
scene.add(model);
```

`preview.jpg` é uma folha de contato renderizada a partir das geometrias geradas, apenas para inspeção; não é necessária no jogo. Modelos sem animação. As variações de uma família compartilham seu tema, mas possuem metais, bases e detalhes geométricos distintos. Os GLB foram reabertos e conferidos quanto à altura e validade numérica da geometria; integração e aparência sob a iluminação do jogo ainda não testadas.
