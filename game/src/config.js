// Configuration, pitch geometry, team rosters, and physics constants for Floodlight Derby.

export const VIEW = {
  width: 1280,
  height: 720,
};

export const STEP = 1 / 60;

export const PITCH = {
  left: 112,
  right: 1168,
  top: 122,
  bottom: 618,
  width: 1056,
  height: 496,
  centerX: 640,
  centerY: 370,
  centerRadius: 74,
  boxWidth: 158,
  boxHeight: 280,
  sixYardWidth: 56,
  sixYardHeight: 176,
  penaltySpotDist: 114,
  cornerRadius: 20,
  goalWidth: 156,
  goalDepth: 46,
  goalHeight: 58,
  postRadius: 6,
  stripes: 12,
};

export const GOAL_Y_TOP = PITCH.centerY - PITCH.goalWidth / 2;
export const GOAL_Y_BOTTOM = PITCH.centerY + PITCH.goalWidth / 2;

export const MATCH_RULES = {
  halfDuration: 90,
  halftimePause: 2.6,
  goalCelebration: 2.8,
  restartDelay: 0.55,
  kickoffDelay: 0.75,
};

export const PLAYER_CFG = {
  radius: 13.5,
  walkSpeed: 215,
  sprintMultiplier: 1.42,
  accel: 1450,
  friction: 11,
  staminaMax: 100,
  staminaDrain: 34,
  staminaRecover: 22,
  staminaIdleRecover: 30,
  tackleSpeed: 405,
  tackleDuration: 0.24,
  tackleCooldown: 0.65,
  pickupCooldown: 0.22,
  gkRadius: 14.5,
};

export const BALL_CFG = {
  radius: 7.5,
  turfDrag: 1.55,
  airDrag: 0.38,
  gravity: 820,
  bounceRestitution: 0.64,
  magnusFactor: 0.42,
  passMinSpeed: 400,
  passMaxSpeed: 640,
  shotMinSpeed: 540,
  shotMaxSpeed: 840,
  shotMinLoft: 110,
  shotMaxLoft: 295,
  maxChargeTime: 0.65,
  dribbleOffset: 17,
  trailLength: 14,
};

export const TEAMS = {
  home: {
    id: 'home',
    name: 'MARINA SC',
    short: 'MAR',
    primary: '#d92d3a',
    secondary: '#fff3d6',
    trim: '#9e1924',
    shorts: '#182233',
    gkKit: '#12b886',
    gkTrim: '#087f5b',
    attackDir: 1,
    roster: [
      { num: 1, name: 'K. VERA', role: 'GK', anchorX: 0.045, anchorY: 0.50 },
      { num: 4, name: 'D. ROSSI', role: 'DEF', anchorX: 0.24, anchorY: 0.34 },
      { num: 7, name: 'M. TAKA', role: 'MID', anchorX: 0.32, anchorY: 0.70 },
      { num: 8, name: 'L. SILVA', role: 'MID', anchorX: 0.44, anchorY: 0.28 },
      { num: 10, name: 'A. SORA', role: 'FWD', anchorX: 0.47, anchorY: 0.54 },
    ],
  },
  away: {
    id: 'away',
    name: 'VALE UNITED',
    short: 'VAL',
    primary: '#1d63d8',
    secondary: '#f6c43c',
    trim: '#124196',
    shorts: '#f1f5f9',
    gkKit: '#f97316',
    gkTrim: '#c2410c',
    attackDir: -1,
    roster: [
      { num: 1, name: 'T. BECK', role: 'GK', anchorX: 0.955, anchorY: 0.50 },
      { num: 5, name: 'H. NOVAK', role: 'DEF', anchorX: 0.76, anchorY: 0.66 },
      { num: 6, name: 'R. MENSAH', role: 'MID', anchorX: 0.68, anchorY: 0.30 },
      { num: 9, name: 'C. BRENNAN', role: 'MID', anchorX: 0.56, anchorY: 0.72 },
      { num: 11, name: 'J. OSEI', role: 'FWD', anchorX: 0.53, anchorY: 0.46 },
    ],
  },
};

export const SPONSORS = [
  { label: 'SOLARADE', bg: '#0f273d', fg: '#f6c43c' },
  { label: 'KICKLAB', bg: '#1e1b2e', fg: '#38bdf8' },
  { label: 'VELO BOOTS', bg: '#2b141a', fg: '#fb7185' },
  { label: 'DERBY FM', bg: '#102a22', fg: '#34d399' },
  { label: 'TURF PRO', bg: '#1e293b', fg: '#f8fafc' },
];

export const UI_BUTTONS = {
  kickoff: { x: 520, y: 452, w: 240, h: 52 },
  rematch: { x: 520, y: 546, w: 240, h: 50 },
};
