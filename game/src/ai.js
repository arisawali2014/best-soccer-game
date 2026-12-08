// Tactical 5v5 AI: formation anchors, support triangles, pressing, passing, shooting, and goalkeeper saves.
import {
  BALL_CFG,
  GOAL_Y_BOTTOM,
  GOAL_Y_TOP,
  PITCH,
  PLAYER_CFG,
  TEAMS,
} from './config.js';
import { attemptTackle, clamp, dist, kickBall } from './physics.js';

/**
 * Select the best teammate to receive a pass given an intended aim direction.
 */
export function findBestPassTarget(passer, players, aimX, aimY) {
  const aimLen = Math.hypot(aimX, aimY);
  const ux = aimLen > 0.05 ? aimX / aimLen : Math.cos(passer.facing);
  const uy = aimLen > 0.05 ? aimY / aimLen : Math.sin(passer.facing);
  const attackDir = TEAMS[passer.teamId].attackDir;

  let best = null;
  let bestScore = -Infinity;

  for (const mate of players) {
    if (mate.teamId !== passer.teamId || mate === passer) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d < 24 || d > 760) continue;

    const dot = (dx / d) * ux + (dy / d) * uy;
    const forwardBonus = ((mate.x - passer.x) * attackDir) / 420;
    const distancePenalty = Math.abs(d - 210) / 360;
    const roleBonus = mate.role === 'GK' ? -0.45 : 0.15;
    const score = dot * 1.8 + forwardBonus * 0.45 - distancePenalty * 0.5 + roleBonus;

    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/**
 * Select the outfield teammate closest to the ball (excluding the currently controlled player).
 */
export function selectBestSwitchPlayer(players, teamId, ball, currentControlled) {
  let best = null;
  let bestDist = Infinity;

  for (const p of players) {
    if (p.teamId !== teamId || p === currentControlled || p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best || currentControlled;
}

/**
 * Compute dynamic formation anchor point for an outfield player.
 */
function getFormationTarget(player, ball, teamHasBall) {
  const team = TEAMS[player.teamId];
  const dir = team.attackDir;
  const ballProgress = (ball.x - PITCH.left) / PITCH.width;
  const shiftX = (ballProgress - 0.5) * 190 + (teamHasBall ? dir * 72 : -dir * 48);
  const shiftY = (ball.y - PITCH.centerY) * 0.28;

  const baseX = PITCH.left + player.anchorX * PITCH.width;
  const baseY = PITCH.top + player.anchorY * PITCH.height;

  return {
    x: clamp(baseX + shiftX, PITCH.left + 44, PITCH.right - 44),
    y: clamp(baseY + shiftY, PITCH.top + 36, PITCH.bottom - 36),
  };
}

/**
 * Update AI decisions for all non-human-controlled players and return per-player movement & action intents.
 */
export function updateTeamAI(match, controlledPlayer, dt) {
  const { players, ball, rng } = match;
  const intents = new Map();

  const ownerTeam = ball.owner ? ball.owner.teamId : null;

  // Pick closest pressing defender per team
  const pressers = { home: null, away: null };
  for (const teamId of ['home', 'away']) {
    if (ownerTeam === teamId) continue;
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.teamId !== teamId || p.role === 'GK' || p === controlledPlayer) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    pressers[teamId] = best;
  }

  for (const p of players) {
    if (p === controlledPlayer) continue;
    if (p.aiThinkCooldown > 0) p.aiThinkCooldown = Math.max(0, p.aiThinkCooldown - dt);

    if (p.role === 'GK') {
      intents.set(p, updateGoalkeeperAI(p, match, dt));
      continue;
    }

    const team = TEAMS[p.teamId];
    const dir = team.attackDir;
    const oppGoalX = dir > 0 ? PITCH.right : PITCH.left;
    const teamHasBall = ownerTeam === p.teamId;

    // Player currently dribbling under AI control
    if (ball.owner === p) {
      const distToGoal = dist(p.x, p.y, oppGoalX, PITCH.centerY);
      const nearestOpp = findNearestOpponent(p, players);
      const oppDist = nearestOpp ? dist(p.x, p.y, nearestOpp.x, nearestOpp.y) : 999;

      // Shoot if within realistic strike zone
      if (distToGoal < 310 && p.aiThinkCooldown <= 0) {
        const cornerY = p.y < PITCH.centerY ? GOAL_Y_BOTTOM - 20 : GOAL_Y_TOP + 20;
        const aimY = cornerY + rng.range(-18, 18);
        const power = clamp(0.55 + (310 - distToGoal) / 480, 0.55, 0.96);
        const spin = (p.y < PITCH.centerY ? 1 : -1) * dir * rng.range(0.3, 0.9);
        kickBall(ball, p, oppGoalX + dir * 18, aimY, power, true, spin);
        match.recordShot(p.teamId, Math.abs(aimY - PITCH.centerY) < PITCH.goalWidth * 0.52);
        match.audio.playKick(power);
        p.aiThinkCooldown = 0.45;
        intents.set(p, { dx: 0, dy: 0, sprint: false });
        continue;
      }

      // Pass if pressured or teammate is far ahead
      const forwardMate = findBestPassTarget(p, players, dir, (PITCH.centerY - p.y) * 0.004);
      const shouldPass =
        p.aiThinkCooldown <= 0 &&
        forwardMate &&
        ((oppDist < 74 && forwardMate.role !== 'GK') ||
          ((forwardMate.x - p.x) * dir > 110 && rng.chance(0.06)));

      if (shouldPass) {
        const leadX = forwardMate.x + forwardMate.vx * 0.25;
        const leadY = forwardMate.y + forwardMate.vy * 0.25;
        const passPower = clamp(dist(p.x, p.y, leadX, leadY) / 480, 0.35, 0.88);
        kickBall(ball, p, leadX, leadY, passPower, false, 0);
        match.recordPass(p.teamId);
        match.audio.playPass();
        p.aiThinkCooldown = 0.45;
        intents.set(p, { dx: dir * 0.5, dy: 0, sprint: false });
        continue;
      }

      // Otherwise dribble toward opponent goal while weaving slightly away from nearest defender
      let targetX = oppGoalX - dir * 120;
      let targetY = PITCH.centerY + Math.sin(match.elapsed * 1.4 + p.num) * 58;
      if (nearestOpp && oppDist < 95) {
        const awayY = p.y >= nearestOpp.y ? 1 : -1;
        targetY = clamp(p.y + awayY * 85, PITCH.top + 48, PITCH.bottom - 48);
      }
      const move = steerToward(p, targetX, targetY);
      intents.set(p, { dx: move.dx, dy: move.dy, sprint: oppDist > 110 && p.stamina > 35 });
      continue;
    }

    // Off-ball movement
    const isPresser = pressers[p.teamId] === p;
    if (isPresser) {
      const targetX = ball.x + ball.vx * 0.14;
      const targetY = ball.y + ball.vy * 0.14;
      const move = steerToward(p, targetX, targetY);
      const dBall = dist(p.x, p.y, ball.x, ball.y);

      // AI tackle when close to opponent ball carrier
      if (ball.owner && ball.owner.teamId !== p.teamId && dBall < 46 && p.tackleCooldown <= 0 && rng.chance(0.09)) {
        attemptTackle(p, ball.x - p.x, ball.y - p.y);
        match.audio.playTackle();
      }
      intents.set(p, { dx: move.dx, dy: move.dy, sprint: dBall > 70 && p.stamina > 25 });
    } else {
      const anchor = getFormationTarget(p, ball, teamHasBall);
      // Support triangle: if team has ball and player is near ball, move into open passing lane ahead
      if (teamHasBall && p.role === 'FWD') {
        anchor.x = clamp(anchor.x + dir * 75, PITCH.left + 80, PITCH.right - 80);
      }
      const dAnchor = dist(p.x, p.y, anchor.x, anchor.y);
      if (dAnchor < 14) {
        intents.set(p, { dx: 0, dy: 0, sprint: false });
      } else {
        const move = steerToward(p, anchor.x, anchor.y);
        intents.set(p, { dx: move.dx, dy: move.dy, sprint: dAnchor > 150 && p.stamina > 45 });
      }
    }
  }

  return intents;
}

function updateGoalkeeperAI(gk, match, dt) {
  const { ball, players, rng } = match;
  const team = TEAMS[gk.teamId];
  const dir = team.attackDir;
  const homeGoalX = dir > 0 ? PITCH.left : PITCH.right;

  // Distribute ball cleanly after a save
  if (ball.owner === gk) {
    if (gk.aiThinkCooldown <= 0) {
      const target = findBestPassTarget(gk, players, dir, 0) || players.find((m) => m.teamId === gk.teamId && m !== gk);
      if (target) {
        const power = clamp(dist(gk.x, gk.y, target.x, target.y) / 460, 0.45, 0.85);
        kickBall(ball, gk, target.x + dir * 30, target.y, power, false, 0);
        match.recordPass(gk.teamId);
        match.audio.playPass();
      }
      gk.aiThinkCooldown = 0.5;
    }
    return { dx: 0, dy: 0, sprint: false };
  }

  // Track ball angle along the 6-yard line
  const ballDanger = Math.abs(ball.x - homeGoalX) < 320;
  const targetX = homeGoalX + dir * (ballDanger ? 26 : 18);
  let targetY = clamp(
    PITCH.centerY + (ball.y - PITCH.centerY) * 0.44,
    GOAL_Y_TOP + 16,
    GOAL_Y_BOTTOM - 16,
  );

  // Predict incoming shot intersection with keeper X plane
  const shotTowardGoal = (homeGoalX === PITCH.left && ball.vx < -140) || (homeGoalX === PITCH.right && ball.vx > 140);
  if (shotTowardGoal && Math.abs(ball.x - homeGoalX) < 380) {
    const tImpact = (targetX - ball.x) / ball.vx;
    if (tImpact > 0 && tImpact < 1.1) {
      const predictedY = ball.y + ball.vy * tImpact;
      if (predictedY > GOAL_Y_TOP - 28 && predictedY < GOAL_Y_BOTTOM + 28) {
        targetY = clamp(predictedY, GOAL_Y_TOP + 8, GOAL_Y_BOTTOM - 8);
      }
    }
  }

  // Sweep loose ball right inside six-yard box
  if (!ball.owner && Math.abs(ball.x - homeGoalX) < 110 && Math.abs(ball.y - PITCH.centerY) < 115) {
    const move = steerToward(gk, ball.x, ball.y);
    return { dx: move.dx, dy: move.dy, sprint: true };
  }

  const d = dist(gk.x, gk.y, targetX, targetY);
  if (d < 5) {
    gk.facing = dir > 0 ? 0 : Math.PI;
    return { dx: 0, dy: 0, sprint: false };
  }
  const move = steerToward(gk, targetX, targetY);
  if (rng.chance(0.01)) gk.aiThinkCooldown = Math.max(0, gk.aiThinkCooldown - dt);
  return { dx: move.dx, dy: move.dy, sprint: d > 22 };
}

function findNearestOpponent(player, players) {
  let best = null;
  let bestD = Infinity;
  for (const other of players) {
    if (other.teamId === player.teamId) continue;
    const d = dist(player.x, player.y, other.x, other.y);
    if (d < bestD) {
      bestD = d;
      best = other;
    }
  }
  return best;
}

function steerToward(player, tx, ty) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return { dx: 0, dy: 0 };
  return { dx: dx / len, dy: dy / len };
}
