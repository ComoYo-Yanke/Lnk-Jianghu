# Ink Jianghu (墨江湖) — A Paper-Scroll World, A Blade of Ink

**A third-person ink-wash action roguelite running on pure HTML + WebGL (Three.js).** No build step, no network: double-click `index.html` to play in a browser — or launch the bundled **Windows desktop exe** (Electron, portable single file) and jump straight in.

![Ink Jianghu — Ink Dragon Breaks the Abyss](docs/screenshot.png)

> 中文说明见 [README.md](README.md)

## What Makes It Special

- **A living Chinese ink painting.** Every frame is rendered as rice paper: sumi-e washes with wet edges and dry-brush strokes, a paper grain, ink-line outlines, a cinnabar sun that follows your camera, the "five shades of ink", brush-written calligraphy stamps, and red seals.
- **Hack-and-slash that feels sharp.** Four-hit combos with input buffering and cancel windows, hit-stop freeze frames, directional camera punches and FOV kicks, paper-white impact flashes, launch juggles, fling-away corpses, ink slash trails, and a combo-milestone system (10 / 25 / 50 / 100 hits).
- **Two core verbs, real depth.**
  - **Dodge (Space / Shift)** with invincibility frames — dodge *during* an attack to leave a delayed **Ink Shadow** bomb, or dodge then attack to unleash a **Flash Counter**.
  - **See-Through (见切)**: graze an enemy strike during your i-frame window to trigger slow-motion and a powered-up counter.
- **Three heroes, three completely different kits** — the Wandering Ink Scribe (ranged ink waves), the Sword Dancer (lotus blooms that stack and detonate marks), and the Iron Brush (leaping ground-slam pillars).
- **Cinematic ultimates — no spinning, no orbiting.** Letterbox bars, brush-calligraphy title cards with seals and poems, hard-cut cameras and screen-wide ink strokes:
  - **Wuming · Ink Dragon Breaks the Abyss** — a solid ink dragon bursts from an ink pool, carves an S-curve across the sky, rains rows of swords, breathes an ink torrent, then plunges into a final blade storm.
  - **Qingfeng · Ink Lotus Celestial Dance** — three red-silk lotus steps strung by afterimages, a phoenix sweeping the arena, a rising leap into a giant blooming lotus that detonates every mark for damage and healing.
  - **Tiebi · Heaven-Splitting Ink Pillars** — a mountain-cleaving cleave, three quaking leaps, a stampede of ink horses, and a sky-high plunge that erupts a corridor of pillars.
- **Real ink beasts, procedurally sculpted** with their own brush shader (wet edge, dry brush, ink-dissolve): a Chen Rong–style **Chinese dragon**, a gongbi-style **phoenix**, and a Xu Beihong–style **galloping horse**.
- **Six bosses + three mid-bosses, each with real mechanics.** The Ink Tiger (pounce, roar cone, tail sweep), Paper-Umbrella Bride (spinning umbrella rings, paper-blade fans, blinks, paper rain), Iron-Faced Judge (long brush sweeps, verdict seals, chains), the Ink General, the Mad Painter (cage zones), and Wuxiang (blink slashes, double ink rain) — all with two phases, boss-music shifts, and signature "Mo Sha" ultimates.
- **Three acts, nine scenes, an endless abyss.** Misty bamboo rain → snowy broken bridge → the abyss of ink; step through ink gates between scenes, then loop through all six bosses in Endless mode.
- **12 stackable boons**, 16 achievements, a codex panel, best-layer tracking, and a save reset.
- **Sound that hits.** A custom WebAudio engine layers **original procedural synthesis** with **180 embedded CC0 / public-domain recordings** — real sword swishes, punches, bone crunches, gong, temple bells, taiko, zither (Dan Tranh), tiger roars, galloping hooves, rain and wind. A dedicated clean punch bus preserves 55–70 Hz sub-bass and transients, reverb ducks on every hit, and every event from footsteps (surface-aware!) to low-HP heartbeat, boss phase shifts and ink transitions has its own sound.

## Play It

| Option | How |
| --- | --- |
| **Windows desktop exe (recommended)** | Double-click `dist/墨江湖-1.0.0-便携版.exe` — a single portable file, no install, no browser. Saves are kept in a `userdata/` folder next to the exe. First launch takes ~8–15 s while the runtime unpacks to a temp folder (cleaned up on exit). For instant startup use `dist/墨江湖-1.0.0-绿色版/墨江湖.exe` (unpacked folder, same double-click). The exe is unsigned, so Windows SmartScreen may ask you to click *More info → Run anyway*. |
| **Browser** | Open `index.html` in a desktop browser (Chrome / Edge recommended; fullscreen looks best). |
| **Build the exe yourself** | With Node.js 20+, run `npm install` then `npm run dist` (output in `dist/`; `npm start` previews in Electron). |

## Controls

| Input | Action |
| --- | --- |
| `W A S D` | Move (camera-relative) |
| Mouse | Rotate camera (pointer lock) |
| Left Click / `J` | Four-step combo (hold to chain, buffered inputs) |
| `E` / `R` | Hero skill |
| `Space` / `Shift` | Dodge (i-frames · Ink Shadow · Flash Counter · See-Through) |
| `Q` | Ultimate (needs full Ink Gauge) |
| `M` | Mute |
| `F11` / `F` | Toggle fullscreen |
| `Esc` / `P` | Pause / resume |

## Under the Hood

- **Zero dependencies at runtime** beyond a vendored `three.js` r160 (`vendor/three.min.js`); classic `<script>` tags, no bundler, works from `file://`.
- **All audio is generated or embedded** — `js/audio.js` (~1,700 lines: synthesis layers, buses, ambience scenes, boss music, generative zither score) plus `js/sfx_data.js` (base64 samples, no CORS issues).
- **Renderer**: ink-wash toon shader with animated paper grain, ink-line edge detection, ink-bleed/bloom, impact-frame post processing, dynamic resolution scaling.
- **Desktop shell**: Electron 45 + electron-builder (portable target), custom seal icon, single-instance lock, portable saves, `--smoke-test` self-check mode.

## Project Layout

```
index.html            Page + UI
main.js               Electron main process (window, single instance, portable saves, smoke test)
package.json          Desktop dependencies and electron-builder config
build/icon.ico        App icon
css/                  UI styles (HUD, title, scrolls, boons, panels)
js/audio.js           Audio engine (synth + sample layers + buses + ambience / boss music)
js/sfx_data.js        Embedded real-world samples (base64; see assets/sfx/CREDITS.md)
js/inkfx*.js          Ink rendering core and FX pools (slashes, pillars, glyphs, cracks, sword rain, lotuses)
js/inkbeasts.js       Ink creatures: dragon, phoenix, horse, mist, blade trail
js/models.js          Heroes and eight enemy types
js/bosses.js          Six boss models
js/world*.js          Paper terrain, props, and nine scene themes
js/post.js            Post-processing (ink lines, paper grain, bloom, ink wipe)
js/data.js            Story, boons, acts, heroes, bosses, achievements
js/game.js            Main loop, camera, input, flow, saves, achievements, fullscreen
js/combat*.js         Moves, ultimates, feel bus, damage, pickups, webs, reactions
js/ai.js              Enemy and boss AI
vendor/three.min.js   three.js r160 (local, offline)
assets/sfx/CREDITS.md Sound sample sources and licenses
docs/screenshot.png   README screenshot
dist/                 Built artifacts (portable exe and unpacked folder)
```

## License

- Game code and original art / synthesized audio: **MIT License** — see [LICENSE](LICENSE).
- Third-party: three.js (MIT, `vendor/THREE_LICENSE`), Electron (MIT, desktop build only), sound samples CC0 / public domain (two CC-BY clips credited in [assets/sfx/CREDITS.md](assets/sfx/CREDITS.md)).