// The match itself: two five-a-side teams, one ball, a ninety-second clock. step() advances
// the simulation by one fixed step. Players are moved by ai.js decisions, except the one
// outfielder the human controls, whose movement and kicks come from the `human` argument
// (null in screenshot scenes, where the autopilot flies every player). Everything runs off
// the seeded `random`, so a seed always replays the same match.
import {
  BALL, CENTRE_X, CENTRE_Y, FIELD, FORMATION, KICK, MATCH, PITCH, PLAYER,
} from './config.js';
import { attackDir, attackGoalX, choosePassTarget, decidePlayer, shotAimY } from './ai.js';

export const EVENT_KICK = 1;
export const EVENT_GOAL = 2;
export const EVENT_FULLTIME = 4;

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const distance = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (const spot of FORMATION) {
      const fx = team === 0 ? spot.x : 1 - spot.x;
      players.push({
        team,
        role: spot.role,
        num: spot.num,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        homeX: PITCH.left + fx * (PITCH.right - PITCH.left),
        homeY: PITCH.top + spot.y * (PITCH.bottom - PITCH.top),
        faceX: attackDir(team),
        faceY: 0,
        kickCd: 0,
        decideCd: 0,
      });
    }
  }

  const state = {
    phase: 'play', // 'play' | 'goal' | 'over'
    clock: MATCH.seconds,
    elapsed: 0,
    score: [0, 0],
    ball: { x: CENTRE_X, y: CENTRE_Y, vx: 0, vy: 0, speed: 0, noPickupFor: -1, noPickupT: 0 },
    players,
    carrier: -1,
    carrierHold: 0,
    controlled: 3, // players index of the human's current Azure outfielder
    lastGoalTeam: -1,
    phaseTimer: 0,
    switchTimer: 0,
  };

  function formationReset(kickoffTeam) {
    for (const p of players) {
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0;
      p.vy = 0;
      p.faceX = attackDir(p.team);
      p.faceY = 0;
      p.kickCd = 0;
      p.decideCd = 0;
    }
    state.ball.x = CENTRE_X;
    state.ball.y = CENTRE_Y;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.speed = 0;
    state.ball.noPickupFor = -1;
    state.ball.noPickupT = 0;
    // The kickoff team's midfielder starts with the ball at the centre spot.
    const mf = players.findIndex((p) => p.team === kickoffTeam && p.role === 'MF');
    state.carrier = mf;
    state.carrierHold = 0;
    state.controlled = players.findIndex((p) => p.team === 0 && p.role === 'FW');
  }

  function resetMatch() {
    state.score = [0, 0];
    state.clock = MATCH.seconds;
    state.elapsed = 0;
    state.phase = 'play';
    state.lastGoalTeam = -1;
    formationReset(0);
  }

  /** Kick the ball away from `player`: kind 'shoot' | 'pass' | 'clear'. Returns true if it went. */
  function executeKick(player, kind, humanAimY) {
    const ball = state.ball;
    let vx;
    let vy;
    if (kind === 'shoot') {
      const aimY = humanAimY !== null && humanAimY !== undefined
        ? humanAimY
        : shotAimY(state, player.team, ball.x, ball.y, random);
      const dx = attackGoalX(player.team) - ball.x;
      const dy = aimY - ball.y;
      const len = Math.hypot(dx, dy) || 1;
      vx = (dx / len) * KICK.shootPower;
      vy = (dy / len) * KICK.shootPower;
    } else if (kind === 'pass') {
      const target = choosePassTarget(state, player, random);
      if (target === null) return false;
      const dist = distance(ball.x, ball.y, target.x, target.y);
      const lead = clamp(dist / KICK.passPower, 0, 0.6);
      const tx = target.x + target.vx * lead;
      const ty = target.y + target.vy * lead;
      const len = Math.hypot(tx - ball.x, ty - ball.y) || 1;
      const power = clamp(dist * 1.7, 280, 660);
      vx = ((tx - ball.x) / len) * power;
      vy = ((ty - ball.y) / len) * power;
    } else {
      // Clear: upfield (toward the attacked goal) and toward the farther touchline.
      const dirToField = attackDir(player.team);
      const side = ball.y <= CENTRE_Y ? -1 : 1;
      vx = dirToField * KICK.clearPower * 0.82;
      vy = side * KICK.clearPower * 0.5;
    }
    ball.vx = vx;
    ball.vy = vy;
    ball.noPickupFor = players.indexOf(player);
    ball.noPickupT = 0.3;
    state.carrier = -1;
    state.carrierHold = 0;
    player.kickCd = PLAYER.kickCooldown;
    player.decideCd = 0.55;
    return true;
  }

  /** Move one player toward a target point at a capped speed; returns its speed. */
  function moveToward(p, tx, ty, maxSpeed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 3) {
      p.vx = 0;
      p.vy = 0;
      return 0;
    }
    const speed = Math.min(maxSpeed, d / Math.max(dt, 0.001));
    p.vx = (dx / d) * speed;
    p.vy = (dy / d) * speed;
    return speed;
  }

  function integratePlayer(p, dt) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, PITCH.left - 38, PITCH.right + 38);
    p.y = clamp(p.y, PITCH.top - 16, PITCH.bottom + 16);
    const moving = Math.hypot(p.vx, p.vy);
    if (moving > 12) {
      p.faceX = p.vx / moving;
      p.faceY = p.vy / moving;
    }
  }

  /** Keep players from standing inside each other: overlapping pairs are pushed apart. */
  function separatePlayers() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = ((min - d) / 2) * 0.7;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  /** Keep the human's controlled player on the Azure outfielder nearest the action. */
  function updateControlled(dt) {
    state.switchTimer -= dt;
    const carrier = state.carrier >= 0 ? players[state.carrier] : null;
    if (carrier !== null && carrier.team === 0 && carrier.role !== 'GK') {
      state.controlled = state.carrier;
      return;
    }
    if (state.switchTimer > 0) return;
    state.switchTimer = 0.25;
    let best = -1;
    let bestDist = Infinity;
    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      if (p.team !== 0 || p.role === 'GK') continue;
      const d = distance(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    const current = players[state.controlled];
    const currentDist = current ? distance(current.x, current.y, state.ball.x, state.ball.y) : Infinity;
    if (best >= 0 && (state.controlled < 0 || players[state.controlled].team !== 0 || bestDist < currentDist - 26)) {
      state.controlled = best;
    }
  }

  /** The human asks to switch: jump to the next-nearest Azure outfielder to the ball. */
  function switchControlled() {
    const candidates = players
      .map((p, i) => ({ p, i, d: distance(p.x, p.y, state.ball.x, state.ball.y) }))
      .filter((c) => c.p.team === 0 && c.p.role !== 'GK')
      .sort((a, b) => a.d - b.d);
    const at = candidates.findIndex((c) => c.i === state.controlled);
    const next = candidates[(at + 1) % candidates.length];
    if (next) state.controlled = next.i;
  }

  function stepPlay(dt, human) {
    let events = 0;
    state.clock -= dt;
    state.elapsed += dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'over';
      return EVENT_FULLTIME;
    }
    const ball = state.ball;
    for (const p of players) {
      p.kickCd = Math.max(0, p.kickCd - dt);
      p.decideCd = Math.max(0, p.decideCd - dt);
    }
    ball.noPickupT = Math.max(0, ball.noPickupT - dt);
    if (state.carrier >= 0) state.carrierHold += dt;
    updateControlled(dt);

    // --- movement and kicks ---
    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      const isCarrier = state.carrier === i;
      if (human !== null && i === state.controlled) {
        const len = Math.hypot(human.mx, human.my);
        const speed = isCarrier ? PLAYER.humanCarrierSpeed : PLAYER.humanSpeed;
        if (len > 0.01) {
          p.vx = (human.mx / len) * speed * Math.min(len, 1);
          p.vy = (human.my / len) * speed * Math.min(len, 1);
          if (human.sprint && !isCarrier) {
            p.vx *= 1.22;
            p.vy *= 1.22;
          }
        } else {
          p.vx = 0;
          p.vy = 0;
        }
        if (isCarrier && human.shoot) {
          const aimY = CENTRE_Y + human.my * PITCH.goalHalf * 0.9;
          if (executeKick(p, 'shoot', aimY)) events |= EVENT_KICK;
        } else if (isCarrier && human.pass) {
          if (executeKick(p, 'pass', null)) events |= EVENT_KICK;
        }
      } else {
        const decision = decidePlayer(state, p, random);
        const speed = p.role === 'GK'
          ? PLAYER.keeperSpeed
          : isCarrier
            ? PLAYER.carrierSpeed
            : decision.fast
              ? PLAYER.pressSpeed
              : PLAYER.speed;
        moveToward(p, decision.tx, decision.ty, speed, dt);
        if (isCarrier && decision.kick !== null && p.kickCd <= 0 && p.decideCd <= 0) {
          if (executeKick(p, decision.kick, null)) events |= EVENT_KICK;
        }
      }
    }
    for (const p of players) integratePlayer(p, dt);
    separatePlayers();

    // --- the ball ---
    if (state.carrier >= 0) {
      const carrier = players[state.carrier];
      ball.x = carrier.x + carrier.faceX * (PLAYER.radius + BALL.radius - 3);
      ball.y = carrier.y + carrier.faceY * (PLAYER.radius + BALL.radius - 3);
      ball.x = clamp(ball.x, PITCH.left + BALL.radius, PITCH.right - BALL.radius);
      ball.y = clamp(ball.y, PITCH.top + BALL.radius, PITCH.bottom - BALL.radius);
      ball.vx = 0;
      ball.vy = 0;
      ball.speed = 0;
      // Tackles: a close opponent who has waited out the carrier's shield may steal.
      for (let i = 0; i < players.length; i += 1) {
        const opp = players[i];
        if (opp.team === carrier.team || opp.kickCd > 0) continue;
        if (state.carrierHold > PLAYER.shieldSeconds
          && distance(opp.x, opp.y, carrier.x, carrier.y) < PLAYER.tackleRange
          && random() < 0.055) {
          state.carrier = i;
          state.carrierHold = 0;
          opp.kickCd = 0.5;
          break;
        }
      }
    } else {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      const damp = Math.exp(-BALL.friction * dt);
      ball.vx *= damp;
      ball.vy *= damp;
      ball.speed = Math.hypot(ball.vx, ball.vy);
      if (ball.speed > BALL.maxSpeed) {
        ball.vx *= BALL.maxSpeed / ball.speed;
        ball.vy *= BALL.maxSpeed / ball.speed;
        ball.speed = BALL.maxSpeed;
      }
      if (ball.speed < BALL.stopSpeed) {
        ball.vx = 0;
        ball.vy = 0;
        ball.speed = 0;
      }
      bounceWalls(ball);
      events |= collidePlayers(ball);
      const goal = goalScored(ball);
      if (goal !== -1) {
        state.score[goal] += 1;
        state.lastGoalTeam = goal;
        state.phase = 'goal';
        state.phaseTimer = MATCH.goalPause;
        state.carrier = -1;
        events |= EVENT_GOAL;
      }
    }
    return events;
  }

  /** Walls: the touchlines always bounce; the goal lines bounce outside the mouth. */
  function bounceWalls(ball) {
    const r = BALL.radius;
    if (ball.y - r < PITCH.top) {
      ball.y = PITCH.top + r;
      ball.vy = Math.abs(ball.vy) * 0.62;
    } else if (ball.y + r > PITCH.bottom) {
      ball.y = PITCH.bottom - r;
      ball.vy = -Math.abs(ball.vy) * 0.62;
    }
    const inMouth = Math.abs(ball.y - CENTRE_Y) <= PITCH.goalHalf;
    if (ball.x - r < PITCH.left && ball.x > PITCH.left - PITCH.goalDepth) {
      if (!inMouth) {
        ball.x = PITCH.left + r;
        ball.vx = Math.abs(ball.vx) * 0.55;
      } else if (ball.x < PITCH.left - PITCH.goalDepth + r) {
        ball.x = PITCH.left - PITCH.goalDepth + r;
        ball.vx = Math.abs(ball.vx) * 0.25;
      }
      if (inMouth) {
        // Net sides: keep the ball inside the mouth while it is behind the line.
        ball.y = clamp(ball.y, CENTRE_Y - PITCH.goalHalf + r, CENTRE_Y + PITCH.goalHalf - r);
      }
    } else if (ball.x + r > PITCH.right && ball.x < PITCH.right + PITCH.goalDepth) {
      if (!inMouth) {
        ball.x = PITCH.right - r;
        ball.vx = -Math.abs(ball.vx) * 0.55;
      } else if (ball.x > PITCH.right + PITCH.goalDepth - r) {
        ball.x = PITCH.right + PITCH.goalDepth - r;
        ball.vx = -Math.abs(ball.vx) * 0.25;
      }
      if (inMouth) {
        ball.y = clamp(ball.y, CENTRE_Y - PITCH.goalHalf + r, CENTRE_Y + PITCH.goalHalf - r);
      }
    }
    // Safety net: a ball that somehow escapes is brought back with a fresh kickoff.
    if (ball.x < PITCH.left - 90 || ball.x > PITCH.right + 90 || ball.y < 20 || ball.y > FIELD.height - 20) {
      formationReset(state.lastGoalTeam === 1 ? 0 : 1);
    }
  }

  /** Player bodies: slow balls are collected, fast ones deflect, keepers parry shots. */
  function collidePlayers(ball) {
    let events = 0;
    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      const d = distance(ball.x, ball.y, p.x, p.y);
      const reach = PLAYER.radius + BALL.radius;
      if (d >= reach) continue;
      const nx = d > 0.01 ? (ball.x - p.x) / d : attackDir(p.team);
      const ny = d > 0.01 ? (ball.y - p.y) / d : 0;
      const towardGoal = (p.team === 0 && ball.vx < 0) || (p.team === 1 && ball.vx > 0);
      if (p.role === 'GK' && towardGoal && ball.speed > 200) {
        // Parry: send it back upfield and toward the nearer touchline.
        const dirToField = attackDir(p.team);
        ball.vx = dirToField * (240 + ball.speed * 0.35);
        ball.vy = (ball.y <= CENTRE_Y ? -1 : 1) * 230;
        ball.x = p.x + nx * (reach + 2);
        ball.y = p.y + ny * (reach + 2);
        ball.noPickupFor = i;
        ball.noPickupT = 0.25;
        events |= EVENT_KICK;
        continue;
      }
      if (ball.speed <= BALL.pickupSpeed && p.kickCd <= 0 && !(ball.noPickupFor === i && ball.noPickupT > 0)) {
        state.carrier = i;
        state.carrierHold = 0;
        ball.vx = 0;
        ball.vy = 0;
        ball.speed = 0;
        break;
      }
      // A body block: push the ball out and reflect it, damped.
      ball.x = p.x + nx * (reach + 1);
      ball.y = p.y + ny * (reach + 1);
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.45;
        ball.vy *= 0.45;
      }
    }
    return events;
  }

  /** 0 or 1 when that team has scored in this position, else -1. */
  function goalScored(ball) {
    if (Math.abs(ball.y - CENTRE_Y) > PITCH.goalHalf) return -1;
    if (ball.x < PITCH.left - 12 && ball.vx <= 0) return 1;
    if (ball.x > PITCH.right + 12 && ball.vx >= 0) return 0;
    return -1;
  }

  function step(dt, human) {
    if (state.phase === 'over') return 0;
    if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      // Players drift back toward their shape while the scorer's goal is celebrated.
      for (const p of players) {
        moveToward(p, p.homeX, p.homeY, PLAYER.speed * 0.45, dt);
        integratePlayer(p, dt);
      }
      if (state.phaseTimer <= 0) {
        formationReset(state.lastGoalTeam === 0 ? 1 : 0);
        state.phase = 'play';
      }
      return 0;
    }
    return stepPlay(dt, human);
  }

  resetMatch();

  return { state, step, resetMatch, switchControlled };
}
