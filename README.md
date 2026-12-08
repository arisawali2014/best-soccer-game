# Floodlight Derby

[![make.fun competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/competitions/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/arisawali2014/best-soccer-game/rank.svg)](https://make.fun/competitions/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/arisawali2014/best-soccer-game/reward.svg)](https://make.fun/competitions/best-soccer-game-20261207-1600)

**Floodlight Derby** is an original 5v5 broadcast-style HTML5 Canvas soccer game built from scratch with zero external network assets or third-party runtime libraries.

Take control of **Marina SC** under the stadium floodlights against **Vale United** across two 90-second halves. Shape passing triangles with AI teammates, manage sprint stamina, unleash rising curled shots with realistic 3D ball physics and Magnus bend, celebrate goals with reactive tiered stadium crowds and rippling nets, and play through to the full-time match report.

## Controls

| Action | Keyboard | Mouse |
| :--- | :--- | :--- |
| Move | `W` `A` `S` `D` or Arrow Keys | Cursor aim assist |
| Sprint | `Shift` | — |
| Pass / Through-ball (on ball) | `Space` or `J` (hold for driven pass) | Left Click |
| Tackle Lunge (off ball) | `Space` or `J` | Left Click |
| Shoot (hold for power, loft & curl) | `X` or `K` | Right Click |
| Switch Controlled Player | `Q`, `C`, or `Tab` | — |
| Pause / Resume | `P` or `Esc` | — |
| Toggle WebAudio Sound | `M` | — |
| Kick Off / Rematch | `Enter` or `Space` | Click button |

## Features

- **3D Ball & Shot Physics**: Ground friction, turf bounce, height scaling, speed trails, post/crossbar rebounds, net deformation ripples, and airborne Magnus curve from lateral movement.
- **Tactical 5v5 AI**: Dynamic formation anchors, support runs and open passing lanes for teammates, intelligent pressing and shooting for opponents, plus angle-narrowing diving goalkeepers.
- **Stamina & Switching**: Sprinting drains stamina (`Shift`) while jogging/standing recovers it; smart player switching snaps to the defender closest to the ball or threat.
- **Broadcast Stadium Atmosphere**: Tiered North, South, East, and West stands filled with red & blue supporters that bounce and cheer as crowd energy surges, floodlight cones, animated perimeter boards, corner flags, radar minimap, and synthesized WebAudio effects (kick thump, referee whistle, post clang, tackle, and filtered crowd roar).
- **Offline & Static**: Pure static files under `game/` with ES modules and WebAudio synthesis—zero network requests.

## Source Layout

- `game/index.html` — Entry page and accessible live status region
- `game/src/config.js` — Pitch geometry, team rosters, kits, and physics/match constants
- `game/src/random.js` — Deterministic Mulberry32 PRNG
- `game/src/input.js` — Unified keyboard and mouse controller
- `game/src/audio.js` — Procedural WebAudio synthesizer
- `game/src/physics.js` — 3D ball simulation, Magnus curve, goal/post/net collisions, and tackles
- `game/src/ai.js` — Team formation anchors, support runs, pressing, and goalkeeper AI
- `game/src/match.js` — Match clock, halves, goal celebration, restarts, stats, and particles
- `game/src/render.js` — 2.5D stadium, crowd, turf, players, ball, HUD, and overlays
- `game/src/shots.js` — Deterministic `?shot=start|play|mid|end&seed=1` scene staging
- `game/src/main.js` — Fixed-timestep game loop and viewport scaling

## Run Locally

```bash
node serve.ts
# Open http://localhost:8080 in a desktop browser
```

Build the submission dossier locally (Node 22+):

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](./LICENSE).
