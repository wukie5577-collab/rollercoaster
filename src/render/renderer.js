// WebGPU on the discrete GPU (three.js falls back to WebGL2 on devices without it), neutral tone mapping so the
// red track stays red, and a pixel budget so large windows hold 60 fps.
import * as THREE from 'three/webgpu';
import { QUALITY } from '../core/gpu.js';
import { debug } from '../core/debug.js';

// With `xr`, the WebGL2 backend is used: headset browsers run WebXR on WebGL, and the XR framebuffer is antialiased
// by the context because the post-processing pass (and its MSAA) is bypassed in a session.
export async function createRenderer({ canvas, trackTimestamp = false, xr = false } = {}) {
  const renderer = new THREE.WebGPURenderer({
    canvas, antialias: xr, powerPreference: 'high-performance', trackTimestamp, forceWebGL: xr,
  });
  renderer.xr.enabled = xr;
  await renderer.init();
  const webgpu = renderer.backend.isWebGPUBackend === true;
  const info = renderer.backend.device?.adapterInfo;
  debug(webgpu ? `[gpu] WebGPU ${info?.vendor ?? ''} ${info?.architecture ?? ''} ${info?.description ?? ''}`.trim() : '[gpu] WebGL2 fallback');
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return renderer;
}

export function pixelRatioFor(width, height) {
  const wanted = Math.min(window.devicePixelRatio || 1, QUALITY.maxDpr);
  const budget = Math.sqrt(QUALITY.pixels / Math.max(1, width * height));
  return Math.max(1, Math.min(wanted, budget));
}
