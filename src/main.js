// Boot, the frame loop, and the hooks the capture tools use.
import * as THREE from 'three/webgpu';
import { createRenderer, pixelRatioFor } from './render/renderer.js';
import { createSky } from './render/sky.js';
import { createLighting } from './render/lighting.js';
import { createPost } from './render/post.js';
import { timeOfDay } from './render/tod.js';
import { buildTrack } from './track/curve.js';
import { createRide } from './ride/physics.js';
import { createWorld } from './world.js';
import { createPOV } from './camera/pov.js';
import { createViews } from './camera/views.js';
import { createDirector } from './camera/director.js';
import { createSound } from './audio/live.js';
import { createTape } from './audio/offline.js';
import { createUI } from './ui/ui.js';
import { createXR, xrSupported } from './xr/xr.js';
import { createStudy } from './study/study.js';
import { STUDY } from './study/config.js';
import { createPanel } from './study/panel.js';
import { installWorldTaste } from './world-taste-hook.js';
import { G, params, QUALITY } from './core/gpu.js';
import { clamp, damp } from './core/math.js';

const loading = document.getElementById('loading');
const bar = document.getElementById('bar');
const note = document.getElementById('note');
const progress = (label, fraction) => {
  if (note) note.textContent = label;
  if (bar) bar.style.width = `${Math.round(fraction * 100)}%`;
};

async function boot() {
  const capture = params.has('capture');
  const canvas = document.getElementById('view');
  progress('Opening the gates', 0.03);
  // WebXR needs the WebGL2 backend; decide before the renderer exists. ?xr=0 keeps WebGPU, ?xr=1 forces the XR path.
  const wantXR = params.get('xr') === '1' || (params.get('xr') !== '0' && !capture && await xrSupported());
  const renderer = await createRenderer({
    canvas, trackTimestamp: params.has('perf'), xr: wantXR, multiview: params.get('mv') !== '0',
  });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(76, 16 / 9, 0.12, 12000);
  camera.layers.enable(1);
  camera.layers.enable(2);
  scene.add(camera);

  const sky = createSky({ renderer, scene });
  const lighting = createLighting({ scene, camera, renderer });
  const tod = timeOfDay(clamp(+(params.get('h') ?? 0), 0, 1));
  const applyTime = (h) => {
    timeOfDay(h, tod);
    G.sunDir.value.copy(tod.sunDir);
    G.sunColor.value.copy(tod.sunColor);
    G.lamps.value = tod.lamps;
    sky.apply(tod);
    lighting.apply(tod);
  };
  applyTime(tod.h);

  const track = buildTrack();
  const ride = createRide(track);
  const world = await createWorld({ scene, renderer, camera, sky, track, ride, progress });
  const train = world.ctx.train;
  const pov = createPOV({ ride, train });
  const director = createDirector({ ride, train, camera, pov });
  const views = createViews({ ride, pov, camera, train, director });
  const post = createPost({ renderer, scene, camera });

  const xr = createXR({ renderer, scene, camera, train, extraCameras: lighting.csm.lights.map((l) => l.shadow.camera), fps: STUDY.fps, scale: STUDY.xrScale, foveation: STUDY.foveation });
  const study = createStudy({ scene, camera, xr, ride, views });

  const ears = { ride, camera, tunnel: world.ctx.tunnel, isPOV: () => views.pov };
  const sound = createSound(ears);
  const tape = createTape(ears);
  const ui = createUI({
    canvas, pov, ride, sound, views, hud: params.get('hud') !== '0' && !capture, xr: wantXR ? xr : null,
    // every start of the ride goes through the condition: pre-adaptation first if there is one
    beforeBegin: (go) => study.begin(go),
  });
  const panel = createPanel({ study });
  // a session ends: out of the headset, back to the start screen, the panel up for the post-test and the downloads
  study.on((name) => {
    if (name !== 'done') return;
    if (xr.presenting) xr.exit();
    ui.stop();
    panel.open();
  });
  xr.on('start', () => {
    panel.close();
    // seated rider, front seat, no cinematic cuts in a headset
    if (ui.mode === 'title') ui.start('ride');
    else if (ui.mode === 'cinema') ui.setMode('ride');
  });

  let lastFov = 0;
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(capture ? (window.devicePixelRatio || 1) : pixelRatioFor(w, h));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    lastFov = 0;
  }
  addEventListener('resize', resize);
  resize();

  /** Vertical field of view: wide like an action camera, wider still in portrait. */
  function setFov(landscapeFov) {
    if (xr.presenting) return;     // the headset owns the projection
    const aspect = camera.aspect;
    let fov = landscapeFov;
    if (aspect < 1.5) {
      // keep a useful horizontal angle on tall screens
      const h = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(landscapeFov) / 2) * Math.max(aspect, 0.8) * 1.12);
      fov = Math.min(104, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(h / 2) / aspect)));
      fov = Math.max(fov, landscapeFov);
    }
    if (Math.abs(fov - lastFov) < 0.05) return;
    lastFov = fov;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    lighting.cameraChanged();
  }

  let time = 0, eye = 0, timeScale = STUDY.timeScale;
  const shutter = post.uniforms.shutter.value;
  const wasAt = new THREE.Vector3(), wasLooking = new THREE.Vector3(), looking = new THREE.Vector3();
  function frame(dt, real = dt) {
    time += dt;
    G.time.value = time;
    if (study.pre(real, !xr.presenting)) {
      // pre-adaptation: only the dots and the fixation cross, on black, straight to the screen or headset
      renderer.render(scene, camera);
      sound.update();
      return;
    }
    views.update(dt, time, setFov);
    world.update(dt, time);
    sky.update(time, camera);
    camera.updateMatrixWorld();
    lighting.beforeRender();
    views.beforeRender(post);
    // on a cut the last frame was somewhere else entirely: no motion blur across the splice
    camera.getWorldDirection(looking);
    const spliced = wasAt.distanceToSquared(camera.position) > 9 || wasLooking.dot(looking) < 0.94;
    post.uniforms.shutter.value = spliced ? 0 : shutter;
    wasAt.copy(camera.position);
    wasLooking.copy(looking);
    // the eye opens up in the dark and is slow to close again, so the exit blows out and settles
    const dark = world.ctx.tunnel.depth();
    eye = damp(eye, dark, dark > eye ? 2.2 : 1.7, dt);
    post.uniforms.exposure.value = tod.exposure * (1 + eye * 1.25);
    post.uniforms.flash.value = Math.max(0, eye - dark - 0.35) * 0.3;
    study.ride(real, !xr.presenting);   // dots follow the seat after this frame's ride step
    if (xr.presenting) {
      // no lens, blur or bloom in a headset (they cannot draw to the XR framebuffer, and they add to the conflict)
      renderer.toneMappingExposure = post.uniforms.exposure.value;
      renderer.render(scene, camera);
    } else {
      renderer.toneMappingExposure = 1;
      post.render();
    }
    sound.update();
    ui.update(time);
  }

  window.__setView = (name, settle) => { views.set(name, settle); eye = world.ctx.tunnel.depth(camera.position); };
  // wait for a browser frame so three.js advances its frame counter (motion blur depends on it)
  window.__step = async (dt) => { await new Promise((r) => requestAnimationFrame(r)); frame(dt); tape.log(dt); };
  window.__tape = tape;
  window.__time = (h) => applyTime(h);
  window.__info = () => `s=${ride.state.s.toFixed(0)} v=${ride.state.v.toFixed(1)} calls=${renderer.info.render.drawCalls} tris=${(renderer.info.render.triangles / 1e6).toFixed(2)}M`;
  window.__bench = async (view, frames) => {
    views.set(view);
    const queue = renderer.backend.device?.queue;
    const times = [], cpu = [];
    let calls = 0, tris = 0;
    for (let i = 0; i < frames + 20; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      const t0 = performance.now();
      frame(1 / 60);
      const t1 = performance.now();
      calls = renderer.info.render.drawCalls;
      tris = renderer.info.render.triangles;
      await queue?.onSubmittedWorkDone();
      if (i >= 20) { times.push(performance.now() - t0); cpu.push(t1 - t0); }
    }
    times.sort((x, y) => x - y);
    const mean = (l) => l.reduce((x, y) => x + y, 0) / l.length;
    return { avg: mean(times), p95: times[Math.floor(times.length * 0.95)], cpu: mean(cpu), calls, tris };
  };
  window.__game = { renderer, scene, camera, ride, track, world, views, director, post, applyTime, QUALITY, xr, study, STUDY };

  progress('Polishing the cars. This last part takes a few seconds', 0.92);
  views.set(params.get('view') ?? 'title');
  // draw everything once behind the loading screen, so no pipeline compiles in the middle of the ride
  const culled = [];
  scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
  frame(1 / 60);
  // and once more with everything that is hidden or empty for now: grass, near and far stand-ins, the seat's own hands.
  // The scene pass only runs once per animation frame, so wait for the next one.
  await new Promise((next) => requestAnimationFrame(next));
  const hidden = [], empty = [];
  scene.traverse((o) => {
    if (!o.visible) { hidden.push(o); o.visible = true; }
    if (o.geometry?.isInstancedBufferGeometry && o.geometry.instanceCount === 0) { empty.push(o); o.geometry.instanceCount = 1; }
  });
  lighting.beforeRender();          // redraw the shadow maps too, or their shaders for these compile later
  post.render();
  for (const o of hidden) o.visible = false;
  for (const o of empty) o.geometry.instanceCount = 0;
  for (const o of culled) o.frustumCulled = true;
  frame(1 / 60);
  // keep the loading screen up until the GPU has finished building what it was just given
  await renderer.backend.device?.queue.onSubmittedWorkDone();
  progress('Ready', 1);
  // recordings must not catch the loading screen fading out
  if (capture || params.get('hud') === '0') loading?.remove();
  else loading?.classList.add('done');
  if (!capture) ui.open({ autostart: params.has('cine') ? 'cinema' : null });

  if (!capture) {
    let last = performance.now();
    renderer.setAnimationLoop(() => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      frame(dt * timeScale, dt);
    });
  }
  // fixed cameras for the art check (tools/check.mjs), always the same moments of the ride
  installWorldTaste({
    cameras: {
      hero: { view: 'top' }, drop: { view: 'drop' }, wide: { view: 'wide' }, ground: { view: 'shot:dropcrowd@236' },
      lake: { view: 'lake' }, midway: { view: 'midway' }, station: { view: 'platform' }, motion: { view: 'shot:hills@668' },
    },
    setView: ({ view }) => views.set(view, 0.7),
    setTimeScale: (s) => { timeScale = s; },
  });
  window.__ready = true;
}

boot().catch((e) => {
  console.error(e);
  window.__failed = String(e?.stack || e);
  if (note) note.textContent = 'Sorry, this device could not start the ride. Try the latest Chrome, Edge or Safari.';
});
