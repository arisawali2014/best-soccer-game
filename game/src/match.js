// Complete match state machine: halves, clock, goals, restarts, stats, particles, and crowd reaction.
import {
  BALL_CFG,
  MATCH_RULES,
  PITCH,
  PLAYER_CFG,
  TEAMS,
} from './config.js';
import { createRng } from './random.js';
import {
  attemptTackle,
  clamp,
  dist,
  kickBall,
  resolvePlayerCollisions,
  stepBall,
  stepPlayer,
} from './physics.js';
import {
  findBestPassTarget,
  selectBestSwitchPlayer,
  updateTeamAI,
} from './ai.js';

export const STATE = {
  TITLE: 'TITLE',
  KICKOFF: 'KICKOFF',
  PLAYING: 'PLAYING',
  GOAL: 'GOAL',
  HALFTIME: 'HALFTIME',
  RESTART_BALL: 'RESTART_BALL',
  FULLTIME: 'FULLTIME',
  PAUSED: 'PAUSED',
};

function createPlayers() {
  const players = [];
  for (const teamId of ['home', 'away']) {
    const team = TEAMS[teamId];
    for (const slot of team.roster) {
      players.push({
        id: `${teamId}-${slot.num}`,
        teamId,
        num: slot.num,
        name: slot.name,
        role: slot.role,
        anchorX: slot.anchorX,
        anchorY: slot.anchorY,
        x: PITCH.left + slot.anchorX * PITCH.width,
        y: PITCH.top + slot.anchorY * PITCH.height,
        vx: 0,
        vy: 0,
        facing: team.attackDir > 0 ? 0 : Math.PI,
        stamina: PLAYER_CFG.staminaMax,
        isSprinting: false,
        stridePhase: 0,
        pickupCooldown: 0,
        tackleCooldown: 0,
        tackleTimer: 0,
        stunTimer: 0,
        aiThinkCooldown: 0,
      });
    }
  }
  return players;
}

function createTeamStats() {
  return {
    goals: 0,
    shots: 0,
    shotsOnTarget: 0,
    passes: 0,
    tackles: 0,
    possessionTime: 0,
  };
}

export function createMatch(seed = 1, audio = null) {
  const noopAudio = {
    unlock() {},
    toggleMute() { return false; },
    isMuted() { return false; },
    playKick() {},
    playPass() {},
    playPostHit() {},
    playTackle() {},
    playWhistle() {},
    playCrowdCheer() {},
  };

  const match = {
    seed,
    rng: createRng(seed),
    audio: audio || noopAudio,
    state: STATE.TITLE,
    prevState: STATE.PLAYING,
    half: 1,
    clockRemaining: MATCH_RULES.halfDuration,
    elapsed: 0,
    stateTimer: 0,
    kickoffTeam: 'home',
    pendingRestart: null,
    lastGoal: null,
    goalLog: [],
    crowdEnergy: 0.18,
    netRipple: { left: 0, right: 0 },
    shakeTimer: 0,
    shakeIntensity: 0,
    shotCharge: 0,
    chargingShot: false,
    passCharge: 0,
    chargingPass: false,
    particles: [],
    stats: {
      home: createTeamStats(),
      away: createTeamStats(),
    },
    players: createPlayers(),
    controlled: null,
    passPreview: null,
    ball: {
      x: PITCH.centerX,
      y: PITCH.centerY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      rollAngle: 0,
      owner: null,
      lastTouchTeam: 'home',
      lastTouchPlayer: null,
      trail: [],
    },
    recordShot(teamId, onTarget) {
      this.stats[teamId].shots += 1;
      if (onTarget) this.stats[teamId].shotsOnTarget += 1;
      this.crowdEnergy = Math.max(this.crowdEnergy, 0.58);
    },
    recordPass(teamId) {
      this.stats[teamId].passes += 1;
    },
  };

  resetPositionsForKickoff(match, 'home');
  return match;
}

export function resetMatch(match, seed = match.seed) {
  match.seed = seed;
  match.rng = createRng(seed);
  match.state = STATE.KICKOFF;
  match.prevState = STATE.PLAYING;
  match.half = 1;
  match.clockRemaining = MATCH_RULES.halfDuration;
  match.elapsed = 0;
  match.stateTimer = MATCH_RULES.kickoffDelay;
  match.kickoffTeam = 'home';
  match.pendingRestart = null;
  match.lastGoal = null;
  match.goalLog = [];
  match.crowdEnergy = 0.25;
  match.netRipple = { left: 0, right: 0 };
  match.shakeTimer = 0;
  match.shakeIntensity = 0;
  match.shotCharge = 0;
  match.chargingShot = false;
  match.passCharge = 0;
  match.chargingPass = false;
  match.particles = [];
  match.stats = {
    home: createTeamStats(),
    away: createTeamStats(),
  };
  resetPositionsForKickoff(match, 'home');
  match.audio.playWhistle('kickoff');
}

export function resetPositionsForKickoff(match, kickoffTeam) {
  match.ball.x = PITCH.centerX;
  match.ball.y = PITCH.centerY;
  match.ball.z = 0;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.vz = 0;
  match.ball.spin = 0;
  match.ball.owner = null;
  match.ball.trail = [];
  match.ball.lastTouchTeam = kickoffTeam;

  for (const p of match.players) {
    const team = TEAMS[p.teamId];
    p.x = PITCH.left + p.anchorX * PITCH.width;
    p.y = PITCH.top + p.anchorY * PITCH.height;
    p.vx = 0;
    p.vy = 0;
    p.facing = team.attackDir > 0 ? 0 : Math.PI;
    p.stamina = PLAYER_CFG.staminaMax;
    p.tackleTimer = 0;
    p.tackleCooldown = 0;
    p.stunTimer = 0;
    p.pickupCooldown = 0;
    p.aiThinkCooldown = 0.35;

    // Place kickoff taker on the spot
    if (p.teamId === kickoffTeam && p.role === 'FWD') {
      p.x = PITCH.centerX - team.attackDir * 16;
      p.y = PITCH.centerY;
    }
  }

  // Controlled player defaults to Marina SC striker
  match.controlled = match.players.find((p) => p.teamId === 'home' && p.role === 'FWD') || match.players[4];
}

export function stepMatch(match, input, dt) {
  match.elapsed += dt;
  match.crowdEnergy = Math.max(0.14, match.crowdEnergy - dt * 0.24);
  match.netRipple.left = Math.max(0, match.netRipple.left - dt * 1.3);
  match.netRipple.right = Math.max(0, match.netRipple.right - dt * 1.3);
  if (match.shakeTimer > 0) match.shakeTimer = Math.max(0, match.shakeTimer - dt);
  stepParticles(match, dt);

  if (input.mutePressed) {
    match.audio.toggleMute();
  }

  if (match.state === STATE.TITLE) {
    // Attract-mode rally behind the title card
    stepAttractRally(match, dt);
    if (input.confirmPressed || isButtonHit(input.click, 'kickoff')) {
      match.audio.unlock();
      resetMatch(match, match.seed);
    }
    return;
  }

  if (match.state === STATE.FULLTIME) {
    if (input.confirmPressed || input.rematchPressed || isButtonHit(input.click, 'rematch')) {
      match.audio.unlock();
      resetMatch(match, match.seed);
    }
    return;
  }

  if (input.pausePressed) {
    if (match.state === STATE.PAUSED) {
      match.state = match.prevState;
    } else if (match.state === STATE.PLAYING || match.state === STATE.KICKOFF) {
      match.prevState = match.state;
      match.state = STATE.PAUSED;
    }
    return;
  }

  if (match.state === STATE.PAUSED) {
    if (input.rematchPressed) resetMatch(match, match.seed);
    return;
  }

  if (match.state === STATE.KICKOFF) {
    match.stateTimer -= dt;
    if (match.stateTimer <= 0) {
      match.state = STATE.PLAYING;
    }
    return;
  }

  if (match.state === STATE.GOAL) {
    // Keep ball settling inside the net & players celebrating gently
    stepBall(match.ball, dt, false);
    for (const p of match.players) {
      if (p.teamId === match.lastGoal.teamId) {
        stepPlayer(p, 0, Math.sin(match.elapsed * 9 + p.num) * 0.3, false, false, dt);
      } else {
        stepPlayer(p, 0, 0, false, false, dt);
      }
    }
    match.stateTimer -= dt;
    if (match.stateTimer <= 0) {
      match.kickoffTeam = match.lastGoal.teamId === 'home' ? 'away' : 'home';
      resetPositionsForKickoff(match, match.kickoffTeam);
      match.state = STATE.KICKOFF;
      match.stateTimer = MATCH_RULES.kickoffDelay;
      match.audio.playWhistle('kickoff');
    }
    return;
  }

  if (match.state === STATE.HALFTIME) {
    match.stateTimer -= dt;
    if (match.stateTimer <= 0) {
      match.half = 2;
      match.clockRemaining = MATCH_RULES.halfDuration;
      match.kickoffTeam = 'away';
      resetPositionsForKickoff(match, 'away');
      match.state = STATE.KICKOFF;
      match.stateTimer = MATCH_RULES.kickoffDelay;
      match.audio.playWhistle('kickoff');
    }
    return;
  }

  if (match.state === STATE.RESTART_BALL) {
    match.stateTimer -= dt;
    if (match.stateTimer <= 0 && match.pendingRestart) {
      executeSetPieceRestart(match, match.pendingRestart);
      match.pendingRestart = null;
      match.state = STATE.PLAYING;
    }
    return;
  }

  // Active PLAYING simulation
  match.clockRemaining = Math.max(0, match.clockRemaining - dt);
  if (match.clockRemaining <= 0) {
    if (match.half === 1) {
      match.state = STATE.HALFTIME;
      match.stateTimer = MATCH_RULES.halftimePause;
      match.chargingShot = false;
      match.chargingPass = false;
      match.audio.playWhistle('kickoff');
    } else {
      match.state = STATE.FULLTIME;
      match.chargingShot = false;
      match.chargingPass = false;
      match.crowdEnergy = 0.85;
      match.audio.playWhistle('fulltime');
    }
    return;
  }

  // Possession time & auto-switch onto Marina player receiving the ball
  if (match.ball.owner) {
    match.stats[match.ball.owner.teamId].possessionTime += dt;
    if (match.ball.owner.teamId === 'home' && match.ball.owner.role !== 'GK' && match.controlled !== match.ball.owner) {
      match.controlled = match.ball.owner;
    }
  }

  if (input.switchPressed) {
    match.controlled = selectBestSwitchPlayer(match.players, 'home', match.ball, match.controlled);
    match.chargingShot = false;
    match.chargingPass = false;
  }

  // Compute pass preview reticle while Marina has the ball
  const ctrl = match.controlled;
  if (ctrl && match.ball.owner === ctrl) {
    const aimVec = getHumanAimVector(ctrl, input);
    match.passPreview = findBestPassTarget(ctrl, match.players, aimVec.x, aimVec.y);
  } else {
    match.passPreview = null;
  }

  // Handle human player pass/shoot/tackle actions
  handleHumanActions(match, ctrl, input, dt);

  // Update AI teammates and opponents
  const aiIntents = updateTeamAI(match, ctrl, dt);

  // Step controlled player and AI players
  for (const p of match.players) {
    if (p === ctrl) {
      stepPlayer(p, input.dx, input.dy, input.sprint, match.ball.owner === p, dt);
    } else {
      const intent = aiIntents.get(p) || { dx: 0, dy: 0, sprint: false };
      stepPlayer(p, intent.dx, intent.dy, intent.sprint, match.ball.owner === p, dt);
    }
  }

  resolvePlayerCollisions(match.players);
  handleBallOwnershipAndTackles(match);

  // Step 3D ball physics
  const ballEvents = stepBall(match.ball, dt, true);
  if (ballEvents.netSide) {
    match.netRipple[ballEvents.netSide] = Math.max(match.netRipple[ballEvents.netSide], 0.85);
  }
  if (ballEvents.postHit) {
    match.audio.playPostHit();
    match.shakeTimer = 0.22;
    match.shakeIntensity = 6;
    match.crowdEnergy = Math.max(match.crowdEnergy, 0.72);
  }
  if (ballEvents.bounced) {
    spawnTurfDust(match, match.ball.x, match.ball.y, 4);
  }

  if (ballEvents.goal) {
    onGoalScored(match, ballEvents.goal);
    return;
  }

  if (ballEvents.out) {
    match.pendingRestart = ballEvents.out;
    match.state = STATE.RESTART_BALL;
    match.stateTimer = MATCH_RULES.restartDelay;
    match.ball.owner = null;
    match.ball.vx = 0;
    match.ball.vy = 0;
    match.ball.vz = 0;
    match.ball.z = 0;
    match.ball.x = ballEvents.out.x;
    match.ball.y = ballEvents.out.y;
  }
}

function getHumanAimVector(ctrl, input) {
  if (Math.hypot(input.dx, input.dy) > 0.1) {
    return { x: input.dx, y: input.dy };
  }
  if (input.pointer && input.pointer.active && input.click) {
    return { x: input.pointer.x - ctrl.x, y: input.pointer.y - ctrl.y };
  }
  return { x: Math.cos(ctrl.facing), y: Math.sin(ctrl.facing) };
}

function handleHumanActions(match, ctrl, input, dt) {
  if (!ctrl) return;
  const { ball } = match;
  const hasBall = ball.owner === ctrl;

  if (!hasBall) {
    match.chargingShot = false;
    match.shotCharge = 0;
    match.chargingPass = false;
    match.passCharge = 0;
    if (input.passPressed) {
      const aimX = Math.hypot(input.dx, input.dy) > 0.1 ? input.dx : ball.x - ctrl.x;
      const aimY = Math.hypot(input.dx, input.dy) > 0.1 ? input.dy : ball.y - ctrl.y;
      if (attemptTackle(ctrl, aimX, aimY)) {
        match.audio.playTackle();
        spawnTurfDust(match, ctrl.x, ctrl.y, 5);
      }
    }
    return;
  }

  // Charge and release shot
  if (input.shootHeld) {
    match.chargingShot = true;
    match.shotCharge = clamp(match.shotCharge + dt / BALL_CFG.maxChargeTime, 0.12, 1);
  } else if (match.chargingShot) {
    const power = clamp(match.shotCharge, 0.25, 1);
    const dir = TEAMS[ctrl.teamId].attackDir;
    const goalX = dir > 0 ? PITCH.right + 16 : PITCH.left - 16;
    const aimOffset = Math.abs(input.dy) > 0.15
      ? input.dy * 64
      : input.pointer && input.pointer.active && Math.abs(input.pointer.x - goalX) < 420
        ? clamp(input.pointer.y - PITCH.centerY, -62, 62)
        : (ctrl.y < PITCH.centerY ? 34 : -34);
    const targetY = PITCH.centerY + aimOffset;
    const spin = input.dy * -1.15;

    kickBall(ball, ctrl, goalX, targetY, power, true, spin);
    match.recordShot(ctrl.teamId, Math.abs(targetY - PITCH.centerY) < PITCH.goalWidth * 0.52);
    match.audio.playKick(power);
    spawnKickBurst(match, ball.x, ball.y, '#ffd166');
    match.chargingShot = false;
    match.shotCharge = 0;
    return;
  }

  // Charge and release pass
  if (input.passHeld) {
    match.chargingPass = true;
    match.passCharge = clamp(match.passCharge + dt / 0.45, 0.2, 1);
  } else if (match.chargingPass) {
    const aim = getHumanAimVector(ctrl, input);
    const target = match.passPreview || findBestPassTarget(ctrl, match.players, aim.x, aim.y);
    let tx;
    let ty;
    if (target) {
      tx = target.x + target.vx * 0.22;
      ty = target.y + target.vy * 0.22;
    } else {
      tx = ctrl.x + aim.x * 220;
      ty = ctrl.y + aim.y * 220;
    }
    const power = clamp(Math.max(match.passCharge, dist(ctrl.x, ctrl.y, tx, ty) / 480), 0.3, 0.95);
    kickBall(ball, ctrl, tx, ty, power, false, 0);
    match.recordPass(ctrl.teamId);
    match.audio.playPass();
    spawnKickBurst(match, ball.x, ball.y, '#e2e8f0');
    match.chargingPass = false;
    match.passCharge = 0;
  }
}

function handleBallOwnershipAndTackles(match) {
  const { ball, players } = match;
  if (ball.z > 24) return;

  // Tackle interception against current carrier
  if (ball.owner) {
    const carrier = ball.owner;
    for (const p of players) {
      if (p.teamId === carrier.teamId || p.pickupCooldown > 0 || p.stunTimer > 0) continue;
      const reach = p.tackleTimer > 0 ? 27 : 18;
      if (dist(p.x, p.y, ball.x, ball.y) < reach) {
        carrier.stunTimer = 0.38;
        carrier.pickupCooldown = 0.48;
        ball.owner = p;
        ball.lastTouchTeam = p.teamId;
        ball.lastTouchPlayer = p;
        p.aiThinkCooldown = 0.22;
        match.stats[p.teamId].tackles += 1;
        match.audio.playTackle();
        spawnTurfDust(match, ball.x, ball.y, 7);
        if (p.teamId === 'home' && p.role !== 'GK') {
          match.controlled = p;
        }
        return;
      }
    }
    return;
  }

  // Loose ball claim or goalkeeper save
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  for (const p of players) {
    if (p.pickupCooldown > 0 || p.stunTimer > 0) continue;
    const captureRadius = p.role === 'GK' ? 23 : 19;
    if (dist(p.x, p.y, ball.x, ball.y) < captureRadius) {
      if (p.role === 'GK' && ballSpeed > 260) {
        match.crowdEnergy = Math.max(match.crowdEnergy, 0.68);
        spawnKickBurst(match, ball.x, ball.y, '#38bdf8');
      }
      ball.owner = p;
      ball.vx = p.vx;
      ball.vy = p.vy;
      ball.vz = 0;
      ball.z = 0;
      ball.spin = 0;
      ball.lastTouchTeam = p.teamId;
      ball.lastTouchPlayer = p;
      p.aiThinkCooldown = p.role === 'GK' ? 0.35 : 0.22;
      if (p.teamId === 'home' && p.role !== 'GK') {
        match.controlled = p;
      }
      return;
    }
  }
}

function executeSetPieceRestart(match, restart) {
  const { ball, players } = match;
  let taker = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.teamId !== restart.team) continue;
    if (restart.type === 'goalkick' && p.role === 'GK') {
      taker = p;
      break;
    }
    if (p.role === 'GK') continue;
    const d = dist(p.x, p.y, restart.x, restart.y);
    if (d < bestD) {
      bestD = d;
      taker = p;
    }
  }
  if (!taker) return;
  taker.x = restart.x;
  taker.y = restart.y;
  taker.vx = 0;
  taker.vy = 0;
  ball.x = restart.x;
  ball.y = restart.y;
  ball.z = 0;
  ball.owner = taker;
  ball.lastTouchTeam = taker.teamId;
  ball.lastTouchPlayer = taker;
  if (taker.teamId === 'home' && taker.role !== 'GK') {
    match.controlled = taker;
  }
  match.audio.playWhistle('kickoff');
}

export function onGoalScored(match, scoringTeamId) {
  match.stats[scoringTeamId].goals += 1;
  if (scoringTeamId === 'home') {
    match.netRipple.right = 1.0;
  } else {
    match.netRipple.left = 1.0;
  }

  const totalSecElapsed = (match.half - 1) * MATCH_RULES.halfDuration + (MATCH_RULES.halfDuration - match.clockRemaining);
  const minute = Math.max(1, Math.min(90, Math.round((totalSecElapsed / (MATCH_RULES.halfDuration * 2)) * 90)));
  const scorer = match.ball.lastTouchPlayer && match.ball.lastTouchPlayer.teamId === scoringTeamId
    ? match.ball.lastTouchPlayer
    : match.players.find((p) => p.teamId === scoringTeamId && p.role === 'FWD');

  const entry = {
    teamId: scoringTeamId,
    teamName: TEAMS[scoringTeamId].name,
    scorerName: scorer ? scorer.name : TEAMS[scoringTeamId].short,
    scorerNum: scorer ? scorer.num : 10,
    minute,
  };

  match.lastGoal = entry;
  match.goalLog.push(entry);
  match.ball.owner = null;
  match.chargingShot = false;
  match.chargingPass = false;
  match.state = STATE.GOAL;
  match.stateTimer = MATCH_RULES.goalCelebration;
  match.crowdEnergy = 1.0;
  match.shakeTimer = 0.42;
  match.shakeIntensity = 9;

  spawnGoalConfetti(match, match.ball.x, match.ball.y, scoringTeamId);
  match.audio.playWhistle('goal');
  match.audio.playCrowdCheer(1.0);
}

function stepAttractRally(match, dt) {
  const aiIntents = updateTeamAI(match, null, dt);
  for (const p of match.players) {
    const intent = aiIntents.get(p) || { dx: 0, dy: 0, sprint: false };
    stepPlayer(p, intent.dx, intent.dy, intent.sprint, match.ball.owner === p, dt);
  }
  resolvePlayerCollisions(match.players);
  handleBallOwnershipAndTackles(match);
  const events = stepBall(match.ball, dt, true);
  if (events.goal || events.out) {
    resetPositionsForKickoff(match, events.goal === 'home' ? 'away' : 'home');
  }
}

function spawnTurfDust(match, x, y, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = match.rng.range(0, Math.PI * 2);
    const speed = match.rng.range(25, 85);
    match.particles.push({
      x,
      y,
      z: 2,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      vz: match.rng.range(25, 70),
      life: 0,
      maxLife: match.rng.range(0.32, 0.58),
      size: match.rng.range(2.2, 4.2),
      color: 'rgba(186, 224, 152, 0.85)',
      kind: 'dust',
    });
  }
}

function spawnKickBurst(match, x, y, color) {
  for (let i = 0; i < 8; i += 1) {
    const angle = match.rng.range(0, Math.PI * 2);
    const speed = match.rng.range(45, 130);
    match.particles.push({
      x,
      y,
      z: 3,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      vz: match.rng.range(15, 55),
      life: 0,
      maxLife: match.rng.range(0.24, 0.42),
      size: match.rng.range(2.5, 4.5),
      color,
      kind: 'spark',
    });
  }
}

export function spawnGoalConfetti(match, x, y, teamId) {
  const palette = teamId === 'home'
    ? ['#d92d3a', '#fff3d6', '#fbbf24', '#ffffff', '#f43f5e']
    : ['#1d63d8', '#f6c43c', '#ffffff', '#38bdf8', '#fbbf24'];
  for (let i = 0; i < 68; i += 1) {
    const angle = match.rng.range(0, Math.PI * 2);
    const speed = match.rng.range(60, 290);
    match.particles.push({
      x: clamp(x, PITCH.left - 18, PITCH.right + 18),
      y: clamp(y, PITCH.top, PITCH.bottom),
      z: match.rng.range(8, 34),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      vz: match.rng.range(120, 320),
      life: 0,
      maxLife: match.rng.range(1.1, 2.3),
      size: match.rng.range(4, 7.5),
      color: palette[i % palette.length],
      kind: 'confetti',
      spin: match.rng.range(-8, 8),
      rot: match.rng.range(0, Math.PI * 2),
    });
  }
}

function stepParticles(match, dt) {
  for (let i = match.particles.length - 1; i >= 0; i -= 1) {
    const pt = match.particles[i];
    pt.life += dt;
    if (pt.life >= pt.maxLife) {
      match.particles.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= Math.exp(-dt * 2.2);
    pt.vy *= Math.exp(-dt * 2.2);
    if (pt.kind === 'confetti') {
      pt.vz -= 290 * dt;
      pt.z = Math.max(0, pt.z + pt.vz * dt);
      pt.rot += pt.spin * dt;
    } else {
      pt.z = Math.max(0, pt.z + pt.vz * dt);
    }
  }
}

function isButtonHit(click, key) {
  if (!click) return false;
  if (key === 'kickoff') {
    return click.x >= 520 && click.x <= 760 && click.y >= 452 && click.y <= 504;
  }
  if (key === 'rematch') {
    return click.x >= 520 && click.x <= 760 && click.y >= 546 && click.y <= 596;
  }
  return false;
}
