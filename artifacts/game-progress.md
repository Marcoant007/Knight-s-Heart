# Progresso — Justa de Ferro (título provisório)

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
- [x] Liga completa (6 oponentes, 3 passadas + desempate, pontuação, moedas, progressão)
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

## Pendências conhecidas
- Bundle de 5 MB (Rapier compat embute o WASM em base64). Trocar por `@dimforge/rapier3d` com .wasm separado/carregado sob demanda.
- Ragdoll sem limites de torção reais (Rapier JS não expõe limites esféricos); limites ficam no controlador.
- Korvaden tem medidas aproximadas (postura aberta, machados cruzando as mãos); se algo parecer torto, ajustar `articulacoes`/`remover` em `src/data/corpos.ts`.
- O clipe do cavalo não tem galope de verdade; se aparecer um cavalo CC-BY com galope em loop, basta trocar os trechos em `CavaloGLB.ts`.
- Ombreiras grandes do Talos dominam a vista lateral; parte da coxa some atrás da manta de lado.
- Clima/horário por HDRI + partículas.
- Passe de UI (skill threejs-game-ui-designer) e de áudio gravado.
