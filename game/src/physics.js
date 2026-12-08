// 3D ball physics (turf drag, gravity, bounce, Magnus curve, goalposts, net ripple) and player kinematics.
import {
  BALL_CFG,
  GOAL_Y_BOTTOM,
  GOAL_Y_TOP,
  PITCH,
  PLAYER_CFG,
} from './config.js';

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/**
 * Step 3D ball motion, turf bounce, airborne Magnus bend, goalposts, and net collisions.
 * Returns event flags: { goal: 'home'|'away'|null, out: object|null, postHit: boolean, bounced: boolean }.
 */
export function stepBall(ball, dt, allowOutAndGoals = true) {
  const events = {
    goal: null,
    out: null,
    postHit: false,
    bounced: false,
  };

  if (ball.owner) {
    const owner = ball.owner;
    const lead = BALL_CFG.dribbleOffset;
    const targetX = owner.x + Math.cos(owner.facing) * lead;
    const targetY = owner.y + Math.sin(owner.facing) * lead;
    ball.x += (targetX - ball.x) * Math.min(1, dt * 22);
    ball.y += (targetY - ball.y) * Math.min(1, dt * 22);
    ball.z = 0;
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    ball.vz = 0;
    ball.spin *= Math.exp(-dt * 8);
    ball.rollAngle += Math.hypot(owner.vx, owner.vy) * dt * 0.08;
    recordTrail(ball);
    return events;
  }

  // Airborne Magnus lateral curve
  if (ball.z > 0.5 && Math.abs(ball.spin) > 0.01) {
    const speedXY = Math.hypot(ball.vx, ball.vy);
    if (speedXY > 25) {
      const nx = -ball.vy / speedXY;
      const ny = ball.vx / speedXY;
      const accel = ball.spin * BALL_CFG.magnusFactor * speedXY;
      ball.vx += nx * accel * dt;
      ball.vy += ny * accel * dt;
    }
  }

  // Horizontal drag (turf vs air)
  const drag = ball.z > 1 ? BALL_CFG.airDrag : BALL_CFG.turfDrag;
  const damp = Math.exp(-drag * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  ball.spin *= Math.exp(-dt * (ball.z > 1 ? 0.6 : 2.2));

  // Integrate 3D position
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.vz -= BALL_CFG.gravity * dt;
  ball.z += ball.vz * dt;

  if (ball.z <= 0) {
    ball.z = 0;
    if (ball.vz < -75) {
      ball.vz = -ball.vz * BALL_CFG.bounceRestitution;
      events.bounced = true;
    } else {
      ball.vz = 0;
    }
  }

  ball.rollAngle += Math.hypot(ball.vx, ball.vy) * dt * 0.085;
  recordTrail(ball);

  // Goalpost circular collisions
  const posts = [
    { x: PITCH.left, y: GOAL_Y_TOP },
    { x: PITCH.left, y: GOAL_Y_BOTTOM },
    { x: PITCH.right, y: GOAL_Y_TOP },
    { x: PITCH.right, y: GOAL_Y_BOTTOM },
  ];
  const postSum = PITCH.postRadius + BALL_CFG.radius;
  for (const post of posts) {
    if (ball.z > PITCH.goalHeight + BALL_CFG.radius) continue;
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.001 && d < postSum) {
      const nx = dx / d;
      const ny = dy / d;
      ball.x = post.x + nx * postSum;
      ball.y = post.y + ny * postSum;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx = (ball.vx - 2 * dot * nx) * 0.78;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.78;
        events.postHit = true;
      }
    }
  }

  // Keep ball contained inside goal nets once inside goal mouth
  const inGoalY = ball.y > GOAL_Y_TOP + BALL_CFG.radius && ball.y < GOAL_Y_BOTTOM - BALL_CFG.radius;
  if (inGoalY && ball.z <= PITCH.goalHeight) {
    if (ball.x < PITCH.left - PITCH.goalDepth + BALL_CFG.radius) {
      ball.x = PITCH.left - PITCH.goalDepth + BALL_CFG.radius;
      ball.vx = -ball.vx * 0.25;
      ball.vy *= 0.45;
      events.netSide = 'left';
    } else if (ball.x > PITCH.right + PITCH.goalDepth - BALL_CFG.radius) {
      ball.x = PITCH.right + PITCH.goalDepth - BALL_CFG.radius;
      ball.vx = -ball.vx * 0.25;
      ball.vy *= 0.45;
      events.netSide = 'right';
    }
  }

  if (ball.x < PITCH.left - 2 || ball.x > PITCH.right + 2) {
    if (inGoalY && ball.z <= PITCH.goalHeight) {
      if (ball.y - BALL_CFG.radius < GOAL_Y_TOP + 2) {
        ball.y = GOAL_Y_TOP + BALL_CFG.radius + 2;
        ball.vy = Math.abs(ball.vy) * 0.35;
      } else if (ball.y + BALL_CFG.radius > GOAL_Y_BOTTOM - 2) {
        ball.y = GOAL_Y_BOTTOM - BALL_CFG.radius - 2;
        ball.vy = -Math.abs(ball.vy) * 0.35;
      }
    }
  }

  if (!allowOutAndGoals) {
    // Keep ball inside stadium perimeter during celebrations or attract mode
    ball.x = clamp(ball.x, PITCH.left - PITCH.goalDepth + BALL_CFG.radius, PITCH.right + PITCH.goalDepth - BALL_CFG.radius);
    ball.y = clamp(ball.y, PITCH.top - 10, PITCH.bottom + 10);
    return events;
  }

  // Goal line detection
  if (inGoalY && ball.z <= PITCH.goalHeight) {
    if (ball.x < PITCH.left - BALL_CFG.radius * 0.35) {
      events.goal = 'away';
      return events;
    }
    if (ball.x > PITCH.right + BALL_CFG.radius * 0.35) {
      events.goal = 'home';
      return events;
    }
  }

  // Touchlines (throw-in) and goal lines outside mouth (corner / goal kick)
  if (ball.y < PITCH.top - BALL_CFG.radius) {
    events.out = {
      type: 'throw',
      x: clamp(ball.x, PITCH.left + 26, PITCH.right - 26),
      y: PITCH.top + 8,
      team: ball.lastTouchTeam === 'home' ? 'away' : 'home',
    };
  } else if (ball.y > PITCH.bottom + BALL_CFG.radius) {
    events.out = {
      type: 'throw',
      x: clamp(ball.x, PITCH.left + 26, PITCH.right - 26),
      y: PITCH.bottom - 8,
      team: ball.lastTouchTeam === 'home' ? 'away' : 'home',
    };
  } else if (ball.x < PITCH.left - BALL_CFG.radius && (!inGoalY || ball.z > PITCH.goalHeight)) {
    const attackingTeam = 'away';
    if (ball.lastTouchTeam === attackingTeam) {
      events.out = {
        type: 'goalkick',
        x: PITCH.left + PITCH.sixYardWidth - 10,
        y: PITCH.centerY + (ball.y < PITCH.centerY ? -42 : 42),
        team: 'home',
      };
    } else {
      events.out = {
        type: 'corner',
        x: PITCH.left + 12,
        y: ball.y < PITCH.centerY ? PITCH.top + 12 : PITCH.bottom - 12,
        team: 'away',
      };
    }
  } else if (ball.x > PITCH.right + BALL_CFG.radius && (!inGoalY || ball.z > PITCH.goalHeight)) {
    const attackingTeam = 'home';
    if (ball.lastTouchTeam === attackingTeam) {
      events.out = {
        type: 'goalkick',
        x: PITCH.right - PITCH.sixYardWidth + 10,
        y: PITCH.centerY + (ball.y < PITCH.centerY ? -42 : 42),
        team: 'away',
      };
    } else {
      events.out = {
        type: 'corner',
        x: PITCH.right - 12,
        y: ball.y < PITCH.centerY ? PITCH.top + 12 : PITCH.bottom - 12,
        team: 'home',
      };
    }
  }

  return events;
}

function recordTrail(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260 || ball.z > 6) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, speed });
    if (ball.trail.length > BALL_CFG.trailLength) {
      ball.trail.shift();
    }
  } else if (ball.trail.length > 0) {
    ball.trail.shift();
  }
}

/**
 * Advance player position, sprint stamina, stride animation, and tackle cooldowns.
 */
export function stepPlayer(player, moveX, moveY, sprinting, hasBall, dt) {
  if (player.pickupCooldown > 0) player.pickupCooldown = Math.max(0, player.pickupCooldown - dt);
  if (player.tackleCooldown > 0) player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
  if (player.stunTimer > 0) player.stunTimer = Math.max(0, player.stunTimer - dt);

  if (player.tackleTimer > 0) {
    player.tackleTimer = Math.max(0, player.tackleTimer - dt);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.vx *= Math.exp(-dt * 4.5);
    player.vy *= Math.exp(-dt * 4.5);
  } else if (player.stunTimer > 0) {
    player.vx *= Math.exp(-dt * 8);
    player.vy *= Math.exp(-dt * 8);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
  } else {
    const moving = Math.hypot(moveX, moveY) > 0.05;
    const canSprint = sprinting && moving && player.stamina > 4;
    if (canSprint) {
      player.stamina = Math.max(0, player.stamina - PLAYER_CFG.staminaDrain * dt);
    } else {
      const rate = moving ? PLAYER_CFG.staminaRecover : PLAYER_CFG.staminaIdleRecover;
      player.stamina = Math.min(PLAYER_CFG.staminaMax, player.stamina + rate * dt);
    }

    const ballCarryFactor = hasBall ? 0.92 : 1.0;
    const maxSpeed = PLAYER_CFG.walkSpeed * (canSprint ? PLAYER_CFG.sprintMultiplier : 1) * ballCarryFactor;

    if (moving) {
      const targetVx = moveX * maxSpeed;
      const targetVy = moveY * maxSpeed;
      const blend = Math.min(1, dt * 11);
      player.vx += (targetVx - player.vx) * blend;
      player.vy += (targetVy - player.vy) * blend;
      const targetAngle = Math.atan2(moveY, moveX);
      const diff = normalizeAngle(targetAngle - player.facing);
      player.facing += diff * Math.min(1, dt * 14);
    } else {
      const damp = Math.exp(-PLAYER_CFG.friction * dt);
      player.vx *= damp;
      player.vy *= damp;
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.isSprinting = canSprint;
  }

  const speed = Math.hypot(player.vx, player.vy);
  player.stridePhase += speed * dt * 0.08;

  // Keep players inside stadium apron
  player.x = clamp(player.x, PITCH.left - 18, PITCH.right + 18);
  player.y = clamp(player.y, PITCH.top - 16, PITCH.bottom + 16);
}

/**
 * Push overlapping players gently apart so formations never stack on one pixel.
 */
export function resolvePlayerCollisions(players) {
  const minSep = PLAYER_CFG.radius * 1.9;
  for (let i = 0; i < players.length; i += 1) {
    const a = players[i];
    for (let j = i + 1; j < players.length; j += 1) {
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < minSep) {
        const push = (minSep - d) * 0.5;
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

/**
 * Perform a pass or rising/curved shot on the ball from a player.
 */
export function kickBall(ball, player, targetX, targetY, powerRatio, isShot, lateralSpin = 0) {
  const dx = targetX - ball.x;
  const dy = targetY - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;

  const p = clamp(powerRatio, 0, 1);
  const speed = isShot
    ? BALL_CFG.shotMinSpeed + (BALL_CFG.shotMaxSpeed - BALL_CFG.shotMinSpeed) * p
    : BALL_CFG.passMinSpeed + (BALL_CFG.passMaxSpeed - BALL_CFG.passMinSpeed) * p;

  const loft = isShot
    ? BALL_CFG.shotMinLoft + (BALL_CFG.shotMaxLoft - BALL_CFG.shotMinLoft) * p
    : 22 + 52 * p;

  ball.owner = null;
  ball.vx = ux * speed;
  ball.vy = uy * speed;
  ball.vz = loft;
  ball.spin = clamp(lateralSpin, -1.6, 1.6);
  ball.lastTouchTeam = player.teamId;
  ball.lastTouchPlayer = player;
  player.pickupCooldown = PLAYER_CFG.pickupCooldown;
  player.facing = Math.atan2(uy, ux);
}

/**
 * Trigger a defensive tackle lunge toward facing direction or ball.
 */
export function attemptTackle(player, dirX, dirY) {
  if (player.tackleCooldown > 0 || player.tackleTimer > 0 || player.stunTimer > 0) return false;
  const len = Math.hypot(dirX, dirY);
  const ux = len > 0.05 ? dirX / len : Math.cos(player.facing);
  const uy = len > 0.05 ? dirY / len : Math.sin(player.facing);
  player.facing = Math.atan2(uy, ux);
  player.vx = ux * PLAYER_CFG.tackleSpeed;
  player.vy = uy * PLAYER_CFG.tackleSpeed;
  player.tackleTimer = PLAYER_CFG.tackleDuration;
  player.tackleCooldown = PLAYER_CFG.tackleCooldown;
  return true;
}

export function normalizeAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
