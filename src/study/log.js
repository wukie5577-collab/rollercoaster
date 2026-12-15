// Session data: one row per displayed frame while a session runs, plus events, in the spirit of the author's study
// app. Times are seconds on the page clock from the start of the session; UTC is kept for the events.
import * as THREE from 'three/webgpu';

export const FRAME_HEADER = [
  't', 'frame', 'phase', 'xr',
  'head_x', 'head_y', 'head_z', 'head_qx', 'head_qy', 'head_qz', 'head_qw',
  'rig_x', 'rig_y', 'rig_z', 'rig_pitch', 'rig_yaw', 'rig_roll',
  'track_s', 'section', 'train_speed', 'g_normal', 'g_lateral', 'g_long',
  'dots_mode', 'dot_speed', 'dots_drawn', 'dt',
].join(',');

const P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ');
const R2D = 180 / Math.PI;

export function toCSV(rows) {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `${keys.join(',')}\n${rows.map((r) => keys.map((k) => esc(r[k])).join(',')).join('\n')}\n`;
}

export function download(name, text, type = 'text/csv') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

export function createLog() {
  let t0 = 0, frameNo = 0;
  const data = { frames: [], events: [], meta: {} };
  const now = () => (performance.now() - t0) / 1000;
  return {
    data,
    running: false,
    start(meta) {
      t0 = performance.now();
      frameNo = 0;
      data.frames = [];
      data.events = [];
      data.meta = { startUtc: new Date().toISOString(), userAgent: navigator.userAgent, ...meta };
      this.running = true;
      this.event('start');
    },
    stop(reason) {
      if (!this.running) return;
      this.event('end', reason);
      data.meta.endUtc = new Date().toISOString();
      data.meta.endReason = reason;
      data.meta.duration_s = +now().toFixed(3);
      data.meta.frames = frameNo;
      data.meta.meanFps = frameNo / Math.max(1e-3, now());
      this.running = false;
      try {
        localStorage.setItem('comet_last_session', JSON.stringify({ meta: data.meta, events: data.events }));
      } catch { /* storage full or off */ }
    },
    event(name, info = '') {
      if (!this.running && name !== 'start') return;
      data.events.push({ t: now().toFixed(4), utc: new Date().toISOString(), event: name, info });
    },
    frame({ phase, presenting, camera, rig, ride, dots, dotSpeed, dt }) {
      if (!this.running) return;
      frameNo++;
      camera.getWorldPosition(P);
      camera.getWorldQuaternion(Q);
      E.setFromQuaternion(rig.quaternion);
      const s = ride.state;
      data.frames.push([
        now().toFixed(4), frameNo, phase, presenting ? 1 : 0,
        P.x.toFixed(4), P.y.toFixed(4), P.z.toFixed(4), Q.x.toFixed(5), Q.y.toFixed(5), Q.z.toFixed(5), Q.w.toFixed(5),
        rig.position.x.toFixed(3), rig.position.y.toFixed(3), rig.position.z.toFixed(3),
        (E.x * R2D).toFixed(2), (E.y * R2D).toFixed(2), (E.z * R2D).toFixed(2),
        phase === 'ride' ? s.s.toFixed(2) : '', phase === 'ride' ? s.section : '', phase === 'ride' ? s.v.toFixed(3) : '',
        phase === 'ride' ? (s.gNormal ?? 0).toFixed(3) : '', phase === 'ride' ? (s.gLateral ?? 0).toFixed(3) : '',
        phase === 'ride' ? (s.gLong ?? 0).toFixed(3) : '',
        dots.mode, dots.mode === 'off' ? '' : dots.mode === 'static' ? '0' : dotSpeed.toFixed(3), dots.drawn ? 1 : 0, dt.toFixed(5),
      ].join(','));
    },
    framesCSV: () => `${FRAME_HEADER}\n${data.frames.join('\n')}\n`,
    eventsCSV: () => toCSV(data.events),
    now,
  };
}
