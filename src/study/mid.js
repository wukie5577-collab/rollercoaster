// Motion-in-depth dots: sparse stereoscopic spheres that approach (or recede from) the rider, after
// "Adaptation-Inspired Motion-in-Depth Stimulation for Cybersickness Mitigation in Virtual Reality".
//
// What the paper specifies is implemented as written:
//   100 achromatic spheres, half light grey and half dark grey, in a forward conical volume;
//   initial distance r = [u (rmax^3 - rmin^3) + rmin^3]^(1/3), rmin = 3 m, rmax = 8 m (uniform in volume);
//   each sphere subtends 0.10 to 0.20 degrees when generated, with +-20 % size variation;
//   dot speed equals the travel speed; approaching and receding only reverse the direction;
//   opacity a_i[n] = g[n] * amax * sin^2(pi * ((t_n - phi_i) mod T) / T), T = 3 s, random phase phi_i,
//   g[n] = 1 on every third display frame, 0 otherwise;
//   'peripheral' leaves a central region of the display free of dots (display coordinates, not gaze-contingent).
// What the paper leaves open follows the author's own WebXR implementation (wukie5577-collab/vims-preadapt-webxr):
// cone half-angle 40 degrees, greys 0.75 / 0.30, peripheral = directions sampled between the exclusion angle and the
// cone angle, both directions stay inside [rmin, rmax] (a dot leaving one end re-enters at the other keeping its size
// and opacity phase), radial dot speed 6 m/s, dots enlarged 15x on a flat screen (never in the headset).
// Unlike that implementation (black background, brightness scaled by the envelope), the dots here are drawn over the
// park, so the envelope is real alpha blending.
import * as THREE from 'three/webgpu';
import { instancedDynamicBufferAttribute } from 'three/tsl';

export const DEFAULTS = {
  count: 100,
  rMin: 3,
  rMax: 8,
  sizeMinDeg: 0.10,
  sizeMaxDeg: 0.20,
  sizeJitter: 0.2,
  period: 3,          // T, seconds
  gate: 3,            // visible on one of every `gate` frames
  alphaMax: 1,
  cone: 40,           // half-angle of the forward cone, degrees
  exclusion: 20,      // half-angle of the clear centre in 'peripheral' mode, degrees (0 in 'approach' / 'recede')
  light: 0.75,        // sRGB grey levels
  dark: 0.30,
  deskScale: 15,      // flat-screen enlargement; the headset always gets the paper's size
};

const TMP = new THREE.Vector3(), S = new THREE.Vector3();
const M = new THREE.Matrix4(), Q = new THREE.Quaternion();

export function createDots(options = {}) {
  const o = { ...DEFAULTS, ...options };
  const n = o.count;
  const pos = new Float32Array(n * 3);      // in the group's own frame: origin = viewing origin, -z = forward
  const size = new Float32Array(n);          // world radius, fixed at generation
  const phase = new Float32Array(n);
  const rand = o.random ?? Math.random;

  const geometry = new THREE.IcosahedronGeometry(1, 2);
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  alpha.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('dotAlpha', alpha);
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  material.opacityNode = instancedDynamicBufferAttribute(alpha);
  material.toneMapped = false;
  const mesh = new THREE.InstancedMesh(geometry, material, n);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  mesh.name = 'motion-in-depth dots';
  const group = new THREE.Group();
  group.add(mesh);
  group.visible = false;

  const cosCone = Math.cos(THREE.MathUtils.degToRad(o.cone));
  let cosInner = 1;
  /** A random direction inside the forward cone (outside the clear centre), uniform over solid angle. */
  function direction(out) {
    const c = cosCone + rand() * (cosInner - cosCone);
    const s = Math.sqrt(1 - c * c), a = rand() * Math.PI * 2;
    return out.set(s * Math.cos(a), s * Math.sin(a), -c);
  }
  /** Moves dot i to a new direction at distance r, keeping its size and phase. */
  function place(i, r) {
    direction(TMP).multiplyScalar(r);
    pos[i * 3] = TMP.x; pos[i * 3 + 1] = TMP.y; pos[i * 3 + 2] = TMP.z;
  }
  /** Generates dot i at distance r from Eq. 1 and sizes it to subtend its angle from there. */
  function spawn(i) {
    const r = Math.cbrt(rand() * (o.rMax ** 3 - o.rMin ** 3) + o.rMin ** 3);
    place(i, r);
    const deg = (o.sizeMinDeg + rand() * (o.sizeMaxDeg - o.sizeMinDeg)) * (1 + (rand() * 2 - 1) * o.sizeJitter);
    size[i] = r * Math.tan(THREE.MathUtils.degToRad(deg) / 2);   // radius: the geometry is a unit sphere
  }
  const color = new THREE.Color();
  for (let i = 0; i < n; i++) mesh.setColorAt(i, color.setScalar(i % 2 ? o.dark : o.light).convertSRGBToLinear());
  mesh.instanceColor.needsUpdate = true;

  let frameNo = 0, t = 0, mode = 'off';

  return {
    group,
    mesh,
    options: o,
    get mode() { return mode; },
    /**
     * 'off' | 'approach' | 'peripheral' | 'recede' | 'static'. Every change regenerates the field (Eq. 1) and the
     * phases, as at the start of a condition.
     */
    set mode(next) {
      if (next === mode) return;
      mode = next;
      cosInner = Math.cos(THREE.MathUtils.degToRad(next === 'peripheral' ? Math.min(o.exclusion, o.cone - 0.1) : 0));
      t = 0;
      for (let i = 0; i < n; i++) { spawn(i); phase[i] = rand() * o.period; }
    },
    /** True on frames where the dots are drawn (for logging). */
    get drawn() { return mesh.visible && group.visible; },
    /**
     * Advance one display frame.
     * @param dt seconds since the last frame
     * @param speed radial dot speed in m/s
     * @param flat true on a flat screen, where the dots are enlarged to be visible at all
     */
    update(dt, speed, flat = false) {
      const on = mode !== 'off';
      group.visible = on;
      if (!on) return;
      frameNo++;
      const step = mode === 'recede' ? speed * dt : mode === 'static' ? 0 : -speed * dt;
      const grow = flat ? Math.max(1, o.deskScale) : 1;
      for (let i = 0; i < n; i++) {
        TMP.fromArray(pos, i * 3);
        const r0 = TMP.length() || 1e-5, r = r0 + step;
        // both directions stay inside [rMin, rMax]; what overshoots one end is carried to the other
        if (step < 0 && r < o.rMin) place(i, o.rMax - (o.rMin - r));
        else if (step > 0 && r > o.rMax) place(i, o.rMin + (r - o.rMax));
        else TMP.multiplyScalar(r / r0).toArray(pos, i * 3);
        TMP.fromArray(pos, i * 3);
        const k = (((t - phase[i]) % o.period) + o.period) % o.period / o.period;
        alpha.array[i] = o.alphaMax * Math.sin(Math.PI * k) ** 2;
        M.compose(TMP, Q, S.setScalar(size[i] * grow));
        mesh.setMatrixAt(i, M);
      }
      alpha.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = frameNo % Math.max(1, o.gate) === 0;
      t += dt;
    },
  };
}
