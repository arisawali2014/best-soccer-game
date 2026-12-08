// Unified keyboard and mouse input controller mapped to logical 1280x720 coordinates.
import { VIEW } from './config.js';

export function createInput(canvas) {
  const keys = new Set();
  const justPressed = new Set();
  const mouse = {
    x: VIEW.width / 2,
    y: VIEW.height / 2,
    leftDown: false,
    rightDown: false,
    leftClicked: false,
    rightClicked: false,
    leftReleased: false,
    rightReleased: false,
    active: false,
  };

  function toLogicalCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: VIEW.width / 2, y: VIEW.height / 2 };
    const scale = Math.min(rect.width / VIEW.width, rect.height / VIEW.height);
    const drawW = VIEW.width * scale;
    const drawH = VIEW.height * scale;
    const offsetX = rect.left + (rect.width - drawW) / 2;
    const offsetY = rect.top + (rect.height - drawH) / 2;
    const lx = (clientX - offsetX) / scale;
    const ly = (clientY - offsetY) / scale;
    return {
      x: Math.max(0, Math.min(VIEW.width, lx)),
      y: Math.max(0, Math.min(VIEW.height, ly)),
    };
  }

  function onKeyDown(event) {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      event.preventDefault();
    }
    if (!keys.has(code)) justPressed.add(code);
    keys.add(code);
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseMove(event) {
    const pos = toLogicalCoords(event.clientX, event.clientY);
    mouse.x = pos.x;
    mouse.y = pos.y;
    mouse.active = true;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    if (event.button === 0) {
      if (!mouse.leftDown) mouse.leftClicked = true;
      mouse.leftDown = true;
    } else if (event.button === 2) {
      if (!mouse.rightDown) mouse.rightClicked = true;
      mouse.rightDown = true;
    }
  }

  function onMouseUp(event) {
    onMouseMove(event);
    if (event.button === 0) {
      if (mouse.leftDown) mouse.leftReleased = true;
      mouse.leftDown = false;
    } else if (event.button === 2) {
      if (mouse.rightDown) mouse.rightReleased = true;
      mouse.rightDown = false;
    }
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  function onBlur() {
    keys.clear();
    mouse.leftDown = false;
    mouse.rightDown = false;
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  function readFrameInput() {
    let dx = 0;
    let dy = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      dx /= len;
      dy /= len;
    }

    const passHeld = keys.has('Space') || keys.has('KeyJ') || mouse.leftDown;
    const passPressed = justPressed.has('Space') || justPressed.has('KeyJ') || mouse.leftClicked;
    const shootHeld = keys.has('KeyX') || keys.has('KeyK') || mouse.rightDown;
    const shootPressed = justPressed.has('KeyX') || justPressed.has('KeyK') || mouse.rightClicked;
    const switchPressed = justPressed.has('KeyQ') || justPressed.has('KeyC') || justPressed.has('Tab');
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const pausePressed = justPressed.has('KeyP') || justPressed.has('Escape');
    const mutePressed = justPressed.has('KeyM');
    const confirmPressed = justPressed.has('Enter') || justPressed.has('Space');
    const rematchPressed = justPressed.has('KeyR');

    const snapshot = {
      dx,
      dy,
      sprint,
      passHeld,
      passPressed,
      shootHeld,
      shootPressed,
      switchPressed,
      pausePressed,
      mutePressed,
      confirmPressed,
      rematchPressed,
      click: mouse.leftClicked ? { x: mouse.x, y: mouse.y } : null,
      pointer: { x: mouse.x, y: mouse.y, active: mouse.active },
    };

    justPressed.clear();
    mouse.leftClicked = false;
    mouse.rightClicked = false;
    mouse.leftReleased = false;
    mouse.rightReleased = false;

    return snapshot;
  }

  function destroy() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    canvas.removeEventListener('contextmenu', onContextMenu);
  }

  return { readFrameInput, mouse, destroy };
}
