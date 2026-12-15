// The start screen, the two gauges, the three buttons, and every way of looking around.
import { deg } from '../core/math.js';

const $ = (id) => document.getElementById(id);

export function createUI({ canvas, pov, ride, sound, views, hud, xr = null, beforeBegin = null }) {
  let mode = 'title';                       // title | ride | cinema
  const coarse = matchMedia('(pointer: coarse)').matches;
  const els = {
    title: $('title'), gauges: $('gauges'), tools: $('tools'), lap: $('lap'), fill: $('lapfill'),
    speed: $('speed'), height: $('height'), flash: $('flash'), cam: $('btnCam'), snd: $('btnSound'), waves: $('waves'),
  };
  let flashTimer = 0;
  const say = (text, ms = 2200) => {
    if (!hud) return;
    els.flash.textContent = text;
    els.flash.classList.add('on');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => els.flash.classList.remove('on'), ms);
  };
  const show = (on) => {
    for (const el of [els.gauges, els.tools, els.lap]) el.hidden = !(on && hud);
  };

  function setMode(next) {
    mode = next;
    views.set(next);
    els.cam.setAttribute('aria-pressed', String(next === 'cinema'));
    if (next === 'cinema') {
      document.exitPointerLock?.();
      say('Cinematic cameras');
    } else say(coarse ? 'Front seat · drag to look' : 'Front seat · click to look with the mouse');
  }

  let starting = false;
  function begin(next) {
    if (mode !== 'title' || starting) return;
    sound.start();
    // the front seat goes through the study condition first (pre-adaptation, if any)
    if (next === 'ride' && beforeBegin) {
      starting = true;
      els.title.classList.add('gone');
      beforeBegin(() => { starting = false; enter(next); });
      return;
    }
    enter(next);
  }
  function enter(next) {
    ride.reset(1.2);
    els.title.classList.add('gone');
    show(true);
    setMode(next);
    if (next === 'ride' && !coarse && !xr?.presenting) lock();
  }

  function lock() {
    try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* not allowed: dragging still works */ }
  }
  const toggleCamera = () => {
    if (xr?.presenting) return;            // no cinematic cuts in a headset
    if (mode === 'title') return begin('cinema');
    setMode(mode === 'ride' ? 'cinema' : 'ride');
  };
  const toggleSound = () => {
    sound.start();
    sound.setMuted(!sound.muted);
    els.snd.setAttribute('aria-pressed', String(sound.muted));
    els.waves.style.display = sound.muted ? 'none' : '';
    say(sound.muted ? 'Sound off' : 'Sound on', 1200);
  };
  const toggleFull = () => {
    const el = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => {});
  };

  $('ride').addEventListener('click', () => begin('ride'));
  // WebXR: the button appears only where a headset session is possible
  for (const id of ['vr', 'btnVR']) {
    const el = $(id);
    if (!el) continue;
    el.hidden = !xr;
    el.addEventListener('click', () => {
      sound.start();
      xr.enter().catch((e) => say(`VR: ${e.message ?? e}`, 4000));
    });
  }
  $('watch').addEventListener('click', () => begin('cinema'));
  els.cam.addEventListener('click', toggleCamera);
  els.snd.addEventListener('click', toggleSound);
  $('btnFull').addEventListener('click', toggleFull);
  if (!document.documentElement.requestFullscreen) $('btnFull').hidden = true;

  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName)) return;
    const key = e.key.toLowerCase();
    if (key === 'c') toggleCamera();
    else if (key === 'm') toggleSound();
    else if (key === 'f') toggleFull();
    else if (key === 'r') pov.recentre();
    else if ((key === 'enter' || key === ' ') && mode === 'title' && document.activeElement?.tagName !== 'BUTTON') begin('ride');
  });

  // looking around: locked mouse behaves like turning your head, dragging pulls the view
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (mode === 'title') return;
    sound.start();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || document.pointerLockElement) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    const k = deg(150) / Math.max(innerWidth, innerHeight);
    pov.addLook(-dx * k, -dy * k);
  });
  const release = (e) => {
    if (drag && e.pointerId === drag.id) {
      // a clean click on the picture grabs the mouse
      if (drag.moved < 5 && e.pointerType === 'mouse' && mode === 'ride' && !document.pointerLockElement) lock();
      drag = null;
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas) pov.addLook(e.movementX * 0.0022, e.movementY * 0.0022);
  });
  canvas.addEventListener('dblclick', () => pov.recentre());
  addEventListener('contextmenu', (e) => e.preventDefault());

  let last = 0;
  return {
    get mode() { return mode; },
    start: begin,
    setMode,
    /** Back to the start screen (the end of a study session). */
    stop() {
      starting = false;
      if (mode === 'title') { els.title.classList.remove('gone'); return; }
      mode = 'title';
      document.exitPointerLock?.();
      show(false);
      views.set('title');
      els.title.classList.remove('gone');
    },
    /** Ready: put the start screen over the living park. */
    open({ autostart = null } = {}) {
      if (!hud || autostart) {
        // recording mode: straight into the ride, no chrome; the first click wakes the sound
        mode = 'title';
        els.title.classList.add('gone');
        ride.reset(1.2);
        mode = autostart ?? 'ride';
        views.set(mode);
        els.cam.setAttribute('aria-pressed', String(mode === 'cinema'));
        show(true);
        addEventListener('pointerdown', () => sound.start(), { once: true });
        return;
      }
      els.title.classList.remove('gone');
    },
    update(time) {
      if (mode === 'title' || !hud || time - last < 0.08) return;
      last = time;
      const s = ride.state;
      els.speed.textContent = Math.round(s.v * 3.6);
      ride.track.frame(s.s, frameOut);
      els.height.textContent = Math.max(0, Math.round(frameOut.pos.y));
      els.fill.style.transform = `scaleX(${(s.s / ride.track.length).toFixed(4)})`;
    },
  };
}

const vec = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } });
const frameOut = { pos: vec(), tan: vec(), up: vec(), right: vec() };
