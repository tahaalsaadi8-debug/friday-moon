// Scroll position -> one timeline: [light a poster top to bottom, hold, travel to the next] x 3
(async () => {
  const LIGHT = 205, HOLD = 60, TRAVEL = 130;      // in hundredths of a screen
  const START = .30;                                // lit enough on arrival to not read as a black screen on a phone
  const VIEW = {w: 806, top: 232, h: 1580};         // the part of the poster that must always be in view
  const MOONS = [[435, 730, 148], [419, 1184, 149], [567, 1036, 187]];
  const $ = s => document.querySelector(s);
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const step = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const stage = $('#stage'), hint = $('#hint'), scenes = [...document.querySelectorAll('section')];

  // lettering: each word is a window onto the poster's own text layer.
  // Use the data: URIs directly — a blob: round-trip is blocked by the host's
  // CSP (img-src has no blob:), which rejected decode() and left a black screen.
  const load = src => { const i = new Image(); i.src = src;
    return i.decode().catch(() => new Promise(r => i.complete ? r() : (i.onload = i.onerror = r))).then(() => i); };
  [1, 2, 3].forEach(k => scenes[k - 1].style.setProperty('--t', `url(${ART['text' + k]})`));
  await Promise.all([1, 2, 3].map(k => load(ART['text' + k])));
  const digits = await load(ART.digits);
  const css = (el, o) => { for (const k in o) el.style[k] = `calc(var(--u)*${o[k]})`; };
  const lamps = PIECES.map(p => {
    const [x0, y0, x1, y1] = p.b, el = document.createElement('i');
    css(el, {left: x0, top: y0, width: x1 - x0, height: y1 - y0});
    el.style.backgroundImage = 'var(--t)';
    el.style.backgroundPosition = `calc(var(--u)*${-x0}) calc(var(--u)*${-y0})`;
    scenes[p.s].append(el);
    const lamp = {el, p, on: -1, at: clamp(((y0 + y1) / 2 - VIEW.top) / VIEW.h) * .86 + .07 * (1 - (x0 + x1) / 2 / 1125)};
    if (p.t === 'n') {
      const c = lamp.roll = document.createElement('canvas');
      css(c, {left: x0 - 60, top: p.top - 12, width: x1 - x0 + 120, height: p.h * 1.5 + 12});
      scenes[p.s].append(c);
    }
    return lamp;
  });

  // counting numerals, set in the poster's own digits
  const values = {
    '356,738': k => Math.round(356738 * k).toLocaleString('en-US'),
    '14%': k => Math.round(14 * k) + '%', '30%': k => Math.round(30 * k) + '%',
    '4:28': k => { const m = Math.round(268 * k); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); }
  };
  const count = (l, k) => {
    const p = l.p, s = values[p.v](k), done = s === p.v;
    l.el.style.visibility = done ? 'inherit' : 'hidden'; l.roll.style.visibility = done ? 'hidden' : 'inherit';
    const key = s + u + devicePixelRatio;
    if (done || l.key === key) return;
    l.key = key;
    const c = l.roll, d = Math.min(devicePixelRatio || 1, 3) * u, g = c.getContext('2d');
    const w = Math.round((p.b[2] - p.b[0] + 120) * d), h = Math.round((p.h * 1.5 + 12) * d);
    c.width = w; c.height = h;
    const f = p.h / 100, gap = p.h * .035, put = [...s].map(ch => DIGITS.at[ch]);
    const wide = put.reduce((a, q) => a + q[1] * f + gap, -gap), left = p.b[0] - 60;
    let x = (p.align === 'l' ? p.x0 : p.align === 'r' ? p.x1 - wide : (p.x0 + p.x1 - wide) / 2) - left;
    for (const [sx, sw] of put) {
      g.drawImage(digits, sx, 0, sw, DIGITS.h, x * d, (12 - DIGITS.pad * f) * d, sw * f * d, DIGITS.h * f * d);
      x += sw * f + gap;
    }
    g.globalCompositeOperation = 'source-in'; g.fillStyle = p.ink; g.fillRect(0, 0, w, h);
  };

  let u = 1, left = 0, top = 0;
  const layout = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    u = Math.min(w / VIEW.w, h / VIEW.h);
    left = w / 2 - 562.5 * u; top = h / 2 - (VIEW.top + VIEW.h / 2) * u;
    stage.style.setProperty('--u', u + 'px');
    scenes.forEach(s => { s.style.left = left + 'px'; s.style.top = top + 'px'; });
  };

  const state = t => {
    const span = LIGHT + HOLD + TRAVEL;
    let i = clamp(Math.floor(t / span), 0, 2), a = t - i * span, T = 0;
    let light = START + (1 - START) * clamp(a / LIGHT);
    if (i < 2 && a > LIGHT + HOLD) { T = clamp((a - LIGHT - HOLD) / TRAVEL); light = lerp(1, START, step(.45, 1, T)); }
    if (calm.matches) { if (T > .5) i++; T = 0; light = 1; }
    return {i, T, light};
  };

  let sky = null;
  const paint = t => {
    const {i, T, light} = state(t), j = Math.min(i + 1, 2), e = step(0, 1, T), m = step(.2, .75, T);
    const front = (light - START) / (1 - START) * 1.16;
    const A = MOONS[i], B = MOONS[j], lift = Math.sin(Math.PI * e) * -60;     // an arc, not a straight line
    const moon = [left + lerp(A[0], B[0], e) * u, top + (lerp(A[1], B[1], e) + lift) * u, lerp(A[2], B[2], e) * u];
    const fade = [0, 0, 0], mix = [0, 0, 0];
    fade[i] = 1 - step(0, .6, T); mix[i] += 1 - m;
    if (T) { fade[j] = step(.4, 1, T); mix[j] += m; }
    const rest = step(.88, 1, light) * (1 - step(0, .14, T));
    if (sky) sky({at: [left, top, u], fade, moon, mix, light, front, rest, top: top + VIEW.top * u, height: VIEW.h * u});
    else stage.style.background = `url(${ART['scene' + (T > .5 ? j + 1 : i + 1)]}) ${left}px ${top}px/${1125 * u}px ${2000 * u}px no-repeat`;

    const gone = step(0, .32, T), come = step(.72, 1, T);
    scenes.forEach((s, k) => {
      const o = k === i ? 1 - gone : T && k === j ? come : 0;
      s.style.opacity = o; s.style.visibility = o ? 'visible' : 'hidden';
      s.style.transform = k === i && gone ? `translateY(${-50 * gone * u}px)` : '';
    });
    for (const l of lamps) {
      const f = l.p.s === i ? (T ? 2 : front) : 0;
      const on = Math.round((.16 + .84 * step(l.at - .02, l.at + .13, f)) * 200) / 200;
      if (l.roll && (l.p.s === i || l.p.s === j)) { const k = clamp((f - l.at + .02) / .4); count(l, 1 - (1 - k) ** 2.2); }
      if (on !== l.on) {
        l.on = on;
        for (const el of l.roll ? [l.el, l.roll] : [l.el]) { el.style.opacity = on; el.style.transform = on < 1 && !calm.matches ? `translateY(calc(var(--u)*${(14 * (1 - on)).toFixed(2)}))` : ''; }
      }
    }
    hint.style.opacity = 1 - step(10, 60, t);
  };

  let now = 0, busy = false;
  const total = 3 * (LIGHT + HOLD) + 2 * TRAVEL;
  const goal = () => { const max = document.documentElement.scrollHeight - innerHeight; return clamp(scrollY / max) * total; };
  const tick = () => {
    const g = goal(), d = g - now;
    now = calm.matches || Math.abs(d) < .15 ? g : now + d * .16;
    paint(now);
    if (now !== g) requestAnimationFrame(tick); else busy = false;
  };
  const wake = () => { if (!busy) { busy = true; requestAnimationFrame(tick); } };
  const relayout = () => { layout(); paint(now); wake(); };

  layout(); now = goal(); paint(now);
  try { sky = await makeSky($('#sky'), () => { sky = null; paint(now); }, d => { sky = d; paint(now); }); } catch (e) { console.error(e); sky = null; }
  stage.style.background = ''; relayout();
  addEventListener('scroll', wake, {passive: true});
  addEventListener('resize', relayout);
  calm.addEventListener('change', relayout);
})().catch(e => {           // never leave a black screen: show the first poster plainly
  console.error(e);
  const stage = document.querySelector('#stage');
  if (window.ART) stage.style.background = `url(${ART.scene1}) center/cover no-repeat`;
});
