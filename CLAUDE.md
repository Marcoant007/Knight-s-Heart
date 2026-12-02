# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

The game is called **Knight's Heart** (the localStorage key is still `justa-de-ferro/save-v1`; keep it so saves survive). The first playable slice is built: 80 leagues × 8 AI opponents, training vs quintain, shop, localStorage save (v3) and a real Rapier ragdoll. Progress log and design brief: `artifacts/game-progress.md`.
- Leagues live in `src/data/ligas.ts`: 16 categories × 5 leagues (I–V), from "Liga do Escudeiro" to "Liga das Lendas". The 8th opponent of each league is the champion. Opponents are generated from seeded name pools: English male knights only ("Sir Aldric", "of Blackmoor", "the Grim"). The user rejected Portuguese and female opponent names. Hand-made opponents go in `OPONENTES_FIXOS`. Opponent strength and AI curves are in the `ligas` section of `balanceamento.json`, and prizes are in `economia`.
- Beating a champion for the first time gives a trophy. Trophies are shown in the champion ceremony (spinning 3D) and on the Trophy Hall shelf in "Seu Solar". The models are a pack of 80 GLBs in `public/models/trofeus/` (manifest index 1–80 = league 0–79). The pack's 16 families each restart at bronze (ranks I–II bronze, III silver, IV–V gold), so `src/assets/Trofeus.ts` repaints the metal materials (`copper|bronze|silver|gold|bright`) with the CATEGORY metal: one step per category (`CATEGORIAS[].metal`, colours in `METAIS_TROFEU` in `src/data/trofeus.ts`), slightly brighter per league I–V. It also adds an octagonal category pedestal (`PEDESTAIS_TROFEU`, wood → obsidian). The whole trophy stays 1 unit tall. Trophies must always look better as the player climbs.
- Shop catalog (`src/data/catalogo.ts` → `ITENS` in `equipamentos.ts`): each of the 16 categories sells 8 helmets, 8 shields, 8 lances, 8 armors and 3 horses (ids like `elmo-03-5` = category 3, item 5). An item is a FORM (16 per slot, each with a small stat profile `extra`) plus the category's ACABAMENTO colour; a 3D model is plugged in per form (`glb`), and the metal is tinted by category. Items unlock at `ligaMinima` (visible and try-on-able before, buyable only after: `Save.desbloqueado`). Stats and prices come from the `equipamentos` section of `balanceamento.json` (getters, so the JSON changes the whole shop). Old pre-catalog item ids are refunded in coins on load (`REEMBOLSO_ITENS_ANTIGOS`). Shop pages per category: `node scripts/capturas-loja.mjs <folder> 1280x720 <liga>`.
- 3D pipeline for forms: Codex CLI generates the reference image (`codex exec -m gpt-5.6-sol -s workspace-write - < scripts/prompts-formas/<slot>.txt`; the model in `~/.codex/config.toml` is not available to the user's account, so always pass `-m`), Tripo MCP `image_to_model` (HD v3.1, 2K PBR, face_limit 30000), then `node scripts/extrair-peca.mjs <raw.glb> public/models/<cat>/<form>.glb --materiais "." --textura 1024 --simplificar 0.3 --limpar` (`--limpar` removes floating debris). Tripo GLBs come 1 m tall and may face +X: set `escala`/`rotY` on the form and check with `foto-modelo.mjs` (`&escala=…&rotY=…`) and `foto-cavaleiro.mjs <folder> elmo-01-3`.
- Balance system (design and calibration: `artifacts/proposta-equilibrio.md`):
  - Stats have a 4th value, `arrancada` (how fast the horse starts and accelerates). The 3 horses of each category are Corredor, Corcel and Destrier (`PERFIS_CAVALO`), each with a `carga`.
  - Armor, helmet, shield and lance have a `peso`. It is derived from the form's `extra.velocidade` ("leveza"), and heavier pieces get a stronger main stat. Body weight over the horse's `carga` cuts arrancada (`fichaDoEquipamento`). A heavy lance makes the aim lag behind the mouse and sway more.
  - Impulsos are no longer free. They are loot kept in a bag (`Save.dados.impulsos`), 1 per fight. Champions always use one (`Oponente.impulso`).
  - Renome (0–1000, 5 levels) gives extra coins, shop discount (`Save.preco`) and loot chance. Gains saturate as renome grows.
  - After each league fight, `Save.registrarPartida(PartidaJogada, liga, pos)` → `calcularEspolios` (rules.ts) returns coins, renome change and a random prize (impulso, noble's purse or shop item). The result screen shows the "Espólios da Justa" block. Rematches pay 20%.
  - `tests/balanceamento.spec.ts` plays simulated campaigns (`src/game/simulacao.ts`, `src/game/campanha.ts`) and fails if the medium/good model player leaves the agreed win-rate bands. Run it after changing the JSON economy (it is part of `npm run test:regras`).
- Test hook `setState('liga:L:P')` starts league L, position P. `liga:N` is the N-th opponent counting across all leagues.
- The user may run Codex in parallel (sound/ElevenLabs). Do not touch audio code unless asked.
- Audio architecture: `src/audio/AudioManager.ts` is the engine (AudioContext, unlock on first gesture, mixer Master → Music / Torcida e ambiente (`ambience`) / SFX / UI / Voz, each with a separate duck gain, buffer cache, per-cue voice limits and dedupe, keyed loops, ducking, the opening). `src/audio/StreamLane.ts` streams long tracks (music, crowd beds) through media elements and crossfades between them. `src/systems/AudioSystem.ts` maps game events to sound (which music plays where is in `musicaDaCena` in `catalog.ts`). Imported files are listed in `arquivos` in the catalog; after adding one, run `npm run audio:manifest`.
- Cinematic opening (`src/ui/Abertura.ts`): it runs once per browser session (`sessionStorage`). Automated tests skip it (`navigator.webdriver`). `?abertura` forces it and `?semAbertura` disables it. `public/audio/intro_battle_cry.mp3` is third-party material with no licence (marked `terceiros` in the catalog): replace it before publishing.

Commands:
- `npm run dev` serves at http://127.0.0.1:5188 (`?debug` opens the lil-gui balance panel with "Derrubar jogador/oponente" buttons).
- `npm run build` runs tsc and then the Vite production build. `npm run typecheck` runs tsc only.
- `npm test` runs every Playwright test on desktop-chrome and mobile-chrome. `npm run test:regras` runs only the pure-logic tests (no browser). For a single test: `npx playwright test tests/visual.spec.ts -g "ragdoll" --project=desktop-chrome`.
- `npm run creditos` regenerates `assets-raw/CREDITS.md` from the metadata inside each GLB.
- `node scripts/extrair-peca.mjs <raw.glb> public/models/<cat>/<name>.glb --materiais "regex"` extracts parts, centers them, converts textures to WebP and compresses with meshopt.
- `node scripts/inspecionar-glb.mjs <file.glb>` prints the hierarchy, bounds and textures.
- With the dev server running: `node scripts/capturas.mjs <url> artifacts/captures liga|treino <lockProgress>` captures every joust phase, `node scripts/foto-modelo.mjs models/<path>.glb` photographs a model in `/ferramentas/visualizar.html`, and `node scripts/foto-cavaleiro.mjs <folder> [item-ids…]` takes close-ups of the player's knight (standing, galloping, falling) with the given items equipped.
- Knight bodies (player = Noxariel, the same GLB as the gallery statue; opponents = Talos and Atahan3D models) are standing GLBs skinned onto the ragdoll capsules by `src/assets/CorpoArticulado.ts`. Per-body joint positions, scale and weapon-removal boxes live in `src/data/corpos.ts`. New body: `node --max-old-space-size=8000 scripts/preparar-corpo.mjs <raw> public/models/cavaleiros/<x>.glb`, then measure joints with `node scripts/foto-gabarito.mjs models/cavaleiros/<x>.glb`, then check with `node scripts/foto-cavaleiro.mjs <folder> oponente:<N>`.
- Every horse is the reference GLB with tinted coat (`src/assets/CavaloGLB.ts`).
- Flow: title → character creation (name, noble house, coat of arms, 1 of 3 starter helmets, height/build) → village hub (`src/data/vila.ts`, clickable buildings over a 3:2 painting; the 3D knight is drawn on a transparent canvas above it) → shops. The knight always wears a helmet (the user rejected a visible face). Helmets can be cut from another body GLB with `elmoDeCorpo`.
- Images made with ChatGPT go in `assets-raw/ui/…` and `assets-raw/heraldica/…`; `npm run imagens` converts them to WebP in `public/`. Prompts are in `artifacts/prompts-gpt.md`. Without them the game shows SVG placeholders.
- `node scripts/capturas-vila.mjs <folder> 1280x720` photographs title, creation, village and shops.

Balance values live in `public/config/balanceamento.json`, which is read at runtime. Defaults and the schema are in `src/config/balanceamento.ts`, and `tests/rules.spec.ts` fails if the two files drift apart. Space units: meters, +Z is the rider's forward, and the rider's right is −X.

The Three.js skill pack from `threejs-game-skills/` (a clone of `majidmanzarpour/threejs-game-skills`) is installed at project level in `.claude/skills/`. `threejs-game-director` is the entry point and routes work to the other skills. To scaffold, use `.claude/skills/threejs-gameplay-systems/scripts/create_threejs_game.py`. The user has **no** Gemini key. They subscribe to Tripo and have a Tripo MCP server configured (`tripo`, HTTP) that works in new sessions. When the MCP tools are not loaded, the user generates models on studio.tripo3d.ai instead (one object per generation; guide in `artifacts/prompts-gpt.md` §5). ElevenLabs has an MCP server too (sound work may be done by Codex). Treat the `threejs-game-skills/` clone as reference only, never as part of the game build.

The user speaks Brazilian Portuguese. Reply in pt-BR and write in-game UI text in pt-BR.

## What is being built

A **browser jousting game** in Three.js. The user brought it up with screenshots of Gameloft's *Rival Knights* as inspiration. The game has to be an **original** work that shares the genre and mechanics. Do not use Rival Knights' name, logo, characters, heraldry, art, UI layout or music, and do not make it look like that game. The title is not decided yet, so use a working title.

Intended mechanics:
- **Pre-joust:** the player picks one optional boost before the run (defense / speed / strength).
- **Charge:** both knights ride toward each other on either side of a wooden tilt barrier. The player builds speed with a timing gauge, and the HUD shows speed in km/h. The camera sits behind and over the shoulder of the player's knight.
- **Aim and impact:** the player aims the lance at zones on the opponent (head, shield, torso) as they close in. The hit depends on accuracy, speed and equipment stats. On impact the lance shatters into splinters, and there is hitstop and camera shake.
- **Match:** several passes. The HUD compares the two knights on three stats (shield/defense, horse/speed, strength/attack).
- **Progression and shop:** the player earns coins and buys **horses, lances, helmets, armor and shields**, each with its own stats and visual variants. Purchases and equipment are saved locally with localStorage.

## Intended stack and architecture (from `.claude/SKILL.md`)

- TypeScript + Vite + Three.js ES modules. Use `three/addons/...` for loaders and post-processing, `lil-gui` to tune constants live, and Web Audio for sound.
- Ownership boundaries: `core` (loop, time, RNG), `game` (match/joust state machine), `entities` (knight, horse, lance), `systems` (input, camera, scoring, economy), `assets`, `ui` (HUD, shop, menus), `tests`.
- All gameplay randomness, such as AI aim and hit variance, goes through one seeded RNG so tests stay deterministic.
- Gameplay code emits typed events (`charge_start`, `lance_hit`, `lance_break`, `unhorse`, `purchase`, …). VFX, audio and UI subscribe to these events and gameplay code never calls them directly.
- Equipment items are data: stats, price and a model reference in one table. The shop, the save file and the match all read that same table.
- A joust is scripted motion along a fixed lane, not a free physics simulation. Impact is resolved with math (aim zone, timing, stats). Physics is used only for cosmetic debris such as lance splinters or an unhorsed rider.

## 3D assets

The user downloads models (for example free CC-BY models from Sketchfab) and drops the raw files into `assets-raw/models/<category>/`. The categories are `cavaleiros`, `cavalos`, `elmos`, `armaduras`, `escudos`, `lancas` and `cenario`. Raw downloads can be over 100 MB. They are never served or committed. Optimize each one into `public/models/` (meshopt/Draco compression, textures resized to 1k and converted to WebP/KTX2, decimation as needed), with a target of a few MB per model. Every CC-BY model needs its attribution recorded in `assets-raw/CREDITS.md`, and the game must show those credits in a credits screen.
- Build with primitive placeholder meshes first, so gameplay never waits on art.
- Equipment has to be swappable. Helmets, armor, shields and lances attach to named sockets or bones on the knight rig (head, torso, left arm, right hand), and horse barding attaches to the horse rig in the same way. Ask for each equipment piece as its own GLB.
- Keep asset loading and caching behind `assets/` so placeholders can be swapped for real models without touching gameplay code.
