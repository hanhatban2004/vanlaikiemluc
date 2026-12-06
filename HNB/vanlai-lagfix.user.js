// ==UserScript==
// @name         HNB - Fix Lag · Vân Lai Kiếm Lục
// @namespace    https://lemoncode.ai/
// @version      1.0.0
// @description  Giảm lag: ẩn hiệu ứng kỹ năng, ẩn số sát thương, tắt rung màn hình, giới hạn FPS, hạ độ phân giải render. Giao diện gaming HUD.
// @author       Lemon Code
// @match        https://vanlai.dinkdinh.com/*
// @match        http://vanlai.dinkdinh.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window.__lemonLag) return;
  window.__lemonLag = true;

  /* ------------------------------------------------------------------ *
   * 0. Mở khoá dữ liệu game (bundle chỉ gắn __world khi host là localhost).
   * ------------------------------------------------------------------ */
  // Dấu dùng chung với các script khác của Lemon để không chồng nhau.
  const SHIM_NATIVE = '__lemonIncludesNative';
  const nativeIncludes = Array.prototype.includes[SHIM_NATIVE] || Array.prototype.includes;
  const shim = function (value, ...rest) {
    if (
      this && this.length === 3 &&
      this[0] === 'localhost' && this[1] === '127.0.0.1' &&
      value === location.hostname
    ) return true;
    return nativeIncludes.call(this, value, ...rest);
  };
  shim[SHIM_NATIVE] = nativeIncludes;
  Array.prototype.includes = shim;
  const unpatch = () => {
    if (Array.prototype.includes !== shim) return;
    Array.prototype.includes = nativeIncludes;
  };

  /* ------------------------------------------------------------------ *
   * 1. Cài đặt
   * ------------------------------------------------------------------ */
  const KEY = 'lemon.vanlai.lagfix.v1';
  const DEFAULTS = {
    on: true,
    fx: true,        // hiệu ứng kỹ năng / nổ / vệt chém
    dmg: true,       // số sát thương, chữ nổi
    shake: true,     // rung màn hình, khựng hình, slow-mo
    shadow: true,    // bóng đổ dưới nhân vật
    decor: true,     // trang trí nền (đom đóm, cỏ, hoa)
    fps: 0,          // 0 = không giới hạn, 30 / 45 / 60
    res: 1,          // 1 / 0.75 / 0.66 độ phân giải render
    open: true,
    left: null,
    top: null,
    fabLeft: null,
    fabTop: null
  };
  const S = Object.assign({}, DEFAULTS);

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const o = JSON.parse(raw);
      for (const k of Object.keys(DEFAULTS)) if (k in o) S[k] = o[k];
    } catch (e) { }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
  }
  load();

  const RT = {
    fx: null,            // world.fx đang được vá
    orig: Object.create(null),
    shadowOn: null,      // trạng thái visible gốc của world.shadows
    shadowRef: null,
    decorRef: null,
    resApplied: 1,
    fpsSet: 0,
    nets: 0,
    err: '',
    logs: [],
    lastStatus: ''
  };

  /* ------------------------------------------------------------------ *
   * 2. Tiện ích
   * ------------------------------------------------------------------ */
  const cur = () => window.__world || null;
  const app = () => window.__app || null;
  const noop = function () { };

  function log(msg) {
    RT.logs.push({ t: Date.now(), msg: String(msg) });
    if (RT.logs.length > 40) RT.logs.shift();
    try { console.log('[HNB Lag]', msg); } catch (e) { }
  }

  /* ------------------------------------------------------------------ *
   * 3. Vá hiệu ứng
   * ------------------------------------------------------------------ */
  // Nhóm hiệu ứng hình ảnh thuần (không trả về giá trị mà game cần).
  const FX_LIST = [
    'burst', 'spray', 'trail', 'shock', 'impact', 'slash', 'lightning', 'ring',
    'spark', 'dust', 'glow', 'partyAura', 'castFlash', 'charge',
    'levelUp', 'ghost', 'afterimage'
  ];
  const TEXT_LIST = ['number', 'popup', 'pop'];
  const SHAKE_LIST = ['shake', 'hitStop', 'slowmo'];
  // Không vá fx.shadow / fx.glowSprite: chúng trả về object mà game dùng tiếp.
  // Bóng đổ được ẩn bằng cách ẩn cả lớp chứa (world.shadows).
  const ALL_LIST = FX_LIST.concat(TEXT_LIST, SHAKE_LIST);

  function blocked(name) {
    if (TEXT_LIST.indexOf(name) >= 0) return !!S.on && !!S.dmg;
    if (SHAKE_LIST.indexOf(name) >= 0) return !!S.on && !!S.shake;
    return !!S.on && !!S.fx;
  }

  function patchFx() {
    const w = cur();
    const fx = w && w.fx;
    if (!fx) return;
    if (RT.fx !== fx) { RT.fx = fx; RT.orig = Object.create(null); }
    for (const name of ALL_LIST) {
      if (typeof fx[name] !== 'function') continue;
      if (!(name in RT.orig)) {
        RT.orig[name] = {
          own: Object.prototype.hasOwnProperty.call(fx, name),
          val: fx[name]
        };
      }
      const o = RT.orig[name];
      if (blocked(name)) {
        if (fx[name] !== noop) fx[name] = noop;
      } else if (fx[name] !== o.val) {
        fx[name] = o.val;
      }
    }
  }

  function applyShadow() {
    const w = cur();
    const sh = w && w.shadows;
    if (!sh) return;
    if (RT.shadowRef !== sh) { RT.shadowRef = sh; RT.shadowOn = sh.visible; }
    const hide = !!S.on && !!S.shadow;
    if (hide) {
      if (sh.visible) sh.visible = false;
    } else if (RT.shadowOn !== false) {
      if (!sh.visible) sh.visible = true;
    }
  }

  const decorOrig = new WeakMap();
  function applyDecor() {
    const w = cur();
    if (!w) return;
    const hide = !!S.on && !!S.decor;
    const targets = [];
    if (w.decor && w.decor.visible !== undefined) targets.push(w.decor);
    if (Array.isArray(w.motes)) for (const m of w.motes) {
      if (m && m.visible !== undefined) targets.push(m);
      else if (m && m.spr && m.spr.visible !== undefined) targets.push(m.spr);
      else if (m && m.gfx && m.gfx.visible !== undefined) targets.push(m.gfx);
    }
    for (const t of targets) {
      if (!decorOrig.has(t)) decorOrig.set(t, t.visible);
      if (hide) { if (t.visible) t.visible = false; }
      else { const o = decorOrig.get(t); if (t.visible !== o) t.visible = o; }
    }
  }

  function applyFps() {
    const a = app();
    const ticker = a && a.ticker;
    if (!ticker) return;
    const applied = S.on ? (Number(S.fps) || 0) : 0;
    if (RT.fpsSet === applied) return;
    try {
      // Pixi v8: maxFPS = 0 nghĩa là không giới hạn.
      if ('maxFPS' in ticker) {
        ticker.maxFPS = applied;
        RT.fpsSet = applied;
      }
    } catch (e) { }
  }

  function applyRes() {
    const a = app();
    const r = a && a.renderer;
    if (!r) return;
    const want = S.on ? (Number(S.res) || 1) : 1;
    if (Math.abs((r.resolution || 1) - want) < 0.01) { RT.resApplied = want; return; }
    try {
      r.resize(r.width, r.height, want);
      RT.resApplied = want;
    } catch (e) { RT.err = e.message; }
  }

  function applyAll() {
    try { patchFx(); } catch (e) { RT.err = e.message; }
    try { applyShadow(); } catch (e) { RT.err = e.message; }
    try { applyDecor(); } catch (e) { RT.err = e.message; }
    try { applyFps(); } catch (e) { RT.err = e.message; }
    try { applyRes(); } catch (e) { RT.err = e.message; }
  }

  /* ------------------------------------------------------------------ *
   * 4. Đo FPS thật của trình duyệt (không phụ thuộc game)
   * ------------------------------------------------------------------ */
  // Đếm số lần renderer thật sự vẽ (đúng cả khi bị giới hạn FPS),
  // không có renderer thì lấy nhịp requestAnimationFrame.
  let renders = 0, rafFrames = 0, fpsT0 = performance.now();
  function wrapRender() {
    const r = app() && app().renderer;
    if (!r || typeof r.render !== 'function' || r.__lemonWrapped) return;
    const orig = r.render.bind(r);
    r.render = function () { renders++; return orig.apply(null, arguments); };
    r.__lemonWrapped = true;
  }
  function fpsMeter() {
    wrapRender();
    const loop = () => {
      rafFrames++;
      const now = performance.now();
      if (now - fpsT0 >= 500) {
        const secs = (now - fpsT0) / 1000;
        RT.fpsNow = Math.round((renders || rafFrames) / secs);
        renders = 0; rafFrames = 0; fpsT0 = now;
        wrapRender();
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------ *
   * 5. Giao diện gaming HUD
   * ------------------------------------------------------------------ */
  const CSS = `
    :host{all:initial}
    *{box-sizing:border-box;font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif}
    .panel{
      position:fixed;right:14px;top:64px;width:322px;max-height:calc(100vh - 90px);
      display:flex;flex-direction:column;
      color:#dbe7ff;background:
        radial-gradient(120% 90% at 100% 0%,rgba(56,248,200,.10),transparent 55%),
        radial-gradient(120% 90% at 0% 100%,rgba(124,92,255,.12),transparent 55%),
        linear-gradient(160deg,rgba(9,14,26,.975),rgba(6,10,20,.985));
      border:1px solid rgba(56,248,200,.26);
      border-radius:14px;
      box-shadow:0 0 0 1px rgba(8,12,22,.9),0 18px 50px rgba(0,0,0,.6),0 0 26px rgba(56,248,200,.10);
      clip-path:polygon(14px 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%,0 14px);
      pointer-events:auto;overflow:hidden;
      animation:hudIn .2s cubic-bezier(.2,1.1,.3,1);
    }
    @keyframes hudIn{from{opacity:0;transform:translateY(-8px) scale(.98)}to{opacity:1;transform:none}}
    .panel::before{
      content:"";position:absolute;inset:0;pointer-events:none;
      background:repeating-linear-gradient(0deg,rgba(255,255,255,.028) 0 1px,transparent 1px 3px);
      mix-blend-mode:overlay;opacity:.7;
    }
    .head{
      position:relative;display:flex;align-items:center;gap:9px;padding:12px 12px 11px;
      border-bottom:1px solid rgba(56,248,200,.16);
      background:linear-gradient(90deg,rgba(56,248,200,.12),rgba(124,92,255,.10));
      cursor:grab;user-select:none;
    }
    .head:active{cursor:grabbing}
    .logo{
      width:30px;height:30px;flex:0 0 30px;display:grid;place-items:center;
      border-radius:9px;background:linear-gradient(145deg,#38f8c8,#0ea5a5 55%,#7c5cff);
      box-shadow:0 0 14px rgba(56,248,200,.45),inset 0 0 8px rgba(255,255,255,.35);
    }
    .logo svg{width:17px;height:17px;display:block}
    .brand{display:flex;flex-direction:column;line-height:1.12;min-width:0}
    .brand b{font-size:12.5px;letter-spacing:.16em;color:#eafff9;text-transform:uppercase}
    .brand span{font-size:9.5px;letter-spacing:.16em;color:#6f8fae;text-transform:uppercase}
    .grow{flex:1}
    .fps{
      display:flex;align-items:baseline;gap:3px;padding:4px 8px;border-radius:8px;
      background:rgba(4,8,14,.7);border:1px solid rgba(56,248,200,.28);
      font-variant-numeric:tabular-nums;
    }
    .fps b{font-size:15px;font-weight:800;color:#38f8c8;text-shadow:0 0 10px rgba(56,248,200,.6)}
    .fps i{font-style:normal;font-size:8.5px;letter-spacing:.12em;color:#6f8fae}
    .ib{width:24px;height:24px;flex:0 0 24px;border:1px solid rgba(120,160,200,.25);background:rgba(10,18,30,.8);
      color:#9fb6d4;border-radius:7px;cursor:pointer;font-size:14px;line-height:1;transition:.15s}
    .ib:hover{color:#38f8c8;border-color:rgba(56,248,200,.55);box-shadow:0 0 10px rgba(56,248,200,.25)}
    .body{padding:11px 12px 12px;overflow:auto;display:flex;flex-direction:column;gap:11px;
      scrollbar-width:thin;scrollbar-color:rgba(56,248,200,.35) transparent}
    .body::-webkit-scrollbar{width:6px}
    .body::-webkit-scrollbar-thumb{background:rgba(56,248,200,.35);border-radius:4px}
    .sect{font-size:9px;letter-spacing:.2em;color:#5d7f9e;text-transform:uppercase;display:flex;align-items:center;gap:7px}
    .sect::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,rgba(56,248,200,.3),transparent)}
    .master{
      position:relative;display:flex;align-items:center;gap:11px;padding:11px 12px;border-radius:11px;
      background:linear-gradient(100deg,rgba(56,248,200,.14),rgba(124,92,255,.12));
      border:1px solid rgba(56,248,200,.30);cursor:pointer;transition:.18s;
    }
    .master:hover{border-color:rgba(56,248,200,.6);box-shadow:0 0 18px rgba(56,248,200,.16)}
    .master.off{opacity:.72}
    .master.off .rings::before,.master.off .rings::after{animation-play-state:paused;opacity:.3}
    .master.off .rings b{color:#7f94a8}
    .master .txt{flex:1;display:flex;flex-direction:column;gap:2px}
    .master .txt b{font-size:13px;letter-spacing:.06em;color:#eafff9}
    .master .txt span{font-size:10px;color:#7fa0bd}
    .rings{position:relative;width:38px;height:38px;flex:0 0 38px;display:grid;place-items:center}
    .rings::before{content:"";position:absolute;inset:0;border-radius:50%;border:1px dashed rgba(56,248,200,.5);animation:spin 9s linear infinite}
    .rings::after{content:"";position:absolute;inset:6px;border-radius:50%;border:1px solid rgba(124,92,255,.5);animation:spin 6s linear infinite reverse}
    @keyframes spin{to{transform:rotate(360deg)}}
    .rings b{position:relative;font-size:10px;letter-spacing:.06em;color:#38f8c8}
    .rows{display:flex;flex-direction:column;gap:2px}
    .row{display:flex;align-items:center;gap:10px;padding:8px 9px;border-radius:9px;transition:.15s}
    .row:hover{background:rgba(56,248,200,.05)}
    .row .lab{flex:1;display:flex;flex-direction:column;gap:1px;min-width:0}
    .row .lab b{font-size:11.5px;font-weight:600;color:#d7e6f8}
    .row .lab span{font-size:9.5px;color:#6d8aa6}
    .row.off .lab b{color:#8fa6bd}
    .sw{position:relative;width:42px;height:22px;flex:0 0 42px;border-radius:999px;cursor:pointer;
      background:rgba(120,150,180,.18);border:1px solid rgba(130,165,200,.25);transition:.2s}
    .sw::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;
      background:linear-gradient(145deg,#e6f3ff,#9db4cc);transition:.2s}
    .sw.on{background:linear-gradient(90deg,rgba(56,248,200,.9),rgba(14,165,165,.9));
      border-color:rgba(56,248,200,.9);box-shadow:0 0 12px rgba(56,248,200,.45)}
    .sw.on::after{left:22px;background:#04121a;box-shadow:0 0 8px rgba(56,248,200,.9)}
    .chips{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
    .chip{padding:7px 4px;border-radius:8px;font-size:10px;letter-spacing:.05em;cursor:pointer;text-align:center;
      color:#9fbad2;background:rgba(12,20,34,.9);border:1px solid rgba(120,160,200,.22);transition:.15s}
    .chip:hover{color:#eafff9;border-color:rgba(56,248,200,.55)}
    .chip.hot{color:#04121a;font-weight:700;background:linear-gradient(100deg,#38f8c8,#0ea5a5);border-color:transparent;
      box-shadow:0 0 14px rgba(56,248,200,.35)}
    .seg{display:flex;gap:4px;padding:3px;border-radius:9px;background:rgba(6,11,20,.9);border:1px solid rgba(120,160,200,.18)}
    .seg button{flex:1;padding:6px 0;border:0;border-radius:6px;background:transparent;color:#8ba6bf;font-size:10.5px;cursor:pointer;transition:.15s}
    .seg button:hover{color:#eafff9}
    .seg button.on{background:linear-gradient(100deg,rgba(56,248,200,.22),rgba(124,92,255,.22));color:#38f8c8;
      box-shadow:inset 0 0 0 1px rgba(56,248,200,.4)}
    .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
    .stat{padding:8px 6px;border-radius:9px;text-align:center;background:rgba(8,14,24,.9);border:1px solid rgba(120,160,200,.16)}
    .stat b{display:block;font-size:14px;color:#38f8c8;font-variant-numeric:tabular-nums}
    .stat span{font-size:8.5px;letter-spacing:.12em;color:#5d7f9e;text-transform:uppercase}
    .foot{display:flex;justify-content:space-between;align-items:center;padding:7px 12px;
      border-top:1px solid rgba(56,248,200,.14);background:rgba(4,8,14,.65);font-size:9px;color:#5d7f9e;letter-spacing:.08em}
    .foot b{color:#38f8c8}
    .fab{
      position:fixed;right:14px;bottom:18px;width:58px;height:58px;border-radius:50%;pointer-events:auto;cursor:pointer;
      display:grid;place-items:center;background:linear-gradient(150deg,#0b2f2c,#07121c 60%,#1a1340);
      border:1px solid rgba(56,248,200,.55);box-shadow:0 0 22px rgba(56,248,200,.28),0 10px 24px rgba(0,0,0,.55);
      transition:transform .15s,box-shadow .15s;touch-action:none;
    }
    .fab:hover{transform:translateY(-1px) scale(1.04);box-shadow:0 0 30px rgba(56,248,200,.45)}
    .fab svg{width:24px;height:24px;filter:drop-shadow(0 0 6px rgba(56,248,200,.8))}
    .fab .f{position:absolute;bottom:5px;font-size:8px;letter-spacing:.08em;color:#38f8c8;font-variant-numeric:tabular-nums}
    .fab .dot{position:absolute;top:6px;right:6px;width:7px;height:7px;border-radius:50%;background:#38f8c8;
      box-shadow:0 0 8px #38f8c8;animation:pulse 1.6s ease-in-out infinite}
    @keyframes pulse{0%,100%{opacity:1}50%{opacity:.35}}
    .hide{display:none!important}
    @media (max-width:520px){
      .panel{left:6px!important;right:6px!important;width:auto;top:52px;max-height:calc(100vh - 76px)}
    }
  `;

  const BOLT = '<svg viewBox="0 0 24 24" fill="none"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" fill="#04121a" stroke="#38f8c8" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  const LOGO = '<svg viewBox="0 0 24 24" fill="none"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" fill="#04121a" stroke="#0b2f2c" stroke-width="1.2" stroke-linejoin="round"/></svg>';

  let host = null, root = null, panel = null, fab = null;
  let elFps = null, elState = null, elKilled = null, elLimit = null, elMaster = null;
  const binders = [];

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function refresh() {
    for (const fn of binders) { try { fn(); } catch (e) { } }
    if (elFps) elFps.textContent = (RT.fpsNow || 0);
    if (elState) elState.textContent = S.on ? 'ON' : 'OFF';
    if (elMaster) elMaster.classList.toggle('off', !S.on);
    avoidOthers();
    if (elLimit) elLimit.textContent = S.on && S.fps ? (S.fps + ' FPS') : 'Không';
    if (elKilled) {
      let n = 0;
      if (S.on && S.fx) n += FX_LIST.length;
      if (S.on && S.dmg) n += TEXT_LIST.length;
      if (S.on && S.shake) n += SHAKE_LIST.length;
      elKilled.textContent = String(n);
    }
  }

  function mkSwitch(label, hint, get, set) {
    const row = el('div', 'row');
    const lab = el('div', 'lab');
    lab.appendChild(el('b', '', label));
    if (hint) lab.appendChild(el('span', '', hint));
    const sw = el('div', 'sw');
    const paint = () => {
      const v = !!get();
      sw.classList.toggle('on', v);
      row.classList.toggle('off', !v);
    };
    sw.addEventListener('click', () => { set(!get()); save(); applyAll(); paint(); refresh(); });
    row.appendChild(lab); row.appendChild(sw);
    binders.push(paint);
    setTimeout(paint, 0);
    return row;
  }

  function mkSeg(options, get, set) {
    const wrap = el('div', 'seg');
    const btns = [];
    for (const o of options) {
      const b = el('button', '', o.label);
      b.addEventListener('click', () => { set(o.value); save(); applyAll(); refresh(); });
      btns.push({ b, v: o.value });
      wrap.appendChild(b);
    }
    const paint = () => {
      const v = get();
      for (const { b, v: bv } of btns) b.classList.toggle('on', String(bv) === String(v));
    };
    binders.push(paint);
    setTimeout(paint, 0);
    return wrap;
  }

  function dragify(node, handle, onEnd) {
    let on = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
    handle.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      on = true; moved = false;
      sx = e.clientX; sy = e.clientY;
      const r = node.getBoundingClientRect();
      ox = r.left; oy = r.top;
      try { handle.setPointerCapture && handle.setPointerCapture(e.pointerId); } catch (err) { }
    });
    handle.addEventListener('pointermove', e => {
      if (!on) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      moved = true;
      node.classList.add('drag');
      const x = Math.max(4, Math.min(window.innerWidth - node.offsetWidth - 4, ox + dx));
      const y = Math.max(4, Math.min(window.innerHeight - node.offsetHeight - 4, oy + dy));
      node.style.left = x + 'px'; node.style.top = y + 'px';
      node.style.right = 'auto'; node.style.bottom = 'auto';
    });
    const end = () => {
      if (!on) return;
      on = false;
      node.classList.remove('drag');
      if (moved && onEnd) { const r = node.getBoundingClientRect(); onEnd(r.left, r.top); }
      else if (!moved && node === fab) toggleOpen(true);
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  const OTHER_HOSTS = ['lemon-vanlai-host', 'lemon-quest-host'];

  // Bảng/bóng nổi của HNB chính và HNB Quest có thể đang mở cùng lúc:
  // dời sang trái để không chồng lên nhau.
  function avoidOthers() {
    let right = 14;
    for (const id of OTHER_HOSTS) {
      const h = document.getElementById(id);
      if (!h || !h.shadowRoot) continue;
      const box = h.shadowRoot.querySelector('.panel:not(.hide):not(.hidden)') ||
        h.shadowRoot.querySelector('.fab:not(.hide):not(.hidden)');
      if (!box) continue;
      const r = box.getBoundingClientRect();
      if (r.width < 40) continue;
      const need = Math.round(window.innerWidth - r.left + 10);
      if (need > right) right = need;
    }
    if (panel && S.left == null && panel.style.right !== right + 'px') panel.style.right = right + 'px';
    if (fab && S.fabLeft == null && fab.style.right !== right + 'px') fab.style.right = right + 'px';
  }

  function toggleOpen(v) {
    S.open = v == null ? !S.open : !!v;
    save();
    if (panel) panel.classList.toggle('hide', !S.open);
    if (fab) fab.classList.toggle('hide', S.open);
    refresh();
  }

  function preset(name) {
    if (name === 'max') {
      Object.assign(S, { on: true, fx: true, dmg: true, shake: true, shadow: true, decor: true, fps: 30, res: 0.75 });
    } else if (name === 'balanced') {
      Object.assign(S, { on: true, fx: true, dmg: true, shake: true, shadow: false, decor: false, fps: 45, res: 1 });
    } else {
      S.on = false;
    }
    save(); applyAll(); refresh(); markPresets();
    log('Chế độ: ' + (name === 'max' ? 'Tối đa FPS' : name === 'balanced' ? 'Cân bằng' : 'Tắt'));
  }

  let chipMax = null, chipBal = null;
  function markPresets() {
    if (!chipMax || !chipBal) return;
    const isMax = S.on && S.decor && S.fps === 30 && Math.abs(S.res - 0.75) < 0.01;
    const isBal = S.on && !S.decor && S.fps === 45 && Math.abs(S.res - 1) < 0.01;
    chipMax.classList.toggle('hot', isMax);
    chipBal.classList.toggle('hot', isBal);
  }

  function mkPanel() {
    host = document.createElement('div');
    host.id = 'hnb-lagfix-host';
    host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483600';
    root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = CSS;
    root.appendChild(style);

    panel = el('div', 'panel');
    if (!S.open) panel.classList.add('hide');
    if (S.left != null && S.top != null) {
      panel.style.left = Math.max(4, Math.min(S.left, window.innerWidth - 120)) + 'px';
      panel.style.top = Math.max(4, Math.min(S.top, window.innerHeight - 80)) + 'px';
      panel.style.right = 'auto';
    }

    /* --- đầu bảng --- */
    const head = el('div', 'head');
    const logo = el('div', 'logo'); logo.innerHTML = LOGO;
    const brand = el('div', 'brand');
    brand.appendChild(el('b', '', 'HNB · Fix Lag'));
    brand.appendChild(el('span', '', 'Tối ưu hiệu năng'));
    const fps = el('div', 'fps');
    elFps = el('b', '', '0');
    fps.appendChild(elFps); fps.appendChild(el('i', '', 'FPS'));
    const min = el('button', 'ib', '–');
    min.title = 'Ẩn bảng';
    min.addEventListener('click', () => toggleOpen(false));
    head.appendChild(logo); head.appendChild(brand); head.appendChild(el('div', 'grow'));
    head.appendChild(fps); head.appendChild(min);

    const body = el('div', 'body');

    /* --- công tắc tổng --- */
    const master = el('div', 'master'); elMaster = master;
    const rings = el('div', 'rings');
    elState = el('b', '', 'ON');
    rings.appendChild(elState);
    const mtext = el('div', 'txt');
    mtext.appendChild(el('b', '', 'TỐI ƯU HIỆU NĂNG'));
    mtext.appendChild(el('span', '', 'Bật/tắt toàn bộ thiết lập bên dưới'));
    master.appendChild(mtext); master.appendChild(rings);
    master.addEventListener('click', () => { S.on = !S.on; save(); applyAll(); refresh(); markPresets(); log(S.on ? 'Bật tối ưu' : 'Tắt tối ưu'); });
    body.appendChild(master);

    /* --- preset --- */
    body.appendChild(el('div', 'sect', 'Chế độ nhanh'));
    const chips = el('div', 'chips');
    chipMax = el('div', 'chip', 'TỐI ĐA FPS');
    chipBal = el('div', 'chip', 'CÂN BẰNG');
    const chipOff = el('div', 'chip', 'TẮT HẾT');
    chipMax.addEventListener('click', () => preset('max'));
    chipBal.addEventListener('click', () => preset('balanced'));
    chipOff.addEventListener('click', () => preset('off'));
    chips.appendChild(chipMax); chips.appendChild(chipBal); chips.appendChild(chipOff);
    body.appendChild(chips);
    markPresets();

    /* --- hiệu ứng --- */
    body.appendChild(el('div', 'sect', 'Hiệu ứng'));
    const rows = el('div', 'rows');
    rows.appendChild(mkSwitch('Ẩn hiệu ứng kỹ năng', 'Nổ, vệt chém, sét, hào quang, flash',
      () => S.on && S.fx, v => { S.fx = v; }));
    rows.appendChild(mkSwitch('Ẩn sát thương', 'Số sát thương và chữ nổi',
      () => S.on && S.dmg, v => { S.dmg = v; }));
    rows.appendChild(mkSwitch('Ẩn rung / khựng hình', 'Rung màn hình, hit-stop, slow-mo',
      () => S.on && S.shake, v => { S.shake = v; }));
    rows.appendChild(mkSwitch('Ẩn bóng đổ', 'Bóng dưới nhân vật và quái',
      () => S.on && S.shadow, v => { S.shadow = v; }));
    rows.appendChild(mkSwitch('Ẩn trang trí nền', 'Đom đóm, cỏ, hoa, vật trang trí',
      () => S.on && S.decor, v => { S.decor = v; }));
    body.appendChild(rows);

    /* --- đồ hoạ --- */
    body.appendChild(el('div', 'sect', 'Giới hạn FPS'));
    body.appendChild(mkSeg([
      { label: 'Tắt', value: 0 },
      { label: '30', value: 30 },
      { label: '45', value: 45 },
      { label: '60', value: 60 }
    ], () => (S.on ? S.fps : 0), v => { S.fps = v; }));

    body.appendChild(el('div', 'sect', 'Độ phân giải render'));
    body.appendChild(mkSeg([
      { label: '100%', value: 1 },
      { label: '75%', value: 0.75 },
      { label: '66%', value: 0.66 }
    ], () => (S.on ? S.res : 1), v => { S.res = v; }));

    /* --- thống kê --- */
    body.appendChild(el('div', 'sect', 'Trạng thái'));
    const stats = el('div', 'stats');
    const s1 = el('div', 'stat'); elFps2(s1);
    const s2 = el('div', 'stat'); elLimit = el('b', '', 'Không'); s2.appendChild(elLimit); s2.appendChild(el('span', '', 'giới hạn'));
    const s3 = el('div', 'stat'); elKilled = el('b', '', '0'); s3.appendChild(elKilled); s3.appendChild(el('span', '', 'đã tắt'));
    stats.appendChild(s1); stats.appendChild(s2); stats.appendChild(s3);
    body.appendChild(stats);

    function elFps2(parent) {
      const b = el('b', '', '0');
      parent.appendChild(b); parent.appendChild(el('span', '', 'fps'));
      binders.push(() => { b.textContent = String(RT.fpsNow || 0); });
    }

    const foot = el('footer', 'foot');
    foot.innerHTML = '<span>Lemon Code · <b>1.0.0</b></span><span>Ưu tiên mượt</span>';

    panel.appendChild(head);
    panel.appendChild(body);
    panel.appendChild(foot);
    root.appendChild(panel);

    /* --- bóng nổi --- */
    fab = el('div', 'fab');
    fab.title = 'HNB · Fix Lag (kéo để di chuyển)';
    fab.innerHTML = BOLT + '<span class="dot"></span><span class="f">FPS</span>';
    fab.style.pointerEvents = 'auto';
    if (S.fabLeft != null && S.fabTop != null) {
      fab.style.left = S.fabLeft + 'px'; fab.style.top = S.fabTop + 'px';
      fab.style.right = 'auto'; fab.style.bottom = 'auto';
    }
    if (S.open) fab.classList.add('hide');
    root.appendChild(fab);

    dragify(panel, head, (x, y) => { S.left = Math.round(x); S.top = Math.round(y); save(); });
    dragify(fab, fab, (x, y) => { S.fabLeft = Math.round(x); S.fabTop = Math.round(y); save(); });

    document.documentElement.appendChild(host);
  }

  /* ------------------------------------------------------------------ *
   * 6. Khởi động
   * ------------------------------------------------------------------ */
  function mount() {
    if (!document.body) return false;
    try { mkPanel(); return true; } catch (e) {
      RT.err = e.message;
      try { console.error('[HNB Lag] Không tạo được bảng:', e); } catch (x) { }
      return false;
    }
  }

  function boot() {
    if (!document.body) { setTimeout(boot, 200); return; }
    mount();
    fpsMeter();
    setInterval(() => {
      if (!host || !host.isConnected || !root) mount();
      applyAll();
      markPresets();
    }, 1200);
    setInterval(() => {
      refresh();
      if (fab) {
        const f = fab.querySelector('.f');
        if (f) f.textContent = (RT.fpsNow || 0) + ' FPS';
        fab.style.borderColor = S.on ? 'rgba(56,248,200,.55)' : 'rgba(120,150,180,.35)';
      }
    }, 500);
    const wait = setInterval(() => {
      if (window.__world) { clearInterval(wait); applyAll(); }
    }, 300);
    setTimeout(() => { clearInterval(wait); unpatch(); }, 20000);
    log('Fix Lag sẵn sàng');
  }

  // Trạng thái để kiểm tra nhanh trong console.
  window.__lemonLagState = () => ({
    on: S.on, fx: S.fx, dmg: S.dmg, shake: S.shake, shadow: S.shadow, decor: S.decor,
    fps: S.fps, res: S.res,
    appliedFps: RT.fpsSet, resApplied: RT.resApplied,
    dmgBlocked: !!RT.fx && RT.fx.number === noop,
    fxBlocked: !!RT.fx && RT.fx.burst === noop,
    shadowHidden: !!(RT.shadowRef && RT.shadowRef.visible === false),
    err: RT.err
  });

  boot();
})();


