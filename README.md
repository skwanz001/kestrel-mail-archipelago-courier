# Kestrel Mail — Archipelago Courier

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/skwanz001/kestrel-mail-archipelago-courier/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/skwanz001/kestrel-mail-archipelago-courier/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

A golden-hour flight game built for the [make.fun best flight game bounty](https://make.fun/c/best-flight-game-20261219-1200).
You fly the evening post over a volcanic archipelago in a cream-and-vermilion
mail plane: thread three checkpoint rings, drop a parcel by parachute onto
Parcel Cay, then land in the painted zone at Port Sable before the light —
and the fuel — runs out.

![Threading the first ring over Port Kestrel](screenshots/1-cover-ring-run.jpg)

## The run

1. **Three checkpoint rings** over the islands. Dead centre through the hoop pays double.
2. **Parcel for Parcel Cay** — line up on the painted circle, mind the wind drift, press SPACE.
3. **Land at Port Sable** — flaps down, 60 knots over the fence, touchdown in the marked zone.

Fuel burns with throttle, the wing stalls below about 47 knots, gusts roll off
the peaks, and a hard arrival bends the airframe. Any lit strip will refuel
and patch you if you stop on it — at the cost of evening light and score time.

## Controls

| Input | Action |
| --- | --- |
| W / S (or Shift / Ctrl) | Throttle lever up / down |
| ← → or A / D | Bank |
| ↑ / ↓ | Climb / descend |
| Mouse | Steer gently toward the pointer |
| SPACE | Drop the parcel |
| F | Flaps (up / half / full) |
| P or ESC | Pause |
| R | Restart the run |
| ENTER | Start / confirm |

## Play it

No build step and no network: open `game/index.html` in desktop Chrome, or
serve the folder:

```sh
node serve.ts   # then open http://localhost:8080
```

Everything is drawn and sounded in code — a software-3D island heightfield on
Canvas 2D, a hand-drawn chase-view aircraft with lit instruments, and a
synthesised radial engine, wind, ring chimes and stall horn via Web Audio.
Zero dependencies, zero external assets.

## Layout

- `game/src/world.js` — archipelago heightfield, runways, town, forest, clouds
- `game/src/flight-model.js` — throttle/energy/stall/fuel/damage flight model
- `game/src/missions.js` — rings, parcel drop, landing grade, scoring
- `game/src/render-scene.js` — sky, sea, terrain polygons, rings, settlements
- `game/src/render-aircraft.js` — the chase-view mail plane
- `game/src/render-hud.js` — compass, gauges, minimap, warnings
- `game/src/render-screens.js` — title, briefing, pause, debrief
- `game/src/input-controls.js`, `game/src/audio-synth.js`, `game/src/main.js`
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes the dossier)

## License

MIT — see [LICENSE](LICENSE).
