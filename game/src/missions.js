// The evening's mail run: three checkpoint rings over the islands, a parcel
// drop on Parcel Cay, then a precision landing at Port Sable before the
// light (and the fuel) runs out. Each leg scores on its own, so a sloppy
// ring can be made up with a greased landing.

import { DROP_ZONE, RUNWAYS } from './world.js';

// Rings face the incoming pilot: heading is the direction you should be
// flying as you pass through the hoop.
export const RINGS = [
  { x: -1880, z: 2280, y: 292, radius: 58, heading: 0.62, label: 'Ring 1 — Kestrel Gate' },
  { x: -520, z: 900, y: 330, radius: 54, heading: 0.95, label: 'Ring 2 — Saffron Saddle' },
  { x: 1180, z: -260, y: 360, radius: 52, heading: 1.05, label: 'Ring 3 — Alder Crossing' },
];

export function buildMissionQueue() {
  return [
    ...RINGS.map((ring, i) => ({
      kind: 'ring',
      ringIndex: i,
      title: ring.label,
      brief: 'Thread the glowing hoop. Dead centre pays double.',
      target: { x: ring.x, z: ring.z, y: ring.y },
    })),
    {
      kind: 'drop',
      title: 'Parcel for Parcel Cay',
      brief: 'Line up on the painted circle and press SPACE to drop the crate.',
      target: { x: DROP_ZONE.x, z: DROP_ZONE.z, y: 40 },
    },
    {
      kind: 'land',
      title: 'Land at Port Sable',
      brief: 'Final strip is lit. Touch down in the marked zone, gently.',
      target: { x: RUNWAYS[1].x, z: RUNWAYS[1].z, y: RUNWAYS[1].elevation },
    },
  ];
}

// Signed distance of the aircraft from a ring's plane, plus how far off the
// hoop's centre it is. A pass is the sign flip while inside the radius.
export function ringCrossing(ring, prev, next) {
  const fx = Math.sin(ring.heading);
  const fz = -Math.cos(ring.heading);
  const sidePrev = (prev.x - ring.x) * fx + (prev.z - ring.z) * fz;
  const sideNext = (next.x - ring.x) * fx + (next.z - ring.z) * fz;
  if (sidePrev === sideNext || sidePrev * sideNext > 0) return null;
  const t = sidePrev / (sidePrev - sideNext);
  const cx = prev.x + (next.x - prev.x) * t;
  const cy = prev.y + (next.y - prev.y) * t;
  const cz = prev.z + (next.z - prev.z) * t;
  const offCentre = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
  return { offCentre, through: offCentre <= ring.radius };
}

export function scoreRingPass(offCentre, radius) {
  const centred = Math.max(0, 1 - offCentre / radius);
  return Math.round(300 + 700 * centred * centred);
}

export function scoreParcelDrop(distanceFromCentre) {
  if (distanceFromCentre <= DROP_ZONE.radius * 0.35) return 1000;
  if (distanceFromCentre <= DROP_ZONE.radius) return 650;
  if (distanceFromCentre <= DROP_ZONE.radius * 2.2) return 300;
  return 80;
}

// Landing grade from touchdown sink rate, speed and where on the strip the
// wheels first met it. Returns points and the words the debrief shows.
export function gradeLanding({ sinkRate, speedKnots, along, across, runway }) {
  const zoneCentre = runway.length * 0.32;
  const zoneError = Math.abs(along - zoneCentre);
  let points = 1000;
  points -= Math.max(0, sinkRate - 1.2) * 190;
  points -= Math.max(0, speedKnots - 62) * 9;
  points -= zoneError * 0.9;
  points -= Math.abs(across) * 6;
  points = Math.max(60, Math.round(points));
  let verdict = 'A greaser. The harbour master applauds.';
  if (sinkRate > 3.4) verdict = 'Firm arrival — the crate felt that one.';
  else if (sinkRate > 2.2) verdict = 'A solid thump, safely down.';
  else if (zoneError > 220) verdict = 'Long, but down and rolling.';
  else if (Math.abs(across) > 14) verdict = 'Off centreline, still tidy.';
  return { points, verdict };
}

export function finalGrade(totalScore, elapsedSeconds, fuelLeft) {
  const timeBonus = Math.max(0, Math.round(900 - elapsedSeconds * 1.6));
  const fuelBonus = Math.round(fuelLeft * 4);
  const grand = totalScore + timeBonus + fuelBonus;
  let rank = 'Deckhand with wings';
  if (grand >= 5200) rank = 'Master of the Evening Post';
  else if (grand >= 4300) rank = 'Senior Archipelago Courier';
  else if (grand >= 3300) rank = 'Licensed Mail Pilot';
  else if (grand >= 2200) rank = 'Relief Pilot, Probationary';
  return { timeBonus, fuelBonus, grand, rank };
}
