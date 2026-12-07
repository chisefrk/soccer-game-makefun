// The screenshot scenes behind ?shot=start|play|end. Each one plays the real match forward
// from a fresh world with every player (including the human's) flown by the ai.js autopilot,
// so the frame is what a real game looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 16;
/** A whole match is ninety seconds; allow extra steps for goal celebrations. */
const END_LIMIT_SECONDS = 240;

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it.
 */
export function stageShot(name, world) {
  world.resetMatch();
  if (name !== 'play' && name !== 'end') {
    // The title screen: both teams lined up in formation around the centre spot.
    return { screen: SCREEN_TITLE };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const steps = Math.floor(limit / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, null);
    if (name === 'end' && world.state.phase === 'over') break;
  }
  return { screen: name === 'end' ? SCREEN_OVER : SCREEN_PLAY };
}
