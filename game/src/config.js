// Every tuning number and colour for Pocket Pitch 90 in one place. The field is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch rectangle inside the field, and the goal mouth centred on each short side. */
export const PITCH = {
  left: 96,
  right: 1184,
  top: 84,
  bottom: 636,
  goalHalf: 56,
  goalDepth: 30,
};
export const CENTRE_X = (PITCH.left + PITCH.right) / 2;
export const CENTRE_Y = (PITCH.top + PITCH.bottom) / 2;

/** One match: ninety seconds of play, a short celebration after each goal. */
export const MATCH = {
  seconds: 90,
  goalPause: 2.4,
};

export const BALL = {
  radius: 9,
  /** Rolling friction: velocity is multiplied by exp(-friction * dt) each step. */
  friction: 1.15,
  stopSpeed: 12,
  maxSpeed: 920,
  /** A free ball slower than this can be picked up by a player who touches it. */
  pickupSpeed: 260,
  pickupRange: 23,
};

export const PLAYER = {
  radius: 14,
  speed: 305,
  carrierSpeed: 252,
  pressSpeed: 322,
  keeperSpeed: 345,
  humanSpeed: 322,
  humanCarrierSpeed: 276,
  /** After any kick or steal, a player waits this long before it can kick or take the ball again. */
  kickCooldown: 0.38,
  /** How long a carrier must hold the ball before a nearby opponent may steal it. */
  shieldSeconds: 0.5,
  tackleRange: 25,
};

export const KICK = {
  shootPower: 780,
  passPower: 470,
  clearPower: 720,
  /** AI outfielders consider a shot once they are this close to the goal they attack. */
  shootRange: 315,
};

/** The two teams: index 0 is the player's Azure, index 1 the Ember opponents. */
export const TEAMS = [
  { name: 'AZURE', shirt: '#2f7fe0', trim: '#eaf4ff', keeper: '#ffd23f' },
  { name: 'EMBER', shirt: '#e0483e', trim: '#ffe9e6', keeper: '#3ddc84' },
];

/**
 * Formation spots as fractions of the pitch (x from the team's own goal, y across the
 * width). Team 0 defends the left goal and attacks right; team 1 is mirrored.
 */
export const FORMATION = [
  { role: 'GK', num: 1, x: 0.045, y: 0.5 },
  { role: 'DF', num: 4, x: 0.27, y: 0.3 },
  { role: 'DF', num: 5, x: 0.27, y: 0.7 },
  { role: 'MF', num: 8, x: 0.47, y: 0.5 },
  { role: 'FW', num: 9, x: 0.66, y: 0.5 },
];

export const PALETTE = {
  backdrop: '#0c2417',
  grassA: '#2e9e4f',
  grassB: '#279447',
  line: '#f4f8f2',
  panel: '#10231a',
  panelEdge: '#2c5c40',
  text: '#f2f7f0',
  muted: '#a9c6b2',
  gold: '#ffd23f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'pocket-pitch-90.best';
