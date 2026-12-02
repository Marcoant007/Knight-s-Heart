# Progresso — Knight's Heart

## Design brief
- **Promessa:** ser o cavaleiro que derruba o rival com um golpe perfeito em plena carga.
- **Sensação:** tensão crescente na carga → instante congelado no impacto → catarse na queda em câmera lenta.
- **Verbo principal:** tocar no ritmo (acelerar). **Secundários:** reagir ao sinal, mirar e travar o golpe.
- **Repete a cada 10–15 s:** uma passada (largada → carga → mira → impacto).
- **Muda em 1–5 min:** placar (3 passadas + desempate), moedas, equipamento, próximo oponente da liga.
- **Perde/aprende/recomeça:** errar o golpe reduz sua defesa naquela passada (o rival pode te derrubar). Revanche em 1 clique.
- **Risco/recompensa:** travar tarde = alvo menor + até 30% de força extra. Elmo = 3 pts e mais chance de derrubar, alvo menor.
- **Jogador melhor:** reage rápido, mantém a faixa verde, trava tarde e no centro do elmo.
- **Comunicação:** banner "Preparar…/JÁ!", medidor com faixa verde/vermelha, alvos coloridos que encolhem sobre o rival, rótulo da zona sob a mira.
- **Fora deste slice:** modelos reais (exceto o elmo de crista), áudio gravado, clima com HDRI/partículas, selos/energia (nunca), online.

## Contrato do loop
O jogador **toca no ritmo e mira** para **derrubar ou superar o rival em pontos** enquanto **o alvo encolhe e o rival golpeia de volta**;
acertar dá **pontos, moedas e upgrades**; errar custa **a passada e pode derrubar o jogador** (revanche imediata).

## Plano da arena
- Pista de 100 m, tilt no centro (x = 0), cavaleiros a 0,9 m da barreira, passam esquerda com esquerda.
- Largada a 42 m do centro; mira abre a 20 m de distância entre eles; impacto quando a ponta da lança alcança o alvo (alcance 3,3 m).
- Câmera atrás/acima do ombro direito na carga; mais fechada (FOV 34) na mira; lateral e afastada na queda.
- Arquibancadas com público instanciado, toldos listrados, estandartes e tendas nas cabeceiras como marcos.
- Liga: 6 oponentes (Bento → O Cavaleiro Sem Brasão), stats 8→48, ambiente dia → tarde → entardecer.

## Decisões
- Física: Rapier (`@dimforge/rapier3d-compat`) só para ragdoll, lança solta e estilhaços. Carga roteirizada; impacto resolvido em `src/game/rules.ts`.
- Ragdoll (`src/entities/Ragdoll.ts`): 10 cápsulas (cabeça, tronco, braço/antebraço ×2, coxa/canela ×2), juntas esféricas; tronco preso ao corpo cinemático da sela por junta esférica, removida na derrubada. Pose de montaria por controlador PD de velocidade angular; mole depois da queda, com limites de articulação no próprio controlador.
- Tempo: hitstop (0,04×), câmera lenta da queda e da mira escalam só o delta de jogo; câmera/HUD/clarão usam delta real.
- Alvos medidos em metros sobre o corpo do rival (encolhem em relação ao corpo); balanço do galope também em metros.
- Balanceamento em `public/config/balanceamento.json` (runtime). `?debug` = painel ao vivo + "Copiar JSON".
- Referência de escala/estilo: `horse_riggedgame_ready.glb` (1,92 m de altura, 2,37 m de comprimento, ~3 mil triângulos, textura fotográfica 1k). Cavalo provisório segue essas medidas.
- Cavaleiro do jogador = Talos (CC-BY). Elmo extraído como 1º item real da loja (`elmo-crista`, 0,35 MB, 2,6 mil triângulos, escala 0,93 = mesma do corpo).
- Corpo do Talos (plano B, sem Mixamo): `public/models/cavaleiros/talos_corpo.glb` (peito+braços+pernas, 1,9 MB, 13 mil triângulos, coordenadas originais). `src/assets/CorpoTalos.ts` faz skinning rígido usando as próprias cápsulas do ragdoll como ossos: cada membro gira em torno da sua articulação (medida no modelo em pose A) até a direção da cápsula; cada vértice segue a cápsula mais próxima, com 3 cm de mistura perto das juntas. Aço clareado 2,4× + reflexo 1,8× (a textura original é aço enegrecido). Capuz de malha escuro sob o elmo. A cor da armadura equipada tinge o metal (30%).
- Cavalo real (`src/assets/CavaloGLB.ts`): trechos do clipe único de 60 s — parado 1,133–5,133 s, passo 30,8–32,083 s, trote 34,6–35,333 s (o clipe não tem galope que feche em loop; o trote acelerado até 2,6× faz esse papel). Pesos misturados pela velocidade. Sela presa ao osso da coluna mais próximo do topo das costas. Pelagem = textura em tons de cinza × cor do item (baio, alazão, tordilho, murzelo; oponentes com a própria cor). Manta = arco de cilindro com a heráldica e franja dourada.
- Pernas do ragdoll mais abertas (joelho em x ±0,41) para a armadura ficar fora do corpo do cavalo.
- Modelos do Atahan3D: só oponentes/menu, depois de reduzidos.
- Licenças ND/NC em `assets-raw/models/_descartados/`.

## Feito
- [x] Scaffold Vite + TS + Three.js; CREDITS.md gerado (`npm run creditos`)
- [x] Liga completa (3 passadas + desempate, pontuação, moedas, progressão; hoje 80 ligas, ver abaixo)
- [x] Treino contra quintain (re-jogável no menu, dicas por fase, saco de areia derruba em golpe fraco)
- [x] Ragdoll real com queda em câmera lenta; estilhaços físicos; hitstop, tremor, soco de FOV
- [x] Loja com 5 slots × 4 itens + elmo de crista (GLB); save validado em localStorage
- [x] Testes: 11 de regras + 2 de navegador (desktop e celular) passando; build de produção ok
- [x] Mira: 0,4 s de carência ao abrir, cursor do sistema escondido, sem balanço no toque, dicas claras ("mova e clique uma vez")
- [x] Cavalo de referência animado em todos os cavaleiros; corpo do Talos no jogador, caindo junto com o ragdoll
- [x] Oponentes com modelos reais (corpos em `src/data/corpos.ts`, código genérico em `src/assets/CorpoArticulado.ts`): Bento = Iron Vagabond, Dona Inês e Dama Leonor = Talos tingido, Sir Rodrigo = The Savior, Sir Fernão = Korvaden, Sem Brasão = Varkhen. Armas e pontas de capa removidas por caixas; cada cápsula atrai vértices até a própria espessura (o peito fica com o tronco mesmo com o antebraço na frente). Reduzidos com `scripts/preparar-corpo.mjs` (0,8–2,7 MB cada). Medidas tiradas com `ferramentas/gabarito.html` (`scripts/foto-gabarito.mjs`). Corpos dos oponentes baixam em segundo plano e são esperados ao entrar na justa; geometrias liberadas no fim de cada justa.
- [x] Galeria dos campeões: Noxariel, Holy Rider e Veltharion (40 mil triângulos cada, 1,6–2 MB, `--permissivo` no preparar-corpo para malhas com muitas ilhas de UV) em pedestais de pedra com placas de bronze, na cabeceira norte (z = −58). Dados em `src/data/cenario.ts`. Menu: câmera passeia diante da galeria; painel à esquerda em tela larga e embaixo no celular. Estátuas carregam em segundo plano.
- [x] Mira corrigida: os alvos eram projetados com a câmera do quadro anterior (círculo desenhado ≠ círculo testado, pior perto do impacto). Agora `Justa.atualizarAlvosTela()` roda depois da câmera, e o clique é comparado com os quadros desenhados nos últimos 150 ms (compensação de atraso). Teste `mira: clicar no centro do elmo...` em `tests/visual.spec.ts`.
- [x] Cavaleiro do jogador = Noxariel (`noxariel` em `src/data/corpos.ts`, mesmo GLB da estátua). Com o elmo inicial (`ELMO_DO_CORPO` = "Elmo de Origem") usa o próprio elmo; com elmo comprado, a cabeça do modelo some e entra o elmo da loja. Talos continua em Dona Inês/Dama Leonor e no Elmo de Crista.
- [x] Ferramentas: `scripts/foto-cavaleiro.mjs [pasta] [itens...]` (close do cavaleiro parado/galope/queda), `ferramentas/tira-animacao.html` (tira de quadros de um clipe), gancho de teste `cameraFoto`

- [x] **Personagem, vila e lojas** (2026-12-01). Tela de título → criação do cavaleiro (nome, casa nobre com lema, brasão com 10 divisões + 8 figuras desenhadas + animais por imagem, 3 elmos iniciais, altura 92–108% e porte 85–125%) → **vila** rolável (pintura 3:2 com prédios clicáveis, setas e roda do mouse) com o cavaleiro 3D parado no meio da rua, desenhado com canvas transparente por cima da pintura (`#fundo` atrás do canvas; arena escondida; sombra em `ShadowMaterial`). Lojas por prédio (Estábulo, Lançaria, Armaria = armadura+elmo, Escudaria + "repintar brasão"), cada uma com lojista e falas (`src/data/vila.ts`). Seu Solar = editar personagem. Arena = liga (sobre a arena 3D). Save v2 (`personagem`), v1 migra sem perder progresso. Nome do jogador no placar.
  - Brasão: `src/assets/Brasao.ts` desenha prévia da UI, escudo e manta (figura repetida nos dois flancos). Figuras-imagem: `public/heraldica/<id>.webp`.
  - Altura/porte: `Ragdoll` recebe `proporcao` (cápsulas escaladas a partir da sela); `CorpoArticulado` escala o modelo pela altura e afasta cada vértice do eixo do próprio osso pela largura.
  - Elmos iniciais recortados de outros corpos (`elmoDeCorpo` no item): Cruzado = cabeça do Salvador, Escudeiro = cabeça do Vagabundo (tudo acima do pescoço, raio estreito perto da gola). Korvaden testado e descartado (vem pedaço de capa).
  - Rosto procedural testado e **rejeitado pelo usuário**: o cavaleiro fica sempre de elmo.
  - Imagens do GPT: prompts em `artifacts/prompts-gpt.md`; `npm run imagens` converte `assets-raw/ui|heraldica` → `public/` (WebP; figura do brasão vira silhueta). Sem imagem, vila provisória em SVG (`src/ui/vilaProvisoria.ts`) e vila desfocada nos interiores.
  - Ferramentas: `scripts/capturas-vila.mjs <pasta> 1280x720|390x844`, `scripts/foto-cavaleiro.mjs <pasta> personagem:1.08,1.25`.

- [x] **80 ligas e troféus** (2026-12-01). Nome do jogo: **Knight's Heart**. 16 categorias × 5 ligas (I–V) × 8 oponentes; o 8º é o campeão (`src/data/ligas.ts`). Oponentes gerados por semente: só cavaleiros com nomes ingleses (o usuário pediu nomes sérios, sem mulheres; Bento/Dona Inês etc. viraram Sir Edwin, Sir Osric, Sir Roderick, Sir Lionel, Sir Fenwick e The Black Knight como campeão da liga 80). Força em `ligas` no balanceamento.json (curva de atributos, estilo, bônus do campeão, mira/ritmo/reação da IA); prêmio cresce por liga e por oponente, com bônus de campeão. Save v3 (`liga`, `posicao`, `trofeus`); saves v1/v2 viram a liga 1 no mesmo ponto. Arena: navega entre ligas (passadas = revanche; futuras = só olhar). Vencer o campeão: cerimônia com troféu girando em 3D e botão para a próxima liga. Seu Solar = Salão de Troféus (80 vagas, não conquistados aparecem como sombra) + editar cavaleiro. Troféu = pedestal procedural + estatueta (`public/models/trofeus/cavaleiro.glb`, se existir; senão, taça com lanças) com o metal da categoria (bronze → ferro → prata → ouro → ouro velho → platina → lenda com rubis).

## Pendências conhecidas
- **Economia vs. 80 ligas:** a loja tem 4 itens por slot (~7.600 moedas no total). O jogador compra tudo lá pela 5ª–8ª liga; depois disso só a IA fica mais forte. Falta um "fim de jogo" de equipamento: mais níveis de itens (modelos no Tripo) e/ou aprimoramento de itens no ferreiro.
- Estatueta do troféu: gerar no Tripo a partir da imagem do cavaleiro dourado e salvar em `assets-raw/models/trofeus/`.
- Teste "treino jogável" no celular às vezes não passa de 25 km/h quando roda em paralelo com muitos outros (depende do ritmo dos toques); sozinho passa.
- Bundle de 5 MB (Rapier compat embute o WASM em base64). Trocar por `@dimforge/rapier3d` com .wasm separado/carregado sob demanda.
- Ragdoll sem limites de torção reais (Rapier JS não expõe limites esféricos); limites ficam no controlador.
- Korvaden tem medidas aproximadas (postura aberta, machados cruzando as mãos); se algo parecer torto, ajustar `articulacoes`/`remover` em `src/data/corpos.ts`.
- O clipe do cavalo não tem galope de verdade; se aparecer um cavalo CC-BY com galope em loop, basta trocar os trechos em `CavaloGLB.ts`.
- Ombreiras grandes do Talos dominam a vista lateral; parte da coxa some atrás da manta de lado.
- Clima/horário por HDRI + partículas.
- Passe de UI (skill threejs-game-ui-designer) e de áudio gravado.

## 2026-12-01 — Catálogo por liga + elmos 3D (Codex → Tripo)
- Loja virou catálogo: 16 categorias × (8 elmos, 8 escudos, 8 lanças, 8 armaduras, 3 cavalos) = 560 itens (`src/data/catalogo.ts`). Item = forma (16 por tipo, com perfil leve/pesado) + acabamento da categoria. Bloqueado até a liga (`ligaMinima`): dá para ver e provar, não comprar. Loja com página por categoria. Atributos/preços em `equipamentos` do balanceamento.json. Itens antigos reembolsados em moedas.
- As 16 formas de elmo já são modelos 3D reais (Codex gerou a imagem, Tripo HD v3.1 o 3D, `extrair-peca.mjs --limpar` otimizou; 0,3–0,8 MB cada, 6,2 MB no total). Metal tingido pela categoria (`tinta`).
- Falta em 3D: escudos (precisam receber a textura do brasão na frente), lanças (precisam ser cortadas em frente/toco para quebrar) e armaduras (corpo inteiro). Hoje são provisórios tingidos por categoria.
- Atenção: o jogo pré-carrega todos os GLBs do catálogo na abertura; com mais formas 3D, carregar sob demanda.
- Tripo: 3 gerações por vez; envio acima do limite vira registro "admitting" que expira em 30 min sem rodar. Esperar vaga antes de enviar.

### 2026-12-01 — Equilíbrio: arrancada, peso, impulsos como espólio e renome
- Pedido do dono: o jogo estava fácil e barato. Ele queria que o cavalo influenciasse a largada, que a lança pesada pesasse na mira, que o impulso não fosse sempre grátis e que houvesse popularidade.
- Medido antes:
  - Uma categoria rendia cerca de 13 mil moedas e a loja inteira dela custava 9 mil.
  - Num robô de teste, o jogador médio vencia 83% das lutas e o bom 100%.
- Feito:
  - 4º atributo `arrancada`, com cavalos Corredor, Corcel e Destrier e carga.
  - Peso nas peças. A lança pesada deixa a mira com atraso e balanço.
  - Impulsos viraram uma bolsa ganha nas lutas, e campeões usam impulso.
  - Renome com 5 níveis (bolsa extra, desconto e chance de espólio).
  - Bloco "Espólios da Justa" no resultado.
  - Revanche paga 20%.
  - Economia e dificuldade recalibradas: o 1º oponente tem 10, derrubar exige mais, itens custam bem mais e o jogador começa com 600 moedas.
- Teste-robô `tests/balanceamento.spec.ts`:
  - Resultado: o jogador médio vence cerca de 60% das lutas e o bom cerca de 85%, com 50 a 90 lutas por categoria.
  - O teste falha se o balanceamento sair dessas faixas.
- Testes:
  - test:regras: 28/28 passando.
  - Os testes visuais da loja (`lojas.spec.ts`) foram ajustados aos preços novos. O dono roda os testes visuais.
  - A identidade visual (design system `knights-heart-ui`) está com o Codex.
- Residência:
  - Clicar num troféu da estante (ou escolher no menu do painel) faz ele voar até o centro da tela, crescer e girar. Dá para arrastar e girar com o mouse; clicar fora ou apertar Esc devolve o troféu à estante.
  - Efeitos: halo dourado pulsando, fundo escurecido e uma luz que gira em volta do troféu.
  - Todos os troféus da estante ficaram mais saturados e mais brilhantes (cópia dos materiais em `ResidenceEnvironment`).
  - O visualizador pequeno do painel saiu da residência; ele continua na coleção e na cerimônia de campeão.
  - Placa do troféu em foco: pergaminho com a crônica da conquista (data "Ano da Graça", torneio, campeão vencido, placar, derrubada, golpes no elmo e os 7 que caíram antes). Texto em `src/ui/cronicaTrofeu.ts`, letras UnifrakturMaguntia + IM Fell English (@fontsource, offline). O troféu agora guarda `placar`, `derrubou` e `elmo` (saves antigos ficam sem e a placa usa texto genérico). CSS em `styles.css` (`.placa-trofeu`), pronto para o Codex ajustar.
- Cavaleiro: o corpo interno (boneco humano sob a armadura) era marrom-acinzentado liso e aparecia no pescoço, ombros e braços. Agora usa cota de malha de ferro (textura de anéis gerada em canvas, `materialCotaDeMalha` em `src/assets/CorpoInterno.ts`), e a gola do pescoço também.

### 2026-12-02 — Áudio reformulado + abertura cinematográfica
- O `AudioManager` passou a ser o motor central de áudio:
  - Canais: Master, Música, Torcida e ambiente, Efeitos, Interface e Vozes. O ducking usa um ganho separado do volume do jogador.
  - Músicas e torcida longa tocam em streaming, com crossfade.
  - Cada som tem limite de vozes simultâneas e anti-duplicação.
  - Loops têm chave, e o que for igual entre cenas não reinicia.
  - Ao sair da arena, galope, torcida e buffers são liberados.
- Sons novos do ElevenLabs:
  - Duas faixas de batalha que se alternam.
  - Tema "Banner of the Last Kingdom" nos menus, vila e lojas.
  - Vitória (2), derrota e troféu.
  - Torcida empolgada, que sobe com a carga dos cavalos.
  - Rugido da torcida na queda.
  - Impacto de lança e queda novos.
  - Galope contínuo, com volume e ritmo seguindo a velocidade.
- Coreografia do ducking:
  - A trompa abafa a música.
  - O impacto derruba a música e a torcida por um instante.
  - A queda abafa a música por mais tempo.
  - A vinheta substitui a música no fim da partida.
  - A fala do lojista abafa o ambiente.
- Abertura:
  - Tela escura, depois o grito, enquanto a silhueta do cavaleiro 3D surge contra um contraluz dourado.
  - O tema começa na última amostra do grito: os dois são buffers agendados no relógio do Web Audio.
  - Logo, clarão, faíscas, brasas, poeira e tremor; depois o menu.
  - Roda uma vez por sessão e pode ser pulada (botão, Esc, Enter ou Espaço).
- Pendência: `intro_battle_cry.mp3` é um trecho de Attack on Titan, sem licença. Trocar por um grito original antes de publicar.

## 2026-12-02 — IA passa a mirar como o jogador

- Problema relatado: o rival quase nunca derrubava o jogador, e o campeão "mais forte" perdia fácil.
- Causa: `golpeDaIA` dava qualidade de mira de ~0,5 e bônus de travar tarde quase zero. O jogador de verdade chega a ~0,9–1,0 e até +30%. Na prática o rival batia com metade dos próprios stats.
- Correção: `miraDeHabilidade(c, habilidade, rng)` em rules.ts usa a mesma regra do clique (distância ao centro do alvo → `qualidadeNaBorda`, mais o bônus de travar tarde). A IA usa com habilidade = precisão, e o jogador modelo do simulador usa a mesma função.
- Efeito no campeão da Aldeia II: a chance de derrubar o jogador por passada foi de 2% para 14% com defesas iguais, e de 7% para 34% quando o jogador erra o golpe. Com defesa 30% maior, cai para ~5%: agora os stats pesam.
- `test:regras` 28/28. Campanha do jogador médio: vence ~65% e leva 50–85 lutas por categoria.

## 2026-12-02 — Troféus que evoluem

- Problema relatado: a Liga da Aldeia I dava um troféu de madeira depois do troféu dourado da Escudeiro V.
- Causa: as 16 famílias do pacote de 80 GLB recomeçam no bronze (graus I–II bronze, III prata, IV–V ouro).
- Correção em `src/assets/Trofeus.ts`:
  - Repinta as peças de metal com o metal da categoria. São 16 degraus em `METAIS_TROFEU`: cobre fosco, cobre, bronze, latão, aço, aço polido, prata velha, prata, prata polida, ouro velho, ouro, ouro polido, ouro real, ouro imperial (leve brilho), platina, lenda.
  - Cada liga I–V clareia o metal um pouco.
  - O reflexo cresce com a categoria.
  - Pedestal octogonal da categoria com friso no metal da liga.
  - A geometria e os enfeites do pacote (gemas, espigões, bandeiras I–V) ficam como estão.
- Materiais acabados ficam em cache por liga. Madeira, pedra, tinta, gemas e ferro não são tocados.
- `tests/trofeus.spec.ts` 5/5.

## 2026-12-02 — Arena rural e da aldeia mais cheias

- Problema relatado: o cenário das primeiras ligas tinha muito gramado vazio. Os castelos só existiam a partir da Cidade Murada (liga 31).
- `ArenaEnvironment`:
  - `casteloNoMonte`: o castelo do senhor do torneio no morro, além da ponta da liça (o jogador corre para −Z). Tem menagem, 4 torres com telhado, muralhas, portão, estandartes e um aterro de rocha embaixo.
    - Rural: escala 1,25. Aldeia: 1,45. Feira: 1,6.
    - Dentro das muralhas a partir da Cidade Murada.
  - `feiraDoTorneio` (rural):
    - Plebeus em pé nos vãos entre arquibancadas (só o modelo leve de 19 mil triângulos).
    - Pavilhões dos cavaleiros com estandarte.
    - Bandeirolas ao longo da liça.
  - `aldeiaNasEncostas`: casinhas assentadas no relevo (rural, aldeia e feira).
  - Os estandartes ao lado da cerca agora aparecem também no rural.
- Rural: arquibancadas de 4 para 7 setores (`medios`).
- Custo medido: rural 565 draw calls e ~12,6 M triângulos, igual à aldeia e bem abaixo da Cidade Murada (30 M) e do Coliseu (57 M).
- `tests/environments.spec.ts` 6/6.

## 2026-12-02 — "O rival nunca revida" e impulso invisível

- A faixa do fim da passada só falava do golpe do jogador. Um acerto do rival no escudo (+1, sem derrubar) aparecia como "Errou o golpe". Agora vem uma segunda linha: "Sir X acertou seu escudo · +1" ou "Sir X errou o golpe" (`passada_fim.textoRival`).
- A IA acerta mais: chance `0,62 + 0,35 × precisão`, ou seja ~76% no começo e ~94% no fim (antes 65% → 92%).
  - Jogador médio simulado: ~61% de vitórias, Aldeia 69% (antes 82%).
  - Bom: ~85%.
  - `test:regras` 28/28.
- O impulso escolhido aparece nas barras de comparação (pré-justa e HUD): valor com "+N" e o trecho ganho em dourado (`statsComImpulso` em rules.ts). O impulso do rival também aparece na barra dele.
- Diagnóstico ganhou `ultimoGolpeOponente`.
