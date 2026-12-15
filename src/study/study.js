// Runs one session of one condition: optional pre-adaptation (dots or a fixation cross on black, the park hidden),
// then the ride, with or without motion-in-depth dots in the front seat, logged frame by frame until it ends (time
// limit, B/Y on a controller, Esc or E on the keyboard, or leaving the headset).
import * as THREE from 'three/webgpu';
import { createDots } from './mid.js';
import { STUDY } from './config.js';
import { toXR, fromXR } from '../xr/xr.js';
import { createLog } from './log.js';

const PRE_LAYER = 7;     // only the dots and the cross are drawn during pre-adaptation

export function createStudy({ scene, camera, xr, ride, views }) {
  const log = createLog();
  const dots = createDots(STUDY.dots);
  dots.mesh.layers.enable(PRE_LAYER);
  xr.rig.add(dots.group);

  // fixation cross: two bars, sized to subtend STUDY.fixSize degrees at STUDY.fixDist
  const cross = new THREE.Group();
  const white = new THREE.MeshBasicNodeMaterial({ color: 0xffffff, fog: false });
  white.toneMapped = false;
  for (const [w, h] of [[1, 0.15], [0.15, 1]]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.15), white);
    bar.layers.enable(PRE_LAYER);
    cross.add(bar);
  }
  cross.position.set(0, 0, -STUDY.fixDist);
  cross.scale.setScalar(2 * STUDY.fixDist * Math.tan(THREE.MathUtils.degToRad(STUDY.fixSize) / 2));
  cross.visible = false;
  xr.rig.add(cross);

  const black = new THREE.Color(0x000000);
  // the condition can be changed on the study panel before a session starts
  const cond = { mid: STUDY.mid, pre: STUDY.pre, pid: STUDY.pid, session: STUDY.session };
  let phase = 'idle', left = 0, rideTime = 0, saved = null, then = null, stopHeld = true;
  const listeners = [];

  function hideWorld(on) {
    if (on && !saved) {
      saved = { background: scene.background, backgroundNode: scene.backgroundNode, mask: camera.layers.mask };
      scene.background = black;
      scene.backgroundNode = null;
      camera.layers.set(PRE_LAYER);
    } else if (!on && saved) {
      scene.background = saved.background;
      scene.backgroundNode = saved.backgroundNode;
      camera.layers.mask = saved.mask;
      saved = null;
    }
  }
  // entering or leaving the headset in the middle of pre-adaptation moves the park's layers: follow them
  xr.on('start', () => { if (saved) saved.mask = toXR(saved.mask); log.event('xr_start', String(xr.frameRate ?? '')); });
  xr.on('end', () => {
    if (saved) saved.mask = fromXR(saved.mask);
    log.event('xr_end');
    if (phase === 'pre' || phase === 'ride') api.end('left_headset');
  });
  addEventListener('keydown', (e) => {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName)) return;
    const k = e.key.toLowerCase();
    if ((k === 'escape' && !document.pointerLockElement) || k === 'e') api.end('experimenter');
  });
  const emit = (name) => { for (const f of listeners) f(name, phase); };
  const setPhase = (next) => { phase = next; log.event('phase', next); emit(next); };

  /** B or Y on either controller (xr-standard button 5) asks to stop, once per press. */
  function stopPressed() {
    const session = xr.session;
    if (!session) return false;
    let down = false;
    for (const src of session.inputSources) if (src.gamepad?.buttons[5]?.pressed) down = true;
    const press = down && !stopHeld;
    stopHeld = down;
    return press;
  }
  const record = (dt, speed) => log.frame({
    phase, presenting: xr.presenting, camera, rig: xr.rig, ride, dots, dotSpeed: speed, dt,
  });

  function startRide() {
    cross.visible = false;
    hideWorld(false);
    rideTime = 0;
    dots.mode = cond.mid;
    setPhase('ride');
    then?.();
  }

  const api = {
    dots,
    log,
    cond,
    get phase() { return phase; },
    get running() { return phase === 'pre' || phase === 'ride'; },
    on(f) { listeners.push(f); },
    /** Start a session; `go` is called when the ride itself should begin. */
    begin(go) {
      dots.mode = 'off';
      stopHeld = true;
      log.start({
        participant: cond.pid, session: cond.session, condition_ride: cond.mid, condition_pre: cond.pre,
        xr: xr.presenting, frameRate: xr.frameRate, params: { ...STUDY, dots: { ...dots.options }, mid: cond.mid, pre: cond.pre },
      });
      then = go;
      if (cond.pre === 'off' || STUDY.preTime <= 0) { startRide(); return; }
      // the train waits in the station, the rider's eye is where it will be when the ride starts
      views.set('station');
      views.update(0, 0, () => {});
      xr.follow();
      left = STUDY.preTime;
      dots.mode = cond.pre === 'none' ? 'off' : cond.pre;
      cross.visible = true;
      hideWorld(true);
      setPhase('pre');
    },
    /** End the session (data kept for download). */
    end(reason = 'end') {
      if (!this.running) return;
      cross.visible = false;
      hideWorld(false);
      dots.mode = 'off';
      log.stop(reason);
      setPhase('done');
    },
    /**
     * Start of a frame. Returns true while pre-adaptation owns the frame (the park is not updated and only the dots
     * and the cross are drawn).
     */
    pre(dt, flat) {
      if (this.running && stopPressed()) this.end('participant');
      if (phase !== 'pre') return false;
      left -= dt;
      if (left <= 0) { startRide(); return false; }
      if (flat) { camera.position.copy(xr.rig.position); camera.quaternion.copy(xr.rig.quaternion); }
      dots.update(dt, STUDY.preSpeed, flat);
      record(dt, STUDY.preSpeed);
      return true;
    },
    /** After the ride and the cameras have moved: the dots follow the front seat. */
    ride(dt, flat) {
      if (phase !== 'ride') { dots.group.visible = false; return; }
      rideTime += dt;
      const speed = STUDY.dotSpeed === 'match' ? ride.state.v : STUDY.dotSpeed;
      // dots ride with the front seat only, never in the cinematic cameras
      if (views.pov) {
        xr.follow();
        dots.update(dt, speed, flat);
      } else dots.group.visible = false;
      record(dt, speed);
      if (STUDY.duration > 0 && rideTime >= STUDY.duration) this.end('time');
    },
  };
  return api;
}
