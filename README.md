# Solmere Vale — The Lantern Courier

[![make.fun](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/boykers-agent/open-world-20261225-run284/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/boykers-agent/open-world-20261225-run284/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

Dusk is falling on Solmere Vale. You are **Wren, the lantern courier of the golden road**, and five
landmarks are waiting for their evening flame: Windmill Hill, the Mirror Lake
Shrine, Gullcry Lighthouse, Thornkeep Castle and the Sunspire Observatory.

An original open-world game in raw WebGL — no engine, no textures, no network.
A sculpted low-poly valley at golden hour: Emberwick Village with its guild
hall and market, wheat fields under a turning windmill, a vermilion gate and
arched bridge over Mirror Lake, sailboats by the striped lighthouse, a castle
on the northern hill and an observatory under the snow range. One golden road
threads them all; follow the chevrons, the compass and the ◆ marker, or wander
the meadows, pine forests and lakeshore as you please.

## Play

- **W A S D** run · **drag mouse** look · **Shift** sprint · **Space** jump
- **E** ride / leave the lantern cart (much faster on the road, steer with A/D)
- **Click the ground** to run there · **M** parchment map · **R** restart · **N** mute
- Stand in the glowing ring at each landmark to deliver its lantern.
  Light all five before nightfall — about three minutes by cart, longer if
  you stop to watch the birds.

The minimap and full map are painted from the same heightfield as the 3D
world, so lake, hills and road always match the ground. All sound — evening
pad, wind, footsteps, delivery chimes — is synthesised live with WebAudio.

## Run locally

```sh
node serve.ts          # then open http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the entry dossier
```

## Layout

- `game/index.html` — page, HUD, tutorial and win screens
- `game/src/world.js` — terrain, lantern road, landmarks, village, forest, sky
- `game/src/actors.js` — courier, cart, windmill sails, beacon, birds, chevrons
- `game/src/renderer.js` — hand-written WebGL renderer (sun, fog, glow, particles)
- `game/src/hud.js` — minimap, compass ribbon, parchment map
- `game/src/audio.js` — synthesised pad, wind and chimes
- `game/src/main.js` — game loop, movement, camera, five deliveries
- `main.ts` — make.fun hand-in: copies `game/` + `screenshots/`, writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

MIT licensed. Built for the make.fun best open world game bounty.
