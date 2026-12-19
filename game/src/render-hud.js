// Cockpit furniture over the chase view: a compass strip, big digital
// altitude/speed/heading readouts for a glance, and a lit instrument panel
// along the bottom — airspeed, artificial horizon, altimeter, vertical
// speed, fuel and throttle — plus the mission banner, an objective pointer
// and a harbour-chart minimap. Dark brass-and-glass styling to match the
// dusk outside.

import { VIEW } from './render-scene.js';
import { KNOTS, STALL_SPEED, clamp, angleGap } from './flight-model.js';
import { ISLANDS, RUNWAYS, DROP_ZONE } from './world.js';

const PANEL = 'rgba(26,22,40,0.88)';
const BRASS = '#c9a45c';
const CREAM = '#f4e8cf';
const DIM = '#b8ab90';

function roundedPanel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,164,92,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

export function drawCompassStrip(ctx, headingDeg) {
  const w = 460;
  const x = VIEW.width / 2 - w / 2;
  const y = 14;
  roundedPanel(ctx, x, y, w, 44, 10);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 3, w - 8, 38, 8);
  ctx.clip();
  ctx.textAlign = 'center';
  for (let deg = -90; deg <= 90; deg += 5) {
    const value = ((Math.round(headingDeg / 5) * 5 + deg) % 360 + 360) % 360;
    const offset = deg - (headingDeg - Math.round(headingDeg / 5) * 5);
    const px = VIEW.width / 2 + offset * 2.45;
    const major = value % 30 === 0;
    ctx.strokeStyle = major ? CREAM : DIM;
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(px, y + 30);
    ctx.lineTo(px, y + (major ? 18 : 24));
    ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[value] || String(value / 10).padStart(2, '0');
      ctx.fillStyle = value % 90 === 0 ? '#ffd166' : CREAM;
      ctx.font = '700 15px Georgia, serif';
      ctx.fillText(label, px, y + 16);
    }
  }
  ctx.restore();
  // Lubber line and digital heading.
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - 7, y + 44);
  ctx.lineTo(VIEW.width / 2 + 7, y + 44);
  ctx.lineTo(VIEW.width / 2, y + 34);
  ctx.closePath();
  ctx.fill();
}

export function drawMissionBanner(ctx, mission, score, elapsed, legIndex, legCount) {
  roundedPanel(ctx, 16, 14, 372, 86, 12);
  ctx.textAlign = 'left';
  ctx.fillStyle = BRASS;
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText(`EVENING POST · LEG ${legIndex + 1} OF ${legCount}`, 32, 38);
  ctx.fillStyle = CREAM;
  ctx.font = '700 23px Georgia, serif';
  ctx.fillText(mission.title, 32, 66);
  ctx.fillStyle = DIM;
  ctx.font = '15px Georgia, serif';
  ctx.fillText(mission.brief, 32, 89, 348);

  roundedPanel(ctx, VIEW.width - 216, 14, 200, 86, 12);
  ctx.textAlign = 'right';
  ctx.fillStyle = BRASS;
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText('SCORE', VIEW.width - 34, 38);
  ctx.fillStyle = CREAM;
  ctx.font = '700 30px Georgia, serif';
  ctx.fillText(String(score), VIEW.width - 34, 70);
  ctx.fillStyle = DIM;
  ctx.font = '15px Georgia, serif';
  const mins = Math.floor(elapsed / 60);
  const secs = Math.floor(elapsed % 60);
  ctx.fillText(`${mins}:${String(secs).padStart(2, '0')} aloft`, VIEW.width - 34, 91);
}

// Big glanceable numbers flanking the aircraft, the way the bounty brief
// asks: altitude, speed and heading impossible to miss.
export function drawPrimaryReadouts(ctx, plane) {
  const knots = Math.round(plane.speed * KNOTS);
  const feet = Math.round(plane.y * 3.28084);
  const heading = Math.round(((plane.heading * 180 / Math.PI) % 360 + 360) % 360);
  const readout = (x, label, value, unit, warn) => {
    roundedPanel(ctx, x, 118, 150, 74, 10);
    ctx.textAlign = 'center';
    ctx.fillStyle = BRASS;
    ctx.font = '700 12px Georgia, serif';
    ctx.fillText(label, x + 75, 140);
    ctx.fillStyle = warn ? '#ff7a5c' : CREAM;
    ctx.font = '700 34px Georgia, serif';
    ctx.fillText(value, x + 75, 174);
    ctx.fillStyle = DIM;
    ctx.font = '12px Georgia, serif';
    ctx.fillText(unit, x + 75, 188);
  };
  readout(16, 'AIRSPEED', String(knots), 'knots', plane.speed < STALL_SPEED + 4);
  readout(VIEW.width - 166, 'ALTITUDE', feet.toLocaleString('en-US'), 'feet', false);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(26,22,40,0.75)';
  ctx.beginPath();
  ctx.roundRect(VIEW.width / 2 - 62, 66, 124, 34, 8);
  ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.font = '700 20px Georgia, serif';
  ctx.fillText(`HDG ${String(heading).padStart(3, '0')}°`, VIEW.width / 2, 89);
}

function drawDial(ctx, cx, cy, r, label) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#17142a';
  ctx.fill();
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = DIM;
  ctx.font = '700 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r - 9);
}

function dialNeedle(ctx, cx, cy, r, fraction, colour = '#ffd166') {
  const angle = Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(angle) * r * 0.18, cy - Math.sin(angle) * r * 0.18);
  ctx.lineTo(cx + Math.cos(angle) * r * 0.78, cy + Math.sin(angle) * r * 0.78);
  ctx.stroke();
  ctx.fillStyle = BRASS;
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
}

function dialTicks(ctx, cx, cy, r, labels) {
  ctx.fillStyle = CREAM;
  ctx.font = '700 12px Georgia, serif';
  ctx.textAlign = 'center';
  labels.forEach((label, i) => {
    const angle = Math.PI * 0.75 + (i / (labels.length - 1)) * Math.PI * 1.5;
    ctx.fillText(label, cx + Math.cos(angle) * r * 0.8, cy + Math.sin(angle) * r * 0.8 + 4);
  });
}

export function drawInstrumentPanel(ctx, plane, wind) {
  const panelY = VIEW.height - 148;
  roundedPanel(ctx, 150, panelY, VIEW.width - 300, 134, 16);
  const cy = panelY + 64;
  const r = 52;

  // Airspeed with the stall arc painted red.
  drawDial(ctx, 250, cy, r, 'KNOTS');
  dialTicks(ctx, 250, cy, r, ['0', '40', '80', '120', '160']);
  ctx.strokeStyle = '#e4572e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(250, cy, r - 6, Math.PI * 0.75, Math.PI * 0.75 + (47 / 170) * Math.PI * 1.5);
  ctx.stroke();
  dialNeedle(ctx, 250, cy, r, (plane.speed * KNOTS) / 170);

  // Artificial horizon: sky, sea-dark ground, pitch ladder, fixed wings.
  drawDial(ctx, 410, cy, r, 'HORIZON');
  ctx.save();
  ctx.beginPath();
  ctx.arc(410, cy, r - 4, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(410, cy);
  ctx.rotate(-plane.roll);
  const pitchShift = plane.pitch * 74;
  ctx.fillStyle = '#5a7fa6';
  ctx.fillRect(-r, -r + pitchShift, r * 2, r);
  ctx.fillStyle = '#6e4f36';
  ctx.fillRect(-r, pitchShift, r * 2, r);
  ctx.strokeStyle = 'rgba(244,232,207,0.85)';
  ctx.lineWidth = 2;
  for (const step of [-20, -10, 10, 20]) {
    const ly = pitchShift - step * 1.5;
    ctx.beginPath();
    ctx.moveTo(-16, ly);
    ctx.lineTo(16, ly);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(410 - 34, cy);
  ctx.lineTo(410 - 10, cy);
  ctx.lineTo(410, cy + 7);
  ctx.lineTo(410 + 10, cy);
  ctx.lineTo(410 + 34, cy);
  ctx.stroke();

  // Altimeter, thousands hand sweeping the dial.
  drawDial(ctx, 570, cy, r, 'ALT FT');
  dialTicks(ctx, 570, cy, r, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
  dialNeedle(ctx, 570, cy, r, ((plane.y * 3.28084) % 1000) / 1000);
  ctx.fillStyle = CREAM;
  ctx.font = '700 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(plane.y * 3.28084)), 570, cy + 26);

  // Vertical speed, centred needle.
  drawDial(ctx, 720, cy, r, 'CLIMB');
  dialTicks(ctx, 720, cy, r, ['-2', '-1', '0', '1', '2']);
  dialNeedle(ctx, 720, cy, r, 0.5 + clamp(plane.verticalSpeed / 14, -0.5, 0.5), '#9fe8c0');

  // Fuel and throttle as brass-rimmed bar gauges, value at the right end.
  const bar = (x, y, label, fraction, colour, text) => {
    ctx.fillStyle = DIM;
    ctx.font = '700 12px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y);
    ctx.fillStyle = CREAM;
    ctx.font = '700 14px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText(text, x + 150, y);
    ctx.fillStyle = '#17142a';
    ctx.beginPath();
    ctx.roundRect(x, y + 8, 150, 18, 6);
    ctx.fill();
    ctx.strokeStyle = BRASS;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 10, Math.max(0, 146 * clamp(fraction, 0, 1)), 14, 5);
    ctx.fill();
  };
  bar(806, panelY + 36, 'FUEL', plane.fuel / 100, plane.fuel < 22 ? '#e4572e' : '#e0a83e', `${Math.round(plane.fuel)}%`);
  bar(806, panelY + 86, 'THROTTLE', plane.throttle, '#7fc8a9', `${Math.round(plane.throttle * 100)}%`);

  // Wind and airframe state, small print on the panel's right cheek.
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = '14px Georgia, serif';
  ctx.fillText(`Wind W ${wind.knots} kt`, 972, panelY + 40);
  ctx.fillStyle = plane.damage > 45 ? '#ff7a5c' : DIM;
  ctx.fillText(plane.damage > 4 ? `Airframe ${Math.max(0, Math.round(100 - plane.damage))}%` : 'Airframe sound', 972, panelY + 64);
  ctx.fillStyle = DIM;
  ctx.fillText(plane.flaps > 0 ? `Flaps ${Math.round(plane.flaps * 30)}°` : 'Flaps up · F', 972, panelY + 88);
  ctx.fillText(plane.onGround ? 'ON THE GROUND' : 'AIRBORNE', 972, panelY + 112);
}

// Objective pointer: an arrow at the screen edge of the compass idea —
// bearing error and distance to the current leg's target.
export function drawObjectivePointer(ctx, plane, mission) {
  const dx = mission.target.x - plane.x;
  const dz = mission.target.z - plane.z;
  const distance = Math.hypot(dx, dz);
  const bearing = Math.atan2(dx, -dz);
  const error = angleGap(bearing, plane.heading);
  const cx = VIEW.width / 2;
  const cy = 128;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(error);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(10, 9);
  ctx.lineTo(0, 3);
  ctx.lineTo(-10, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = CREAM;
  ctx.font = '700 16px Georgia, serif';
  const km = (distance / 1000).toFixed(1);
  ctx.fillText(distance < 950 ? `${Math.round(distance)} m` : `${km} km`, cx, cy + 34);
}

export function drawMinimap(ctx, plane, mission, crate) {
  const size = 168;
  const x = VIEW.width - size - 16;
  const y = VIEW.height - size - 164;
  roundedPanel(ctx, x, y, size, size, 12);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, size - 8, size - 8, 9);
  ctx.clip();
  ctx.fillStyle = '#1d4258';
  ctx.fillRect(x, y, size, size);
  const map = (wx, wz) => [
    x + size / 2 + (wx / 4700) * (size / 2),
    y + size / 2 + (wz / 4700) * (size / 2),
  ];
  for (const island of ISLANDS) {
    const [ix, iy] = map(island.x, island.z);
    const ir = (island.radius / 4700) * (size / 2) * 0.76;
    ctx.fillStyle = '#7fae6d';
    ctx.beginPath();
    ctx.arc(ix, iy, ir, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a8c48a';
    ctx.beginPath();
    ctx.arc(ix, iy, ir * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const runway of RUNWAYS) {
    const [rx, ry] = map(runway.x, runway.z);
    ctx.fillStyle = '#f4e8cf';
    ctx.fillRect(rx - 2, ry - 9, 4, 18);
  }
  const [dzx, dzy] = map(DROP_ZONE.x, DROP_ZONE.z);
  ctx.strokeStyle = '#ff8a66';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(dzx, dzy, 6, 0, Math.PI * 2);
  ctx.stroke();
  if (mission) {
    const [tx, ty] = map(mission.target.x, mission.target.z);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(tx, ty, 9 + Math.sin(performance.now() / 240) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (crate) {
    const [px, py] = map(crate.x, crate.z);
    ctx.fillStyle = '#ffb37a';
    ctx.fillRect(px - 3, py - 3, 6, 6);
  }
  const [ax, ay] = map(plane.x, plane.z);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = 'rgba(20,34,52,0.85)';
  ctx.fillRect(x + 6, y + 6, size - 12, 18);
  ctx.fillStyle = BRASS;
  ctx.font = '700 11px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('HARBOUR CHART', x + 12, y + 19);
  ctx.textAlign = 'right';
  ctx.fillText('N ↑', x + size - 12, y + 19);
}

export function drawWarnings(ctx, plane, time) {
  const warnings = [];
  if (plane.stalled) warnings.push(['STALL — NOSE DOWN, ADD POWER', '#ff6a4d']);
  else if (plane.speed < STALL_SPEED + 5 && !plane.onGround) warnings.push(['LOW SPEED', '#ffb37a']);
  if (plane.fuel <= 0) warnings.push(['ENGINE STARVED — GLIDE TO A STRIP', '#ff6a4d']);
  else if (plane.fuel < 18) warnings.push(['LOW FUEL', '#ffb37a']);
  if (plane.damage > 60) warnings.push(['AIRFRAME CRITICAL', '#ff6a4d']);
  warnings.forEach(([text, colour], i) => {
    if (Math.sin(time * 6) < -0.55 && colour === '#ff6a4d') return;
    const y = 196 + i * 40;
    ctx.fillStyle = 'rgba(40,16,18,0.82)';
    ctx.beginPath();
    ctx.roundRect(VIEW.width / 2 - 210, y - 24, 420, 34, 8);
    ctx.fill();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = colour;
    ctx.font = '700 19px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, VIEW.width / 2, y);
  });
}

export function drawToast(ctx, toast) {
  if (!toast) return;
  const alpha = clamp(toast.ttl / 0.6, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(26,22,40,0.9)';
  ctx.beginPath();
  ctx.roundRect(VIEW.width / 2 - 280, 252, 560, 58, 12);
  ctx.fill();
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = CREAM;
  ctx.font = '700 24px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(toast.text, VIEW.width / 2, 289);
  ctx.restore();
}
