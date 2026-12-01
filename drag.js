// =============================================================
// DRAG: dragging cards with the mouse/trackpad, plus the motion trail.
// =============================================================
// Uses "pointer events" (pointerdown / pointermove / pointerup), which work
// for mouse, trackpad and touch alike.
//
// How a drag works:
//   1. pointerdown on a card  -> remember where you grabbed it
//   2. pointermove            -> once moved a few px it's a drag: the card
//                                follows the pointer (CSS transform) and leaves a trail
//   3. pointerup              -> over the right hitbox? play it.
//                                Attacks land on an enemy, Defend & co. land on Max.
//                                Otherwise the card slides back to the hand.
//   A press that barely moves counts as a normal click (tap).
//
// This file knows nothing about the rules. ui.js passes in callbacks.

const Drag = (() => {
  const DRAG_THRESHOLD = 6;   // px of movement before a press becomes a drag
  const TRAIL_LIFE = 260;     // ms each trail point lasts
  const TRAIL_COLOURS = { attack: '255,110,90', skill: '110,170,255', power: '255,200,90', status: '170,170,170' };

  let cb = null;              // callbacks from ui.js
  let root = null;
  let drag = null;            // info about the current press/drag, or null

  // ---------- trail (drawn on a full-screen canvas) ----------
  const canvas = document.getElementById('trail');
  const ctx = canvas.getContext('2d');
  let trail = [];             // recent card positions: { x, y, t }
  let trailColour = TRAIL_COLOURS.attack;
  let animating = false;

  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;   // sharp on Retina screens
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  function drawTrail() {
    const now = performance.now();
    trail = trail.filter((p) => now - p.t < TRAIL_LIFE);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.lineCap = 'round';
    ctx.shadowColor = `rgba(${trailColour},0.9)`;
    ctx.shadowBlur = 18;
    // Older segments: thinner and more transparent, so it tapers like a comet
    for (let i = 1; i < trail.length; i++) {
      const life = 1 - (now - trail[i].t) / TRAIL_LIFE;  // 1 = new, 0 = gone
      ctx.strokeStyle = `rgba(${trailColour},${0.75 * life})`;
      ctx.lineWidth = 4 + 30 * life;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
    if (trail.length > 0 || drag?.active) requestAnimationFrame(drawTrail);
    else animating = false;
  }

  function addTrailPoint(x, y) {
    trail.push({ x, y, t: performance.now() });
    if (!animating) { animating = true; requestAnimationFrame(drawTrail); }
  }

  // ---------- drop targets ----------
  function contains(rect, x, y) {
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  // Which living enemy's hitbox is under the pointer?
  function enemyUnder(x, y) {
    for (const hb of root.querySelectorAll('.enemy:not(.dead) .hitbox')) {
      if (contains(hb.getBoundingClientRect(), x, y)) return hb.closest('[data-enemy]');
    }
    return null;
  }

  // Is the pointer over Max's own hitbox? (for Defend and other 'self' cards)
  function overPlayer(x, y) {
    const hb = root.querySelector('.player .hitbox');
    return !!hb && contains(hb.getBoundingClientRect(), x, y);
  }

  // Where a drop at (x, y) would land. Returns { ok, enemyUid } or null.
  //   'enemy' cards: the enemy whose hitbox you're over
  //   'all' cards:   any enemy's hitbox (they hit everyone)
  //   'self' cards:  Max's hitbox
  function dropAt(mode, x, y) {
    if (mode === 'self') return overPlayer(x, y) ? { enemyUid: null } : null;
    const enemyEl = enemyUnder(x, y);
    if (!enemyEl) return null;
    return { enemyUid: mode === 'enemy' ? enemyEl.dataset.enemy : null };
  }

  function updateHighlights(x, y) {
    root.querySelectorAll('.hitbox.hover-target').forEach((el) => el.classList.remove('hover-target'));
    if (!dropAt(drag.mode, x, y)) return;
    if (drag.mode === 'self') root.querySelector('.player .hitbox').classList.add('hover-target');
    else if (drag.mode === 'all') root.querySelectorAll('.enemy:not(.dead) .hitbox').forEach((el) => el.classList.add('hover-target'));
    else enemyUnder(x, y).querySelector('.hitbox').classList.add('hover-target');
  }

  // ---------- pointer handlers ----------
  function onDown(e) {
    const cardEl = e.target.closest('[data-card]');
    if (!cardEl || e.button !== 0) return;
    const uid = Number(cardEl.dataset.card);
    const rect = cardEl.getBoundingClientRect();
    drag = {
      uid, el: cardEl, active: false,
      startX: e.clientX, startY: e.clientY,
      grabX: e.clientX - rect.left, grabY: e.clientY - rect.top,
      w: rect.width, h: rect.height, lastX: e.clientX,
      canDrag: cb.canDrag(uid), mode: cb.targetMode(uid), type: cb.cardType(uid),
    };
  }

  function onMove(e) {
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.active) {
      if (!drag.canDrag || Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      drag.active = true;   // it's officially a drag now
      drag.el.classList.add('dragging');
      document.body.classList.add('is-dragging');
      root.classList.add(drag.mode === 'self' ? 'drag-self' : 'drag-enemy');
      trailColour = TRAIL_COLOURS[drag.type] || TRAIL_COLOURS.attack;
      cb.onDragStart();
    }
    // Tilt the card a little in the direction it's moving, like it's being flung
    const vx = e.clientX - drag.lastX;
    drag.lastX = e.clientX;
    const tilt = Math.max(-15, Math.min(15, vx * 0.8));
    drag.el.style.transform = `translate(${dx}px, ${dy}px) rotate(${tilt}deg) scale(1.05)`;

    // Trail follows the centre of the card
    const cx = e.clientX - drag.grabX + drag.w / 2;
    const cy = e.clientY - drag.grabY + drag.h / 2;
    addTrailPoint(cx, cy);
    updateHighlights(e.clientX, e.clientY);
  }

  function cleanUpClasses() {
    document.body.classList.remove('is-dragging');
    root.classList.remove('drag-enemy', 'drag-self');
    root.querySelectorAll('.hover-target').forEach((el) => el.classList.remove('hover-target'));
  }

  function snapBack(el) {
    el.classList.remove('dragging');
    el.classList.add('returning');      // CSS transition does the slide
    el.style.transform = '';
    el.addEventListener('transitionend', () => el.classList.remove('returning'), { once: true });
  }

  function onUp(e) {
    if (!drag) return;
    const d = drag;
    drag = null;

    if (!d.active) {                    // barely moved: treat as a click
      cb.onTap(d.uid);
      return;
    }
    cleanUpClasses();

    const target = dropAt(d.mode, e.clientX, e.clientY);
    const played = target ? cb.onDrop(d.uid, target.enemyUid) : false;
    if (!played) snapBack(d.el);        // missed: back to the hand
  }

  function onCancel() {
    if (!drag) return;
    if (drag.active) { cleanUpClasses(); snapBack(drag.el); }
    drag = null;
  }

  // callbacks: { canDrag(uid), targetMode(uid), cardType(uid), onTap(uid), onDrop(uid, enemyUid), onDragStart() }
  function attach(rootEl, callbacks) {
    root = rootEl;
    cb = callbacks;
    root.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
  }

  return { attach, isDragging: () => !!drag?.active };
})();
