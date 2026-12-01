Você vai continuar o trabalho de arte 3D do jogo **Knight's Heart** (justa medieval em Three.js + TypeScript + Vite) neste repositório. Trabalhe sozinho: o dono do projeto é iniciante e não vai revisar passo a passo. Só pare para perguntar se for gastar créditos além do que está descrito aqui ou se algo der errado de um jeito que você não consiga resolver.

## Antes de começar
- Leia `CLAUDE.md` (guia do projeto) e o fim de `artifacts/game-progress.md` (o que já foi feito).
- Textos do jogo e mensagens para o dono: **português do Brasil**, simples.
- Não mexa no código de áudio (`src/audio/`, `src/systems/AudioSystem.ts`) a menos que seja pedido.
- O jogo é original: nada de nome, arte ou visual de *Rival Knights*. Oponentes têm nomes ingleses masculinos. O cavaleiro sempre usa elmo (nunca mostrar rosto).

## Como a loja funciona hoje
- `src/data/catalogo.ts`: cada slot (elmo, escudo, lança, armadura) tem **16 formas**. Cada categoria de liga (16) vende 8 itens = uma janela de 8 formas que anda com as ligas. Item = forma + acabamento (cor/metal da categoria).
- Para uma forma virar 3D, preencha `glb: { caminho, escala, rotY, posicao }` nela (pode usar `python scripts/ligar-forma.py "<Nome>" models/<pasta>/<arquivo>.glb <escala> <rotY: 0|-90|90|180> [y]`). O metal é tingido pela categoria automaticamente (`tinta`, em `src/assets/Assets.ts`).
- **Os 16 elmos já estão prontos em 3D.** Escudos, lanças e armaduras ainda são provisórios.

## Linha de produção (a mesma usada nos elmos)
1. **Imagem:** gere com sua ferramenta de imagem e salve em `assets-raw/models/<escudos|lancas>/<forma-sem-acento>.png`. Regras: uma peça só, inteira, ~80% do quadro, fundo cinza claro liso, sem sombra no chão, luz de estúdio uniforme, estilo realista de modelo 3D de jogo, 1024×1024, sem texto/logo/pessoas, todas no mesmo estilo, design original. Escudos: vistos **exatamente de frente**, com a frente **LISA de uma cor só** (o jogo pinta o brasão). Lanças: deitadas na horizontal, ponta para a direita. Veja o lote dos elmos em `scripts/prompts-formas/elmos.txt` como modelo.
2. **Revise o lote:** `node scripts/folha-contato.mjs <saida.png> <pasta>` junta as imagens numa grade.
3. **3D no Tripo (MCP `tripo`):** `tripo_create_image_upload_grant` → PUT do arquivo com os headers exigidos → `tripo_image_to_model` com `family: "hd"`, `model_version: "v3.1-20260211"`, `texture: true`, `pbr: true`, `texture_quality: "standard"`, `face_limit: 30000` e uma `idempotency_key` estável por peça (ex.: `kh-escudo-tarja-v1`). Depois `tripo_get_model_task` até `success` e `tripo_get_model_asset` para pegar o `model_url` (GLB).
   - **A conta só roda 3 gerações ao mesmo tempo.** Envie no máximo 3 e espere terminar. Envio acima do limite vira um registro "admitting" que fica preso 30 min e expira sem rodar; nesse caso não reenvie com chave nova antes de ele expirar (use `tripo_list_active_model_tasks` para conferir).
   - Cada geração gasta créditos. Faça **um piloto** (1 peça até aparecer certa no jogo) antes do lote.
4. **Otimizar:** `node scripts/extrair-peca.mjs <bruto.glb> public/models/<pasta>/<forma>.glb --materiais "." --textura 1024 --simplificar 0.3 --limpar` (o `--limpar` tira lascas soltas). Guarde o bruto em `assets-raw/models/<pasta>/tripo/` (não vai para o git nem para o jogo). Para elmos existe `bash scripts/processar-elmo.sh <nome> "<model_url>"`, que faz baixar + otimizar + fotografar; crie o equivalente para escudos e lanças.
5. **Orientação e tamanho:** o Tripo devolve tudo com 1 m de altura e muitas vezes virado para +X. Fotografe com `node scripts/foto-modelo.mjs models/<pasta>/<forma>.glb <pasta-fotos> "&escala=…&rotY=…"` e depois no cavaleiro com `node scripts/foto-cavaleiro.mjs <pasta> <id-do-item>` (o id de uma forma sai de `node scripts/id-da-forma.mjs <slot> "<Nome da forma>"`). Para ver de perto: `CORTE=x,y,largura,altura node scripts/folha-contato.mjs …`. Ajuste `escala`/`rotY`/`posicao` até ficar certo. Olhe as fotos de verdade, não chute.
6. **Créditos:** atualize a entrada de itens gerados com IA em `src/data/creditos.ts`.

O servidor de desenvolvimento precisa estar rodando para as fotos: `npm run dev` (http://127.0.0.1:5188).

## Tarefas, nesta ordem
1. **Carregar modelos sob demanda.** Hoje `src/game/Game.ts` pré-carrega TODOS os GLBs do catálogo ao abrir o jogo (só os elmos já somam 6,2 MB). Mude para carregar o GLB de um item só quando ele for mostrado (vitrine da loja, foto do item, cavaleiro na justa), mantendo o cache de `src/assets/Assets.ts` e sem tela piscando. A foto do item (`src/assets/Retratos.ts`) pode esperar o modelo carregar.
2. **Escudos em 3D com brasão.** Antes de gerar: faça `Assets.escudo` aplicar a textura heráldica (`texturaHeraldica` em `src/assets/Placeholders.ts`) na frente de um escudo GLB (por exemplo projetando UV plana nos triângulos virados para a frente e usando um segundo material), mantendo a borda/metal do modelo e o tingimento da categoria. Teste com um escudo piloto, depois gere as 16 formas de `FORMAS.escudo`.
3. **Lanças em 3D.** `Assets.lanca` devolve `{ raiz, frente, toco, comprimentoFrente }`: a parte da frente some quando a lança quebra e o toco aparece. Para um GLB, corte a malha no ponto de quebra (veja `criarLanca` em `Placeholders.ts`: empunhadura no pivô, quebra a 0,75 m à frente) e escale para `pista.comprimentoLanca` do balanceamento. Piloto primeiro, depois as 16 formas.
4. **Armaduras:** só planeje e descreva o caminho para o dono; não gere ainda. Cada armadura é um corpo inteiro que precisa passar por `scripts/preparar-corpo.mjs` e pelas medidas de `src/data/corpos.ts`.

## Antes de dar cada tarefa por pronta
- `npm run typecheck`, `npm run test:regras` e `npm test` (desktop e celular) passando.
- `npm run build` funcionando.
- Fotos conferidas (`scripts/capturas-loja.mjs <pasta> 1280x720 <liga>` mostra a loja página por página).
- Anote o que fez no fim de `artifacts/game-progress.md` e, se mudar um jeito de trabalhar, no `CLAUDE.md`.
- Diga ao dono, em português simples, o que ficou pronto, quantas gerações do Tripo você gastou e o que falta.
