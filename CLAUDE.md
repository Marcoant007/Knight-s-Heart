# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

First playable slice is built (working title *Justa de Ferro*): league vs 6 AI opponents, training vs quintain, shop, localStorage save, real Rapier ragdoll. Progress log and design brief: `artifacts/game-progress.md`.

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

Balance values live in `public/config/balanceamento.json`, which is read at runtime. Defaults and the schema are in `src/config/balanceamento.ts`, and `tests/rules.spec.ts` fails if the two files drift apart. Space units: meters, +Z is the rider's forward, and the rider's right is −X.

The Three.js skill pack from `threejs-game-skills/` (a clone of `majidmanzarpour/threejs-game-skills`) is installed at project level in `.claude/skills/`. `threejs-game-director` is the entry point and routes work to the other skills. To scaffold, use `.claude/skills/threejs-gameplay-systems/scripts/create_threejs_game.py`. The user has **no** Tripo, Gemini or ElevenLabs keys, so the 3D, image and audio generator skills can't call their APIs. 3D models come from the user instead (see below). Treat the `threejs-game-skills/` clone as reference only, never as part of the game build.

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
