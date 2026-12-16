'use strict';
// Pekstyrning: flytande styrspak till vänster, dra till höger för att vrida, knappar för skjut/öppna/vapen/karta/paus.
// Menyer och textskärmar styrs genom att trycka. Allt översätts till samma tillstånd som tangentbordet använder.
(function () {
  if (!IS_TOUCH) return;
  document.body.classList.add('touch');
  const layer = document.getElementById('touch');
  const stick = document.getElementById('stick'), knob = document.getElementById('knob');
  const STICK_R = () => Math.min(innerWidth, innerHeight) * 0.15;
  // Vridning: 5 radianer per skärmbredd vid lugna drag, upp till dubbelt vid snabba svep.
  const LOOK = 5.0;
  function look(dx) {
    const v = Math.abs(dx) / innerWidth;              // andel av skärmbredden sedan förra händelsen
    const gain = 1 + Math.min(1, v * 25);
    mouseDX += dx * LOOK * gain / 0.0024 / innerWidth; // game.js vrider 0.0024 rad per mouseDX-enhet
  }
  let stickId = null, sx = 0, sy = 0, lookId = null, lx = 0, fireId = null, fx = 0;

  function key(code) {
    dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
    dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
  }
  // Ljud och helskärm kräver användaraktivering, och vid beröring ges den först vid pointerup.
  // Därför körs wake() både vid down (ljudet hinner med på Android) och up. Helskärm provas tills den lyckas.
  let fullDone = false, fullBusy = false;
  function wake() {
    Snd.init();
    if (fullDone || fullBusy || document.fullscreenElement || document.webkitFullscreenElement) return;
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) { fullDone = true; return; } // t.ex. iPhone
    const lock = () => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); };
    try {
      const r = req.call(el, { navigationUI: 'hide' });
      if (r && r.then) { fullBusy = true; r.then(() => { fullBusy = false; fullDone = true; lock(); }, () => { fullBusy = false; }); }
      else { fullDone = true; lock(); }
    } catch (e) { fullDone = true; }
  }

  function resetStick() {
    stickId = null; TOUCH.fwd = TOUCH.str = 0; TOUCH.run = false;
    stick.style.display = knob.style.display = 'none';
  }
  function moveStick(x, y) {
    const R = STICK_R();
    let dx = x - sx, dy = y - sy; const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.left = (sx + dx) + 'px'; knob.style.top = (sy + dy) + 'px';
    const nx = dx / R, ny = dy / R, m = Math.hypot(nx, ny);
    const dead = m < 0.15;
    TOUCH.fwd = dead ? 0 : -ny; TOUCH.str = dead ? 0 : nx;
    TOUCH.run = m > 0.92;
  }

  // ---------- Menyer ----------
  // samma placering som drawMenu i game.js
  function menuTap(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return;
    const ly = (clientY - r.top) * (H / r.height) / (W / 640);
    const items = menuItems(), y0 = G.mode === 'title' ? 175 : 165;
    for (let i = 0; i < items.length; i++) {
      const y = y0 + i * 30;
      if (ly >= y - 21 && ly < y + 9) { G.menu = i; Snd.play('menu', 0.5); menuSelect(); return; }
    }
  }
  function screenTap(clientX, clientY) {
    switch (G.mode) {
      case 'title': case 'diff': case 'paused': menuTap(clientX, clientY); break;
      case 'help': case 'about': case 'briefing': case 'tally': case 'gameover': case 'victory': key('Enter'); break;
    }
  }

  // ---------- Bakgrunden: styrspak, vrida, menyer ----------
  layer.addEventListener('pointerdown', e => {
    if (e.target !== layer) return;
    e.preventDefault(); wake();
    if (G.mode !== 'play') { screenTap(e.clientX, e.clientY); return; }
    if (e.clientX < innerWidth * 0.45) {
      if (stickId !== null) return;
      stickId = e.pointerId; sx = e.clientX; sy = e.clientY;
      stick.style.left = sx + 'px'; stick.style.top = sy + 'px';
      stick.style.display = knob.style.display = 'block';
      moveStick(sx, sy);
    } else if (lookId === null) { lookId = e.pointerId; lx = e.clientX; }
    try { layer.setPointerCapture(e.pointerId); } catch (err) { /* ignorera */ }
  });
  layer.addEventListener('pointermove', e => {
    if (e.pointerId === stickId) moveStick(e.clientX, e.clientY);
    else if (e.pointerId === lookId && G.mode === 'play') { look(e.clientX - lx); lx = e.clientX; }
  });
  function end(e) {
    if (e.pointerId === stickId) resetStick();
    if (e.pointerId === lookId) lookId = null;
  }
  layer.addEventListener('pointerup', e => { end(e); wake(); }); layer.addEventListener('pointercancel', end);

  // ---------- Knappar ----------
  function button(id, onDown, onUp) {
    const b = document.getElementById(id);
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); wake();
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* ignorera */ }
      b.classList.add('on'); onDown(e);
    });
    const up = e => { b.classList.remove('on'); if (onUp) onUp(e); };
    b.addEventListener('pointerup', e => { up(e); wake(); }); b.addEventListener('pointercancel', up);
    return b;
  }
  // bara fingret som först tryckte styr skjutknappen; ett andra finger påverkar inte
  const fire = button('b-fire', e => { if (fireId !== null) return; TOUCH.fire = true; fireId = e.pointerId; fx = e.clientX; },
    e => { if (e.pointerId !== fireId) { if (fireId !== null) fire.classList.add('on'); return; } TOUCH.fire = false; fireId = null; });
  // dra på skjutknappen för att sikta medan man skjuter
  fire.addEventListener('pointermove', e => {
    if (e.pointerId !== fireId || G.mode !== 'play') return;
    look(e.clientX - fx); fx = e.clientX;
  });
  button('b-use', () => key('Space'));
  button('b-map', () => key('Tab'));
  button('b-pause', () => { releaseAll(); key('Escape'); });
  button('b-wep', () => {
    if (G.mode !== 'play') return;
    let i = P.cur;
    for (let k = 0; k < 4; k++) { i = (i + 1) % 4; if (P.weapons[i] && (i === 0 || P.ammo > 0)) { selectWeapon(i); break; } }
  });

  function releaseAll() {
    resetStick(); lookId = null; fireId = null; TOUCH.fire = false;
    layer.querySelectorAll('.btn.on').forEach(b => b.classList.remove('on'));
  }
  addEventListener('blur', releaseAll);
  // stående läge döljer spelet bakom en uppmaning: pausa så att ingen dör i skymundan
  const portrait = matchMedia('(orientation: portrait)');
  const onOrient = () => { if (portrait.matches) { releaseAll(); if (G.mode === 'play') key('Escape'); } };
  if (portrait.addEventListener) portrait.addEventListener('change', onOrient); else if (portrait.addListener) portrait.addListener(onOrient);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { releaseAll(); if (G.mode === 'play') key('Escape'); }
  });

  // visa spelknapparna bara under spel; släpp allt när läget byts
  let lastMode = '';
  (function watch() {
    if (G.mode !== lastMode) {
      if (lastMode === 'play') releaseAll();
      lastMode = G.mode;
      layer.classList.toggle('menu', G.mode !== 'play');
    }
    requestAnimationFrame(watch);
  })();
})();
