// The experimenter's panel: participant, session and condition before the ride; the SSQ before and after; downloads.
// Opened from the start screen, and again by itself when a session ends.
import { SSQ_ITEMS, SSQ_TEXT, SSQ_SUB, scoreSSQ, ssqColumn } from './ssq.js';
import { toCSV, download } from './log.js';

const UI = {
  study: ['Study', '实验', 'Étude'],
  heading: ['Study session', '实验设置', 'Séance d’étude'],
  pid: ['Participant ID', '被试 ID', 'ID du participant'],
  session: ['Session', '第几次', 'Séance'],
  mid: ['Dots during the ride', '开车时的 dots', 'Points pendant le tour'],
  pre: ['Pre-adaptation (20 s, on black)', '预适应（黑底 20 秒）', 'Pré-adaptation (20 s, fond noir)'],
  modes: {
    off: ['Off', '无', 'Aucun'], approach: ['Approaching, full', '靠近，全视野', 'Approchants, plein champ'],
    peripheral: ['Approaching, peripheral', '靠近，外周', 'Approchants, périphérie'], recede: ['Receding', '远离', 'S’éloignant'],
    none: ['Fixation only', '只有注视十字', 'Fixation seule'], static: ['Static dots', '静止 dots', 'Points statiques'],
  },
  how: ['Fill in the pre-test, then press Ride in VR (or Ride it). B/Y on a controller, or Esc / E, ends the session. Take the headset off, fill in the post-test, then download.',
    '先填前测，再点 Ride in VR（或 Ride it）。手柄 B/Y 键或键盘 Esc / E 结束本次 session。摘下头显后填后测，再下载数据。',
    'Remplissez le pré-test, puis appuyez sur Ride in VR (ou Ride it). B/Y sur une manette, ou Échap / E, termine la séance. Retirez le casque, remplissez le post-test, puis téléchargez.'],
  last: ['Last session', '上次 session', 'Dernière séance'],
  none: ['No session yet', '还没有 session', 'Aucune séance'],
  dlSSQ: ['SSQ (.csv)', 'SSQ (.csv)', 'SSQ (.csv)'],
  dlFrames: ['Frames (.csv)', '逐帧数据 (.csv)', 'Images (.csv)'],
  dlEvents: ['Events (.csv)', '事件 (.csv)', 'Événements (.csv)'],
  dlAll: ['Everything (.json)', '全部 (.json)', 'Tout (.json)'],
  close: ['Close', '关闭', 'Fermer'],
  dataNote: ['Data stay in this browser until downloaded.', '数据只保存在这个浏览器里，请记得下载。', 'Les données restent dans ce navigateur jusqu’au téléchargement.'],
};
const LANGS = ['en', 'zh', 'fr'];

const CSS = `
#study{position:fixed;inset:0;z-index:30;overflow:auto;background:#0d1117f2;color:#e6edf3;font:14px/1.45 system-ui,"Noto Sans CJK SC","Microsoft YaHei",sans-serif;padding:20px calc(16px + var(--safe-r)) 40px calc(16px + var(--safe-l));-webkit-user-select:text;user-select:text;touch-action:auto}
#study .wrap{max-width:1100px;margin:0 auto}
#study h2{font-size:20px;margin:0 0 10px}#study h3{font-size:16px;margin:0 0 6px}
#study .bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:12px}
#study .row{display:flex;flex-wrap:wrap;gap:12px;margin:0 0 12px}
#study label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#9aa6b2}
#study input[type=text],#study select{font:inherit;color:#e6edf3;background:#161b22;border:1px solid #30363d;border-radius:6px;padding:6px 8px;min-width:150px}
#study button{font:inherit;color:#fff;background:#2f6feb;border-radius:6px;padding:7px 12px}
#study button.sec{background:#30363d}
#study .card{background:#161b22;border:1px solid #30363d;border-radius:10px;padding:12px;margin:0 0 12px}
#study .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:12px}
#study table{width:100%;border-collapse:collapse}
#study th{font-size:11px;color:#9aa6b2;font-weight:500;white-space:pre-line;padding:3px 2px;border-bottom:1px solid #30363d}
#study td{padding:2px 4px;border-bottom:1px solid #21262d}#study td.o{text-align:center}
#study td.o input{width:18px;height:18px}
#study .score{margin-top:8px;padding:6px 8px;border-radius:6px;background:#11202b;color:#bfe4f7;white-space:pre-wrap}
#study .note{white-space:pre-line;font-size:12px;color:#9aa6b2}
#studyOpen{color:#fff;background:#10305cb3;border-radius:40px;padding:9px 16px;font-size:14px;font-weight:700;margin-top:6px}
`;

export function createPanel({ study }) {
  let lang = (() => { try { return localStorage.getItem('comet_lang') || 'en'; } catch { return 'en'; } })();
  if (!LANGS.includes(lang)) lang = 'en';
  const t = (entry) => entry[LANGS.indexOf(lang)];
  const answers = { pre: Array(16).fill(null), post: Array(16).fill(null) };
  const filled = { pre: '', post: '' };

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement('section');
  root.id = 'study';
  root.hidden = true;
  root.setAttribute('aria-label', 'Study');
  document.body.appendChild(root);

  const opener = document.createElement('button');
  opener.id = 'studyOpen';
  opener.type = 'button';
  document.querySelector('#marquee .hint')?.after(opener);
  opener.addEventListener('click', () => open());

  const options = (list, value) => list.map((k) => `<option value="${k}"${k === value ? ' selected' : ''}>${t(UI.modes[k])}</option>`).join('');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function ssqTable(which) {
    const L = SSQ_TEXT[lang];
    const head = ['#', L.symptom, ...L.levels.map((l, v) => `${v}\n${l}`)].map((h) => `<th>${esc(h)}</th>`).join('');
    const rows = SSQ_ITEMS.map((item, i) => `<tr><td>${i + 1}</td><td>${esc(item[lang])}</td>${[0, 1, 2, 3].map((v) =>
      `<td class="o"><input type="radio" name="ssq_${which}_${i}" value="${v}"${answers[which][i] === v ? ' checked' : ''} aria-label="${esc(item[lang])}: ${v} ${esc(L.levels[v])}"></td>`).join('')}</tr>`).join('');
    return `<div class="card"><h3>${esc(which === 'pre' ? L.pre : L.post)}</h3><table><tr>${head}</tr>${rows}</table>
      <div class="score" id="score_${which}"></div><button type="button" class="sec" data-clear="${which}">${esc(L.clear)}</button></div>`;
  }
  function scoreText(which) {
    const s = scoreSSQ(answers[which]), L = SSQ_TEXT[lang], sub = SSQ_SUB[lang];
    return `${L.answered} ${s.answered}/16${s.complete ? '' : ` (${L.incomplete})`}\n` +
      `${sub[0]} N = ${s.N.toFixed(2)}   ${sub[1]} O = ${s.O.toFixed(2)}   ${sub[2]} D = ${s.D.toFixed(2)}   ${sub[3]} TS = ${s.TS.toFixed(2)}`;
  }
  function lastText() {
    const m = study.log.data.meta;
    if (!m.startUtc) return t(UI.none);
    return `${t(UI.last)}: ${m.participant || '–'} S${m.session} · ride=${m.condition_ride} pre=${m.condition_pre} · ` +
      `${m.startUtc}${m.endReason ? ` · ${m.duration_s} s · ${m.endReason} · ${Math.round(m.meanFps)} fps` : ''} · ${study.log.data.frames.length} frames`;
  }

  function render() {
    const L = SSQ_TEXT[lang], c = study.cond;
    opener.textContent = t(UI.study);
    root.innerHTML = `<div class="wrap">
      <div class="bar"><h2>${t(UI.heading)}</h2><div class="row" style="margin:0">
        <select id="stLang">${LANGS.map((k) => `<option value="${k}"${k === lang ? ' selected' : ''}>${SSQ_TEXT[k].name}</option>`).join('')}</select>
        <button type="button" id="stClose">${t(UI.close)}</button></div></div>
      <div class="card"><div class="row">
        <label>${t(UI.pid)}<input type="text" id="stPid" value="${esc(c.pid)}"></label>
        <label>${t(UI.session)}<input type="text" id="stSess" value="${esc(c.session)}"></label>
        <label>${t(UI.mid)}<select id="stMid">${options(['off', 'approach', 'peripheral', 'recede'], c.mid)}</select></label>
        <label>${t(UI.pre)}<select id="stPre">${options(['off', 'none', 'static', 'approach', 'recede'], c.pre)}</select></label>
      </div><div class="note">${t(UI.how)}\n${esc(lastText())}</div></div>
      <div class="card"><h3>${esc(L.title)}</h3><div class="note">${esc(L.instr)}\n${esc(L.source)}\nN = 9.54 × ΣN, O = 7.58 × ΣO, D = 13.92 × ΣD, TS = 3.74 × (ΣN + ΣO + ΣD)</div></div>
      <div class="grid">${ssqTable('pre')}${ssqTable('post')}</div>
      <div class="note" style="margin:-4px 0 12px">${esc(L.notes.join('\n'))}</div>
      <div class="card"><div class="row" style="margin:0 0 6px">
        <button type="button" id="dlSSQ">${t(UI.dlSSQ)}</button>
        <button type="button" class="sec" id="dlFrames">${t(UI.dlFrames)}</button>
        <button type="button" class="sec" id="dlEvents">${t(UI.dlEvents)}</button>
        <button type="button" class="sec" id="dlAll">${t(UI.dlAll)}</button>
      </div><div class="note">${t(UI.dataNote)}</div></div></div>`;
    for (const w of ['pre', 'post']) root.querySelector(`#score_${w}`).textContent = scoreText(w);
  }

  root.addEventListener('change', (e) => {
    const el = e.target;
    const m = /^ssq_(pre|post)_(\d+)$/.exec(el.name ?? '');
    if (m) {
      answers[m[1]][+m[2]] = +el.value;
      filled[m[1]] = new Date().toISOString();
      root.querySelector(`#score_${m[1]}`).textContent = scoreText(m[1]);
      return;
    }
    if (el.id === 'stLang') {
      lang = el.value;
      try { localStorage.setItem('comet_lang', lang); } catch { /* not kept */ }
      render();
    } else if (el.id === 'stMid') study.cond.mid = el.value;
    else if (el.id === 'stPre') study.cond.pre = el.value;
  });
  root.addEventListener('input', (e) => {
    if (e.target.id === 'stPid') study.cond.pid = e.target.value.slice(0, 40);
    if (e.target.id === 'stSess') study.cond.session = e.target.value.slice(0, 10);
  });
  root.addEventListener('click', (e) => {
    const el = e.target;
    if (el.dataset?.clear) {
      answers[el.dataset.clear].fill(null);
      filled[el.dataset.clear] = '';
      render();
    } else if (el.id === 'stClose') close();
    else if (el.id === 'dlSSQ') download(`${base()}_ssq.csv`, `﻿${toCSV(ssqRows())}`);
    else if (el.id === 'dlFrames') download(`${base()}_frames.csv`, study.log.framesCSV());
    else if (el.id === 'dlEvents') download(`${base()}_events.csv`, study.log.eventsCSV());
    else if (el.id === 'dlAll') {
      download(`${base()}_all.json`, JSON.stringify({
        exportedUtc: new Date().toISOString(), session: study.log.data.meta,
        ssq: { pre: { ...scoreSSQ(answers.pre), items: answers.pre, filledUtc: filled.pre }, post: { ...scoreSSQ(answers.post), items: answers.post, filledUtc: filled.post }, language: lang },
        events: study.log.data.events,
      }, null, 2), 'application/json');
    }
  });

  function base() {
    const m = study.log.data.meta, c = study.cond;
    const stamp = (m.startUtc || new Date().toISOString()).replace(/[:.]/g, '-');
    const id = (m.participant ?? c.pid) || 'anon';
    return `${id}_S${m.session ?? c.session}_${m.condition_pre ?? c.pre}-${m.condition_ride ?? c.mid}_${stamp}`.replace(/[^\w.-]+/g, '_');
  }
  function ssqRows() {
    const m = study.log.data.meta, c = study.cond;
    return ['pre', 'post'].map((tp) => {
      const s = scoreSSQ(answers[tp]);
      const row = {
        participant: m.participant ?? c.pid, session: m.session ?? c.session, condition_pre: m.condition_pre ?? c.pre,
        condition_ride: m.condition_ride ?? c.mid, timepoint: tp, ssq_language: lang, filled_utc: filled[tp], answered: s.answered,
      };
      SSQ_ITEMS.forEach((_, i) => { row[ssqColumn(i)] = answers[tp][i] ?? ''; });
      return Object.assign(row, { N_raw: s.N_raw, O_raw: s.O_raw, D_raw: s.D_raw, N: s.N, O: s.O, D: s.D, TS: s.TS });
    });
  }

  function open() { render(); root.hidden = false; }
  function close() { root.hidden = true; }
  render();
  return { open, close, get isOpen() { return !root.hidden; }, ssq: () => ({ pre: [...answers.pre], post: [...answers.post] }) };
}
