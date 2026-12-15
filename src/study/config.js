// The study conditions, chosen from the URL so a session can be set up before the headset goes on, or from the
// panel on the start screen.
//
//   mid=off|approach|peripheral|recede   dots during the ride (Study 1 conditions; default off)
//   pre=off|none|static|approach|recede  20 s before the ride on black, then the ride without dots (Study 2);
//                                        'none' shows only the fixation cross, 'static' still dots
//   pretime=20                           seconds of pre-adaptation
//   dotspeed=match|<m/s>                 radial dot speed in the ride: the train's own speed (default) or fixed
//   prespeed=6                           radial dot speed during pre-adaptation, m/s (V0)
//   dur=0                                end the session this many seconds after the ride starts (0 = no limit)
//   pid=P01 sess=1                       participant and session, written into the data files
//   cone=40 excl=20 amax=1 gate=3 n=100 rmin=3 rmax=8 light=0.75 dark=0.30 desk=15   stimulus parameters
//   fix=3 fixdist=5.5                    fixation cross size (degrees) and distance (m) in pre-adaptation
//   speed=1                              ride time scale (0.25 to 1), for individual tolerance
//   xrscale=1 fov=1                      headset eye-buffer scale (0.5 to 1) and fixed foveation (0 to 1)
//   mv=0                                 no multiview (both eyes drawn separately)
//   fps=90                               frame rate asked of the headset
//   xr=0                                 never use WebXR (keeps the WebGPU backend)
import { params } from '../core/gpu.js';

const num = (key, fallback, lo = -Infinity, hi = Infinity) => {
  const v = parseFloat(params.get(key));
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
};
const pick = (key, allowed, fallback) => (allowed.includes(params.get(key)) ? params.get(key) : fallback);

export const STUDY = {
  mid: pick('mid', ['off', 'approach', 'peripheral', 'recede'], 'off'),
  pre: pick('pre', ['off', 'none', 'static', 'approach', 'recede'], 'off'),
  preTime: num('pretime', 20, 0, 600),
  dotSpeed: params.has('dotspeed') && params.get('dotspeed') !== 'match' ? num('dotspeed', 6, 0, 60) : 'match',
  preSpeed: num('prespeed', 6, 0, 60),
  duration: num('dur', 0, 0, 3600),
  pid: (params.get('pid') ?? '').slice(0, 40),
  session: (params.get('sess') ?? '1').slice(0, 10),
  fixSize: num('fix', 3, 0.1, 20),
  fixDist: num('fixdist', 5.5, 0.3, 50),
  timeScale: num('speed', 1, 0.25, 1),
  fps: num('fps', 90, 60, 144),
  xrScale: num('xrscale', 1, 0.5, 1),
  foveation: num('fov', 1, 0, 1),
  dots: {
    count: Math.round(num('n', 100, 1, 2000)),
    rMin: num('rmin', 3, 0.3, 50),
    rMax: num('rmax', 8, 0.5, 100),
    cone: num('cone', 40, 1, 89),
    exclusion: num('excl', 20, 0, 89),
    alphaMax: num('amax', 1, 0, 1),
    gate: Math.round(num('gate', 3, 1, 10)),
    light: num('light', 0.75, 0, 1),
    dark: num('dark', 0.30, 0, 1),
    deskScale: num('desk', 15, 1, 100),
  },
};
