// ==UserScript==
// @name         Hà Nhất Bản
// @namespace    hnb.hanhatban
// @version      1.0.0
// @description  Huy hiệu "Hà Nhất Bản" ở góc dưới bên trái, hiệu ứng phát sáng và nhấp nháy
// @author       Lemon Code
// @match        https://volam2d.com/*
// @match        https://vanlai.dinkdinh.com/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

(function () {
  'use strict';
  if (window.__HNB_BADGE__) return;
  window.__HNB_BADGE__ = true;

  const VERSION = '1.0.0';
  const KEY = 'hnb_badge_open';

  const CSS = `
:host{all:initial}
*{box-sizing:border-box;margin:0;padding:0}
.wrap{
  position:fixed;left:18px;bottom:18px;z-index:2147483600;
  display:flex;align-items:flex-end;gap:10px;pointer-events:none;
  font-family:"Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;
  animation:rise .7s cubic-bezier(.2,.9,.25,1.2) both;
}
@keyframes rise{from{opacity:0;transform:translateY(24px) scale(.9)}to{opacity:1;transform:none}}

.badge{
  position:relative;pointer-events:auto;cursor:pointer;user-select:none;
  display:flex;align-items:center;gap:10px;
  padding:10px 16px 10px 12px;border-radius:999px;
  background:linear-gradient(135deg,rgba(18,14,32,.92),rgba(38,20,64,.92) 45%,rgba(16,32,58,.92));
  box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 0 1px rgba(255,255,255,.10),0 0 24px rgba(160,92,255,.35);
  backdrop-filter:blur(12px) saturate(1.3);
  -webkit-backdrop-filter:blur(12px) saturate(1.3);
  transition:transform .25s cubic-bezier(.2,.9,.25,1.2),box-shadow .3s;
  animation:float 4.2s ease-in-out infinite;
  overflow:visible;isolation:isolate;
}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
.badge:hover{transform:translateY(-3px) scale(1.03);box-shadow:0 14px 36px rgba(0,0,0,.5),0 0 0 1px rgba(255,255,255,.18),0 0 34px rgba(190,120,255,.6)}
.badge:active{transform:translateY(-1px) scale(.99)}

/* vòng sáng lan toả phía sau */
.ring{
  position:absolute;inset:-2px;border-radius:999px;pointer-events:none;z-index:-1;
  background:conic-gradient(from 0deg,#ffd76a,#ff7ad9,#7ab8ff,#8affd1,#ffd76a);
  filter:blur(9px);opacity:.55;
  animation:spin 6s linear infinite;
}
.ring2{
  position:absolute;inset:-2px;border-radius:999px;pointer-events:none;z-index:-2;
  border:1px solid rgba(180,130,255,.55);
  animation:ping 2.6s ease-out infinite;
}
.ring3{
  position:absolute;inset:-2px;border-radius:999px;pointer-events:none;z-index:-2;
  border:1px solid rgba(255,215,106,.5);
  animation:ping 2.6s ease-out 1.3s infinite;
}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes ping{0%{opacity:.85;transform:scale(1)}70%{opacity:0;transform:scale(1.22)}100%{opacity:0;transform:scale(1.22)}}

/* vệt sáng quét qua */
.shine{
  position:absolute;inset:0;border-radius:999px;overflow:hidden;pointer-events:none;
}
.shine::after{
  content:"";position:absolute;top:-60%;left:-70%;width:45%;height:220%;
  background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);
  transform:rotate(12deg);
  animation:sweep 3.8s ease-in-out infinite;
}
@keyframes sweep{0%{left:-70%}55%{left:130%}100%{left:130%}}

.mark{
  position:relative;width:30px;height:30px;border-radius:10px;flex:0 0 auto;
  display:grid;place-items:center;
  background:linear-gradient(150deg,#ffd76a,#ff7ad9 55%,#7ab8ff);
  box-shadow:0 0 14px rgba(255,150,220,.75),inset 0 0 8px rgba(255,255,255,.65);
  animation:markPulse 2.2s ease-in-out infinite;
}
@keyframes markPulse{0%,100%{box-shadow:0 0 12px rgba(255,150,220,.55),inset 0 0 8px rgba(255,255,255,.6)}50%{box-shadow:0 0 22px rgba(255,170,230,.95),inset 0 0 12px rgba(255,255,255,.9)}}
.mark svg{width:17px;height:17px;display:block;filter:drop-shadow(0 1px 1px rgba(0,0,0,.4))}

.txt{display:flex;flex-direction:column;line-height:1.12}
.name{
  font-size:14px;font-weight:800;letter-spacing:.3px;
  background:linear-gradient(92deg,#ffe9a8,#ffb0e6 38%,#a9d4ff 68%,#b9ffe4);
  background-size:220% 100%;
  -webkit-background-clip:text;background-clip:text;color:transparent;
  animation:flow 5s linear infinite;
  text-shadow:0 0 16px rgba(255,180,240,.35);
}
@keyframes flow{to{background-position:220% 0}}
.sub{
  font-size:9.5px;letter-spacing:1.6px;text-transform:uppercase;
  color:rgba(214,204,255,.75);margin-top:2px;
}

.dot{
  width:7px;height:7px;border-radius:50%;flex:0 0 auto;margin-left:2px;
  background:#7dffb0;box-shadow:0 0 10px #7dffb0;
  animation:blink 1.5s steps(1,end) infinite;
}
@keyframes blink{0%,45%{opacity:1;box-shadow:0 0 12px #7dffb0}50%,95%{opacity:.18;box-shadow:0 0 0 #7dffb0}100%{opacity:1}}

/* tia lấp lánh */
.spark{position:absolute;width:4px;height:4px;border-radius:50%;background:#fff;pointer-events:none;
  box-shadow:0 0 8px 2px rgba(255,240,180,.9);animation:twinkle 2.4s ease-in-out infinite}
.spark.s1{left:-4px;top:6px;animation-delay:.1s}
.spark.s2{right:-6px;top:14px;animation-delay:.7s}
.spark.s3{left:40%;bottom:-5px;animation-delay:1.3s}
.spark.s4{right:22%;top:-5px;animation-delay:1.9s}
@keyframes twinkle{0%,100%{opacity:0;transform:scale(.4)}45%{opacity:1;transform:scale(1.15)}60%{opacity:.25;transform:scale(.7)}}

/* bảng nhỏ khi bấm */
.panel{
  pointer-events:auto;width:212px;margin-bottom:6px;
  background:linear-gradient(160deg,rgba(22,16,36,.96),rgba(14,26,46,.96));
  border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:12px 13px;
  color:#e8e2ff;font-size:12px;line-height:1.5;
  box-shadow:0 18px 40px rgba(0,0,0,.55),0 0 0 1px rgba(160,120,255,.18),0 0 26px rgba(150,100,255,.25);
  backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
  transform-origin:left bottom;animation:pop .28s cubic-bezier(.2,.9,.25,1.3) both;
}
@keyframes pop{from{opacity:0;transform:translateY(8px) scale(.96)}to{opacity:1;transform:none}}
.panel h4{font-size:12.5px;font-weight:800;letter-spacing:.4px;margin-bottom:6px;
  background:linear-gradient(90deg,#ffe9a8,#ffb0e6,#a9d4ff);-webkit-background-clip:text;background-clip:text;color:transparent}
.panel p{color:rgba(220,214,250,.8);font-size:11.5px}
.panel b{color:#fff;font-weight:700}
.panel .row{display:flex;justify-content:space-between;gap:8px;padding:3px 0;border-top:1px dashed rgba(255,255,255,.10)}
.panel .row:first-of-type{border-top:0}

/* thu gọn thành chấm tròn */
.mini .badge{padding:0;width:44px;height:44px;justify-content:center;border-radius:50%}
.mini .txt,.mini .dot,.mini .spark{display:none}
.mini .mark{width:26px;height:26px;border-radius:50%}

@media (prefers-reduced-motion:reduce){
  .badge,.ring,.ring2,.ring3,.shine::after,.mark,.name,.dot,.spark{animation:none!important}
}
`;

  const SVG = '<svg viewBox="0 0 24 24" fill="none"><path d="M12 2.6l2.5 6.1 6.6.5-5 4.3 1.5 6.5L12 16.6 6.4 20l1.5-6.5-5-4.3 6.6-.5L12 2.6z" fill="#2a1436" opacity=".85"/></svg>';

  let root, sheet, host, wrap, panel, open = false;

  function readOpen() {
    try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }
  function saveOpen(v) {
    try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* bỏ qua */ }
  }

  function build() {
    host = document.createElement('div');
    host.id = 'hnb-badge';
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483600;pointer-events:none;';
    root = host.attachShadow({ mode: 'open' });
    sheet = document.createElement('style');
    sheet.textContent = CSS;

    wrap = document.createElement('div');
    wrap.className = 'wrap';
    wrap.innerHTML =
      '<div class="badge" role="button" tabindex="0" aria-label="Hà Nhất Bản">' +
        '<div class="ring"></div><div class="ring2"></div><div class="ring3"></div>' +
        '<div class="shine"></div>' +
        '<i class="spark s1"></i><i class="spark s2"></i><i class="spark s3"></i><i class="spark s4"></i>' +
        '<div class="mark">' + SVG + '</div>' +
        '<div class="txt"><div class="name">Hà Nhất Bản</div><div class="sub">HNB Tool</div></div>' +
        '<div class="dot"></div>' +
      '</div>';

    panel = document.createElement('div');
    panel.className = 'panel';
    panel.style.display = 'none';
    panel.innerHTML =
      '<h4>Hà Nhất Bản</h4>' +
      '<p>Huy hiệu góc dưới bên trái · phiên bản <b>' + VERSION + '</b></p>' +
      '<div class="row"><span>Bấm huy hiệu</span><b>mở / đóng</b></div>' +
      '<div class="row"><span>Giữ chuột 1 giây</span><b>thu gọn thành chấm</b></div>' +
      '<div class="row"><span>Góc</span><b>dưới trái</b></div>';

    wrap.appendChild(panel);
    root.appendChild(sheet);
    root.appendChild(wrap);
    document.documentElement.appendChild(host);

    const badge = wrap.querySelector('.badge');
    badge.addEventListener('click', (e) => { e.preventDefault(); togglePanel(); });
    badge.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePanel(); }
    });

    let holdT = 0;
    badge.addEventListener('pointerdown', () => {
      holdT = setTimeout(() => {
        holdT = 0;
        wrap.classList.toggle('mini');
        if (wrap.classList.contains('mini')) { open = false; panel.style.display = 'none'; }
      }, 900);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev =>
      badge.addEventListener(ev, () => { if (holdT) { clearTimeout(holdT); holdT = 0; } }));

    if (readOpen()) togglePanel(true);
  }

  function togglePanel(force) {
    open = typeof force === 'boolean' ? force : !open;
    panel.style.display = open ? '' : 'none';
    saveOpen(open);
  }

  function boot() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot, { once: true });
      return;
    }
    if (document.getElementById('hnb-badge')) return;
    build();
  }

  boot();
  window.HNBBadge = { version: VERSION, open: (v) => togglePanel(v), el: () => host };
})();
