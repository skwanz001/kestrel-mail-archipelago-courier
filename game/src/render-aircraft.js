// The mail plane herself, drawn big in chase view: a high-wing single with
// a cream-and-vermilion scheme, spinning prop disc, glazed cabin with the
// pilot's silhouette, fixed spatted gear, flaps and ailerons that move with
// the controls, and lit navigation lights for the dusk. Everything is
// vector shapes shaded to match the golden-hour scene behind her.

import { projectPoint, VIEW } from './render-scene.js';
import { terrainHeight } from './world.js';
import { clamp } from './flight-model.js';

const CREAM = '#f3e5c8';
const CREAM_SHADE = '#d9bd93';
const VERMILION = '#c94f36';
const VERMILION_DARK = '#9c3a28';
const TEAL = '#1f6f6b';
const INK = '#2c2740';

function poly(ctx, points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

// Soft shadow blob on terrain or water, so height above the surface can be
// judged at a glance on approach.
export function drawAircraftShadow(ctx, cam, plane) {
  const ground = Math.max(0, terrainHeight(plane.x, plane.z));
  const p = projectPoint(cam, plane.x, ground + 1, plane.z);
  if (!p) return;
  const heightAbove = plane.y - ground;
  const alpha = clamp(0.42 - heightAbove / 900, 0.05, 0.42);
  const w = clamp(9 * p.scale, 8, 130);
  ctx.fillStyle = `rgba(24,20,44,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, w, w * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawChaseAircraft(ctx, plane, controls, time) {
  const buffetShake = plane.buffet * 5;
  const cx = VIEW.width / 2 + (Math.random() - 0.5) * buffetShake;
  const cy = VIEW.height * 0.615 - plane.pitch * 66 + Math.sin(time * 1.7) * 2.2;
  const bank = plane.roll * 0.82;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank);
  // Slight foreshortening as the nose rises or drops.
  ctx.scale(1, 1 - Math.abs(plane.pitch) * 0.16);

  drawPropellerDisc(ctx, plane);
  drawWing(ctx, plane, controls, -1);
  drawWing(ctx, plane, controls, 1);
  drawFuselage(ctx, plane);
  drawTail(ctx, plane, controls);
  drawCabinAndPilot(ctx);
  drawLandingGear(ctx, plane);
  drawNavigationLights(ctx, plane, time);

  ctx.restore();
}

function drawPropellerDisc(ctx, plane) {
  // The blurred disc sits ahead of the cowling, tilted by pitch.
  const discY = -128 - plane.pitch * 26;
  const disc = ctx.createRadialGradient(0, discY, 6, 0, discY, 96);
  disc.addColorStop(0, 'rgba(60,50,70,0.03)');
  disc.addColorStop(0.75, 'rgba(70,58,80,0.11)');
  disc.addColorStop(0.97, 'rgba(90,70,90,0.26)');
  disc.addColorStop(1, 'rgba(90,70,90,0)');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.ellipse(0, discY, 98, 88, 0, 0, Math.PI * 2);
  ctx.fill();
  // Two ghost blades sweeping inside the blur.
  ctx.save();
  ctx.translate(0, discY);
  ctx.rotate(plane.propAngle);
  ctx.fillStyle = 'rgba(44,38,58,0.5)';
  for (const dir of [1, -1]) {
    ctx.beginPath();
    ctx.ellipse(0, dir * 52, 9, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,209,102,0.75)';
    ctx.beginPath();
    ctx.ellipse(0, dir * 90, 8, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(44,38,58,0.5)';
  }
  ctx.restore();
}

function drawWing(ctx, plane, controls, side) {
  // side: -1 port, +1 starboard. The wing root hides behind the cabin;
  // tips sweep slightly back and carry the mail-plane stripes.
  const rootX = side * 26;
  const tipX = side * 238;
  const rootY = -34;
  const tipY = -6 + Math.abs(plane.roll) * 6;
  const chordRoot = 58;
  const chordTip = 34;

  poly(ctx, [
    [rootX, rootY - chordRoot / 2],
    [tipX, tipY - chordTip / 2],
    [tipX + side * 8, tipY + 4],
    [tipX, tipY + chordTip / 2],
    [rootX, rootY + chordRoot / 2],
  ], side < 0 ? CREAM : '#ecd9b4');
  // Vermilion tip band and teal cheatline.
  poly(ctx, [
    [side * 196, tipY - 19], [tipX, tipY - chordTip / 2],
    [tipX + side * 8, tipY + 4], [tipX, tipY + chordTip / 2], [side * 196, tipY + 19],
  ], VERMILION);
  poly(ctx, [
    [side * 96, rootY - 25], [side * 188, tipY - 19],
    [side * 188, tipY - 11], [side * 96, rootY - 16],
  ], TEAL);
  // Panel lines.
  ctx.strokeStyle = 'rgba(120,92,60,0.45)';
  ctx.lineWidth = 1.4;
  for (const at of [70, 118, 158]) {
    ctx.beginPath();
    ctx.moveTo(side * at, rootY - 27 + at * 0.05);
    ctx.lineTo(side * at, rootY + 27 - at * 0.03);
    ctx.stroke();
  }
  // Aileron, deflected by the roll wish; flap inboard, down with F.
  const aileron = controls.roll * side * 9;
  poly(ctx, [
    [side * 150, tipY + 12], [side * 232, tipY + 14],
    [side * 232, tipY + 24 + aileron], [side * 150, tipY + 24 - aileron * 0.4],
  ], CREAM_SHADE);
  const flapDrop = plane.flaps * 13;
  poly(ctx, [
    [side * 34, rootY + 24], [side * 104, rootY + 20],
    [side * 104, rootY + 31 + flapDrop], [side * 34, rootY + 34 + flapDrop],
  ], '#e2c99e');
  // Wing strut down to the fuselage.
  ctx.strokeStyle = VERMILION_DARK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(side * 118, rootY + 16);
  ctx.lineTo(side * 22, 52);
  ctx.stroke();
  // Registration on the port wing, read by every harbour below.
  if (side < 0) {
    ctx.save();
    ctx.translate(-128, rootY + 2);
    ctx.rotate(0.035);
    ctx.fillStyle = INK;
    ctx.font = '700 21px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('KM-7', 0, 7);
    ctx.restore();
  }
}

function drawFuselage(ctx, plane) {
  // Tapered body from spinner (far, up-screen) to tail cone (near camera).
  const body = ctx.createLinearGradient(-38, 0, 38, 0);
  body.addColorStop(0, CREAM_SHADE);
  body.addColorStop(0.42, '#f8ecd2');
  body.addColorStop(1, '#cdb086');
  poly(ctx, [
    [-17, -118], [17, -118], [30, -70], [34, -18], [29, 42],
    [17, 96], [7, 122], [-7, 122], [-17, 96], [-29, 42], [-34, -18], [-30, -70],
  ], body);
  // Engine cowling and spinner.
  poly(ctx, [[-19, -122], [19, -122], [24, -92], [-24, -92]], VERMILION);
  ctx.fillStyle = '#e8e2d4';
  ctx.beginPath();
  ctx.ellipse(0, -126 - plane.pitch * 8, 10, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(-11, -104, 5, 8, 0.2, 0, Math.PI * 2);
  ctx.ellipse(11, -104, 5, 8, -0.2, 0, Math.PI * 2);
  ctx.fill();
  // Cheatlines running the length of the hull.
  for (const side of [-1, 1]) {
    poly(ctx, [
      [side * 27, -64], [side * 31, -16], [side * 26, 44], [side * 15, 94],
      [side * 11, 94], [side * 21, 44], [side * 25, -16], [side * 21, -64],
    ], TEAL);
  }
  // Mail hatch behind the cabin, stencilled.
  ctx.fillStyle = 'rgba(156,58,40,0.9)';
  ctx.fillRect(-15, 38, 30, 26);
  ctx.fillStyle = '#f8ecd2';
  ctx.font = '700 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('MAIL', 0, 55);
}

function drawTail(ctx, plane, controls) {
  // Horizontal stabiliser with elevators answering the pitch wish.
  const elevator = controls.pitch * 10;
  for (const side of [-1, 1]) {
    poly(ctx, [
      [side * 8, 88], [side * 96, 104], [side * 100, 118], [side * 10, 116],
    ], side < 0 ? CREAM : '#ecd9b4');
    poly(ctx, [
      [side * 66, 100], [side * 96, 104], [side * 100, 118], [side * 66, 115],
    ], VERMILION);
    poly(ctx, [
      [side * 14, 112], [side * 92, 116], [side * 92, 124 + elevator], [side * 14, 122 + elevator * 0.5],
    ], CREAM_SHADE);
  }
  // Fin rising toward the camera, rudder deflected in a turn.
  const rudder = plane.roll * 12;
  poly(ctx, [[-5, 44], [5, 44], [9 + rudder * 0.3, 108], [4, 126], [-4, 126], [-9 + rudder * 0.3, 108]], VERMILION);
  poly(ctx, [[-3, 58], [3, 58], [5, 96], [-5, 96]], '#f8ecd2');
  ctx.fillStyle = INK;
  ctx.font = '700 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('7', 0, 84);
}

function drawCabinAndPilot(ctx) {
  // Glazed cabin: warm glass reflecting the sunset, pilot silhouette inside.
  const glass = ctx.createLinearGradient(0, -84, 0, -6);
  glass.addColorStop(0, '#ffd9a0');
  glass.addColorStop(0.45, '#7d86a8');
  glass.addColorStop(1, '#39405e');
  poly(ctx, [[-21, -78], [21, -78], [26, -34], [22, -2], [-22, -2], [-26, -34]], glass);
  ctx.fillStyle = 'rgba(30,26,46,0.92)';
  ctx.beginPath();
  ctx.arc(0, -38, 11, 0, Math.PI * 2); // helmeted head
  ctx.fill();
  poly(ctx, [[-13, -4], [13, -4], [9, -28], [-9, -28]], 'rgba(30,26,46,0.92)');
  // Leather helmet strap and goggle glint.
  ctx.strokeStyle = '#8a5a34';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -39, 11, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,230,180,0.9)';
  ctx.fillRect(-8, -43, 6, 3);
  ctx.fillRect(2, -43, 6, 3);
  // Window frames.
  ctx.strokeStyle = 'rgba(44,39,64,0.85)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-22, -40);
  ctx.lineTo(22, -40);
  ctx.moveTo(0, -78);
  ctx.lineTo(0, -40);
  ctx.stroke();
}

function drawLandingGear(ctx, plane) {
  // Fixed taildragger gear with wheel spats; it never retracts, which is
  // honest for a harbour mail plane and reads clearly on approach.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#4a4258';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(side * 20, 30);
    ctx.lineTo(side * 52, 86);
    ctx.stroke();
    poly(ctx, [
      [side * 38, 66], [side * 66, 66], [side * 70, 96], [side * 60, 108],
      [side * 42, 108], [side * 34, 92],
    ], VERMILION);
    ctx.fillStyle = '#262233';
    ctx.beginPath();
    ctx.ellipse(side * 52, 104, 11, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cfc6b4';
    ctx.beginPath();
    ctx.arc(side * 52, 104, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  void plane;
}

function drawNavigationLights(ctx, plane, time) {
  const blink = (time % 1.4) < 0.09;
  const beacon = 0.35 + 0.65 * Math.max(0, Math.sin(time * 4.4));
  const glow = (x, y, colour, radius, alpha) => {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, colour);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  glow(-242, 2, 'rgba(255,70,60,1)', 19, 0.8);   // port red
  glow(242, 2, 'rgba(70,255,140,1)', 19, 0.8);   // starboard green
  glow(0, 118, 'rgba(255,240,210,1)', 15, 0.65);   // tail white
  glow(0, 52, 'rgba(255,60,50,1)', 18, beacon);   // anti-collision beacon
  if (blink) {
    glow(-242, 2, 'rgba(255,255,255,1)', 20, 0.55);
    glow(242, 2, 'rgba(255,255,255,1)', 20, 0.55);
  }
  void plane;
}
