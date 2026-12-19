// Title, briefing, pause and debrief screens, drawn over the living scene
// so the archipelago is always behind the words. Serif type and brass rules
// keep the harbour-poster look of the instrument panel.

import { VIEW } from './render-scene.js';

const CREAM = '#f7ecd4';
const BRASS = '#c9a45c';
const DIM = '#cbbd9d';

function veil(ctx, alpha = 0.42) {
  ctx.fillStyle = `rgba(18,14,34,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function centred(ctx, text, y, font, colour = CREAM) {
  ctx.fillStyle = colour;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW.width / 2, y);
}

function brassRule(ctx, y, halfWidth = 210) {
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - halfWidth, y);
  ctx.lineTo(VIEW.width / 2 - 18, y);
  ctx.moveTo(VIEW.width / 2 + 18, y);
  ctx.lineTo(VIEW.width / 2 + halfWidth, y);
  ctx.stroke();
  ctx.save();
  ctx.translate(VIEW.width / 2, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = BRASS;
  ctx.fillRect(-6, -6, 12, 12);
  ctx.restore();
}

export function drawTitleScreen(ctx, time) {
  veil(ctx, 0.3);
  centred(ctx, 'THE EVENING POST PRESENTS', 118, '700 17px Georgia, serif', BRASS);
  centred(ctx, 'KESTREL MAIL', 196, '700 96px Georgia, serif');
  brassRule(ctx, 228);
  centred(ctx, 'Archipelago Courier', 272, 'italic 700 36px Georgia, serif', '#ffd9a0');
  centred(ctx, 'Three rings, one parcel, one landing — before the light goes.', 322, '21px Georgia, serif', DIM);

  // Route card, bottom-left, like a harbour notice board.
  const x = 70;
  const y = 412;
  ctx.fillStyle = 'rgba(24,20,40,0.9)';
  ctx.beginPath();
  ctx.roundRect(x, y, 452, 252, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,164,92,0.65)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = BRASS;
  ctx.font = '700 15px Georgia, serif';
  ctx.fillText("TONIGHT'S RUN", x + 28, y + 40);
  const legs = [
    '1 · Thread three checkpoint rings',
    '2 · Drop the parcel on Parcel Cay',
    '3 · Land in the zone at Port Sable',
  ];
  ctx.font = '20px Georgia, serif';
  ctx.fillStyle = CREAM;
  legs.forEach((leg, i) => ctx.fillText(leg, x + 28, y + 80 + i * 36));
  ctx.fillStyle = DIM;
  ctx.font = '16px Georgia, serif';
  ctx.fillText('Fuel is finite. The wing stalls. Mind the gusts.', x + 28, y + 206);
  ctx.fillText('Centre the rings, grease the landing, keep the change.', x + 28, y + 230);

  const pulse = 0.72 + 0.28 * Math.sin(time * 2.6);
  ctx.save();
  ctx.globalAlpha = pulse;
  centred(ctx, 'PRESS ENTER TO FLY', 716, '700 30px Georgia, serif', '#ffd166');
  ctx.restore();
  centred(ctx, 'W/S throttle · ←/→ or A/D bank · ↑ climb ↓ descend · mouse steers · SPACE drop · F flaps', 752, '16px Georgia, serif', DIM);
}

export function drawBriefingScreen(ctx, mission, legIndex) {
  veil(ctx, 0.46);
  const w = 640;
  const x = VIEW.width / 2 - w / 2;
  const y = 196;
  ctx.fillStyle = 'rgba(24,20,40,0.94)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 330, 16);
  ctx.fill();
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2;
  ctx.stroke();
  centred(ctx, `LEG ${legIndex + 1}`, y + 56, '700 16px Georgia, serif', BRASS);
  centred(ctx, mission.title, y + 104, '700 40px Georgia, serif');
  brassRule(ctx, y + 132, 150);
  centred(ctx, mission.brief, y + 176, '20px Georgia, serif', DIM);
  const tips = {
    ring: 'The gold hoop is next. Fly the arrow, watch your speed in the turn.',
    drop: 'Slow to about 70 knots, aim short of the circle — the chute drifts with the wind.',
    land: 'Flaps with F, 60 knots over the fence, flare over the painted zone.',
  };
  centred(ctx, tips[mission.kind] || '', y + 218, '17px Georgia, serif', DIM);
  centred(ctx, 'ENTER — take off', y + 282, '700 24px Georgia, serif', '#ffd166');
}

export function drawPauseScreen(ctx) {
  veil(ctx, 0.55);
  centred(ctx, 'PAUSED', 330, '700 54px Georgia, serif');
  brassRule(ctx, 362);
  centred(ctx, 'P or ESC to resume · R to restart the run', 414, '20px Georgia, serif', DIM);
  centred(ctx, 'W/S throttle · arrows/A/D steer · mouse steers · SPACE drop parcel · F flaps', 452, '17px Georgia, serif', DIM);
}

export function drawDebriefScreen(ctx, result) {
  veil(ctx, 0.5);
  const w = 680;
  const x = VIEW.width / 2 - w / 2;
  const y = 128;
  ctx.fillStyle = 'rgba(24,20,40,0.95)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 520, 16);
  ctx.fill();
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2;
  ctx.stroke();
  centred(ctx, result.won ? 'THE POST IS DELIVERED' : 'THE RUN ENDS EARLY', y + 64, '700 17px Georgia, serif', BRASS);
  centred(ctx, result.headline, y + 118, '700 42px Georgia, serif');
  brassRule(ctx, y + 146, 170);
  centred(ctx, result.detail, y + 188, '19px Georgia, serif', DIM);

  ctx.textAlign = 'left';
  ctx.font = '20px Georgia, serif';
  result.lines.forEach((line, i) => {
    const ly = y + 238 + i * 36;
    ctx.fillStyle = DIM;
    ctx.fillText(line.label, x + 70, ly);
    ctx.textAlign = 'right';
    ctx.fillStyle = CREAM;
    ctx.fillText(String(line.value), x + w - 70, ly);
    ctx.textAlign = 'left';
  });
  const totalY = y + 238 + result.lines.length * 36 + 14;
  ctx.strokeStyle = 'rgba(201,164,92,0.6)';
  ctx.beginPath();
  ctx.moveTo(x + 70, totalY - 26);
  ctx.lineTo(x + w - 70, totalY - 26);
  ctx.stroke();
  ctx.fillStyle = BRASS;
  ctx.font = '700 22px Georgia, serif';
  ctx.fillText('TOTAL', x + 70, totalY + 8);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 30px Georgia, serif';
  ctx.fillText(String(result.total), x + w - 70, totalY + 10);
  centred(ctx, result.rank, totalY + 52, 'italic 700 22px Georgia, serif', '#ffd9a0');
  centred(ctx, 'ENTER — fly the evening run again', y + 486, '700 22px Georgia, serif', '#ffd166');
}
