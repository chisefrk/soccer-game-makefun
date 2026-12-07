// Everything painted: the striped pitch with its lines and goals, the players and ball,
// the scoreboard with the match clock, and the title, pause and full-time overlays. The
// renderer only reads the world state; the fixed 1280x720 field is scaled to fit the
// window with letterbox bars, so a frame looks the same at any size.
import { CENTRE_X, CENTRE_Y, FIELD, FONT, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function drawPitch(state) {
    // Mowing stripes across the whole field.
    const stripeW = FIELD.width / 16;
    for (let i = 0; i < 16; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(i * stripeW, 0, stripeW + 1, FIELD.height);
    }
    // Surround: a darker apron outside the pitch lines.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
    ctx.fillRect(0, 0, FIELD.width, PITCH.top);
    ctx.fillRect(0, PITCH.bottom, FIELD.width, FIELD.height - PITCH.bottom);
    ctx.fillRect(0, PITCH.top, PITCH.left, PITCH.bottom - PITCH.top);
    ctx.fillRect(PITCH.right, PITCH.top, FIELD.width - PITCH.right, PITCH.bottom - PITCH.top);

    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(CENTRE_X, PITCH.top);
    ctx.lineTo(CENTRE_X, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Penalty boxes, six-yard boxes and penalty spots, both ends.
    for (const side of [0, 1]) {
      const dir = side === 0 ? 1 : -1;
      const lineX = side === 0 ? PITCH.left : PITCH.right;
      ctx.strokeRect(
        dir === 1 ? lineX : lineX - 150,
        CENTRE_Y - 138,
        150,
        276,
      );
      ctx.strokeRect(
        dir === 1 ? lineX : lineX - 58,
        CENTRE_Y - 74,
        58,
        148,
      );
      ctx.beginPath();
      ctx.arc(lineX + dir * 104, CENTRE_Y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    drawGoal(PITCH.left, -1);
    drawGoal(PITCH.right, 1);
  }

  /** A goal: white posts and a net, drawn outside the line at `lineX`, opening toward `dir`. */
  function drawGoal(lineX, dir) {
    const x0 = dir === -1 ? lineX - PITCH.goalDepth : lineX;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
    ctx.fillRect(x0, CENTRE_Y - PITCH.goalHalf, PITCH.goalDepth, PITCH.goalHalf * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      const gx = x0 + (PITCH.goalDepth / 4) * i;
      ctx.beginPath();
      ctx.moveTo(gx, CENTRE_Y - PITCH.goalHalf);
      ctx.lineTo(gx, CENTRE_Y + PITCH.goalHalf);
      ctx.stroke();
    }
    for (let i = 1; i < 5; i += 1) {
      const gy = CENTRE_Y - PITCH.goalHalf + (PITCH.goalHalf * 2 / 5) * i;
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.lineTo(x0 + PITCH.goalDepth, gy);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(lineX, CENTRE_Y - PITCH.goalHalf);
    ctx.lineTo(lineX + dir * PITCH.goalDepth, CENTRE_Y - PITCH.goalHalf);
    ctx.lineTo(lineX + dir * PITCH.goalDepth, CENTRE_Y + PITCH.goalHalf);
    ctx.lineTo(lineX, CENTRE_Y + PITCH.goalHalf);
    ctx.stroke();
  }

  function drawPlayer(p, isControlled) {
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER.radius * 0.82, PLAYER.radius * 0.95, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isControlled) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 16);
      ctx.lineTo(p.x - 6, p.y - PLAYER.radius - 25);
      ctx.lineTo(p.x + 6, p.y - PLAYER.radius - 25);
      ctx.closePath();
      ctx.fill();
    }
    const team = TEAMS[p.team];
    ctx.fillStyle = p.role === 'GK' ? team.keeper : team.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.faceX * (PLAYER.radius - 2), p.y + p.faceY * (PLAYER.radius - 2));
    ctx.stroke();
    ctx.fillStyle = team.trim;
    ctx.font = `700 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
  }

  function drawBall(ball) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 6, 8, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#20242a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#20242a';
    for (const [dx, dy] of [[0, 0], [-5, -3.4], [5, -3.4], [-3.4, 4.6], [3.4, 4.6]]) {
      ctx.beginPath();
      ctx.arc(ball.x + dx, ball.y + dy, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawScoreboard(state) {
    const w = 372;
    const x = CENTRE_X - w / 2;
    const y = 14;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, 52, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, 52, 10);
    ctx.stroke();
    ctx.textBaseline = 'middle';
    // Team chips and score.
    ctx.fillStyle = TEAMS[0].shirt;
    roundRect(ctx, x + 12, y + 11, 30, 30, 6);
    ctx.fill();
    ctx.fillStyle = TEAMS[1].shirt;
    roundRect(ctx, x + w - 42, y + 11, 30, 30, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 21px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${TEAMS[0].name}  ${state.score[0]} — ${state.score[1]}  ${TEAMS[1].name}`, CENTRE_X - 26, y + 27);
    // The clock.
    ctx.font = `700 21px ${FONT}`;
    ctx.fillStyle = state.clock <= 10 && state.phase === 'play' ? '#ff7a6b' : PALETTE.gold;
    ctx.textAlign = 'right';
    ctx.fillText(formatClock(state.clock), x + w - 52, y + 27);
  }

  function drawControlsHint() {
    ctx.fillStyle = 'rgba(242, 247, 240, 0.78)';
    ctx.font = `500 14px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Move: WASD / arrows · Shoot: Space · Pass: Shift · Switch: K · Pause: P', 18, FIELD.height - 16);
  }

  function overlayShade() {
    ctx.fillStyle = 'rgba(6, 18, 11, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawTitle(state, best) {
    overlayShade();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 64px ${FONT}`;
    ctx.fillText('POCKET PITCH 90', CENTRE_X, 218);
    ctx.font = `500 22px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('A ninety-second football duel — you are Azure, attacking right.', CENTRE_X, 258);
    ctx.font = `600 20px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Move with WASD or the arrow keys', CENTRE_X, 452);
    ctx.fillText('Space shoots (hold it to sprint without the ball)', CENTRE_X, 482);
    ctx.fillText('Shift passes · K switches player · P pauses', CENTRE_X, 512);
    ctx.font = `800 26px ${FONT}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('Press Enter or click to kick off', CENTRE_X, 566);
    if (best !== null && best !== undefined) {
      ctx.font = `500 17px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(best, CENTRE_X, 602);
    }
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.lastGoalTeam];
    ctx.textAlign = 'center';
    ctx.font = `800 84px ${FONT}`;
    ctx.fillStyle = team.shirt;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    const y = 300;
    ctx.strokeText('GOAL!', CENTRE_X, y);
    ctx.fillText('GOAL!', CENTRE_X, y);
    ctx.font = `700 26px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${team.name} score`, CENTRE_X, y + 44);
  }

  function drawPaused() {
    overlayShade();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 48px ${FONT}`;
    ctx.fillText('PAUSED', CENTRE_X, CENTRE_Y - 8);
    ctx.font = `500 20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or Enter to play on', CENTRE_X, CENTRE_Y + 30);
  }

  function drawOver(state, verdict) {
    overlayShade();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText('FULL TIME', CENTRE_X, 236);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 64px ${FONT}`;
    ctx.fillText(`${TEAMS[0].name}  ${state.score[0]} — ${state.score[1]}  ${TEAMS[1].name}`, CENTRE_X, 308);
    ctx.font = `700 28px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(verdict, CENTRE_X, 362);
    ctx.font = `600 21px ${FONT}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('Press Enter or click to play again', CENTRE_X, 442);
  }

  function verdictFor(state) {
    if (state.score[0] > state.score[1]) return 'Azure win it. Bragging rights earned.';
    if (state.score[0] < state.score[1]) return 'Ember take this one. Run it back?';
    return 'Dead level. Honours even.';
  }

  function draw(state, screen, bestLine) {
    const width = canvas.clientWidth || FIELD.width;
    const height = canvas.clientHeight || FIELD.height;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, width, height);
    const scale = Math.min(width / FIELD.width, height / FIELD.height);
    const ox = (width - FIELD.width * scale) / 2;
    const oy = (height - FIELD.height * scale) / 2;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    drawPitch(state);
    // Players sorted so lower ones paint over higher ones.
    const order = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of order) drawPlayer(p, state.players[state.controlled] === p && screen !== SCREEN_OVER);
    drawBall(state.ball);
    drawScoreboard(state);
    if (state.phase === 'goal' && screen === SCREEN_PLAY) drawGoalBanner(state);
    if (screen === SCREEN_PLAY) drawControlsHint();
    if (screen === SCREEN_TITLE) drawTitle(state, bestLine);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, verdictFor(state));

    ctx.restore();
  }

  return { draw };
}
