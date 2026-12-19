// Software 3D renderer on Canvas 2D: a chase camera projects the island
// heightfield as shaded polygons (painter's algorithm), with the sea, sun
// glitter, harbour houses, pine stands, runways, checkpoint rings and
// golden-hour clouds layered into the same projection. One warm palette
// throughout — peach sky, violet shadows, teal sea — so the world reads as
// a single place at a single hour.

import {
  terrainHeight, RUNWAYS, DROP_ZONE, hashNoise, runwayLocal,
} from './world.js';
import { RINGS } from './missions.js';
import { clamp, angleGap } from './flight-model.js';

export const VIEW = { width: 1280, height: 800 };
const SUN_HEADING = -1.02; // west-northwest, low over the water
const HAZE = [238, 183, 148];

export function createCamera() {
  return { x: 0, y: 300, z: 0, heading: 0, pitch: 0, roll: 0, focal: 880 };
}

// World point -> screen point. Returns null behind the camera. The roll of
// the chase camera is applied as a gentle screen rotation so the horizon
// tilts with the bank without making the pilot seasick.
export function projectPoint(cam, x, y, z) {
  const fx = Math.sin(cam.heading);
  const fz = -Math.cos(cam.heading);
  const rx = Math.cos(cam.heading);
  const rz = Math.sin(cam.heading);
  const dx = x - cam.x;
  const dy = y - cam.y;
  const dz = z - cam.z;
  const depth = dx * fx + dz * fz;
  if (depth < 8) return null;
  const side = dx * rx + dz * rz;
  let sx = VIEW.width / 2 + (side / depth) * cam.focal;
  let sy = VIEW.height * 0.46 - ((dy - depth * Math.tan(cam.pitch)) / depth) * cam.focal;
  if (cam.roll !== 0) {
    const cx = VIEW.width / 2;
    const cy = VIEW.height * 0.46;
    const cos = Math.cos(cam.roll);
    const sin = Math.sin(cam.roll);
    const ox = sx - cx;
    const oy = sy - cy;
    sx = cx + ox * cos - oy * sin;
    sy = cy + ox * sin + oy * cos;
  }
  return { x: sx, y: sy, depth, scale: cam.focal / depth };
}

function hazeMix(rgb, depth) {
  const t = clamp((depth - 900) / 3400, 0, 0.82);
  return `rgb(${rgb.map((c, i) => Math.round(c + (HAZE[i] - c) * t)).join(',')})`;
}

export function drawSkyAndSun(ctx, cam, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height * 0.72);
  sky.addColorStop(0, '#3d3566');
  sky.addColorStop(0.34, '#7a5a8e');
  sky.addColorStop(0.58, '#d97e6a');
  sky.addColorStop(0.8, '#f7b267');
  sky.addColorStop(1, '#ffd9a0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Sun disc with a halo, placed by its true bearing so it swings across
  // the windscreen as the pilot turns.
  const rel = angleGap(SUN_HEADING, cam.heading);
  if (Math.abs(rel) < 1.35) {
    const sx = VIEW.width / 2 + Math.tan(rel) * cam.focal;
    const sy = VIEW.height * 0.46 - Math.tan(0.055 + cam.pitch) * cam.focal;
    const halo = ctx.createRadialGradient(sx, sy, 8, sx, sy, 300);
    halo.addColorStop(0, 'rgba(255,236,190,0.95)');
    halo.addColorStop(0.16, 'rgba(255,196,120,0.55)');
    halo.addColorStop(1, 'rgba(255,170,100,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 300, sy - 300, 600, 600);
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(sx, sy, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  // A few early stars up in the violet.
  ctx.fillStyle = 'rgba(255,244,220,0.7)';
  for (let i = 0; i < 46; i++) {
    const sx = hashNoise(i, 71) * VIEW.width;
    const sy = hashNoise(i, 83) * VIEW.height * 0.24;
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(time * 0.7 + i));
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
}

export function drawSea(ctx, cam, time) {
  const horizonY = VIEW.height * 0.46 + Math.tan(cam.pitch) * cam.focal;
  const sea = ctx.createLinearGradient(0, horizonY, 0, VIEW.height);
  sea.addColorStop(0, '#e8906f');
  sea.addColorStop(0.12, '#7d6a8f');
  sea.addColorStop(0.4, '#2e5f73');
  sea.addColorStop(1, '#173d52');
  ctx.fillStyle = sea;
  ctx.fillRect(0, Math.max(0, horizonY), VIEW.width, VIEW.height);

  // Sun glitter: deterministic sparkle points on the water, brightest in
  // the reflection lane under the sun's bearing.
  const step = 210;
  const x0 = Math.floor((cam.x - 3600) / step) * step;
  const z0 = Math.floor((cam.z - 3600) / step) * step;
  for (let gx = x0; gx < cam.x + 3600; gx += step) {
    for (let gz = z0; gz < cam.z + 3600; gz += step) {
      const jx = gx + hashNoise(gx, gz) * step;
      const jz = gz + hashNoise(gz, gx) * step;
      if (terrainHeight(jx, jz) > 2) continue;
      const p = projectPoint(cam, jx, 0, jz);
      if (!p || p.depth > 3600 || p.x < -40 || p.x > VIEW.width + 40) continue;
      const bearing = Math.atan2(jx - cam.x, -(jz - cam.z));
      const lane = Math.max(0, 1 - Math.abs(angleGap(bearing, SUN_HEADING)) / 0.5);
      const twinkle = 0.5 + 0.5 * Math.sin(time * 2.6 + hashNoise(gx, gz * 3) * 40);
      const alpha = (0.05 + lane * 0.5) * twinkle;
      if (alpha < 0.04) continue;
      ctx.fillStyle = `rgba(255,205,140,${alpha.toFixed(3)})`;
      const w = clamp(p.scale * 26, 2, 42);
      ctx.fillRect(p.x - w / 2, p.y, w, Math.max(1, p.scale * 1.6));
    }
  }
}

// Heightfield cache: the terrain never changes, so grid heights are
// computed once and reused every frame.
const heightCache = new Map();
const GRID = 92;
function gridHeight(ix, iz) {
  const key = ix * 100003 + iz;
  let h = heightCache.get(key);
  if (h === undefined) {
    h = terrainHeight(ix * GRID, iz * GRID);
    heightCache.set(key, h);
  }
  return h;
}

// Smooth altitude palette: wet sand -> beach -> meadow -> pine -> crag ->
// sun-kissed summit, interpolated so slopes shade instead of banding.
const TERRAIN_STOPS = [
  [-2, [226, 190, 140]], [6, [240, 211, 158]], [26, [138, 168, 96]],
  [70, [92, 140, 84]], [135, [76, 124, 82]], [195, [112, 108, 100]],
  [265, [172, 154, 148]],
];
function terrainColour(height, slope, depth, jitter) {
  let rgb = TERRAIN_STOPS[TERRAIN_STOPS.length - 1][1];
  for (let i = 1; i < TERRAIN_STOPS.length; i++) {
    if (height <= TERRAIN_STOPS[i][0]) {
      const [h0, c0] = TERRAIN_STOPS[i - 1];
      const [h1, c1] = TERRAIN_STOPS[i];
      const t = clamp((height - h0) / (h1 - h0), 0, 1);
      rgb = c0.map((c, k) => c + (c1[k] - c) * t);
      break;
    }
  }
  const shade = clamp(1.05 - slope * 0.006, 0.72, 1.1) * (0.94 + jitter * 0.11);
  return hazeMix(rgb.map((c) => Math.min(255, c * shade)), depth);
}

export function drawTerrain(ctx, cam) {
  const range = 3300;
  const ix0 = Math.floor((cam.x - range) / GRID);
  const ix1 = Math.ceil((cam.x + range) / GRID);
  const iz0 = Math.floor((cam.z - range) / GRID);
  const iz1 = Math.ceil((cam.z + range) / GRID);
  const fx = Math.sin(cam.heading);
  const fz = -Math.cos(cam.heading);
  const quads = [];
  for (let ix = ix0; ix < ix1; ix++) {
    for (let iz = iz0; iz < iz1; iz++) {
      const cx = (ix + 0.5) * GRID;
      const cz = (iz + 0.5) * GRID;
      const depth = (cx - cam.x) * fx + (cz - cam.z) * fz;
      if (depth < -GRID || depth > range) continue;
      const corners = [
        [ix * GRID, iz * GRID], [(ix + 1) * GRID, iz * GRID],
        [(ix + 1) * GRID, (iz + 1) * GRID], [ix * GRID, (iz + 1) * GRID],
      ];
      const heights = corners.map(([x, z]) => gridHeight(Math.round(x / GRID), Math.round(z / GRID)));
      const top = Math.max(...heights);
      if (top < -4) continue; // open water: the sea layer already covers it
      const points = corners.map(([x, z], i) => projectPoint(cam, x, Math.max(heights[i], -2), z));
      if (points.some((p) => !p)) continue;
      if (points.every((p) => p.x < -80 || p.x > VIEW.width + 80 || p.y < -120 || p.y > VIEW.height + 80)) continue;
      const avg = heights.reduce((a, b) => a + b, 0) / 4;
      const slope = Math.max(...heights) - Math.min(...heights);
      quads.push({ points, depth, avg, slope, jitter: hashNoise(ix * 3, iz * 7) });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const quad of quads) {
    ctx.fillStyle = terrainColour(quad.avg, quad.slope, quad.depth, quad.jitter);
    ctx.beginPath();
    quad.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
  }
}

function groundQuad(ctx, cam, corners, fill) {
  const points = corners.map(([x, y, z]) => projectPoint(cam, x, y, z));
  if (points.some((p) => !p)) return null;
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
  return points;
}

export function drawRunway(ctx, cam, runway, time, isTarget) {
  const fx = Math.sin(runway.heading);
  const fz = -Math.cos(runway.heading);
  const rx = Math.cos(runway.heading);
  const rz = Math.sin(runway.heading);
  const at = (along, across, lift = 0.6) => [
    runway.x + fx * (along - runway.length / 2) + rx * across,
    runway.elevation + lift,
    runway.z + fz * (along - runway.length / 2) + rz * across,
  ];
  const half = runway.width / 2;
  groundQuad(ctx, cam, [at(-30, -half - 14), at(-30, half + 14), at(runway.length + 30, half + 14), at(runway.length + 30, -half - 14)], '#8a7a63');
  groundQuad(ctx, cam, [at(0, -half), at(0, half), at(runway.length, half), at(runway.length, -half)], '#3c3f4a');
  // Threshold piano keys and the touchdown-zone marks.
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    groundQuad(ctx, cam, [at(6, i * 5.4 - 1.6, 0.9), at(6, i * 5.4 + 1.6, 0.9), at(52, i * 5.4 + 1.6, 0.9), at(52, i * 5.4 - 1.6, 0.9)], '#e8e4da');
  }
  for (const zoneAlong of [runway.length * 0.24, runway.length * 0.36]) {
    groundQuad(ctx, cam, [at(zoneAlong, -9, 0.9), at(zoneAlong, -4, 0.9), at(zoneAlong + 46, -4, 0.9), at(zoneAlong + 46, -9, 0.9)], '#f4f0e6');
    groundQuad(ctx, cam, [at(zoneAlong, 4, 0.9), at(zoneAlong, 9, 0.9), at(zoneAlong + 46, 9, 0.9), at(zoneAlong + 46, 4, 0.9)], '#f4f0e6');
  }
  // Centreline dashes.
  for (let along = 80; along < runway.length - 40; along += 64) {
    groundQuad(ctx, cam, [at(along, -1.1, 0.9), at(along, 1.1, 0.9), at(along + 34, 1.1, 0.9), at(along + 34, -1.1, 0.9)], '#e8e4da');
  }
  // Edge lights and a sequenced approach-light rabbit leading to the strip.
  const pulse = 0.65 + 0.35 * Math.sin(time * 3.2);
  for (let along = 0; along <= runway.length; along += 60) {
    for (const side of [-half - 3, half + 3]) {
      const p = projectPoint(cam, ...at(along, side, 1.6));
      if (!p || p.depth > 3400) continue;
      ctx.fillStyle = `rgba(255,214,140,${pulse})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(p.scale * 1.5, 1, 5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (isTarget) {
    for (let i = 1; i <= 7; i++) {
      const chase = (Math.floor(time * 5) % 7) === i - 1;
      const p = projectPoint(cam, ...at(-i * 55, 0, 2));
      if (!p) continue;
      ctx.fillStyle = chase ? 'rgba(255,240,200,0.98)' : 'rgba(255,214,140,0.45)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(p.scale * (chase ? 2.6 : 1.6), 1.4, 7), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawDropZone(ctx, cam, time, active) {
  const ringPoints = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const x = DROP_ZONE.x + Math.cos(a) * DROP_ZONE.radius;
    const z = DROP_ZONE.z + Math.sin(a) * DROP_ZONE.radius;
    ringPoints.push(projectPoint(cam, x, terrainHeight(x, z) + 2, z));
  }
  if (ringPoints.every(Boolean)) {
    ctx.strokeStyle = active ? 'rgba(255,120,90,0.95)' : 'rgba(255,180,150,0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ringPoints.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
  }
  if (!active) return;
  // A light pillar so the drop point can be found from altitude.
  const base = projectPoint(cam, DROP_ZONE.x, terrainHeight(DROP_ZONE.x, DROP_ZONE.z), DROP_ZONE.z);
  const top = projectPoint(cam, DROP_ZONE.x, terrainHeight(DROP_ZONE.x, DROP_ZONE.z) + 330, DROP_ZONE.z);
  if (base && top) {
    const beam = ctx.createLinearGradient(0, top.y, 0, base.y);
    beam.addColorStop(0, 'rgba(255,140,100,0)');
    beam.addColorStop(1, `rgba(255,140,100,${0.34 + 0.14 * Math.sin(time * 2.4)})`);
    ctx.fillStyle = beam;
    const w = clamp(base.scale * 34, 4, 60);
    ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
  }
}

export function drawCheckpointRing(ctx, cam, ring, state, time) {
  const fx = Math.sin(ring.heading);
  const fz = -Math.cos(ring.heading);
  const rx = Math.cos(ring.heading);
  const rz = Math.sin(ring.heading);
  const points = [];
  for (let i = 0; i <= 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    const x = ring.x + rx * Math.cos(a) * ring.radius;
    const z = ring.z + rz * Math.cos(a) * ring.radius;
    const y = ring.y + Math.sin(a) * ring.radius;
    points.push(projectPoint(cam, x, y, z));
  }
  if (!points.every(Boolean)) return;
  const centre = projectPoint(cam, ring.x, ring.y, ring.z);
  const styles = {
    active: ['#ffd166', 'rgba(255,170,60,0.55)'],
    next: ['rgba(120,230,220,0.75)', 'rgba(80,200,200,0.25)'],
    done: ['rgba(140,255,170,0.55)', 'rgba(90,220,140,0.18)'],
  };
  const [stroke, glow] = styles[state] || styles.next;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = glow;
  ctx.lineWidth = clamp(centre.scale * 9, 5, 30);
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = clamp(centre.scale * 3.4, 2.4, 13);
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
  // Chasing bulbs around the hoop, plus a soft disc so the hole reads.
  ctx.fillStyle = 'rgba(255,220,160,0.10)';
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 12; i++) {
    const p = points[Math.floor(((i / 12 + time * 0.06) % 1) * 44)];
    ctx.fillStyle = state === 'active' ? '#fff2cf' : 'rgba(210,255,250,0.8)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(centre.scale * 1.7, 1.6, 6), 0, Math.PI * 2);
    ctx.fill();
  }
  void fx; void fz;
  ctx.restore();
}

// Houses, pines and lighthouses as depth-sorted billboards: cheap, but with
// lit windows and roof tones they sell "somebody lives down there".
export function drawSettlements(ctx, cam, houses, trees, lighthouses, time) {
  const props = [];
  for (const house of houses) {
    const p = projectPoint(cam, house.x, house.y, house.z);
    if (p && p.depth < 3200) props.push({ kind: 'house', p, house });
  }
  for (const tree of trees) {
    const p = projectPoint(cam, tree.x, tree.y, tree.z);
    if (p && p.depth < 2400) props.push({ kind: 'tree', p, tree });
  }
  for (const light of lighthouses) {
    const p = projectPoint(cam, light.x, light.y, light.z);
    if (p && p.depth < 4200) props.push({ kind: 'lighthouse', p, light });
  }
  props.sort((a, b) => b.p.depth - a.p.depth);

  for (const prop of props) {
    const { p } = prop;
    if (p.x < -90 || p.x > VIEW.width + 90 || p.y < -140 || p.y > VIEW.height + 60) continue;
    if (prop.kind === 'tree') {
      const h = prop.tree.size * p.scale;
      if (h < 2.5) continue;
      ctx.fillStyle = hazeMix([38, 84, 56], p.depth);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h);
      ctx.lineTo(p.x - h * 0.34, p.y);
      ctx.lineTo(p.x + h * 0.34, p.y);
      ctx.closePath();
      ctx.fill();
    } else if (prop.kind === 'house') {
      const w = prop.house.w * p.scale;
      const h = prop.house.h * p.scale;
      if (w < 2) continue;
      const walls = ['#e8d9c0', '#dfc7a8', '#d9b8a6', '#cdbfae'][Math.floor(prop.house.tone * 4)];
      ctx.fillStyle = walls;
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.fillStyle = prop.house.roof > 0.5 ? '#9a4a3a' : '#6e4a52';
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.62, p.y - h);
      ctx.lineTo(p.x, p.y - h - w * 0.34);
      ctx.lineTo(p.x + w * 0.62, p.y - h);
      ctx.closePath();
      ctx.fill();
      if (w > 9) {
        ctx.fillStyle = 'rgba(255,196,110,0.95)';
        const cols = Math.max(1, Math.floor(w / 11));
        for (let c = 0; c < cols; c++) {
          if (hashNoise(c * 31, Math.floor(prop.house.x)) < 0.35) continue;
          ctx.fillRect(p.x - w / 2 + 3 + c * 11, p.y - h + 4, 4, 5);
        }
      }
    } else {
      const h = 64 * p.scale;
      const w = 13 * p.scale;
      if (h < 4) continue;
      for (let band = 0; band < 4; band++) {
        ctx.fillStyle = band % 2 ? '#c94f42' : '#f2ead9';
        const bw = w * (1 - band * 0.13);
        ctx.fillRect(p.x - bw / 2, p.y - h * (band + 1) / 4, bw, h / 4);
      }
      ctx.fillStyle = '#33304a';
      ctx.fillRect(p.x - w * 0.34, p.y - h - 7 * p.scale, w * 0.68, 8 * p.scale);
      // Rotating beam sweeping the dusk water.
      const sweep = Math.sin(time * 0.55 + prop.light.x);
      ctx.fillStyle = 'rgba(255,238,190,0.16)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h);
      ctx.lineTo(p.x + sweep * h * 3.4, p.y - h * 0.55);
      ctx.lineTo(p.x + sweep * h * 3.4, p.y - h * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffeeb8';
      ctx.beginPath();
      ctx.arc(p.x, p.y - h - 3 * p.scale, Math.max(1.6, 2.6 * p.scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawCloudBank(ctx, cam, clouds) {
  const visible = [];
  for (const cloud of clouds) {
    const p = projectPoint(cam, cloud.x, cloud.y, cloud.z);
    if (p && p.depth > 240 && p.depth < 5600) visible.push({ p, cloud });
  }
  visible.sort((a, b) => b.p.depth - a.p.depth);
  for (const { p, cloud } of visible) {
    const size = cloud.size * p.scale;
    if (size < 8 || p.x < -size * 2 || p.x > VIEW.width + size * 2) continue;
    for (let i = 0; i < cloud.puffs; i++) {
      const ox = (hashNoise(cloud.seed, i) - 0.5) * size * 1.7;
      const oy = (hashNoise(i, cloud.seed) - 0.5) * size * 0.34;
      const r = size * (0.34 + hashNoise(cloud.seed + i, 5) * 0.3);
      const grad = ctx.createRadialGradient(p.x + ox, p.y + oy - r * 0.35, r * 0.1, p.x + ox, p.y + oy, r);
      grad.addColorStop(0, 'rgba(255,214,178,0.62)');
      grad.addColorStop(0.55, 'rgba(232,160,160,0.38)');
      grad.addColorStop(1, 'rgba(150,120,170,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, r * 1.35, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Particles: ring bursts, sea spray, engine smoke when damaged, dust on
// touchdown. Plain world-space points with gravity and drag.
export function createParticleSystem() {
  const particles = [];
  return {
    burst(x, y, z, count, colour, speed, life, gravity = -4) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const up = Math.random() * 0.9 - 0.2;
        particles.push({
          x, y, z,
          vx: Math.cos(a) * speed * Math.random(),
          vy: up * speed,
          vz: Math.sin(a) * speed * Math.random(),
          life: life * (0.6 + Math.random() * 0.7),
          age: 0, colour, gravity,
          size: 1.6 + Math.random() * 2.6,
        });
      }
    },
    update(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.life) { particles.splice(i, 1); continue; }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
    },
    draw(ctx, cam) {
      for (const p of particles) {
        const s = projectPoint(cam, p.x, p.y, p.z);
        if (!s) continue;
        ctx.globalAlpha = Math.max(0, 1 - p.age / p.life) * 0.9;
        ctx.fillStyle = p.colour;
        ctx.beginPath();
        ctx.arc(s.x, s.y, clamp(p.size * s.scale, 1, 9), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}

export function drawParcelCrate(ctx, cam, crate) {
  if (!crate) return;
  const p = projectPoint(cam, crate.x, crate.y, crate.z);
  if (!p) return;
  const s = clamp(p.scale, 0.2, 3);
  if (crate.chuteOpen) {
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 26 * s, 30 * s, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2ead9';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 26 * s, 18 * s, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,34,50,0.8)';
    ctx.lineWidth = Math.max(1, s);
    ctx.beginPath();
    ctx.moveTo(p.x - 29 * s, p.y - 26 * s);
    ctx.lineTo(p.x, p.y - 4 * s);
    ctx.moveTo(p.x + 29 * s, p.y - 26 * s);
    ctx.lineTo(p.x, p.y - 4 * s);
    ctx.stroke();
  }
  ctx.fillStyle = '#b07a45';
  ctx.fillRect(p.x - 9 * s, p.y - 4 * s, 18 * s, 15 * s);
  ctx.strokeStyle = '#7c5228';
  ctx.lineWidth = Math.max(1, 1.6 * s);
  ctx.strokeRect(p.x - 9 * s, p.y - 4 * s, 18 * s, 15 * s);
  ctx.beginPath();
  ctx.moveTo(p.x - 9 * s, p.y + 3.5 * s);
  ctx.lineTo(p.x + 9 * s, p.y + 3.5 * s);
  ctx.stroke();
}

export { RINGS, RUNWAYS, runwayLocal };
