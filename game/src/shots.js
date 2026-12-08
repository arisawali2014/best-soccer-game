// Deterministic ?shot=start|play|mid|end&seed=1 staging for verified screenshot capture.
import { PITCH, STEP } from './config.js';
import { onGoalScored, resetMatch, spawnGoalConfetti, STATE, stepMatch } from './match.js';

const IDLE_INPUT = {
  dx: 0,
  dy: 0,
  sprint: false,
  passHeld: false,
  passPressed: false,
  shootHeld: false,
  shootPressed: false,
  switchPressed: false,
  pausePressed: false,
  mutePressed: false,
  confirmPressed: false,
  rematchPressed: false,
  click: null,
  pointer: { x: 640, y: 360, active: false },
};

export function parseShotParams(search) {
  const params = new URLSearchParams(search || '');
  const rawShot = params.get('shot');
  const shot = ['start', 'play', 'mid', 'end'].includes(rawShot) ? rawShot : null;
  const parsedSeed = Number.parseInt(params.get('seed') || '1', 10);
  const seed = Number.isFinite(parsedSeed) && parsedSeed > 0 ? parsedSeed : 1;
  return { shot, seed };
}

function findPlayer(match, teamId, num) {
  return match.players.find((p) => p.teamId === teamId && p.num === num);
}

function placePlayer(player, x, y, facing, stamina = 88) {
  if (!player) return;
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
  player.facing = facing;
  player.stamina = stamina;
}

export function applyShotState(match, shot, seed = 1) {
  if (shot === 'start') {
    match.state = STATE.TITLE;
    for (let i = 0; i < 140; i += 1) {
      stepMatch(match, IDLE_INPUT, STEP);
    }
    return;
  }

  if (shot === 'play') {
    resetMatch(match, seed);
    match.state = STATE.PLAYING;
    match.half = 1;
    match.clockRemaining = 78;
    match.elapsed = 12.4;
    match.crowdEnergy = 0.28;
    match.stats.home = { goals: 0, shots: 1, shotsOnTarget: 0, passes: 3, tackles: 1, possessionTime: 7.5 };
    match.stats.away = { goals: 0, shots: 0, shotsOnTarget: 0, passes: 2, tackles: 0, possessionTime: 4.5 };

    const hGK = findPlayer(match, 'home', 1);
    const hDef = findPlayer(match, 'home', 4);
    const hMidL = findPlayer(match, 'home', 7);
    const hMidR = findPlayer(match, 'home', 8);
    const hFwd = findPlayer(match, 'home', 10);

    const aGK = findPlayer(match, 'away', 1);
    const aDef = findPlayer(match, 'away', 5);
    const aMidL = findPlayer(match, 'away', 6);
    const aMidR = findPlayer(match, 'away', 9);
    const aFwd = findPlayer(match, 'away', 11);

    placePlayer(hGK, PITCH.left + 28, PITCH.centerY + 4, 0, 100);
    placePlayer(hDef, 390, 315, 0.05, 91);
    placePlayer(hMidL, 615, 500, -0.35, 84);
    placePlayer(hMidR, 880, 245, -0.1, 79);
    placePlayer(hFwd, 725, 350, -0.58, 82);

    placePlayer(aGK, PITCH.right - 28, PITCH.centerY - 10, Math.PI, 100);
    placePlayer(aDef, 935, 375, -2.9, 86);
    placePlayer(aMidL, 805, 395, 2.85, 80);
    placePlayer(aMidR, 690, 485, 2.75, 85);
    placePlayer(aFwd, 540, 290, 3.05, 88);

    match.controlled = hFwd;
    match.passPreview = hMidR;
    match.ball.owner = hFwd;
    match.ball.x = hFwd.x + Math.cos(hFwd.facing) * 16;
    match.ball.y = hFwd.y + Math.sin(hFwd.facing) * 16;
    match.ball.z = 0;
    match.ball.lastTouchTeam = 'home';
    match.ball.lastTouchPlayer = hFwd;
    match.ball.trail = [
      { x: 675, y: 372, z: 0, speed: 280 },
      { x: 694, y: 363, z: 0, speed: 290 },
      { x: 714, y: 353, z: 0, speed: 300 },
      { x: match.ball.x, y: match.ball.y, z: 0, speed: 300 },
    ];
    return;
  }

  if (shot === 'mid') {
    resetMatch(match, seed);
    match.half = 2;
    match.clockRemaining = 38;
    match.elapsed = 142.4;
    match.stats.home = { goals: 1, shots: 6, shotsOnTarget: 4, passes: 28, tackles: 6, possessionTime: 78 };
    match.stats.away = { goals: 1, shots: 5, shotsOnTarget: 3, passes: 24, tackles: 5, possessionTime: 64 };
    match.goalLog = [
      { teamId: 'home', teamName: 'MARINA SC', scorerName: 'A. SORA', scorerNum: 10, minute: 24 },
      { teamId: 'away', teamName: 'VALE UNITED', scorerName: 'J. OSEI', scorerNum: 11, minute: 51 },
    ];

    const hGK = findPlayer(match, 'home', 1);
    const hDef = findPlayer(match, 'home', 4);
    const hMidL = findPlayer(match, 'home', 7);
    const hMidR = findPlayer(match, 'home', 8);
    const hFwd = findPlayer(match, 'home', 10);

    const aGK = findPlayer(match, 'away', 1);
    const aDef = findPlayer(match, 'away', 5);
    const aMidL = findPlayer(match, 'away', 6);
    const aMidR = findPlayer(match, 'away', 9);
    const aFwd = findPlayer(match, 'away', 11);

    placePlayer(hGK, PITCH.left + 32, PITCH.centerY, 0, 96);
    placePlayer(hDef, 560, 340, 0.1, 78);
    placePlayer(hMidL, 845, 482, -0.45, 68);
    placePlayer(hMidR, 912, 238, 0.35, 64);
    placePlayer(hFwd, 965, 332, 0.05, 62);

    placePlayer(aGK, 1138, 348, -1.2, 85);
    aGK.tackleTimer = 0.14;
    placePlayer(aDef, 1020, 388, 2.7, 70);
    placePlayer(aMidL, 905, 310, 0.4, 72);
    placePlayer(aMidR, 760, 430, 0.2, 74);
    placePlayer(aFwd, 640, 295, 0.1, 76);

    match.controlled = hFwd;
    match.ball.owner = null;
    match.ball.x = PITCH.right + 28;
    match.ball.y = PITCH.centerY - 28;
    match.ball.z = 18;
    match.ball.vx = 180;
    match.ball.vy = -12;
    match.ball.vz = -40;
    match.ball.lastTouchTeam = 'home';
    match.ball.lastTouchPlayer = hFwd;

    // 14-point curved shot arc into top-right net
    const trail = [];
    for (let i = 0; i < 14; i += 1) {
      const t = i / 13;
      const arcX = 975 + (match.ball.x - 975) * t;
      const arcY = 332 + (match.ball.y - 332) * t + Math.sin(t * Math.PI) * 26;
      const arcZ = 4 + Math.sin(t * Math.PI * 0.78) * 28;
      trail.push({ x: arcX, y: arcY, z: arcZ, speed: 740 });
    }
    match.ball.trail = trail;

    onGoalScored(match, 'home');
    match.stateTimer = 2.1;
    match.netRipple.right = 0.95;
    match.crowdEnergy = 1.0;
    match.shakeTimer = 0;

    // Advance confetti particles slightly so they burst brightly around the goal
    for (let i = 0; i < 14; i += 1) {
      stepMatch(match, IDLE_INPUT, STEP);
    }
    match.shakeTimer = 0;
    match.crowdEnergy = 1.0;
    return;
  }

  if (shot === 'end') {
    resetMatch(match, seed);
    match.state = STATE.FULLTIME;
    match.half = 2;
    match.clockRemaining = 0;
    match.elapsed = 180;
    match.crowdEnergy = 0.88;
    match.stats.home = { goals: 3, shots: 11, shotsOnTarget: 7, passes: 46, tackles: 11, possessionTime: 101 };
    match.stats.away = { goals: 1, shots: 7, shotsOnTarget: 4, passes: 38, tackles: 9, possessionTime: 79 };
    match.goalLog = [
      { teamId: 'home', teamName: 'MARINA SC', scorerName: 'A. SORA', scorerNum: 10, minute: 24 },
      { teamId: 'away', teamName: 'VALE UNITED', scorerName: 'J. OSEI', scorerNum: 11, minute: 51 },
      { teamId: 'home', teamName: 'MARINA SC', scorerName: 'L. SILVA', scorerNum: 8, minute: 71 },
      { teamId: 'home', teamName: 'MARINA SC', scorerName: 'A. SORA', scorerNum: 10, minute: 86 },
    ];
    spawnGoalConfetti(match, PITCH.centerX, PITCH.centerY, 'home');
    spawnGoalConfetti(match, PITCH.right - 60, PITCH.centerY, 'home');
    for (let i = 0; i < 12; i += 1) {
      stepMatch(match, IDLE_INPUT, STEP);
    }
  }
}
