// Broadcast 2.5D stadium renderer: tiered animated crowd, floodlights, pitch, players, 3D ball, HUD, and overlays.
import {
  BALL_CFG,
  GOAL_Y_BOTTOM,
  GOAL_Y_TOP,
  PITCH,
  PLAYER_CFG,
  SPONSORS,
  TEAMS,
  UI_BUTTONS,
  VIEW,
} from './config.js';
import { createRng } from './random.js';
import { STATE } from './match.js';

function createCrowd() {
  const rng = createRng(42);
  const spectators = [];

  const homePalette = [TEAMS.home.primary, TEAMS.home.secondary, '#f8fafc', '#fbbf24', '#9e1924'];
  const awayPalette = [TEAMS.away.primary, TEAMS.away.secondary, '#f1f5f9', '#38bdf8', '#124196'];
  const neutralPalette = ['#cbd5e1', '#94a3b8', '#e2e8f0'];

  const pickColor = (biasHome, biasAway) => {
    const r = rng.next();
    if (r < biasHome) return homePalette[rng.int(0, homePalette.length - 1)];
    if (r < biasHome + biasAway) return awayPalette[rng.int(0, awayPalette.length - 1)];
    return neutralPalette[rng.int(0, neutralPalette.length - 1)];
  };

  // North stand (y: 12..84, x: 78..1202)
  for (let row = 0; row < 4; row += 1) {
    const y = 16 + row * 19;
    for (let x = 86; x <= 1196; x += 15) {
      if ((x > 330 && x < 354) || (x > 628 && x < 652) || (x > 926 && x < 950)) continue;
      if (rng.chance(0.08)) continue;
      const westBias = x < PITCH.centerX ? 0.72 : 0.14;
      const eastBias = x >= PITCH.centerX ? 0.72 : 0.14;
      spectators.push({
        x: x + rng.range(-2.5, 2.5),
        y: y + rng.range(-1.5, 1.5),
        color: pickColor(westBias, eastBias),
        phase: rng.range(0, Math.PI * 2),
        scale: 0.85 + row * 0.05,
        scarf: rng.chance(0.28),
        teamBias: x < PITCH.centerX ? 'home' : 'away',
      });
    }
  }

  // South stand (y: 650..710, x: 78..1202)
  for (let row = 0; row < 3; row += 1) {
    const y = 656 + row * 20;
    for (let x = 86; x <= 1196; x += 16) {
      if ((x > 330 && x < 354) || (x > 628 && x < 652) || (x > 926 && x < 950)) continue;
      if (rng.chance(0.1)) continue;
      const westBias = x < PITCH.centerX ? 0.72 : 0.14;
      const eastBias = x >= PITCH.centerX ? 0.72 : 0.14;
      spectators.push({
        x: x + rng.range(-2.5, 2.5),
        y: y + rng.range(-1.5, 1.5),
        color: pickColor(westBias, eastBias),
        phase: rng.range(0, Math.PI * 2),
        scale: 0.92 + row * 0.05,
        scarf: rng.chance(0.25),
        teamBias: x < PITCH.centerX ? 'home' : 'away',
      });
    }
  }

  // West stand (Marina SC home end, x: 14..56, y: 102..630)
  for (let col = 0; col < 3; col += 1) {
    const x = 16 + col * 17;
    for (let y = 108; y <= 624; y += 15) {
      if (y > 356 && y < 384) continue;
      if (rng.chance(0.08)) continue;
      spectators.push({
        x: x + rng.range(-1.5, 1.5),
        y: y + rng.range(-2, 2),
        color: pickColor(0.84, 0.02),
        phase: rng.range(0, Math.PI * 2),
        scale: 0.9 + col * 0.04,
        scarf: rng.chance(0.36),
        teamBias: 'home',
      });
    }
  }

  // East stand (Vale United away end, x: 1224..1266, y: 102..630)
  for (let col = 0; col < 3; col += 1) {
    const x = 1226 + col * 17;
    for (let y = 108; y <= 624; y += 15) {
      if (y > 356 && y < 384) continue;
      if (rng.chance(0.08)) continue;
      spectators.push({
        x: x + rng.range(-1.5, 1.5),
        y: y + rng.range(-2, 2),
        color: pickColor(0.02, 0.84),
        phase: rng.range(0, Math.PI * 2),
        scale: 0.9 + (2 - col) * 0.04,
        scarf: rng.chance(0.36),
        teamBias: 'away',
      });
    }
  }

  return spectators;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowd = createCrowd();
  let viewScale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width > 0 ? rect.width : VIEW.width;
    const cssH = rect.height > 0 ? rect.height : VIEW.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    const scaleX = canvas.width / VIEW.width;
    const scaleY = canvas.height / VIEW.height;
    viewScale = Math.min(scaleX, scaleY);
    offsetX = (canvas.width - VIEW.width * viewScale) * 0.5;
    offsetY = (canvas.height - VIEW.height * viewScale) * 0.5;
  }

  function render(match) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#071019';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.translate(offsetX, offsetY);
    ctx.scale(viewScale, viewScale);

    // Camera shake during post hits & goal bursts
    let shakeX = 0;
    let shakeY = 0;
    if (match.shakeTimer > 0) {
      const mag = match.shakeIntensity * (match.shakeTimer / 0.42);
      shakeX = Math.sin(match.elapsed * 65) * mag;
      shakeY = Math.cos(match.elapsed * 53) * mag * 0.7;
    }

    ctx.save();
    ctx.translate(shakeX, shakeY);

    drawStadiumAndCrowd(ctx, match, crowd);
    drawPerimeterBoards(ctx, match.elapsed);
    drawPitch(ctx, match.elapsed);
    drawGoalsBack(ctx, match.netRipple);
    drawPassPreview(ctx, match);
    drawEntities(ctx, match);
    drawGoalPostsForeground(ctx);
    drawParticles(ctx, match.particles);
    drawFloodlightCones(ctx, match.crowdEnergy);

    ctx.restore();

    if (match.state !== STATE.TITLE && match.state !== STATE.FULLTIME) {
      drawBroadcastHUD(ctx, match);
    }

    if (match.state === STATE.TITLE) {
      drawTitleOverlay(ctx, match);
    } else if (match.state === STATE.GOAL) {
      drawGoalBanner(ctx, match);
    } else if (match.state === STATE.HALFTIME) {
      drawHalftimeOverlay(ctx, match);
    } else if (match.state === STATE.PAUSED) {
      drawPausedOverlay(ctx, match);
    } else if (match.state === STATE.FULLTIME) {
      drawFulltimeOverlay(ctx, match);
    }

    ctx.restore();
  }

  resize();
  return { resize, render };
}

function drawStadiumAndCrowd(ctx, match, crowd) {
  // Outer concrete bowl
  ctx.fillStyle = '#0b1420';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Stand concrete tiers
  ctx.fillStyle = '#142030';
  ctx.fillRect(68, 4, 1144, 88);
  ctx.fillRect(68, 642, 1144, 76);
  ctx.fillRect(4, 92, 62, 550);
  ctx.fillRect(1214, 92, 62, 550);

  // Tier riser lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    const ny = 24 + i * 19;
    ctx.beginPath();
    ctx.moveTo(72, ny);
    ctx.lineTo(1208, ny);
    ctx.stroke();
  }
  for (let i = 0; i < 3; i += 1) {
    const sy = 664 + i * 20;
    ctx.beginPath();
    ctx.moveTo(72, sy);
    ctx.lineTo(1208, sy);
    ctx.stroke();
  }

  // Stair aisles
  ctx.fillStyle = '#1f2d40';
  for (const ax of [334, 632, 930]) {
    ctx.fillRect(ax, 6, 16, 84);
    ctx.fillRect(ax, 644, 16, 72);
  }
  ctx.fillRect(6, 360, 58, 20);
  ctx.fillRect(1216, 360, 58, 20);

  // Spectator crowd with energy-driven bounce
  const energy = match.crowdEnergy;
  const t = match.elapsed;
  const celebratingTeam = match.state === STATE.GOAL && match.lastGoal ? match.lastGoal.teamId : null;

  for (let i = 0; i < crowd.length; i += 1) {
    const sp = crowd[i];
    const teamBoost = celebratingTeam && sp.teamBias === celebratingTeam ? 1.35 : 1;
    const amp = (1.2 + energy * 5.2) * teamBoost;
    const bounce = Math.abs(Math.sin(t * (3.8 + energy * 7.2) + sp.phase)) * amp;
    const sx = sp.x;
    const sy = sp.y - bounce;
    const r = 4.2 * sp.scale;

    // Torso
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2.5, r * 1.08, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    // Raised arms / scarf when excited
    if (energy > 0.45 && ((i + Math.floor(t * 6)) % 3 === 0 || celebratingTeam === sp.teamBias)) {
      ctx.strokeStyle = sp.scarf ? sp.color : '#f1c27d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx - r, sy + 1);
      ctx.lineTo(sx - r * 1.4, sy - r * 1.1);
      ctx.moveTo(sx + r, sy + 1);
      ctx.lineTo(sx + r * 1.4, sy - r * 1.1);
      ctx.stroke();
    }

    // Head
    ctx.fillStyle = '#e5b887';
    ctx.beginPath();
    ctx.arc(sx, sy - 2.3, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }

  // Camera flash sparkles during high crowd energy
  if (energy > 0.52) {
    const flashCount = Math.floor(energy * 14);
    for (let i = 0; i < flashCount; i += 1) {
      const idx = (i * 73 + Math.floor(t * 15) * 19) % crowd.length;
      const sp = crowd[idx];
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y - 4, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Corner floodlight stanchions
  const towers = [
    { x: 34, y: 42 },
    { x: 1246, y: 42 },
    { x: 34, y: 678 },
    { x: 1246, y: 678 },
  ];
  for (const tw of towers) {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(tw.x, tw.y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.stroke();

    for (let bx = -7; bx <= 7; bx += 7) {
      for (let by = -5; by <= 5; by += 5) {
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.arc(tw.x + bx, tw.y + by, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawPerimeterBoards(ctx, elapsed) {
  const boardCount = 10;
  const startX = PITCH.left - 24;
  const totalW = PITCH.width + 48;
  const segW = totalW / boardCount;
  const shift = Math.floor(elapsed * 0.35);

  const drawRow = (y, h) => {
    for (let i = 0; i < boardCount; i += 1) {
      const sp = SPONSORS[(i + shift) % SPONSORS.length];
      const bx = startX + i * segW;
      ctx.fillStyle = sp.bg;
      ctx.fillRect(bx + 1, y, segW - 2, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 1, y, segW - 2, h);

      ctx.fillStyle = sp.fg;
      ctx.font = '700 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sp.label, bx + segW * 0.5, y + h * 0.5 + 0.5);
    }
  };

  drawRow(94, 16);
  drawRow(627, 15);
}

function drawPitch(ctx, elapsed) {
  // Apron turf around touchlines
  ctx.fillStyle = '#18592b';
  ctx.fillRect(66, 110, 1148, 517);

  // Mowed vertical pitch stripes
  const stripeW = PITCH.width / PITCH.stripes;
  for (let i = 0; i < PITCH.stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#237c3b' : '#2a8e44';
    ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 0.5, PITCH.height);
  }

  // Subtle floodlight turf sheen toward center
  const glow = ctx.createRadialGradient(
    PITCH.centerX,
    PITCH.centerY,
    40,
    PITCH.centerX,
    PITCH.centerY,
    560,
  );
  glow.addColorStop(0, 'rgba(255, 250, 210, 0.08)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
  ctx.fillStyle = glow;
  ctx.fillRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

  // Goal-mouth subtle wear
  ctx.fillStyle = 'rgba(132, 108, 62, 0.14)';
  ctx.beginPath();
  ctx.ellipse(PITCH.left + 18, PITCH.centerY, 20, 44, 0, 0, Math.PI * 2);
  ctx.ellipse(PITCH.right - 18, PITCH.centerY, 20, 44, 0, 0, Math.PI * 2);
  ctx.fill();

  // Crisp pitch lines
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
  ctx.lineWidth = 2.4;

  // Outer boundary
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(PITCH.centerX, PITCH.top);
  ctx.lineTo(PITCH.centerX, PITCH.bottom);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, PITCH.centerRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes & 6-yard boxes
  const boxTop = PITCH.centerY - PITCH.boxHeight / 2;
  const sixTop = PITCH.centerY - PITCH.sixYardHeight / 2;
  ctx.strokeRect(PITCH.left, boxTop, PITCH.boxWidth, PITCH.boxHeight);
  ctx.strokeRect(PITCH.right - PITCH.boxWidth, boxTop, PITCH.boxWidth, PITCH.boxHeight);
  ctx.strokeRect(PITCH.left, sixTop, PITCH.sixYardWidth, PITCH.sixYardHeight);
  ctx.strokeRect(PITCH.right - PITCH.sixYardWidth, sixTop, PITCH.sixYardWidth, PITCH.sixYardHeight);

  // Penalty spots
  const leftSpotX = PITCH.left + PITCH.penaltySpotDist;
  const rightSpotX = PITCH.right - PITCH.penaltySpotDist;
  for (const sx of [leftSpotX, rightSpotX]) {
    ctx.beginPath();
    ctx.arc(sx, PITCH.centerY, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Penalty D-arcs
  const arcR = 64;
  const dx = PITCH.boxWidth - PITCH.penaltySpotDist;
  const angle = Math.acos(dx / arcR);
  ctx.beginPath();
  ctx.arc(leftSpotX, PITCH.centerY, arcR, -angle, angle);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(rightSpotX, PITCH.centerY, arcR, Math.PI - angle, Math.PI + angle);
  ctx.stroke();

  // Corner arcs
  const corners = [
    [PITCH.left, PITCH.top, 0, Math.PI * 0.5],
    [PITCH.right, PITCH.top, Math.PI * 0.5, Math.PI],
    [PITCH.right, PITCH.bottom, Math.PI, Math.PI * 1.5],
    [PITCH.left, PITCH.bottom, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, PITCH.cornerRadius, a0, a1);
    ctx.stroke();
  }

  // Corner flags
  const wave = Math.sin(elapsed * 5.2) * 3.2;
  for (const [cx, cy] of corners) {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy - 15);
    ctx.stroke();

    ctx.fillStyle = cx < PITCH.centerX ? TEAMS.home.primary : TEAMS.away.secondary;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 15);
    ctx.lineTo(cx + 10, cy - 11 + wave * 0.4);
    ctx.lineTo(cx, cy - 7);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGoalsBack(ctx, netRipple) {
  drawSingleGoalNet(ctx, PITCH.left - PITCH.goalDepth, PITCH.left, GOAL_Y_TOP, GOAL_Y_BOTTOM, -1, netRipple.left);
  drawSingleGoalNet(ctx, PITCH.right, PITCH.right + PITCH.goalDepth, GOAL_Y_TOP, GOAL_Y_BOTTOM, 1, netRipple.right);
}

function drawSingleGoalNet(ctx, x0, x1, y0, y1, dir, ripple) {
  const w = x1 - x0;
  const h = y1 - y0;

  // Goal turf floor shadow
  ctx.fillStyle = 'rgba(10, 25, 18, 0.36)';
  ctx.fillRect(x0, y0, w, h);

  // Net mesh with ripple distortion
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.42)';
  ctx.lineWidth = 1;
  const cols = 6;
  const rows = 12;
  const wobble = ripple * 6;

  for (let c = 0; c <= cols; c += 1) {
    const px = x0 + (w * c) / cols;
    ctx.beginPath();
    for (let r = 0; r <= rows; r += 1) {
      const py = y0 + (h * r) / rows;
      const offset = Math.sin((r / rows) * Math.PI) * wobble * dir * (c === 0 || c === cols ? 0.5 : 1);
      if (r === 0) ctx.moveTo(px + offset, py);
      else ctx.lineTo(px + offset, py);
    }
    ctx.stroke();
  }

  for (let r = 0; r <= rows; r += 1) {
    const py = y0 + (h * r) / rows;
    ctx.beginPath();
    for (let c = 0; c <= cols; c += 1) {
      const px = x0 + (w * c) / cols;
      const offset = Math.sin((c / cols) * Math.PI) * wobble * 0.45;
      if (c === 0) ctx.moveTo(px, py + offset);
      else ctx.lineTo(px, py + offset);
    }
    ctx.stroke();
  }

  // Outer net frame bars
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3.2;
  const backX = dir < 0 ? x0 : x1;
  const lineX = dir < 0 ? x1 : x0;
  ctx.beginPath();
  ctx.moveTo(lineX, y0);
  ctx.lineTo(backX, y0);
  ctx.lineTo(backX, y1);
  ctx.lineTo(lineX, y1);
  ctx.stroke();
}

function drawGoalPostsForeground(ctx) {
  const posts = [
    [PITCH.left, GOAL_Y_TOP],
    [PITCH.left, GOAL_Y_BOTTOM],
    [PITCH.right, GOAL_Y_TOP],
    [PITCH.right, GOAL_Y_BOTTOM],
  ];
  for (const [px, py] of posts) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(px + 2, py + 2, PITCH.postRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, PITCH.postRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

function drawPassPreview(ctx, match) {
  if (match.state !== STATE.PLAYING) return;
  const ctrl = match.controlled;
  const target = match.passPreview;
  if (!ctrl || !target || match.ball.owner !== ctrl) return;

  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.58)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(ctrl.x, ctrl.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(target.x, target.y + 8, 17, 10, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawEntities(ctx, match) {
  // Draw ball motion trail underneath entities if near ground, or on top when lofted
  drawBallTrail(ctx, match.ball);

  const items = match.players.map((p) => ({ kind: 'player', y: p.y, p }));
  items.push({ kind: 'ball', y: match.ball.y + (match.ball.z > 4 ? 25 : 0) });
  items.sort((a, b) => a.y - b.y);

  for (const item of items) {
    if (item.kind === 'player') {
      drawPlayer(ctx, item.p, match);
    } else {
      drawBall(ctx, match.ball);
    }
  }
}

function drawPlayer(ctx, p, match) {
  const team = TEAMS[p.teamId];
  const isControlled = p === match.controlled && match.state !== STATE.TITLE;
  const isGK = p.role === 'GK';
  const kitPrimary = isGK ? team.gkKit : team.primary;
  const kitTrim = isGK ? team.gkTrim : team.trim;
  const r = isGK ? PLAYER_CFG.gkRadius : PLAYER_CFG.radius;
  const cos = Math.cos(p.facing);
  const sin = Math.sin(p.facing);

  ctx.save();

  // Controlled player turf ring & facing chevron
  if (isControlled) {
    const pulse = 1 + Math.sin(match.elapsed * 6) * 0.08;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 9, 19 * pulse, 11 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    const ax = p.x + cos * 24;
    const ay = p.y + 7 + sin * 14;
    ctx.beginPath();
    ctx.arc(ax, ay, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft turf shadow
  ctx.fillStyle = 'rgba(5, 16, 10, 0.42)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 11, r * 0.95, r * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stride / sliding tackle legs
  const stride = Math.sin(p.stridePhase) * 5.2;
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  if (p.tackleTimer > 0) {
    ctx.beginPath();
    ctx.moveTo(p.x - cos * 4, p.y + 5);
    ctx.lineTo(p.x + cos * 16, p.y + 9 + sin * 10);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(p.x - 4, p.y + 4);
    ctx.lineTo(p.x - 4 + cos * stride, p.y + 11 + sin * stride * 0.4);
    ctx.moveTo(p.x + 4, p.y + 4);
    ctx.lineTo(p.x + 4 - cos * stride, p.y + 11 - sin * stride * 0.4);
    ctx.stroke();
  }

  // Shorts
  ctx.fillStyle = team.shorts;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 4, r * 0.78, r * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  // Jersey torso
  ctx.fillStyle = kitPrimary;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 3, r * 0.92, r * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = kitTrim;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Secondary shoulder stripe
  ctx.fillStyle = team.secondary;
  ctx.fillRect(p.x - r * 0.55, p.y - 7.5, r * 1.1, 2.5);

  // Jersey number
  ctx.fillStyle = p.teamId === 'home' && !isGK ? '#fff8e7' : '#ffffff';
  ctx.font = '800 9.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y - 0.5);

  // Head + hair cap
  const headY = p.y - 12.5;
  ctx.fillStyle = (p.num % 3 === 0) ? '#b87a52' : '#f1c294';
  ctx.beginPath();
  ctx.arc(p.x, headY, 5.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = (p.num % 2 === 0) ? '#1e293b' : '#451a03';
  ctx.beginPath();
  ctx.arc(p.x - cos * 1.1, headY - 1.3, 4.8, Math.PI, Math.PI * 2);
  ctx.fill();

  // Controlled player overhead chevron & stamina/charge bar
  if (isControlled) {
    const bob = Math.sin(match.elapsed * 7) * 2;
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 23 + bob);
    ctx.lineTo(p.x - 5.5, p.y - 30 + bob);
    ctx.lineTo(p.x + 5.5, p.y - 30 + bob);
    ctx.closePath();
    ctx.fill();

    // Charge meter if charging shot or pass
    if (match.chargingShot || match.chargingPass) {
      const ratio = match.chargingShot ? match.shotCharge : match.passCharge;
      const barW = 30;
      const bx = p.x - barW / 2;
      const by = p.y + 18;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, 6);
      ctx.fillStyle = match.chargingShot
        ? (ratio > 0.72 ? '#ef4444' : '#f59e0b')
        : '#38bdf8';
      ctx.fillRect(bx, by, barW * ratio, 4);
    }
  }

  ctx.restore();
}

function drawBallTrail(ctx, ball) {
  if (!ball.trail || ball.trail.length < 2) return;
  ctx.save();
  for (let i = 1; i < ball.trail.length; i += 1) {
    const prev = ball.trail[i - 1];
    const curr = ball.trail[i];
    const alpha = (i / ball.trail.length) * 0.45;
    const width = 3 + (i / ball.trail.length) * 7;
    ctx.strokeStyle = `rgba(254, 240, 138, ${alpha.toFixed(3)})`;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y - prev.z * 0.65);
    ctx.lineTo(curr.x, curr.y - curr.z * 0.65);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBall(ctx, ball) {
  const height = Math.max(0, ball.z);
  const drawY = ball.y - height * 0.65;
  const scale = 1 + Math.min(0.45, height * 0.0075);
  const r = BALL_CFG.radius * scale;

  ctx.save();

  // Ground shadow shrinks and softens with altitude
  const shadowAlpha = Math.max(0.14, 0.48 - height * 0.004);
  const shadowScale = Math.max(0.45, 1 - height * 0.005);
  ctx.fillStyle = `rgba(4, 12, 8, ${shadowAlpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(ball.x + height * 0.12, ball.y + 4, BALL_CFG.radius * shadowScale, BALL_CFG.radius * 0.56 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // White sphere + dark outline
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(ball.x, drawY, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Rotating pentagon seam patches for crisp spin readability
  ctx.save();
  ctx.translate(ball.x, drawY);
  ctx.rotate(ball.rollAngle);
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 3; i += 1) {
    const a = (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Specular glint
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(ball.x - r * 0.32, drawY - r * 0.32, r * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const pt of particles) {
    const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
    const py = pt.y - pt.z * 0.65;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    if (pt.kind === 'confetti') {
      ctx.translate(pt.x, py);
      ctx.rotate(pt.rot || 0);
      ctx.fillRect(-pt.size * 0.6, -pt.size * 0.32, pt.size * 1.2, pt.size * 0.64);
    } else {
      ctx.beginPath();
      ctx.arc(pt.x, py, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawFloodlightCones(ctx, crowdEnergy) {
  const alpha = 0.045 + crowdEnergy * 0.025;
  const corners = [
    [34, 42, 420, 260],
    [1246, 42, 860, 260],
    [34, 678, 420, 480],
    [1246, 678, 860, 480],
  ];
  ctx.save();
  for (const [sx, sy, tx, ty] of corners) {
    const grad = ctx.createRadialGradient(sx, sy, 12, tx, ty, 520);
    grad.addColorStop(0, `rgba(254, 249, 195, ${(alpha * 1.9).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  ctx.restore();
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function drawBroadcastHUD(ctx, match) {
  // Top-left broadcast scorebug
  const sx = 24;
  const sy = 16;
  const sw = 344;
  const sh = 42;

  ctx.save();
  roundRect(ctx, sx, sy, sw, sh, 8);
  ctx.fillStyle = 'rgba(9, 15, 26, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Team color accents
  ctx.fillStyle = TEAMS.home.primary;
  roundRect(ctx, sx + 4, sy + 5, 6, sh - 10, 3);
  ctx.fill();

  ctx.fillStyle = TEAMS.away.primary;
  roundRect(ctx, sx + 224, sy + 5, 6, sh - 10, 3);
  ctx.fill();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(TEAMS.home.short, sx + 18, sy + sh / 2 + 1);

  ctx.textAlign = 'right';
  ctx.fillText(TEAMS.away.short, sx + 216, sy + sh / 2 + 1);

  // Score pill
  ctx.fillStyle = '#1e293b';
  roundRect(ctx, sx + 74, sy + 6, 94, sh - 12, 6);
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${match.stats.home.goals}  -  ${match.stats.away.goals}`, sx + 121, sy + sh / 2 + 1);

  // Half & Match clock
  ctx.fillStyle = '#0f172a';
  roundRect(ctx, sx + 240, sy + 6, 96, sh - 12, 6);
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(match.half === 1 ? '1ST' : '2ND', sx + 248, sy + sh / 2 + 0.5);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(formatClock(match.clockRemaining), sx + 328, sy + sh / 2 + 1);

  // State badge beside scorebug
  let badge = '';
  let badgeColor = '#fbbf24';
  if (match.state === STATE.KICKOFF) badge = 'KICK OFF';
  else if (match.state === STATE.GOAL) { badge = 'GOAL!'; badgeColor = '#22c55e'; }
  else if (match.state === STATE.RESTART_BALL && match.pendingRestart) {
    const t = match.pendingRestart.type;
    badge = t === 'throw' ? 'THROW-IN' : t === 'corner' ? 'CORNER' : 'GOAL KICK';
    badgeColor = '#38bdf8';
  }
  if (badge) {
    roundRect(ctx, sx + sw + 10, sy + 6, 108, sh - 12, 6);
    ctx.fillStyle = 'rgba(9, 15, 26, 0.9)';
    ctx.fill();
    ctx.strokeStyle = badgeColor;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = badgeColor;
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(badge, sx + sw + 64, sy + sh / 2 + 1);
  }

  // Top-right compact audio/controls pill
  roundRect(ctx, 1018, 16, 238, 34, 8);
  ctx.fillStyle = 'rgba(9, 15, 26, 0.86)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 11.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const soundTxt = match.audio.isMuted() ? 'M Sound: OFF' : 'M Sound: ON';
  ctx.fillText(`P Pause  ·  Q Switch  ·  ${soundTxt}`, 1137, 34);

  // Bottom-left controlled player & stamina card
  const ctrl = match.controlled;
  if (ctrl) {
    const cx = 24;
    const cy = 650;
    const cw = 278;
    const ch = 54;
    roundRect(ctx, cx, cy, cw, ch, 8);
    ctx.fillStyle = 'rgba(9, 15, 26, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Jersey number chip
    roundRect(ctx, cx + 10, cy + 9, 36, 36, 6);
    ctx.fillStyle = TEAMS.home.primary;
    ctx.fill();
    ctx.fillStyle = '#fff8e7';
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(ctrl.num), cx + 28, cy + 28);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(`${ctrl.name} · ${ctrl.role}`, cx + 56, cy + 19);

    // Stamina bar
    const barX = cx + 56;
    const barY = cy + 29;
    const barW = 128;
    const stamPct = Math.max(0, Math.min(1, ctrl.stamina / PLAYER_CFG.staminaMax));
    ctx.fillStyle = '#1e293b';
    roundRect(ctx, barX, barY, barW, 8, 4);
    ctx.fill();
    ctx.fillStyle = stamPct > 0.45 ? '#22c55e' : stamPct > 0.2 ? '#f59e0b' : '#ef4444';
    if (stamPct > 0.02) {
      roundRect(ctx, barX, barY, Math.max(6, barW * stamPct), 8, 4);
      ctx.fill();
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 10.5px system-ui, sans-serif';
    const hasBall = match.ball.owner === ctrl;
    ctx.fillText(hasBall ? 'SPACE Pass · X Shoot' : 'SPACE Tackle · SHIFT Sprint', cx + 56, cy + 45);
  }

  // Bottom-center radar minimap
  const mx = 562;
  const my = 646;
  const mw = 156;
  const mh = 64;
  roundRect(ctx, mx - 4, my - 4, mw + 8, mh + 8, 8);
  ctx.fillStyle = 'rgba(9, 15, 26, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#1b6631';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.strokeRect(mx, my, mw, mh);
  ctx.beginPath();
  ctx.moveTo(mx + mw / 2, my);
  ctx.lineTo(mx + mw / 2, my + mh);
  ctx.stroke();

  for (const p of match.players) {
    const px = mx + ((p.x - PITCH.left) / PITCH.width) * mw;
    const py = my + ((p.y - PITCH.top) / PITCH.height) * mh;
    ctx.fillStyle = p.teamId === 'home' ? TEAMS.home.primary : TEAMS.away.primary;
    ctx.beginPath();
    ctx.arc(px, py, p === match.controlled ? 3.8 : 2.8, 0, Math.PI * 2);
    ctx.fill();
    if (p === match.controlled) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  const bx = mx + Math.max(0, Math.min(1, (match.ball.x - PITCH.left) / PITCH.width)) * mw;
  const by = my + Math.max(0, Math.min(1, (match.ball.y - PITCH.top) / PITCH.height)) * mh;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawTitleOverlay(ctx, match) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 12, 22, 0.56)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Main Broadcast Title Card
  const cx = 310;
  const cy = 148;
  const cw = 660;
  const ch = 414;

  roundRect(ctx, cx, cy, cw, ch, 16);
  ctx.fillStyle = 'rgba(10, 18, 30, 0.93)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top gold accent bar
  ctx.fillStyle = '#fbbf24';
  roundRect(ctx, cx + 24, cy + 18, cw - 48, 4, 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#38bdf8';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('5v5 BROADCAST SOCCER', VIEW.width / 2, cy + 44);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText('FLOODLIGHT DERBY', VIEW.width / 2, cy + 92);

  // Team matchup pill
  roundRect(ctx, cx + 100, cy + 132, cw - 200, 50, 10);
  ctx.fillStyle = 'rgba(23, 35, 54, 0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = TEAMS.home.primary;
  roundRect(ctx, cx + 114, cy + 144, 14, 26, 4);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MARINA SC', cx + 138, cy + 157);

  ctx.fillStyle = '#fbbf24';
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VS', VIEW.width / 2, cy + 157);

  ctx.fillStyle = TEAMS.away.primary;
  roundRect(ctx, cx + cw - 128, cy + 144, 14, 26, 4);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('VALE UNITED', cx + cw - 138, cy + 157);

  // Controls guide grid
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('WASD / Arrows  Move   ·   SHIFT  Sprint   ·   Q / Tab  Switch Player', VIEW.width / 2, cy + 216);
  ctx.fillText('SPACE / Left Click  Pass or Tackle   ·   X / Right Click  Curl & Loft Shot', VIEW.width / 2, cy + 244);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillText('Two 90-second halves  ·  M Toggle Sound  ·  P Pause', VIEW.width / 2, cy + 272);

  // KICK OFF CTA button matching UI_BUTTONS.kickoff
  const btn = UI_BUTTONS.kickoff;
  const pulse = 1 + Math.sin(match.elapsed * 4.5) * 0.015;
  ctx.save();
  ctx.translate(btn.x + btn.w / 2, btn.y + btn.h / 2);
  ctx.scale(pulse, pulse);
  roundRect(ctx, -btn.w / 2, -btn.h / 2, btn.w, btn.h, 10);
  ctx.fillStyle = '#fbbf24';
  ctx.fill();
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.fillText('KICK OFF', 0, 1);
  ctx.restore();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillText('Press ENTER, SPACE, or Click to Start', VIEW.width / 2, cy + 382);

  ctx.restore();
}

function drawGoalBanner(ctx, match) {
  const goal = match.lastGoal;
  if (!goal) return;
  const team = TEAMS[goal.teamId];

  ctx.save();
  // Positioned in upper-center so the pitch, net, ball, and confetti remain clearly visible
  const bx = 420;
  const by = 126;
  const bw = 440;
  const bh = 72;

  roundRect(ctx, bx, by, bw, bh, 12);
  ctx.fillStyle = 'rgba(9, 15, 26, 0.92)';
  ctx.fill();
  ctx.strokeStyle = team.primary;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = team.primary;
  roundRect(ctx, bx + 8, by + 10, 10, bh - 20, 4);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbbf24';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText(`GOAL!  ${goal.teamName}`, VIEW.width / 2 + 4, by + 27);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(`#${goal.scorerNum} ${goal.scorerName}  ·  ${goal.minute}'`, VIEW.width / 2 + 4, by + 53);

  ctx.restore();
}

function drawHalftimeOverlay(ctx, match) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 12, 22, 0.52)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  roundRect(ctx, 410, 220, 460, 230, 14);
  ctx.fillStyle = 'rgba(10, 18, 30, 0.94)';
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText('HALF TIME', VIEW.width / 2, 256);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 42px system-ui, sans-serif';
  ctx.fillText(`MAR ${match.stats.home.goals}  -  ${match.stats.away.goals} VAL`, VIEW.width / 2, 314);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(
    `Shots ${match.stats.home.shots} - ${match.stats.away.shots}   ·   Passes ${match.stats.home.passes} - ${match.stats.away.passes}`,
    VIEW.width / 2,
    368,
  );
  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('2ND HALF KICKING OFF...', VIEW.width / 2, 414);
  ctx.restore();
}

function drawPausedOverlay(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 12, 22, 0.58)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  roundRect(ctx, 430, 230, 420, 220, 14);
  ctx.fillStyle = 'rgba(10, 18, 30, 0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbbf24';
  ctx.font = '900 32px system-ui, sans-serif';
  ctx.fillText('MATCH PAUSED', VIEW.width / 2, 282);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('WASD/Arrows Move · SHIFT Sprint · Q Switch', VIEW.width / 2, 336);
  ctx.fillText('SPACE Pass/Tackle · X Shoot · M Mute', VIEW.width / 2, 364);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('Press P or ESC to Resume  ·  R for Rematch', VIEW.width / 2, 410);
  ctx.restore();
}

function drawFulltimeOverlay(ctx, match) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 12, 22, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const cx = 310;
  const cy = 96;
  const cw = 660;
  const ch = 532;

  roundRect(ctx, cx, cy, cw, ch, 16);
  ctx.fillStyle = 'rgba(10, 18, 30, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const hg = match.stats.home.goals;
  const ag = match.stats.away.goals;
  const headline = hg > ag ? 'MARINA SC WIN!' : ag > hg ? 'VALE UNITED WIN!' : 'FULL-TIME DRAW';
  const headlineColor = hg > ag ? '#fbbf24' : ag > hg ? '#60a5fa' : '#e2e8f0';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#38bdf8';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('FULL TIME · MATCH REPORT', VIEW.width / 2, cy + 32);

  ctx.fillStyle = headlineColor;
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(headline, VIEW.width / 2, cy + 70);

  // Score box
  roundRect(ctx, cx + 80, cy + 100, cw - 160, 68, 10);
  ctx.fillStyle = 'rgba(23, 35, 54, 0.95)';
  ctx.fill();

  ctx.fillStyle = TEAMS.home.primary;
  roundRect(ctx, cx + 94, cy + 114, 12, 40, 4);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MARINA SC', cx + 118, cy + 134);

  ctx.fillStyle = TEAMS.away.primary;
  roundRect(ctx, cx + cw - 106, cy + 114, 12, 40, 4);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'right';
  ctx.fillText('VALE UNITED', cx + cw - 118, cy + 134);

  ctx.fillStyle = '#fbbf24';
  ctx.font = '900 36px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${hg}  -  ${ag}`, VIEW.width / 2, cy + 135);

  // Goal scorers line
  if (match.goalLog.length > 0) {
    const scorersText = match.goalLog
      .slice(-5)
      .map((g) => `${g.scorerName} ${g.minute}' (${TEAMS[g.teamId].short})`)
      .join('   ·   ');
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 12.5px system-ui, sans-serif';
    ctx.fillText(scorersText, VIEW.width / 2, cy + 188);
  }

  // Side-by-side stat bars
  const homePoss = match.stats.home.possessionTime;
  const awayPoss = match.stats.away.possessionTime;
  const totalPoss = homePoss + awayPoss;
  const homePossPct = totalPoss > 0 ? Math.round((homePoss / totalPoss) * 100) : 50;
  const awayPossPct = 100 - homePossPct;

  const rows = [
    { label: 'POSSESSION', hv: `${homePossPct}%`, av: `${awayPossPct}%`, hn: homePossPct, an: awayPossPct },
    { label: 'SHOTS (ON TARGET)', hv: `${match.stats.home.shots} (${match.stats.home.shotsOnTarget})`, av: `${match.stats.away.shots} (${match.stats.away.shotsOnTarget})`, hn: match.stats.home.shots, an: match.stats.away.shots },
    { label: 'PASSES', hv: String(match.stats.home.passes), av: String(match.stats.away.passes), hn: match.stats.home.passes, an: match.stats.away.passes },
    { label: 'TACKLES', hv: String(match.stats.home.tackles), av: String(match.stats.away.tackles), hn: match.stats.home.tackles, an: match.stats.away.tackles },
  ];

  let ry = cy + 224;
  for (const row of rows) {
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 13.5px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(row.hv, cx + 84, ry);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText(row.label, VIEW.width / 2, ry);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 13.5px system-ui, sans-serif';
    ctx.fillText(row.av, cx + cw - 84, ry);

    const barX = cx + 84;
    const barW = cw - 168;
    const sum = Math.max(1, row.hn + row.an);
    const leftW = (row.hn / sum) * barW;
    ctx.fillStyle = TEAMS.home.primary;
    roundRect(ctx, barX, ry + 13, Math.max(4, leftW - 1), 7, 3);
    ctx.fill();
    ctx.fillStyle = TEAMS.away.primary;
    roundRect(ctx, barX + leftW + 1, ry + 13, Math.max(4, barW - leftW - 1), 7, 3);
    ctx.fill();

    ry += 54;
  }

  // PLAY REMATCH button matching UI_BUTTONS.rematch
  const btn = UI_BUTTONS.rematch;
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 10);
  ctx.fillStyle = '#fbbf24';
  ctx.fill();
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PLAY REMATCH', btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillText('Press ENTER, R, or Click to Play Again', VIEW.width / 2, cy + 516);

  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}
