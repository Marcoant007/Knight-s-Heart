# Prompts para o ChatGPT gerar imagens do jogo

Tudo aqui é **opcional**: o jogo já funciona com desenhos provisórios e cada imagem nova substitui um deles.

**Como usar:**
1. Cole um prompt no ChatGPT e baixe a imagem como PNG.
2. Salve com o nome e a pasta indicados (as pastas já existem em `assets-raw/`).
3. Rode `npm run imagens` (ou me peça). O script converte para o formato do jogo e coloca em `public/`.

Dica: gere uma imagem de cada vez. Se uma sair boa, peça as seguintes "no mesmo estilo da imagem anterior".

---

## Estilo comum (já vem incluído em cada prompt)

> Pintura digital 2D com contornos de tinta escura e cores chapadas com sombreado suave, como ilustração de livro infantil de aventura. Vila medieval ibérica: telhados de telha de barro, paredes caiadas e de pedra, vigas de madeira escura, bandeirolas de pano. Luz quente de fim de tarde. Sem texto, sem letras, sem placas escritas, sem logotipos e sem pessoas. Arte original, sem imitar nenhum jogo existente.

---

## 1. A vila (a mais importante)

**Arquivo:** `assets-raw/ui/vila.png` · formato **paisagem 3:2 (1536×1024)**

```
Crie uma ilustração em formato paisagem 3:2 (1536x1024) da rua principal de uma pequena vila medieval ibérica, vista de frente, ao nível dos olhos, com a rua de terra batida e pedras saindo do centro de baixo da imagem e subindo até um solar senhorial ao fundo. A parte de baixo e do meio da rua (o terço central inferior da imagem) deve ficar VAZIA, livre de objetos, porque um cavaleiro a cavalo será colocado ali depois.

Da esquerda para a direita, os prédios devem ficar nestas posições (em porcentagem da largura da imagem):
- 0% a 22%: arena de justas de madeira, com arquibancadas em degraus, toldos listrados vermelho e branco e bandeirolas no alto.
- 21% a 35%: estábulo de madeira com portão grande, feno e uma ferradura pendurada.
- 35% a 46%: oficina de lanças, com lanças compridas listradas encostadas na parede e um torno de madeira.
- 45% a 57%, ao fundo e mais alto, no fim da rua: um pequeno solar de pedra clara com uma torre e um estandarte azul.
- 57% a 70%: armaria de pedra com fornalha acesa, bigorna na porta e um elmo pendurado como sinal.
- 70% a 82%: oficina de pintor de escudos, com escudos coloridos pendurados na fachada.
- 82% a 100%: campo de treino cercado por cerca de madeira, com um quintain (poste com braço giratório, escudo vermelho de um lado e saco de areia do outro).

As bases dos prédios ficam mais ou menos a 75% da altura da imagem. Céu de fim de tarde em cima, colinas verdes ao longe.
Estilo: pintura digital 2D com contornos de tinta escura e cores chapadas com sombreado suave, como ilustração de livro infantil de aventura. Telhados de telha de barro, paredes caiadas e de pedra, vigas de madeira escura, bandeirolas de pano. Luz quente de fim de tarde. Sem texto, sem letras, sem placas escritas, sem logotipos e sem pessoas. Arte original, sem imitar nenhum jogo existente.
```

Se os prédios saírem em outro lugar, tudo bem: me mande a imagem e eu acerto as áreas clicáveis (ficam em `src/data/vila.ts`; com `?debug` no endereço dá para vê-las em rosa).

---

## 2. Interiores das lojas e a tenda (fundos)

Em tela larga, o painel da loja cobre o lado **esquerdo** e o cavaleiro fica do lado **direito**. Por isso cada prompt pede o chão da direita livre.

Base para todos (troque o trecho entre colchetes):

```
Crie uma ilustração em formato paisagem 3:2 (1536x1024) do interior de [DESCRIÇÃO], visto de frente, ao nível dos olhos. O lado DIREITO da imagem deve ter o chão livre e amplo, sem objetos na frente, porque um cavaleiro montado será colocado ali. O lado esquerdo pode ter mais detalhes. Sem pessoas.
Estilo: pintura digital 2D com contornos de tinta escura e cores chapadas com sombreado suave, como ilustração de livro infantil de aventura. Luz quente vinda de janelas e lamparinas. Sem texto, sem letras, sem logotipos. Arte original, sem imitar nenhum jogo existente.
```

| Arquivo | Trecho para [DESCRIÇÃO] |
|---|---|
| `assets-raw/ui/lojas/estabulo.png` | um estábulo amplo de madeira, com baias, feno, selas e arreios pendurados, portão aberto para um pátio |
| `assets-raw/ui/lojas/ferraria.png` | uma oficina de lanças de justa, com lanças compridas listradas em suportes nas paredes, um torno de madeira e aparas no chão |
| `assets-raw/ui/lojas/armaria.png` | uma armaria de pedra, com armaduras completas em suportes, elmos em prateleiras, bigorna e fornalha acesa ao fundo |
| `assets-raw/ui/lojas/escudaria.png` | o ateliê de um pintor de brasões, com escudos coloridos nas paredes, potes de tinta, pincéis e um cavalete |
| `assets-raw/ui/tenda.png` | um salão nobre de pedra de um pequeno solar, com tapeçarias, lareira acesa, mesa com pergaminhos e um estandarte vazio na parede |

---

## 3. Retratos dos lojistas

**Formato quadrado (1024×1024).** Base:

```
Retrato em formato quadrado 1024x1024, do peito para cima, de [PERSONAGEM], olhando para quem vê com expressão simpática, fundo liso marrom escuro. Estilo: pintura digital 2D com contornos de tinta escura e cores chapadas com sombreado suave, como ilustração de livro infantil de aventura. Sem texto, sem logotipos. Personagem original.
```

| Arquivo | [PERSONAGEM] |
|---|---|
| `assets-raw/ui/lojistas/estabulo.png` | Mestre Tadeu, cavalariço de uns 50 anos, barba grisalha, chapéu de palha, avental de couro e uma escova de cavalo na mão |
| `assets-raw/ui/lojistas/ferraria.png` | Brites, artesã de lanças de uns 35 anos, cabelo preso num lenço, braços fortes, segurando uma lança listrada |
| `assets-raw/ui/lojistas/armaria.png` | Gonçalo Malho, armeiro grandalhão, careca, bigode farto, avental de couro chamuscado e martelo no ombro |
| `assets-raw/ui/lojistas/escudaria.png` | Leonel, pintor de brasões jovem e magro, boina, bigodinho fino, manchas de tinta colorida nas mãos e um pincel |

---

## 4. Figuras do brasão (animais)

Hoje o brasão já tem estrela, cruz, crescente, torre, coroa, flor-de-lis, espada e sol. Os animais aparecem na lista assim que a imagem existir. Só a **forma** importa, porque a cor é escolhida no jogo.

Base (troque [ANIMAL]):

```
Silhueta heráldica de [ANIMAL], em preto chapado sobre fundo totalmente branco (ou transparente), formato quadrado 1024x1024, centralizada, ocupando quase todo o quadro, no estilo clássico dos brasões medievais. Uma única cor preta, sem sombras, sem degradê, sem contorno de outra cor, sem detalhes internos em branco além dos necessários para entender a forma. Sem texto.
```

| Arquivo | [ANIMAL] |
|---|---|
| `assets-raw/heraldica/leao.png` | um leão rampante (em pé nas patas de trás, virado para a esquerda, garras erguidas) |
| `assets-raw/heraldica/aguia.png` | uma águia de frente com as asas abertas e a cabeça virada para a esquerda |
| `assets-raw/heraldica/dragao.png` | um dragão rampante com asas abertas e cauda enrolada |
| `assets-raw/heraldica/lobo.png` | um lobo passante (andando, virado para a esquerda) |
| `assets-raw/heraldica/javali.png` | um javali passante virado para a esquerda |
| `assets-raw/heraldica/cavalo.png` | um cavalo empinado virado para a esquerda |
| `assets-raw/heraldica/grifo.png` | um grifo rampante (cabeça e asas de águia, corpo de leão) virado para a esquerda |
| `assets-raw/heraldica/urso.png` | um urso em pé nas patas de trás, virado para a esquerda |

---

## 5. Modelos 3D no Tripo (você assinou)

**Regra de ouro: uma coisa por geração.** Se a imagem tiver várias peças (como a folha `warrior_pack`), o Tripo gruda tudo numa malha só e eu não consigo trocar as peças separadamente.

**Como gerar:**
1. Gere a imagem com um dos prompts abaixo (uma figura só, fundo liso). Pode ser no ChatGPT ou direto no Tripo, no menu **Imagem** da esquerda.
2. No Tripo: **Modelo → Imagem → Upload → Gerar**. Pode deixar o "Modelo HD".
3. **Não precisa** gastar crédito com Rig, Retopologia ou Textura 8K: eu reduzo e otimizo aqui.
4. Exportar: **GLB, textura 2k**.
5. Salve com o nome da tabela na pasta indicada e me avise.

| Arquivo | O que é |
|---|---|
| `assets-raw/models/elmos/elmo-<nome>.glb` | um elmo sozinho |
| `assets-raw/models/escudos/escudo-<nome>.glb` | um escudo sozinho, **frente lisa** (o jogo pinta o brasão em cima) |
| `assets-raw/models/lancas/lanca-<nome>.glb` | uma lança de justa sozinha |
| `assets-raw/models/cavaleiros/<nome>.glb` | um cavaleiro de armadura inteiro, de pé, sem arma e sem escudo |

**Ordem que mais ajuda o jogo:** elmos (são o "rosto" do cavaleiro) → escudos → lanças → armaduras por nível (gibão acolchoado, cota de malha, placas, placas nervuradas).

**Elmo:**
```
Imagem única de um elmo medieval de justa [DESCRIÇÃO], sozinho, sem cabeça dentro, visto de frente levemente em três quartos, centralizado, sobre fundo cinza claro liso, iluminação uniforme de estúdio, sem sombras fortes, estilo realista de modelo 3D de jogo. Sem texto.
```
Ideias para [DESCRIÇÃO]: "elmo de sapo (frog-mouth) liso de aço escuro"; "bacinete com viseira pontuda de focinho"; "grande elmo cilíndrico com fenda em cruz e coroa dourada"; "elmo fechado com plumas vermelhas e detalhes de latão".

**Escudo:**
```
Imagem única de um escudo de justa medieval em forma de [FORMA], sozinho, visto exatamente de frente, centralizado, sobre fundo cinza claro liso. A frente do escudo é LISA e de UMA COR SÓ (branco gelo), sem desenhos, sem brasão, sem figuras, só com uma borda de [MATERIAL]. Iluminação uniforme de estúdio, estilo realista de modelo 3D de jogo. Sem texto.
```
[FORMA]: "escudo heater (ferro de engomar)", "escudo de justa com entalhe para a lança no canto", "escudo redondo pequeno". [MATERIAL]: "ferro rebitado", "latão polido", "couro e madeira".

**Lança:**
```
Imagem única de uma lança de justa medieval inteira, deitada na horizontal, ponta para a direita, com cabo longo de madeira [ACABAMENTO], guarda-mão em cone de [MATERIAL] perto do punho e ponta [PONTA]. Centralizada, sobre fundo cinza claro liso, iluminação uniforme, estilo realista de modelo 3D de jogo. Sem texto.
```

**Cavaleiro inteiro (armadura):**
```
Imagem única de um cavaleiro medieval de [ARMADURA], corpo inteiro, de frente, em pose A (braços afastados do corpo uns 30 graus, pernas um pouco abertas), SEM arma, SEM escudo, SEM capa, elmo fechado. Fundo cinza claro liso, iluminação uniforme de estúdio, sem sombras fortes, estilo realista de modelo 3D de jogo. Sem texto.
```
Peça os níveis **no mesmo chat**, dizendo "mesma pose e proporções da imagem anterior", para todos terem o mesmo tamanho de corpo.

### 5.1 Catálogo da loja: agora é automático

A loja tem 16 categorias de liga, e cada uma vende 8 elmos, 8 escudos, 8 lanças, 8 armaduras e 3 cavalos. Os itens são feitos de **formas** (16 por tipo: "Bacinete", "Grande Elmo", "Tarja"…) pintadas com as cores de cada categoria. A lista de formas fica em `src/data/catalogo.ts`.

**Você não precisa fazer nada:** eu peço a imagem de cada forma ao Codex (`codex exec`, que gera e salva em `assets-raw/models/<tipo>/<forma>.png`), mando para o Tripo pelo MCP, otimizo o GLB e ligo a forma no catálogo. Uma forma pronta vale para todos os itens dela, em todas as ligas.

Se quiser gerar alguma no ChatGPT, use as mesmas regras:

```
Imagem única de [PEÇA], sozinha, inteira, sem nada cortado nas bordas, ocupando uns 80% do quadro. Fundo cinza claro liso, sem chão, sem sombra projetada. Iluminação uniforme de estúdio. Estilo realista de modelo 3D de jogo, materiais bem definidos. Quadrado 1024x1024. Sem texto, sem logotipos, sem pessoas, sem cabeça dentro de elmos. Arte original.
```

Escudos: vistos exatamente de frente, com a frente LISA de uma cor só (o jogo pinta o brasão). Lanças: deitadas na horizontal, ponta para a direita.

Antes de usar comercialmente, confira nos termos do Tripo que o seu plano dá direito de uso dos modelos gerados.

---

## 6. Troféu (estatueta do cavaleiro dourado)

A imagem que você mandou (cavaleiro dourado a cavalo, de lança, sobre base redonda) já está **pronta para o Tripo**: é uma peça só, em fundo liso.

1. No Tripo: **Modelo → Imagem → Upload** dessa imagem → **Gerar** (Modelo HD).
2. Exportar **GLB, textura 2k**.
3. Salve como `assets-raw/models/trofeus/cavaleiro.glb` e me avise.

Eu tiro a base redonda dele (o jogo põe o próprio pedestal, que muda de madeira até obsidiana conforme a liga), troco o dourado pelo metal de cada categoria (bronze, ferro, prata, ouro, platina…) e coloco em `public/models/trofeus/cavaleiro.glb`. Um modelo só serve para as 80 ligas.

Se quiser variar depois (por exemplo um troféu diferente para as ligas de ouro), gere outra estatueta e me diga em qual categoria entra.

## 7. Corpo do cavaleiro (referência para o Tripo)

Cole no ChatGPT junto com a imagem do cavaleiro de tabardo vermelho que ele já fez. Salve o resultado em `assets-raw/models/cavaleiros/referencia-cruzado.png`.

```
Using the knight in the attached image as the design reference, create a clean 3D-modeling reference sheet of the SAME knight. This image will be converted into a 3D model, so follow these rules exactly:

- One single character, full body from the top of the helmet to the feet, nothing cropped.
- Strict front view, camera straight at chest height, no perspective distortion.
- T-pose: arms straight out to the sides at shoulder height, palms facing down, fingers together. Legs straight and slightly apart, feet pointing forward. Perfectly symmetric, standing still.
- Plain pure white background, soft even studio lighting, no shadows on the floor, no rim light, no fog, no text, no frame.
- Same outfit as the reference: closed flat-topped great helm; mail coif and mail collar; red quilted gambeson sleeves; steel plate pauldrons, vambraces and gauntlets; a sleeveless surcoat (tabard) quartered in red and black with a white cross on the chest, split at the front and back for riding and ending just above the knees; brown leather belt; steel plate legs with knee cops; steel sabatons.
- Broad, strong torso: the surcoat must look full and padded, not thin.
- NO weapons, NO shield, NO lance, NO cape, NO horse, NO props, NO banners. Hands empty.
- Realistic materials, but clean and readable: clear separation between cloth, mail, leather and steel.
- Portrait image, 2:3 aspect ratio, the character filling about 85% of the height.
```

Se o Tripo misturar o tabardo com as pernas, peça uma variação com "the surcoat ends at mid-thigh" e "legs clearly separated".
