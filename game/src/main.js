// Kestrel Mail — Archipelago Courier.
// Game orchestration: states (title, briefing, flying, pause, debrief),
// the mission queue, parcel-drop physics, scoring, camera work and the
// render pipeline that layers scene, aircraft, HUD and screens.

import {
  buildTownHouses, buildPineForest, buildCloudBank, LIGHTHOUSES,
  terrainHeight, nearestIslandName, DROP_ZONE,
} from './world.js';
import {
  createAircraft, resetAircraft, stepFlight, windAt, bearingTo, clamp, KNOTS,
} from './flight-model.js';
import {
  buildMissionQueue, RINGS, ringCrossing, scoreRingPass,
  scoreParcelDrop, gradeLanding, finalGrade,
} from './missions.js';
import {
  createCamera, drawSkyAndSun, drawSea, drawTerrain, drawRunway,
  drawDropZone, drawCheckpointRing, drawSettlements, drawCloudBank,
  createParticleSystem, drawParcelCrate, RUNWAYS,
} from './render-scene.js';
import { drawChaseAircraft, drawAircraftShadow } from './render-aircraft.js';
import {
  drawCompassStrip, drawMissionBanner, drawPrimaryReadouts,
  drawInstrumentPanel, drawObjectivePointer, drawMinimap,
  drawWarnings, drawToast,
} from './render-hud.js';
import {
  drawTitleScreen, drawBriefingScreen, drawPauseScreen, drawDebriefScreen,
} from './render-screens.js';
import { createControls, readControlWishes, drainPressed } from './input-controls.js';
import { createAudioRig } from './audio-synth.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const controls = createControls(canvas);
const audio = createAudioRig();
const camera = createCamera();
const particles = createParticleSystem();
const houses = buildTownHouses();
const trees = buildPineForest();
const clouds = buildCloudBank();

const game = {
  state: 'title',
  plane: createAircraft(),
  missions: buildMissionQueue(),
  legIndex: 0,
  score: 0,
  legScores: [],
  crate: null,
  crateDropped: false,
  toast: null,
  time: 0,
  endTimer: -1,
  endResult: null,
  servicedAtStop: false,
  stallHornTimer: 0,
  shotMode: null,
};

function currentMission() {
  return game.missions[Math.min(game.legIndex, game.missions.length - 1)];
}

function showToast(text, seconds = 3.2) {
  game.toast = { text, ttl: seconds };
}

function startRun() {
  resetAircraft(game.plane);
  game.missions = buildMissionQueue();
  game.legIndex = 0;
  game.score = 0;
  game.legScores = [];
  game.crate = null;
  game.crateDropped = false;
  game.endTimer = -1;
  game.endResult = null;
  game.state = 'briefing';
}

function completeLeg(points, toastText) {
  game.score += points;
  game.legScores.push({ title: currentMission().title, points });
  showToast(`${toastText}  +${points}`, 3.6);
  game.legIndex += 1;
  if (game.legIndex >= game.missions.length) {
    finishRun(true, 'Port Sable, last light', 'Every letter delivered, and the kettle is on.');
  }
}

function finishRun(won, headline, detail) {
  if (game.state === 'debrief') return;
  const plane = game.plane;
  const grade = finalGrade(game.score, plane.elapsed, won ? plane.fuel : 0);
  const lines = game.legScores.map((leg) => ({ label: leg.title, value: leg.points }));
  if (won) {
    lines.push({ label: 'Swift evening bonus', value: grade.timeBonus });
    lines.push({ label: 'Fuel in hand bonus', value: grade.fuelBonus });
  }
  game.endResult = {
    won,
    headline,
    detail,
    lines,
    total: won ? grade.grand : game.score,
    rank: won ? grade.rank : 'The post waits for a steadier hand.',
  };
  game.state = 'debrief';
  if (won) audio.fanfare();
}

function dropParcel() {
  const plane = game.plane;
  if (game.crateDropped || plane.onGround) return;
  game.crateDropped = true;
  game.crate = {
    x: plane.x, y: plane.y - 4, z: plane.z,
    vx: Math.sin(plane.heading) * plane.speed,
    vy: plane.verticalSpeed - 2,
    vz: -Math.cos(plane.heading) * plane.speed,
    age: 0, chuteOpen: false, landed: false,
  };
  audio.parcelAway();
  showToast('Parcel away!', 2.2);
}

function stepParcel(dt) {
  const crate = game.crate;
  if (!crate || crate.landed) return;
  crate.age += dt;
  if (crate.age > 0.75) crate.chuteOpen = true;
  const wind = windAt(game.time, crate.y);
  if (crate.chuteOpen) {
    crate.vy = Math.max(crate.vy - 22 * dt, -7.5);
    crate.vx += (wind.x * 0.85 - crate.vx) * dt * 0.8;
    crate.vz += (wind.z * 0.85 - crate.vz) * dt * 0.8;
  } else {
    crate.vy -= 9.81 * dt;
  }
  crate.x += crate.vx * dt;
  crate.y += crate.vy * dt;
  crate.z += crate.vz * dt;
  const ground = Math.max(0, terrainHeight(crate.x, crate.z));
  if (crate.y <= ground + 1) {
    crate.y = ground + 1;
    crate.landed = true;
    const distance = Math.hypot(crate.x - DROP_ZONE.x, crate.z - DROP_ZONE.z);
    particles.burst(crate.x, crate.y + 2, crate.z, 42, '#ffd9a0', 13, 1.1);
    audio.parcelLanded();
    if (currentMission().kind === 'drop') {
      const points = scoreParcelDrop(distance);
      const verdict = distance <= DROP_ZONE.radius
        ? 'Parcel in the circle!'
        : `Parcel down ${Math.round(distance)} m from the mark`;
      completeLeg(points, verdict);
    }
  }
}

function handleFlightEvents(events) {
  const plane = game.plane;
  for (const event of events) {
    if (event === 'stall-start') {
      audio.stallHorn();
      showToast('Stall! Nose down, power on.', 2.4);
    } else if (event === 'touchdown') {
      audio.touchdown();
      particles.burst(plane.x, plane.y + 1, plane.z, 26, '#d8c9a8', 9, 0.9, -2);
    } else if (event === 'hard-landing') {
      audio.hardThump();
      showToast('That landing bent something.', 2.8);
      particles.burst(plane.x, plane.y + 1, plane.z, 40, '#c9b18a', 13, 1.1, -2);
    } else if (event === 'takeoff') {
      showToast('Airborne again.', 2);
      game.servicedAtStop = false;
    } else if (event === 'rough-landing') {
      audio.hardThump();
      showToast('Rough field. Throttle up to climb out, or stop and mend.', 3.4);
    } else if (event === 'splashdown') {
      audio.splash();
      particles.burst(plane.x, 3, plane.z, 90, '#cfe8ef', 17, 1.4, -13);
      scheduleEnd(false, 'Down in the harbour', 'The mail is damp, the pilot is sheepish, the boat is coming.');
    } else if (event === 'crash-water') {
      audio.splash();
      audio.hardThump();
      particles.burst(plane.x, 3, plane.z, 130, '#e8f4f8', 24, 1.6, -13);
      scheduleEnd(false, 'A very wet arrival', 'Kestrel will fly again after a long tow and longer repairs.');
    } else if (event === 'crash-terrain') {
      audio.hardThump();
      particles.burst(plane.x, plane.y + 3, plane.z, 110, '#8a7a63', 20, 1.5, -9);
      scheduleEnd(false, 'Into the hillside', 'The evening post does not get through tonight.');
    } else if (event && event.type === 'runway-contact') {
      onRunwayContact(event);
    }
  }
}

function scheduleEnd(won, headline, detail) {
  if (game.endTimer < 0) {
    game.endTimer = 2.6;
    game.pendingEnd = { won, headline, detail };
  }
}

function onRunwayContact(contact) {
  const plane = game.plane;
  const mission = currentMission();
  const isFinalStrip = contact.runway === RUNWAYS[1];
  if (mission.kind === 'land' && isFinalStrip) {
    const grade = gradeLanding({
      sinkRate: contact.sinkRate,
      speedKnots: plane.speed * KNOTS,
      along: contact.along,
      across: contact.across,
      runway: contact.runway,
    });
    game.score += grade.points;
    game.legScores.push({ title: mission.title, points: grade.points });
    game.legIndex += 1;
    showToast(`${grade.verdict}  +${grade.points}`, 4);
    scheduleEnd(true, 'Port Sable, last light', grade.verdict);
  } else if (mission.kind === 'land' && !isFinalStrip) {
    showToast('Port Kestrel — fuel and repairs, then north to Sable.', 3.4);
  } else {
    showToast(`${contact.runway.name} — stop for fuel and repairs.`, 3.2);
  }
}

function stepGame(dt) {
  const plane = game.plane;
  game.time += dt;
  if (game.toast) {
    game.toast.ttl -= dt;
    if (game.toast.ttl <= 0) game.toast = null;
  }
  particles.update(dt);
  if (game.shotMode) return; // seeded screenshot pose: render only

  const pressed = drainPressed(controls);
  if (pressed.length) audio.ensureStarted();

  if (game.state === 'title') {
    // Gentle autopilot so the title sits over a living scene.
    const wishes = {
      roll: Math.sin(game.time * 0.16) * 0.35,
      pitch: clamp((330 - plane.y) / 160, -0.4, 0.4),
      throttle: plane.throttle < 0.66 ? 1 : 0,
    };
    handleFlightEvents(stepFlight(plane, wishes, dt, game.time));
    if (pressed.includes('enter') || pressed.includes('pointer')) startRun();
    return;
  }
  if (game.state === 'briefing') {
    if (pressed.includes('enter') || pressed.includes(' ')) game.state = 'flying';
    return;
  }
  if (game.state === 'debrief') {
    audio.updateEngine(0, 0, false);
    if (pressed.includes('enter')) startRun();
    return;
  }
  if (pressed.includes('p') || pressed.includes('escape')) {
    game.state = game.state === 'paused' ? 'flying' : 'paused';
  }
  if (game.state === 'paused') return;
  if (pressed.includes('r')) { startRun(); return; }
  if (pressed.includes('f')) {
    plane.flaps = plane.flaps >= 1 ? 0 : plane.flaps + 0.5;
    showToast(plane.flaps === 0 ? 'Flaps up' : `Flaps ${Math.round(plane.flaps * 30)}°`, 1.6);
  }
  if (pressed.includes(' ') && currentMission().kind === 'drop') dropParcel();

  const prev = { x: plane.x, y: plane.y, z: plane.z };
  const wishes = readControlWishes(controls, dt);
  const events = stepFlight(plane, wishes, dt, game.time);
  handleFlightEvents(events);
  stepParcel(dt);
  audio.updateEngine(plane.throttle, plane.speed, true);

  if (plane.stalled) {
    game.stallHornTimer -= dt;
    if (game.stallHornTimer <= 0) {
      audio.stallHorn();
      game.stallHornTimer = 0.85;
    }
  }
  if (plane.damage > 55 && Math.random() < dt * 22) {
    particles.burst(plane.x, plane.y + 2, plane.z, 2, 'rgba(70,64,80,0.8)', 3, 1.6, 2.5);
  }

  // Checkpoint ring threading.
  const mission = currentMission();
  if (mission.kind === 'ring') {
    const ring = RINGS[mission.ringIndex];
    const crossing = ringCrossing(ring, prev, plane);
    if (crossing && crossing.through) {
      const points = scoreRingPass(crossing.offCentre, ring.radius);
      particles.burst(ring.x, ring.y, ring.z, 80, '#ffd166', 24, 1.3, -3);
      audio.ringChime();
      const centred = crossing.offCentre < ring.radius * 0.3;
      completeLeg(points, centred ? 'Dead centre through the hoop!' : 'Through the ring!');
    } else if (crossing && !crossing.through) {
      showToast('Missed the hoop — circle back and thread it.', 2.8);
    }
  }

  // Stopped on a strip: the ground crew tops up fuel and patches canvas.
  if (plane.onGround && plane.groundRunway && plane.speed < 3 && !game.servicedAtStop) {
    game.servicedAtStop = true;
    if (plane.fuel < 97 || plane.damage > 6) {
      plane.fuel = 100;
      plane.damage = Math.max(0, plane.damage - 65);
      showToast('Fuelled and patched. Throttle up when ready.', 3.2);
    }
  }

  if (Math.hypot(plane.x, plane.z) > 5800 && !plane.onGround) {
    showToast('Open ocean — turn back to the islands.', 2.4);
  }
  if (plane.damage >= 100) {
    scheduleEnd(false, 'Kestrel gives up', 'Too much bent metal. The run ends here.');
  }
  if (plane.fuel <= 0 && plane.onGround && plane.speed < 2) {
    scheduleEnd(false, 'Out of fuel', `Down near ${nearestIslandName(plane.x, plane.z)}, short of the strip.`);
  }
  if (game.endTimer > 0) {
    game.endTimer -= dt;
    if (game.endTimer <= 0 && game.pendingEnd) {
      finishRun(game.pendingEnd.won, game.pendingEnd.headline, game.pendingEnd.detail);
    }
  }
}

function placeCamera() {
  const plane = game.plane;
  const back = 40;
  camera.x = plane.x - Math.sin(plane.heading) * back;
  camera.z = plane.z + Math.cos(plane.heading) * back;
  camera.y = plane.y + 14;
  camera.heading = plane.heading;
  camera.pitch = plane.pitch * 0.5 - 0.062;
  camera.roll = -plane.roll * 0.3;
}

function render(wishes) {
  const plane = game.plane;
  placeCamera();
  drawSkyAndSun(ctx, camera, game.time);
  drawSea(ctx, camera, game.time);
  drawTerrain(ctx, camera);
  for (const runway of RUNWAYS) {
    drawRunway(ctx, camera, runway, game.time, currentMission().kind === 'land' && runway === RUNWAYS[1]);
  }
  drawDropZone(ctx, camera, game.time, currentMission().kind === 'drop');
  drawSettlements(ctx, camera, houses, trees, LIGHTHOUSES, game.time);
  RINGS.forEach((ring, i) => {
    const mission = currentMission();
    let state = 'next';
    if (mission.kind === 'ring' && mission.ringIndex === i) state = 'active';
    if (mission.kind !== 'ring' || mission.ringIndex > i) state = 'done';
    if (mission.kind === 'ring' && mission.ringIndex < i) state = 'next';
    drawCheckpointRing(ctx, camera, ring, state, game.time);
  });
  drawParcelCrate(ctx, camera, game.crate);
  particles.draw(ctx, camera);
  drawCloudBank(ctx, camera, clouds);
  drawAircraftShadow(ctx, camera, plane);
  drawChaseAircraft(ctx, plane, wishes, game.time);

  if (game.state === 'title') {
    drawTitleScreen(ctx, game.time);
    return;
  }
  const headingDeg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  drawMissionBanner(ctx, currentMission(), game.score, plane.elapsed, game.legIndex, game.missions.length);
  drawCompassStrip(ctx, headingDeg);
  drawPrimaryReadouts(ctx, plane);
  drawObjectivePointer(ctx, plane, currentMission());
  drawMinimap(ctx, plane, currentMission(), game.crate);
  drawInstrumentPanel(ctx, plane, windAt(game.time, plane.y));
  drawWarnings(ctx, plane, game.time);
  drawToast(ctx, game.toast);
  if (game.state === 'briefing') drawBriefingScreen(ctx, currentMission(), game.legIndex);
  if (game.state === 'paused') drawPauseScreen(ctx);
  if (game.state === 'debrief' && game.endResult) drawDebriefScreen(ctx, game.endResult);
}

// Deterministic screenshot poses (?shot=cover|delivery|landing|title):
// the real game, seeded at a photogenic moment of the run. Rendering,
// instruments and effects all run exactly as in play.
function seedScreenshotPose(name) {
  const plane = game.plane;
  game.shotMode = name;
  game.time = 41.7;
  if (name === 'title') {
    game.state = 'title';
    Object.assign(plane, { x: -2150, z: 2950, y: 415, heading: 0.64, pitch: 0.03, roll: -0.16, speed: 56, throttle: 0.72, fuel: 94, elapsed: 0 });
  } else if (name === 'delivery') {
    game.state = 'flying';
    game.legIndex = 3;
    game.score = 2140;
    Object.assign(plane, { x: 1830, z: -1020, y: 285, heading: 0.7, pitch: -0.02, roll: 0.13, speed: 42, throttle: 0.52, fuel: 61, elapsed: 214 });
    showToast('Parcel ready — SPACE over the circle', 9);
  } else if (name === 'landing') {
    game.state = 'flying';
    game.legIndex = 4;
    game.score = 2980;
    Object.assign(plane, {
      x: -2280, z: -1760, y: 118, heading: 0.24, pitch: -0.04, roll: -0.05,
      speed: 33, throttle: 0.34, fuel: 38, flaps: 1, verticalSpeed: -2.1, elapsed: 327,
    });
    showToast('Final approach — Port Sable', 9);
  } else {
    game.state = 'flying';
    game.legIndex = 0;
    game.score = 0;
    Object.assign(plane, { x: -2470, z: 3080, y: 238, heading: 0.66, pitch: 0.03, roll: -0.1, speed: 57, throttle: 0.78, fuel: 88, elapsed: 26 });
  }
  plane.propAngle = 0.7;
}

const params = new URLSearchParams(window.location.search);
if (params.has('shot')) {
  seedScreenshotPose(params.get('shot'));
} else {
  // Title backdrop: already airborne over Alder Town at golden hour.
  Object.assign(game.plane, { x: -2150, z: 2950, y: 415, heading: 0.64, speed: 56, throttle: 0.72, fuel: 94 });
}

let lastTimestamp = performance.now();
let accumulator = 0;
function frame(now) {
  const elapsed = Math.min(0.1, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  accumulator += elapsed;
  const step = 1 / 120;
  while (accumulator >= step) {
    stepGame(step);
    accumulator -= step;
  }
  render(readControlWishes(controls, 0));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
