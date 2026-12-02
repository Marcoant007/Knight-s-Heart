<div align="center">

# Knight's Heart

**Sua casa. Seu brasão. Sua lenda.**

Um jogo de justas medievais para navegador, com cavaleiros em 3D, torneios, lojas e uma coleção de conquistas.

**TypeScript · Three.js · Rapier · Web Audio · Vite**

[O jogo](#o-jogo) · [Galeria](#galeria) · [Como rodar](#como-rodar) · [Controles](#controles) · [Desenvolvimento](#desenvolvimento)

![A vila de Knight's Heart, com o cavaleiro montado entre as lojas e a entrada do torneio](docs/screenshots/vila.webp)

*Da primeira justa ao torneio da Coroa: construa a trajetória do seu cavaleiro.*

</div>

## O jogo

Em **Knight's Heart**, cada torneio começa antes de entrar na pista. Escolha seu equipamento, prepare o cavalo e leve as cores da sua casa para a arena. Durante a carga, mantenha o ritmo; na aproximação, escolha onde acertar a lança.

Entre uma disputa e outra, volte à vila, converse com os comerciantes e exponha suas conquistas na residência.

| Na pista | Fora da arena |
| :--- | :--- |
| Justas com largada, carga, mira e impacto | Criação do cavaleiro e brasão personalizado |
| Cavalos animados e cavaleiros com física de queda | Estábulo, Armaria, Lançaria e Escudaria |
| Lanças que se quebram e reações aos golpes | Cavalos, elmos, armaduras, escudos e lanças equipáveis |
| Oito temas de arena ao longo da progressão | Residência que acompanha a evolução do jogador |
| **80 ligas**, organizadas em **16 categorias** | **80 troféus GLB**, com inspeção e rotação em 3D |
| Áudio espacial e ambientes sonoros | Progresso e configurações de áudio salvos localmente |

> Projeto em desenvolvimento, voltado à experiência no navegador desktop.

## Galeria

As imagens abaixo são capturas do jogo em execução, com um perfil de demonstração para apresentar seus recursos. Clique em uma imagem para vê-la em tamanho maior.

### Entre na liça

[![Carga durante uma justa, com cavaleiro, pista, arquibancadas e indicadores de ritmo e velocidade](docs/screenshots/justa.webp)](docs/screenshots/justa.webp)

### Prepare seu cavaleiro

| Armaria | Estábulo |
| :---: | :---: |
| [![Gonçalo Malho na Armaria, com balão de diálogo, catálogo e prévia do cavaleiro](docs/screenshots/armaria.webp)](docs/screenshots/armaria.webp) | [![O cavalariço apresenta os cavalos disponíveis no Estábulo](docs/screenshots/estabulo.webp)](docs/screenshots/estabulo.webp) |
| Experimente os equipamentos no personagem antes de comprar. | Compare os cavalos e escolha seu companheiro de torneio. |

### Leve suas cores para o torneio

| Ligas | Escudaria |
| :---: | :---: |
| [![Menu das ligas, com oponentes, progresso e acesso à próxima justa](docs/screenshots/ligas.webp)](docs/screenshots/ligas.webp) | [![Leonel na Escudaria, com escudos no catálogo e a prévia do cavaleiro](docs/screenshots/escudaria.webp)](docs/screenshots/escudaria.webp) |
| Vença os oponentes e desafie o campeão de cada liga. | Escolha o escudo que levará as cores da sua casa. |

### Dê um lugar às suas conquistas

[![Residência do cavaleiro com troféus tridimensionais distribuídos pelas estantes](docs/screenshots/residencia.webp)](docs/screenshots/residencia.webp)

Os troféus conquistados aparecem fisicamente nas estantes. Selecione uma peça para aproximá-la e examiná-la em 3D.

[![Um troféu selecionado em primeiro plano para inspeção na residência](docs/screenshots/trofeu.webp)](docs/screenshots/trofeu.webp)

<details>
<summary><strong>Ver o menu principal</strong></summary>

![Menu principal com a identidade medieval do Knight's Heart e a prévia do cavaleiro](docs/screenshots/menu.webp)

</details>

## Como rodar

Requisitos: **Node.js 22.12+** ou **20.19+**, npm e um navegador com suporte a WebGL.

Na pasta do projeto:

```bash
npm ci
npm run dev
```

Abra **http://127.0.0.1:5188**.

Os modelos, imagens e sons usados pelo jogo ficam em `public/`. As chaves de geração de assets são opcionais: o jogo reproduz os arquivos locais, sem precisar acessar o ElevenLabs durante a partida.

Para gerar e conferir a versão de produção:

```bash
npm run build
npm run preview
```

A prévia fica em **http://127.0.0.1:4188**. O build é gravado em `dist/`.

## Controles

| Momento | Ação |
| :--- | :--- |
| **Vila e lojas** | Clique nos prédios, itens e bandeirolas de navegação. |
| **Largada e carga** | Pressione **Espaço** no ritmo para acelerar e manter o medidor na faixa verde. **Enter**, **J** e cliques na pista também enviam a ação de toque. |
| **Mira** | Mova o mouse e clique no alvo do **elmo**, **peito** ou **escudo** para travar o golpe. |
| **Troféus** | Clique em uma peça da estante ou escolha pelo seletor. Arraste a peça em foco para girar. |
| **Fechar inspeção** | Pressione **Esc**, clique fora do troféu ou use o botão de fechar. |
| **Áudio** | Abra o controle **Áudio** para ajustar os volumes. |

Comece pelo **Treino no quintain** para conhecer o ritmo da carga e o momento de mirar.

O progresso usa `localStorage` e fica associado ao navegador e à origem em que você joga. O jogo também persiste as preferências de áudio.

## Desenvolvimento

### Tecnologias

| Camada | Implementação |
| :--- | :--- |
| Renderização | Three.js, WebGL e carregamento de modelos GLB com `GLTFLoader` |
| Física | Rapier para o ragdoll dos cavaleiros e elementos físicos |
| Lógica | TypeScript, máquina de estados da justa e eventos tipados via `GameBus` |
| Áudio | Web Audio API, buffers em cache, canais de volume e posicionamento espacial |
| Interface | Componentes dinâmicos, SVGs e Design System medieval centralizado |
| Ferramentas | Vite e testes automatizados com Playwright |

### Organização

```text
src/
├── assets/       Modelos, equipamentos, materiais e montagem dos personagens
├── audio/        Catálogos, carregamento, mixer e vozes dos comerciantes
├── config/       Esquema e carregamento do balanceamento
├── core/         Eventos, entrada e infraestrutura do jogo
├── data/         Ligas, equipamentos, personagens e definições dos ambientes
├── entities/     Cavaleiros, cavalos, lanças e ragdoll
├── game/         Fluxo da partida, estados e regras da justa
├── systems/      Áudio, física, câmera, entrada e persistência
├── ui/           HUD, menus, lojas e Design System
└── world/        Arena, plateia e ambientes da residência
public/           Assets servidos pelo jogo e configuração de balanceamento
scripts/          Preparação de assets, geração de áudio e capturas
tests/            Testes de regras, interface, áudio e renderização
docs/screenshots/ Capturas utilizadas neste README
```

O balanceamento é carregado de [`public/config/balanceamento.json`](public/config/balanceamento.json). As definições de equipamentos, ligas e ambientes ficam em [`src/data/`](src/data/).

### Verificações

```bash
# Checagem de TypeScript
npm run typecheck

# Regras e balanceamento
npm run test:regras

# Instalação do navegador usado nos testes e nas capturas
npx playwright install chromium

# Suíte no navegador desktop
npm test -- --project=desktop-chrome
```

Os testes de navegador iniciam ou reutilizam o servidor de desenvolvimento na porta `5188`.

### Atualizar as capturas

Com `npm run dev` aberto em outro terminal:

```bash
node scripts/capturas-readme.mjs
```

O script usa um contexto isolado do Chromium e um perfil de demonstração. As imagens são capturadas em **1600 × 900** e salvas em WebP dentro de `docs/screenshots/`.

Também é possível atualizar só um grupo:

```bash
node scripts/capturas-readme.mjs menus
node scripts/capturas-readme.mjs lojas
node scripts/capturas-readme.mjs residencia
node scripts/capturas-readme.mjs justa
```

## Criadores

**Knight's Heart** é um jogo de **Marco Antônio De Araujo Junior**, criado em parceria com as inteligências artificiais:

| IA | O que fez |
|---|---|
| Claude (Anthropic) | código, sistemas de jogo, física, áudio e testes |
| Codex e ChatGPT (OpenAI) | identidade visual, ilustrações e imagens de referência |
| Tripo AI | modelos 3D de armaduras, elmos, troféus e plateia |
| ElevenLabs | trilhas, efeitos sonoros e vozes dos lojistas |

O autor e as IAs também aparecem na tela **Créditos** e no epílogo, depois de vencer a última liga.

### Trilha sonora

- *Banner of the Last Kingdom*: tema principal (abertura e menus).
- *Lancefall Arena* e *Tournament of Steel*: músicas da arena.
- *Victory At The Lists* e *Crown of Victory*: vinhetas de vitória.

Todas foram geradas com ElevenLabs Music.

> O grito da abertura (`public/audio/intro_battle_cry.mp3`) é material de terceiros, sem licença. Deve ser trocado por um grito original antes de publicar o jogo.

## Créditos e assets

Os créditos são exibidos dentro do jogo e registrados em [`src/data/creditos.ts`](src/data/creditos.ts). A procedência e as condições de uso dos assets estão nos respectivos manifestos:

- [Armaduras e modelos gerados](public/models/armaduras/manifest.json).
- [Plateia e elementos da arena](public/models/arena/manifest.json).
- [Pack dos 80 troféus](public/models/trofeus/README.md).
- [Efeitos sonoros e geração local](public/audio/README.txt).
- [Vozes dos comerciantes](public/audio/voices/README.txt).

---

<div align="center">

**Knight's Heart** · Torneios da Coroa

*Um cavaleiro se reconhece pelas cores. Uma lenda, pelas conquistas.*

</div>
