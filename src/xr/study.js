// Runs one condition: optional pre-adaptation (dots or a fixation cross on black, the park hidden), then the ride,
// with or without motion-in-depth dots in the front seat.
import * as THREE from 'three/webgpu';
import { createDots } from './mid.js';
import { STUDY } from './config.js';
import { toXR, fromXR } from './xr.js';

const PRE_LAYER = 7;     // only the dots and the cross are drawn during pre-adaptation

export function createStudy({ scene, camera, xr, ride, views }) {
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
  let phase = 'idle', left = 0, saved = null, then = null;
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
  xr.on('start', () => { if (saved) saved.mask = toXR(saved.mask); });
  xr.on('end', () => { if (saved) saved.mask = fromXR(saved.mask); });
  const emit = (name) => { for (const f of listeners) f(name, phase); };

  return {
    dots,
    get phase() { return phase; },
    on(f) { listeners.push(f); },
    /** Start the condition; `startRide` is called when the ride itself should begin. */
    begin(startRide) {
      dots.mode = 'off';
      if (STUDY.pre === 'off' || STUDY.preTime <= 0) {
        phase = 'ride';
        dots.mode = STUDY.mid;
        emit('ride');
        startRide();
        return;
      }
      // the train waits in the station, the rider's eye is where it will be when the ride starts
      views.set('station');
      views.update(0, 0, () => {});
      xr.follow();
      phase = 'pre';
      left = STUDY.preTime;
      then = startRide;
      dots.mode = STUDY.pre === 'none' ? 'off' : STUDY.pre;
      cross.visible = true;
      hideWorld(true);
      emit('pre');
    },
    /** Skip the rest of pre-adaptation. */
    skip() { if (phase === 'pre') left = 0; },
    /**
     * Start of a frame. Returns true while pre-adaptation owns the frame (the park is not updated and only the dots
     * and the cross are drawn).
     */
    pre(dt, flat) {
      if (phase === 'pre') {
        left -= dt;
        if (left <= 0) {
          cross.visible = false;
          hideWorld(false);
          phase = 'ride';
          dots.mode = STUDY.mid;
          emit('ride');
          then?.();
        } else {
          if (flat) { camera.position.copy(xr.rig.position); camera.quaternion.copy(xr.rig.quaternion); }
          dots.update(dt, STUDY.dotSpeed === 'match' ? 6 : STUDY.dotSpeed, flat);
          return true;
        }
      }
      return false;
    },
    /** After the ride and the cameras have moved: the dots follow the front seat. */
    ride(dt, flat) {
      // dots ride with the front seat only, never in the cinematic cameras
      if (phase === 'ride' && views.pov) {
        xr.follow();
        dots.update(dt, STUDY.dotSpeed === 'match' ? ride.state.v : STUDY.dotSpeed, flat);
      } else dots.group.visible = false;
    },
  };
}
