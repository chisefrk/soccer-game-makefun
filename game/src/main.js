// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match's randomness. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { sound } from './sound.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? null;
  } catch {
    return null;
  }
}

function saveBest(line) {
  try {
    window.localStorage.setItem(BEST_KEY, line);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function bestLine() {
    return best === null ? null : `Best result so far: ${best}`;
  }

  function startMatch() {
    sound.unlock();
    world.resetMatch();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.whistle(1);
    announce('Kick off. Azure nil, Ember nil. Ninety seconds to play.');
  }

  function finishMatch() {
    screen = SCREEN_OVER;
    const [azure, ember] = world.state.score;
    const line = `Azure ${azure} — ${ember} Ember`;
    if (best === null || azure - ember > 0) saveBest(line);
    best = readBest() ?? line;
    sound.whistle(3);
    announce(`Full time. ${line}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startMatch();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }

    if (screen === SCREEN_PLAY) {
      const move = input.move();
      const human = {
        mx: move.x,
        my: move.y,
        shoot: input.shootHeld(),
        pass: Boolean(actions & ACTION_PASS),
        sprint: input.shootHeld(),
      };
      if ((actions & ACTION_PASS) && world.state.carrier !== world.state.controlled) {
        // A pass press with no ball to pass switches the controlled player instead; with
        // the ball it is consumed by the step below as the pass itself.
        if (world.state.carrier < 0 || world.state.players[world.state.carrier].team !== 0) {
          world.switchControlled();
          human.pass = false;
        }
      }
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        const events = world.step(STEP, human);
        human.shoot = false; // one press, one shot; holding sprints via `sprint`
        human.pass = false;
        accumulator -= STEP;
        if (events & EVENT_KICK) sound.kick();
        if (events & EVENT_GOAL) {
          sound.goal();
          const [azure, ember] = world.state.score;
          announce(`Goal. Azure ${azure}, Ember ${ember}.`);
        }
        if (events & EVENT_FULLTIME) finishMatch();
      }
    } else {
      accumulator = 0;
    }

    renderer.draw(world.state, screen, bestLine());
  }

  // Leaving the tab pauses a running match rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Pocket Pitch 90. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
