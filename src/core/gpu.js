// Shared uniforms and quality settings. Uniforms read by many materials live in the render group, otherwise
// static meshes can keep a stale copy.
import * as THREE from 'three/webgpu';
import { uniform, renderGroup, Fn, positionWorld, vec3, float, dot, length, min, smoothstep } from 'three/tsl';

export const shared = (value) => uniform(value).setGroup(renderGroup);

export const G = {
  time: shared(0),
  sunDir: shared(new THREE.Vector3(-0.6, 0.67, 0.43).normalize()),
  sunColor: shared(new THREE.Color(1, 0.95, 0.85)),
  wind: shared(1),
  lamps: shared(0),          // 0 in daylight, rises toward golden hour
};

export const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');

const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const small = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 900;
export const PHONE = coarse && small;

const TIERS = {
  high: {
    name: 'high', msaa: 4, shadowSize: 2048, splits: [4, 24, 100, 400], mirror: true, motionSamples: 9,
    bloom: true, people: 1500, trees: 1, flowers: 1, maxDpr: 2, pixels: 2560 * 1440, cloud: [4096, 1024, 80],
  },
  low: {
    name: 'low', msaa: 4, shadowSize: 1024, splits: [14, 70, 300], mirror: false, motionSamples: 0,
    bloom: false, people: 480, trees: 0.55, flowers: 0.4, maxDpr: 1.5, pixels: 1600 * 900, cloud: [2048, 512, 40],
  },
};
// headsets: one eye is about two phone screens, twice over, at 72 to 90 Hz. No mirror, a thin crowd, fewer cascades.
// The draw-call count is what a standalone headset (Quest 3) cannot afford, twice per frame: no sun shadows (three
// extra geometry passes and cascade lookups in every pixel), a thin crowd, few park trees, a sparse far woodland.
TIERS.xr = {
  ...TIERS.low, name: 'xr', shadows: false, shadowSize: 1024, splits: [12, 70], people: 140, trees: 0.3, flowers: 0,
  woods: 0.25, cloud: [1024, 256, 24],
};
// a PC headset (desktop GPU) can keep shadows: ?q=xrhigh
TIERS.xrhigh = { ...TIERS.low, name: 'xrhigh', splits: [12, 70, 280], people: 300, trees: 0.5, flowers: 0.3, woods: 0.6 };
export const HEADSET = typeof navigator !== 'undefined' && /OculusBrowser|Quest|Pico|Wolvic|VR\b/i.test(navigator.userAgent);
export const QUALITY = TIERS[params.get('q')] ?? (HEADSET ? TIERS.xr : PHONE ? TIERS.low : TIERS.high);

// ---------------------------------------------------------------- the tunnel's shade
// Indirect light is cut inside the tunnel (direct sun is already blocked by the rock's shadow). Four points
// along the track describe the bore; set them once the track exists.
const TUNNEL = [0, 1, 2, 3].map(() => shared(new THREE.Vector3(0, -999, 0)));

export function setTunnel(points) {
  points.forEach((p, i) => TUNNEL[i].value.copy(p));
}

export const tunnelAO = Fn(() => {
  const p = positionWorld.sub(vec3(0, 1.1, 0)).toVar();
  const seg = (a, b) => {
    const pa = p.sub(a), ba = b.sub(a);
    const h = dot(pa, ba).div(dot(ba, ba).max(1e-3)).clamp(0, 1);
    return length(pa.sub(ba.mul(h)));
  };
  const d = min(seg(TUNNEL[0], TUNNEL[1]), min(seg(TUNNEL[1], TUNNEL[2]), seg(TUNNEL[2], TUNNEL[3])));
  const inside = smoothstep(4.4, 3.3, d);
  const mouth = min(length(p.sub(TUNNEL[0])), length(p.sub(TUNNEL[3])));
  return float(1).sub(inside.mul(smoothstep(1.0, 13.0, mouth)).mul(0.9));
})();
