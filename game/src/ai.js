// The football brain shared by the Ember opponents, the player's Azure teammates and the
// screenshot autopilot. decidePlayer looks at the match and returns where a player wants
// to go, whether it wants to run at full pace, and whether (as the ball carrier) it wants
// to shoot, pass or clear. It never moves anyone itself: world.js does the moving, which
// keeps every decision testable and the match deterministic for a given seed.
import { CENTRE_X, CENTRE_Y, KICK, PITCH } from './config.js';

/** The x of the goal `team` attacks (team 0 attacks the right goal, team 1 the left). */
export function attackGoalX(team) {
  return team === 0 ? PITCH.right : PITCH.left;
}

/** The x of the goal `team` defends. */
export function ownGoalX(team) {
  return team === 0 ? PITCH.left : PITCH.right;
}

/** 1 when `team` attacks toward increasing x, else -1. */
export function attackDir(team) {
  return team === 0 ? 1 : -1;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

/** The living opponent nearest to (x, y), and how far away it is. */
function nearestOpponent(state, team, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const other of state.players) {
    if (other.team === team) continue;
    const d = distance(x, y, other.x, other.y);
    if (d < bestDist) {
      bestDist = d;
      best = other;
    }
  }
  return { player: best, dist: bestDist };
}

/** This player's rank among its team's outfielders by distance to a point (0 = closest). */
function pressRank(state, player, x, y) {
  let rank = 0;
  for (const other of state.players) {
    if (other.team !== player.team || other === player || other.role === 'GK') continue;
    if (distance(x, y, other.x, other.y) < distance(x, y, player.x, player.y)) rank += 1;
  }
  return rank;
}

/** Where a shot from (x, y) should be aimed: the far corner of the goal `team` attacks. */
export function shotAimY(state, team, x, y, random) {
  const corner = y <= CENTRE_Y ? 1 : -1;
  return CENTRE_Y + corner * PITCH.goalHalf * 0.62 + (random() - 0.5) * 12;
}

/**
 * The teammate a pass should go to: the one whose position gains the most ground toward
 * the attacked goal while staying clear of opponents, or null when nobody is worth it.
 */
export function choosePassTarget(state, player, random) {
  const dir = attackDir(player.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== player.team || mate === player || mate.role === 'GK') continue;
    const gain = (mate.x - player.x) * dir;
    const space = nearestOpponent(state, player.team, mate.x, mate.y).dist;
    const score = gain * 1.4 + space - distance(player.x, player.y, mate.x, mate.y) * 0.35 + random() * 24;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** The keeper: guard the goal mouth, track the ball, clear anything it collects. */
function decideKeeper(state, player) {
  // From a team's own goal, the field lies toward the goal it attacks.
  const dirToField = attackDir(player.team);
  const baseX = ownGoalX(player.team) + dirToField * 26;
  const carrier = state.carrier >= 0 ? state.players[state.carrier] : null;
  if (carrier === player) return { tx: baseX, ty: CENTRE_Y, fast: false, kick: 'clear' };
  const ball = state.ball;
  // Come out for a slow loose ball close to goal that no teammate is nearer to.
  if (carrier === null && ball.speed < 200 && distance(player.x, player.y, ball.x, ball.y) < 115) {
    let teammateNearer = false;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate === player) continue;
      if (distance(mate.x, mate.y, ball.x, ball.y) < distance(player.x, player.y, ball.x, ball.y)) teammateNearer = true;
    }
    if (!teammateNearer) return { tx: ball.x, ty: ball.y, fast: true, kick: null };
  }
  return {
    tx: baseX,
    ty: clamp(ball.y, CENTRE_Y - PITCH.goalHalf - 8, CENTRE_Y + PITCH.goalHalf + 8),
    fast: false,
    kick: null,
  };
}

/** The carrier: dribble at the goal, shoot in range, pass when pressed and a lane is on. */
function decideCarrier(state, player, random) {
  const goalX = attackGoalX(player.team);
  const toGoal = distance(player.x, player.y, goalX, CENTRE_Y);
  if (toGoal < KICK.shootRange) return { tx: goalX, ty: CENTRE_Y, fast: true, kick: 'shoot' };
  const pressure = nearestOpponent(state, player.team, player.x, player.y).dist;
  if (pressure < 58 && player.decideCd <= 0 && random() < 0.65) {
    return { tx: player.x, ty: player.y, fast: false, kick: 'pass' };
  }
  // Dribble forward, weaving gently and bending away from the nearest opponent.
  const weave = Math.sin(state.elapsed * 1.7 + player.num * 2.3) * 95;
  let ty = CENTRE_Y + weave;
  const opp = nearestOpponent(state, player.team, player.x, player.y);
  if (opp.player !== null && opp.dist < 120) ty += player.y <= opp.player.y ? -46 : 46;
  return { tx: player.x + attackDir(player.team) * 160, ty, fast: false, kick: null };
}

/** A player whose team has the ball: hold a shifted shape, forwards make runs. */
function decideSupport(state, player) {
  const ball = state.ball;
  let tx = player.homeX + (ball.x - CENTRE_X) * 0.3;
  let ty = player.homeY + (ball.y - CENTRE_Y) * 0.2;
  if (player.role === 'FW') tx += attackDir(player.team) * 70;
  if (player.role === 'DF') tx += attackDir(player.team) * 18;
  const carrier = state.players[state.carrier];
  if (carrier && distance(player.x, player.y, carrier.x, carrier.y) < 78) {
    // Spread out instead of crowding the carrier.
    tx += player.x <= carrier.x ? -52 : 52;
    ty += player.y <= carrier.y ? -30 : 30;
  }
  return { tx, ty, fast: false, kick: null };
}

/** A player whose opponents have the ball: the closest presses, the next screens, the rest drop. */
function decideDefend(state, player) {
  const carrier = state.players[state.carrier];
  const rank = pressRank(state, player, carrier.x, carrier.y);
  if (rank === 0) return { tx: carrier.x, ty: carrier.y, fast: true, kick: null };
  if (rank === 1) {
    const goalX = ownGoalX(player.team);
    return { tx: (carrier.x + goalX) / 2, ty: (carrier.y + CENTRE_Y) / 2, fast: true, kick: null };
  }
  return {
    tx: player.homeX + (state.ball.x - CENTRE_X) * 0.34,
    ty: player.homeY + (state.ball.y - CENTRE_Y) * 0.24,
    fast: false,
    kick: null,
  };
}

/** A player while the ball is loose: the two closest chase it, everyone else holds shape. */
function decideLoose(state, player) {
  const ball = state.ball;
  const rank = pressRank(state, player, ball.x, ball.y);
  if (rank <= 1) {
    return { tx: ball.x + ball.vx * 0.28, ty: ball.y + ball.vy * 0.28, fast: true, kick: null };
  }
  return {
    tx: player.homeX + (ball.x - CENTRE_X) * 0.3,
    ty: player.homeY + (ball.y - CENTRE_Y) * 0.2,
    fast: false,
    kick: null,
  };
}

/**
 * What `player` wants this step: { tx, ty, fast, kick }. kick is 'shoot', 'pass' or
 * 'clear' when the player carries the ball and wants rid of it, else null.
 */
export function decidePlayer(state, player, random) {
  if (player.role === 'GK') return decideKeeper(state, player);
  const carrier = state.carrier >= 0 ? state.players[state.carrier] : null;
  if (carrier === player) return decideCarrier(state, player, random);
  if (carrier !== null && carrier.team === player.team) return decideSupport(state, player);
  if (carrier !== null) return decideDefend(state, player);
  return decideLoose(state, player);
}
