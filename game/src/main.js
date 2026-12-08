// Entry point: wires canvas, input, WebAudio, fixed-timestep loop, and deterministic ?shot= mode.
import { STEP } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createMatch, STATE, stepMatch } from './match.js';
import { createRenderer } from './render.js';
import { applyShotState, parseShotParams } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');

const { shot, seed } = parseShotParams(window.location.search);
const audio = createAudio();
const input = createInput(canvas);
const renderer = createRenderer(canvas);
const match = createMatch(seed, audio);

window.__FLOODLIGHT_DERBY__ = {
  match,
  STATE,
  step: (frameInput, dt = STEP) => stepMatch(match, frameInput, dt),
};

let lastStatusText = '';
function syncAccessibleStatus() {
  const msg = `${match.state} — Marina SC ${match.stats.home.goals} : ${match.stats.away.goals} Vale United — Half ${match.half}`;
  if (msg !== lastStatusText && statusEl) {
    statusEl.textContent = msg;
    lastStatusText = msg;
  }
}

window.addEventListener('resize', () => {
  renderer.resize();
  if (shot) renderer.render(match);
});

if (shot) {
  applyShotState(match, shot, seed);
  renderer.resize();
  renderer.render(match);
  syncAccessibleStatus();
} else {
  let prevTime = performance.now();
  let accumulator = 0;

  function frame(now) {
    const elapsed = Math.min(0.05, Math.max(0, (now - prevTime) / 1000));
    prevTime = now;
    accumulator += elapsed;

    let stepped = false;
    while (accumulator >= STEP) {
      const frameInput = input.readFrameInput();
      stepMatch(match, frameInput, STEP);
      accumulator -= STEP;
      stepped = true;
    }

    if (!stepped) {
      // Keep pointer/button clicks responsive even on high-refresh displays
      const frameInput = input.readFrameInput();
      if (frameInput.confirmPressed || frameInput.click || frameInput.pausePressed || frameInput.mutePressed) {
        stepMatch(match, frameInput, 0);
      }
    }

    renderer.render(match);
    syncAccessibleStatus();
    requestAnimationFrame(frame);
  }

  renderer.resize();
  renderer.render(match);
  syncAccessibleStatus();
  requestAnimationFrame(frame);
}
