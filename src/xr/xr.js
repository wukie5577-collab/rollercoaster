// WebXR: an immersive-vr session that seats the rider in the front car.
//
// The head-mounted display owns the head: the camera sits inside a rig that follows the front seat exactly,
// without the desktop view's code-driven head dip, sway and wheel shake, and the headset adds the rider's own head
// pose on top. The post-processing pass (lens barrel, motion blur, bloom, grade) cannot render to an XR
// framebuffer, so in a session the scene is rendered straight to the headset.
import * as THREE from 'three/webgpu';
import { SEAT } from '../camera/pov.js';

// three.js reserves layers 1 and 2 for the left and right eye in XR; the park uses them for its own culling.
// While presenting, those two bits are moved to 4 and 5 (and back afterwards).
const EYE = 0b110, MOVED = (1 << 4) | (1 << 5);
export const toXR = (m) => (m & ~EYE) | (m & 2 ? 1 << 4 : 0) | (m & 4 ? 1 << 5 : 0);
export const fromXR = (m) => (m & ~MOVED) | (m & (1 << 4) ? 2 : 0) | (m & (1 << 5) ? 4 : 0);

export async function xrSupported() {
  try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-vr')); } catch { return false; }
}

export function createXR({ renderer, scene, camera, train, extraCameras = [], fps = 90, scale: bufferScale = 1, foveation = 1 }) {
  const rig = new THREE.Group();
  rig.name = 'xr rig';
  scene.add(rig);
  const scale = new THREE.Vector3(), eye = new THREE.Vector3();
  let session = null;
  const listeners = { start: [], end: [] };

  function remap(fn) {
    scene.traverse((o) => { o.layers.mask = fn(o.layers.mask); });
    for (const c of extraCameras) c.layers.mask = fn(c.layers.mask);
    camera.layers.mask = fn(camera.layers.mask);
  }

  /** Puts the rig at the rider's eye in the front car, oriented with the car (−z forward). */
  function follow() {
    const matrix = train.cars[0].matrix;
    matrix.decompose(rig.position, rig.quaternion, scale);
    eye.set(SEAT.x, SEAT.y, SEAT.z).applyMatrix4(matrix);
    rig.position.copy(eye);
    rig.updateMatrixWorld(true);
  }

  async function enter() {
    if (session) return session.end();
    const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'layers'] });
    // seated ride: 'local' puts the origin at the head when the session starts, which is the rider's eye in the car
    renderer.xr.setReferenceSpaceType('local');
    // fewer pixels: a smaller eye buffer if asked, and fixed foveation (the periphery at lower resolution)
    renderer.xr.setFramebufferScaleFactor(bufferScale);
    renderer.xr.setFoveation(foveation);
    await renderer.xr.setSession(s);
    session = s;
    // the paper ran at 90 Hz (Quest's browser defaults to 72); the gate of one frame in three depends on it
    try { if (s.supportedFrameRates?.includes(fps)) await s.updateTargetFrameRate(fps); } catch { /* keep the default */ }
    remap(toXR);
    rig.add(camera);
    camera.position.set(0, 0, 0);
    camera.quaternion.identity();
    s.addEventListener('end', () => {
      session = null;
      scene.add(camera);
      remap(fromXR);
      for (const f of listeners.end) f();
    });
    for (const f of listeners.start) f(s);
    return s;
  }

  return {
    rig,
    follow,
    enter,
    get presenting() { return renderer.xr.isPresenting === true && session !== null; },
    get frameRate() { return session?.frameRate ?? null; },
    get session() { return session; },
    exit() { return session?.end(); },
    on(type, f) { listeners[type].push(f); },
  };
}
