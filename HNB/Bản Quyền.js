// ==UserScript==
// @name         Hà Nhất Bản
// @namespace    hnb.hanhatban
// @version      1.0.2
// @description  Huy hiệu "Hà Nhất Bản" trang trí ở góc dưới bên trái, hiệu ứng phát sáng và nhấp nháy. Không bấm được, không mở bảng, không chặn chuột của game.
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

  const VERSION = '1.0.2';

  const CSS = `
:host{all:initial}
*{box-sizing:border-box;margin:0;padding:0}
.wrap{
  position:fixed;right:8px;left:auto;bottom:30%;z-index:2147483600;
  display:flex;align-items:flex-end;gap:10px;pointer-events:none;opacity:.9;
  font-family:"Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;
  animation:rise .6s ease-out both;
}
@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:.9;transform:none}}

.badge{
  position:relative;pointer-events:none;cursor:default;user-select:none;
  display:flex;align-items:center;gap:8px;
  padding:6px 12px 6px 8px;border-radius:999px;
  background:linear-gradient(135deg,#120e20,#261440 45%,#10203a);
  border:1px solid rgba(190,150,255,.45);
  box-shadow:0 6px 18px rgba(0,0,0,.5),0 0 14px rgba(160,92,255,.35);
  overflow:visible;isolation:isolate;
}

/* quầng sáng: radial-gradient, không dùng filter:blur cho nhẹ */
.ring{
  position:absolute;inset:-6px;border-radius:999px;pointer-events:none;z-index:-1;
  background:radial-gradient(closest-side,rgba(190,120,255,.45),rgba(190,120,255,0) 70%);
  opacity:.75;animation:halo 3.2s ease-in-out infinite;
}
@keyframes halo{0%,100%{opacity:.4;transform:scale(1)}50%{opacity:.9;transform:scale(1.06)}}
.ring2,.ring3{
  position:absolute;inset:-2px;border-radius:999px;pointer-events:none;z-index:-2;
  border:1px solid rgba(180,130,255,.55);
  animation:ping 2.6s ease-out infinite;
}
.ring3{border-color:rgba(255,215,106,.5);animation-delay:1.3s}
@keyframes ping{0%{opacity:.85;transform:scale(1)}70%{opacity:0;transform:scale(1.2)}100%{opacity:0;transform:scale(1.2)}}

.shine{position:absolute;inset:0;border-radius:999px;overflow:hidden;pointer-events:none}
.shine::after{
  content:"";position:absolute;top:-60%;left:-70%;width:45%;height:220%;
  background:linear-gradient(100deg,transparent,rgba(255,255,255,.45),transparent);
  transform:rotate(12deg);animation:sweep 4s ease-in-out infinite;
}
@keyframes sweep{0%{left:-70%}55%{left:130%}100%{left:130%}}

.mark{
  position:relative;width:24px;height:24px;border-radius:8px;flex:0 0 auto;
  display:grid;place-items:center;
  background:linear-gradient(150deg,#ffd76a,#ff7ad9 55%,#7ab8ff);
  box-shadow:0 0 10px rgba(255,150,220,.7),inset 0 0 6px rgba(255,255,255,.6);
  animation:markPulse 2.2s ease-in-out infinite;
}
@keyframes markPulse{0%,100%{box-shadow:0 0 8px rgba(255,150,220,.5),inset 0 0 6px rgba(255,255,255,.55)}50%{box-shadow:0 0 16px rgba(255,170,230,.95),inset 0 0 10px rgba(255,255,255,.9)}}
.mark svg{width:14px;height:14px;display:block}

.txt{display:flex;flex-direction:column;line-height:1.1}
.name{
  font-size:12px;font-weight:800;letter-spacing:.3px;
  color:#ffe9a8;text-shadow:0 0 8px rgba(255,190,235,.55);
}
.sub{font-size:8px;letter-spacing:1.2px;text-transform:uppercase;color:rgba(214,204,255,.75);margin-top:1px}

.dot{width:6px;height:6px;border-radius:50%;flex:0 0 auto;background:#7dffb0;box-shadow:0 0 8px #7dffb0;animation:blink 1.5s steps(1,end) infinite}
@keyframes blink{0%,45%{opacity:1}50%,95%{opacity:.15}100%{opacity:1}}

.spark{position:absolute;width:3px;height:3px;border-radius:50%;background:#fff;pointer-events:none;animation:twinkle 2.4s ease-in-out infinite}
.spark.s1{left:-3px;top:5px}
.spark.s2{right:-4px;top:12px;animation-delay:.7s}
.spark.s3{left:40%;bottom:-4px;animation-delay:1.3s}
.spark.s4{right:22%;top:-4px;animation-delay:1.9s}
@keyframes twinkle{0%,100%{opacity:0}45%{opacity:1}60%{opacity:.25}}

@media (max-width:520px){
  .wrap{right:6px;left:auto;bottom:30%;opacity:.92}
  .badge{padding:5px 9px 5px 6px;gap:6px}
  .name{font-size:11px}
  .sub{display:none}
  .mark{width:20px;height:20px;border-radius:7px}
  .mark svg{width:12px;height:12px}
}
@media (prefers-reduced-motion:reduce){
  .badge,.ring,.ring2,.ring3,.shine::after,.mark,.dot,.spark{animation:none!important}
}
`;

  const SVG = '<svg viewBox="0 0 24 24" fill="none"><path d="M12 2.6l2.5 6.1 6.6.5-5 4.3 1.5 6.5L12 16.6 6.4 20l1.5-6.5-5-4.3 6.6-.5L12 2.6z" fill="#2a1436" opacity=".85"/></svg>';

  let root, sheet, host, wrap;

  function build() {
    host = document.createElement('div');
    host.id = 'hnb-badge';
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483600;pointer-events:none;';
    root = host.attachShadow({ mode: 'open' });
    sheet = document.createElement('style');
    sheet.textContent = CSS;

    wrap = document.createElement('div');
    wrap.className = 'wrap';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML =
      '<div class="badge">' +
        '<div class="ring"></div><div class="ring2"></div><div class="ring3"></div>' +
        '<div class="shine"></div>' +
        '<i class="spark s1"></i><i class="spark s2"></i><i class="spark s3"></i><i class="spark s4"></i>' +
        '<div class="mark">' + SVG + '</div>' +
        '<div class="txt"><div class="name">Hà Nhất Bản</div><div class="sub">HNB Tool</div></div>' +
        '<div class="dot"></div>' +
      '</div>';

    root.appendChild(sheet);
    root.appendChild(wrap);
    document.documentElement.appendChild(host);
    place();
    setInterval(place, 1000);
  }

  // Neo ngay phía trên ô "Liên Sát" (số combo) khi ô đó hiện; không có thì giữ mốc 30% đáy.
  function place() {
    if (!wrap) return;
    const s = document.querySelector('#hud .streak');
    const r = s && s.getBoundingClientRect();
    if (r && r.width > 12 && r.height > 12 && r.top > 40) {
      wrap.style.bottom = Math.round(innerHeight - r.top + 6) + 'px';
      const right = Math.max(4, Math.round(innerWidth - r.right - 4));
      wrap.style.right = right + 'px';
    } else {
      wrap.style.bottom = '30%';
      wrap.style.right = '';
    }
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
  window.HNBBadge = { version: VERSION, el: () => host };
})();
