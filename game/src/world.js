// The archipelago: island heightfield, runways, harbour town, trees, clouds.
// World units are metres. x grows east, z grows south, y is altitude.
// North is therefore -z, and a heading of 0 flies toward -z.

export const SEA_LEVEL = 0;
export const WORLD_RADIUS = 5200;

// Each island is a smooth volcanic cone with a ridged shoulder. The height
// function below sums them, so neighbouring islands merge into saddles and
// the coastline falls out of the sea-level contour on its own.
export const ISLANDS = [
  { name: 'Port Kestrel', x: -2600, z: 3000, radius: 950, height: 130 },
  { name: 'Mount Saffron', x: -1250, z: 1450, radius: 1150, height: 265 },
  { name: 'Alder Town', x: 350, z: 150, radius: 1350, height: 305 },
  { name: 'Gullspire', x: 1750, z: -950, radius: 1020, height: 225 },
  { name: 'Parcel Cay', x: 2850, z: -2150, radius: 880, height: 155 },
  { name: 'Vesper Peak', x: -450, z: -1850, radius: 1220, height: 290 },
  { name: 'Port Sable', x: -2150, z: -2650, radius: 1050, height: 175 },
  { name: 'Tern Rock', x: 1250, z: 2450, radius: 820, height: 185 },
  { name: 'Westwatch', x: -3350, z: -450, radius: 780, height: 205 },
  { name: 'Coral Head', x: 3450, z: 650, radius: 920, height: 195 },
  { name: 'Far Lantern', x: 600, z: -3300, radius: 860, height: 215 },
];

// Runways sit on flattened shelves cut into their islands. heading is the
// direction of a normal landing roll, in radians clockwise from north.
export const RUNWAYS = [
  { name: 'Port Kestrel strip', x: -2600, z: 3000, heading: 0, length: 720, width: 48, elevation: 30 },
  { name: 'Port Sable strip', x: -2150, z: -2650, heading: 0, length: 760, width: 50, elevation: 34 },
];

// The delivery drop zone: a painted circle on Parcel Cay's south beach.
export const DROP_ZONE = { x: 2720, z: -1780, radius: 95 };

// Deterministic hash noise so every visit sees the same coastline, the same
// trees and the same rooftops. No Math.random anywhere in the world build.
export function hashNoise(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function ridgeNoise(x, z) {
  // Two octaves of value noise, ridged so island shoulders look eroded
  // rather than like smooth sand piles.
  let total = 0;
  let amp = 1;
  let scale = 1 / 620;
  for (let octave = 0; octave < 3; octave++) {
    const gx = x * scale;
    const gz = z * scale;
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const sx = fx * fx * (3 - 2 * fx);
    const sz = fz * fz * (3 - 2 * fz);
    const a = hashNoise(ix, iz);
    const b = hashNoise(ix + 1, iz);
    const c = hashNoise(ix, iz + 1);
    const d = hashNoise(ix + 1, iz + 1);
    const v = a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
    total += (1 - Math.abs(v * 2 - 1)) * amp;
    amp *= 0.45;
    scale *= 2.3;
  }
  return total / 1.65;
}

// How far a point sits from a runway centreline, in runway-local metres:
// along = metres past the threshold, across = metres off the centreline.
export function runwayLocal(runway, x, z) {
  const fx = Math.sin(runway.heading);
  const fz = -Math.cos(runway.heading);
  const rx = Math.cos(runway.heading);
  const rz = Math.sin(runway.heading);
  const dx = x - runway.x;
  const dz = z - runway.z;
  return { along: dx * fx + dz * fz + runway.length / 2, across: dx * rx + dz * rz };
}

export function terrainHeight(x, z) {
  let height = -26; // seabed
  for (const island of ISLANDS) {
    const dx = x - island.x;
    const dz = z - island.z;
    const dist2 = dx * dx + dz * dz;
    const r = island.radius;
    if (dist2 > r * r * 4.4) continue;
    const falloff = Math.exp(-dist2 / (r * r * 0.62));
    const ridges = 0.72 + 0.5 * ridgeNoise(x + island.x * 0.13, z - island.z * 0.11);
    height += island.height * falloff * ridges;
  }
  // Cut a flat shelf for each runway, feathered into the hillside so the
  // strip looks graded rather than stamped on.
  for (const runway of RUNWAYS) {
    const local = runwayLocal(runway, x, z);
    const alongEdge = Math.max(-local.along, local.along - runway.length, 0);
    const acrossEdge = Math.max(Math.abs(local.across) - runway.width * 1.7, 0);
    const outside = Math.hypot(alongEdge, acrossEdge);
    if (outside < 260) {
      const blend = outside / 260;
      const smooth = blend * blend * (3 - 2 * blend);
      height = runway.elevation + (height - runway.elevation) * smooth;
    }
    // Approach and departure funnels: keep the glidepath clear of hillside
    // for half a kilometre beyond each threshold, feathered sideways.
    const beyond = local.along < 0 ? -local.along : local.along - runway.length;
    if (beyond > 0 && beyond < 580 && Math.abs(local.across) < 150) {
      const ceiling = runway.elevation + beyond * 0.05;
      const sideBlend = Math.abs(local.across) / 150;
      const smooth = sideBlend * sideBlend * (3 - 2 * sideBlend);
      if (height > ceiling) height = ceiling + (height - ceiling) * smooth;
    }
  }
  return height;
}

export function isOverRunway(runway, x, z, margin = 0) {
  const local = runwayLocal(runway, x, z);
  return local.along >= -margin && local.along <= runway.length + margin &&
    Math.abs(local.across) <= runway.width / 2 + margin;
}

// Harbour town: houses clustered on Alder Town's south-west shore, plus a
// smaller village at Port Kestrel. Positions are picked once at load by
// walking a jittered grid and keeping spots at a believable altitude.
export function buildTownHouses() {
  const houses = [];
  const clusters = [
    { x: -260, z: 780, spread: 520, count: 64 },
    { x: -3050, z: 3350, spread: 330, count: 30 },
    { x: -2550, z: -2280, spread: 300, count: 26 },
  ];
  for (const cluster of clusters) {
    let placed = 0;
    for (let i = 0; placed < cluster.count && i < cluster.count * 14; i++) {
      const a = hashNoise(i * 3 + cluster.x, cluster.z) * Math.PI * 2;
      const d = Math.sqrt(hashNoise(i * 7, cluster.x - cluster.z)) * cluster.spread;
      const x = cluster.x + Math.cos(a) * d;
      const z = cluster.z + Math.sin(a) * d * 0.8;
      const y = terrainHeight(x, z);
      if (y < 9 || y > 95) continue;
      if (RUNWAYS.some((r) => isOverRunway(r, x, z, 90))) continue;
      houses.push({
        x, z, y,
        w: 15 + hashNoise(i, 41) * 15,
        h: 9 + hashNoise(i, 97) * 13,
        tone: hashNoise(i, 13),
        roof: hashNoise(i, 29),
      });
      placed++;
    }
  }
  return houses;
}

// Pine stands on the green slopes. A jittered lattice keeps them off the
// beaches, the rock and both runway shelves.
export function buildPineForest() {
  const trees = [];
  for (let gx = -4200; gx <= 4200; gx += 105) {
    for (let gz = -4200; gz <= 4200; gz += 105) {
      const x = gx + (hashNoise(gx, gz) - 0.5) * 80;
      const z = gz + (hashNoise(gz, gx) - 0.5) * 80;
      const y = terrainHeight(x, z);
      if (y < 16 || y > 175) continue;
      if (hashNoise(gx * 2, gz * 3) < 0.42) continue;
      if (RUNWAYS.some((r) => isOverRunway(r, x, z, 110))) continue;
      trees.push({ x, z, y, size: 13 + hashNoise(gx, gz * 5) * 11 });
    }
  }
  return trees;
}

export const LIGHTHOUSES = [
  { x: -3350, z: 2350 },
  { x: 3380, z: -1580 },
].map((spot) => ({ ...spot, y: Math.max(6, terrainHeight(spot.x, spot.z)) }));

// Golden-hour cumulus: billboards the renderer draws as stacked ellipses,
// lit warm on the sun side and violet underneath.
export function buildCloudBank() {
  const clouds = [];
  for (let i = 0; i < 62; i++) {
    const a = hashNoise(i, 7) * Math.PI * 2;
    const d = 900 + Math.sqrt(hashNoise(i, 19)) * 5200;
    clouds.push({
      x: Math.cos(a) * d,
      z: Math.sin(a) * d,
      y: 580 + hashNoise(i, 31) * 300,
      size: 95 + hashNoise(i, 43) * 165,
      puffs: 4 + Math.floor(hashNoise(i, 53) * 4),
      seed: i * 17 + 3,
    });
  }
  return clouds;
}

export function nearestIslandName(x, z) {
  let best = null;
  let bestDist = Infinity;
  for (const island of ISLANDS) {
    const d = Math.hypot(x - island.x, z - island.z);
    if (d < bestDist) { bestDist = d; best = island; }
  }
  return bestDist < best.radius * 1.5 ? best.name : 'open sea';
}
