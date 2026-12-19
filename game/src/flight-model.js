// Arcade-but-honest flight model for the mail plane "Kestrel".
// Throttle sets energy, pitch trades speed for height, bank turns the nose,
// and below stall speed the wing lets go. Fuel and airframe damage turn the
// route into decisions instead of a sightseeing lap.

import { terrainHeight, RUNWAYS, isOverRunway, runwayLocal } from './world.js';

export const STALL_SPEED = 24; // m/s, about 47 knots
export const MAX_SPEED = 84;
export const KNOTS = 1.94384;

export function createAircraft() {
  return {
    x: -2980, z: 3950, y: 255,
    heading: 0.55, pitch: 0.02, roll: 0,
    speed: 52, throttle: 0.72,
    verticalSpeed: 0, fuel: 100, damage: 0,
    onGround: false, groundRunway: null,
    stalled: false, buffet: 0,
    gearDown: true, flaps: 0,
    propAngle: 0, elapsed: 0,
  };
}

export function resetAircraft(plane) {
  Object.assign(plane, createAircraft());
  return plane;
}

// Wind over the archipelago: a steady sea breeze from the west with slow
// gusts rolling off the peaks. Returns metres per second in x/z.
export function windAt(time, altitude) {
  const gust = Math.sin(time * 0.23) * 2.4 + Math.sin(time * 0.71 + 1.7) * 1.5;
  const strength = 4.5 + gust + Math.min(4, altitude / 160);
  return { x: strength, z: strength * 0.28, knots: Math.round(strength * KNOTS) };
}

// One physics step. `controls` carries -1..1 pitch/roll wishes plus throttle
// nudges; `events` collects things the caller turns into sound and banners.
export function stepFlight(plane, controls, dt, time) {
  const events = [];
  plane.elapsed += dt;
  plane.propAngle += dt * (14 + plane.throttle * 90);

  // Throttle lever: W/S (or Shift/Ctrl) walk it up and down, it stays put.
  plane.throttle = clamp(plane.throttle + controls.throttle * dt * 0.55, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;

  // Attitude chases the pilot's wish at a rate that fades as speed bleeds,
  // so the controls go mushy near the stall exactly when they should.
  const authority = clamp(plane.speed / 46, 0.25, 1.15);
  const targetRoll = controls.roll * 1.05;
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 3.4 * authority);
  const targetPitch = controls.pitch * 0.5;
  plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 2.6 * authority);

  // Banked lift turns the aircraft; a touch of rudder keeps it coordinated.
  if (!plane.onGround) {
    const turnRate = Math.tan(plane.roll) * 9.81 / Math.max(26, plane.speed) * 1.35;
    plane.heading += turnRate * dt;
  } else {
    plane.heading += controls.roll * dt * clamp(plane.speed / 22, 0, 1) * 0.5;
    plane.roll *= Math.max(0, 1 - dt * 6);
  }

  // Energy: engine pushes toward a throttle-set speed, climbing spends it,
  // diving buys it back. Flaps add drag and a lower stall.
  const flapDrag = plane.flaps * 9;
  const cruise = 15 + plane.throttle * (MAX_SPEED - 15) - flapDrag;
  plane.speed += (cruise - plane.speed) * dt * 0.32;
  plane.speed -= Math.sin(plane.pitch) * 17 * dt;
  plane.speed = clamp(plane.speed, 0, MAX_SPEED + 14);

  const stallLine = STALL_SPEED - plane.flaps * 4.5;
  const wasStalled = plane.stalled;
  plane.stalled = !plane.onGround && plane.speed < stallLine;
  if (plane.stalled && !wasStalled) events.push('stall-start');
  plane.buffet = plane.stalled ? Math.min(1, plane.buffet + dt * 3) : Math.max(0, plane.buffet - dt * 2.4);
  if (plane.stalled) plane.pitch -= dt * 0.55; // the nose drops on its own

  // Vertical motion: pitch aims the velocity, lift holds it up, stall sinks.
  let climb = Math.sin(plane.pitch) * plane.speed;
  if (plane.stalled) climb -= (stallLine - plane.speed) * 0.85 + 2.5;
  if (plane.onGround) climb = 0;
  plane.verticalSpeed += (climb - plane.verticalSpeed) * Math.min(1, dt * 3.2);

  const wind = windAt(time, plane.y);
  const fx = Math.sin(plane.heading);
  const fz = -Math.cos(plane.heading);
  const groundSpeed = plane.speed * Math.cos(plane.pitch);
  // Wind drift is softened low down, where the island shelters the strip.
  const drift = plane.onGround ? 0 : 0.45 + Math.min(0.4, plane.y / 700);
  plane.x += (fx * groundSpeed + wind.x * drift) * dt;
  plane.z += (fz * groundSpeed + wind.z * drift) * dt;
  plane.y += plane.verticalSpeed * dt;

  // Fuel burn follows the throttle; idle sips, full chat drinks.
  if (!plane.onGround || plane.throttle > 0.05) {
    plane.fuel = Math.max(0, plane.fuel - dt * (0.10 + plane.throttle * plane.throttle * 0.42));
  }

  settleOnTerrain(plane, events, dt);
  return events;
}

// Ground contact: a runway touchdown is graded by the caller, water is a
// splash, hillside is a crash, and a gentle arrival anywhere flat-ish is a
// rough-field landing that costs airframe.
function settleOnTerrain(plane, events, dt) {
  const ground = terrainHeight(plane.x, plane.z);
  const runway = RUNWAYS.find((r) => isOverRunway(r, plane.x, plane.z, 6));
  const surface = runway ? runway.elevation : ground;

  if (plane.onGround) {
    plane.y = surface;
    plane.verticalSpeed = 0;
    plane.speed = Math.max(0, plane.speed - dt * (plane.throttle > 0.55 ? -6 : 9));
    if (plane.throttle > 0.8 && plane.speed > 34 && runway) {
      plane.onGround = false;
      plane.groundRunway = null;
      plane.y = surface + 2;
      events.push('takeoff');
    }
    if (!runway && ground < 1) { plane.onGround = false; }
    return;
  }

  if (plane.y > surface + 0.5) return;

  const sink = -plane.verticalSpeed;
  if (runway && Math.abs(angleGap(plane.heading, runway.heading)) < 0.5 && plane.speed < 58) {
    const local = runwayLocal(runway, plane.x, plane.z);
    plane.y = runway.elevation;
    plane.onGround = true;
    plane.groundRunway = runway;
    plane.pitch = Math.max(0, plane.pitch * 0.3);
    if (sink > 4.2) {
      plane.damage += (sink - 4.2) * 16;
      events.push('hard-landing');
    } else {
      events.push('touchdown');
    }
    events.push({ type: 'runway-contact', sinkRate: sink, along: local.along, across: local.across, runway });
    return;
  }

  if (ground < 1.5 && plane.y <= 1.5) {
    events.push(sink > 5 || plane.speed > 46 ? 'crash-water' : 'splashdown');
    plane.y = 1.2;
    plane.speed *= 0.4;
    plane.damage += sink > 5 ? 70 : 34;
    plane.onGround = true;
    return;
  }

  // Hillside contact: only a slow, shallow arrival on a gentle slope is
  // survivable, and it still bends the aeroplane.
  const slope = Math.abs(terrainHeight(plane.x + 26, plane.z) - ground) +
    Math.abs(terrainHeight(plane.x, plane.z + 26) - ground);
  if (sink < 3 && plane.speed < 36 && slope < 9) {
    plane.y = ground;
    plane.onGround = true;
    plane.damage += 22;
    events.push('rough-landing');
  } else {
    plane.y = ground;
    plane.damage += 85;
    plane.speed *= 0.25;
    plane.onGround = true;
    events.push('crash-terrain');
  }
}

export function angleGap(a, b) {
  let gap = (a - b) % (Math.PI * 2);
  if (gap > Math.PI) gap -= Math.PI * 2;
  if (gap < -Math.PI) gap += Math.PI * 2;
  return gap;
}

export function bearingTo(from, to) {
  return Math.atan2(to.x - from.x, -(to.z - from.z));
}

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}
