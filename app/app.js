/* Kharcha: the screens. Drawn on a 390-wide stage that is scaled to the phone.
   One rule for movement: a screen grows out of the thing you tapped, and goes back into it. */
(function () {
'use strict';
const { render, Component, html } = window.htmPreact, C = window.Core, A = window.Art, Data = window.Data, Chalk = window.Chalk;
const VIEW = !!Data.viewer; // the same app, only for looking: nothing in it adds, changes or removes anything
const calm = matchMedia('(prefers-reduced-motion: reduce)'), still = () => calm.matches, root = document.documentElement;
const MAIN = ['Swiggy', 'Food', 'Fuel', 'Travel', 'Stationery', 'Entertainment'], PAYS = ['UPI', 'Cash', 'Apple Card'], CARD = 'Apple Card';
// Prints has its own bar only when it is switched on in Settings. Otherwise its money sits in Others, so the bars always add up
const order = (also) => MAIN.concat(Data.prints || also === 'Prints' ? ['Prints', 'Others'] : ['Others']), place = (e) => (e.cat === 'Prints' && !Data.prints ? { ...e, cat: 'Others' } : e);
const PICTURE = { Auto: 'Auto', Bus: 'Travel', Train: 'Train', Cab: 'Cab' }; // the bus is Travel's own picture
const kinds = (now, last) => [now ? ['week', 'Week'] : ['half', '1 to 15'], now ? ['half', '1 to 15'] : ['rest', '16 to ' + last], ['month', 'Month']];
// what an expense really cost you: the amount, less whatever friends have paid back
const net = (e) => { const back = (e.owed || []).reduce((t, o) => t + (o.paid ? o.amt : 0), 0); return back ? { ...e, amt: e.amt - back } : e; };
const waiting = (e) => (e.owed || []).filter((o) => !o.paid), people = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0] || '');
const color = (n) => getComputedStyle(root).getPropertyValue('--' + n).trim();
const ON_DEEP = { get f() { return color('pale'); }, get l() { return color('pale'); }, get d() { return color('deep'); } }, ON_BRIGHT = { get f() { return color('pale'); }, get l() { return color('night'); }, get d() { return color('night'); } };
const tint = () => (Data.mochaDark ? 'dark' : 'mocha'); // the second page is mocha, and turns darker only when its own switch says so
const SMOOTH = 'cubic-bezier(.32,.72,0,1)', SPRING = 'cubic-bezier(.34,1.45,.5,1)';
// Everything that moves goes through wait and play. If you tap again before it is done, the rest runs four times as fast and your tap is used, never lost
let hurry = false; const pauses = new Set(), moving = new Set();
const wait = (ms) => new Promise((r) => { const go = () => { clearTimeout(t); pauses.delete(go); r(); }, t = setTimeout(go, still() || hurry ? 0 : ms); pauses.add(go); });
const play = (el, frames, how) => { const a = el.animate(frames, how); moving.add(a); if (hurry) a.playbackRate = 4; return Promise.race([a.finished.catch(() => {}), new Promise((r) => setTimeout(r, (how.duration || 0) + (how.delay || 0) + 400))]).then(() => { moving.delete(a); return a; }); };
const FOLD = [{ height: '68px', marginBottom: '8px', opacity: 1, transform: 'none' }, { height: '68px', marginBottom: '8px', opacity: 0, transform: 'translateX(-60%)', offset: 0.5 }, { height: '0px', marginBottom: '0px', opacity: 0, transform: 'translateX(-60%)' }], SHAKE = [0, -10, 9, -6, 3, 0].map((x) => ({ transform: `translateX(${x}px)` }));
const drive = (cv, ride) => { // once its sketch is finished, each ride makes one small move of its own
  if (still() || !cv.animate) return; const o = { transformOrigin: '60% 100%' }, how = (duration) => ({ duration, delay: (cv.busyFor || 900) + 60, easing: 'ease-in-out' });
  // all of them shake on the spot like a running engine: the auto rattles, the bus shudders slowly, the train ticks over its rails, the cab purrs
  const shake = (steps, ms) => cv.animate(steps.map(([x, y, r]) => ({ ...o, translate: `${x}px ${y}px`, rotate: `${r}deg` })), { ...how(ms), easing: 'linear' }), hum = (n, x, y, r) => Array.from({ length: n }, (_, i) => { const k = i && i < n - 1 ? 1 - i / (n * 1.5) : 0; return [x[i % x.length] * k, y[i % y.length] * k, r[i % r.length] * k]; });
  if (cv.move) cv.move.cancel(); cv.move = ride === 'Train' ? shake([0, -2.2, 0, -1.4, 0, 0, 0, -2, 0, -1.2, 0, 0, 0, -1.4, 0, -0.8, 0].map((y, i) => [y ? 0.7 : 0, y, 0]), 1050)
    : ride === 'Cab' ? shake(hum(17, [0.9, -0.9], [-1.5, 0.5], [0.35, -0.35]), 720)
    : ride === 'Bus' ? shake(hum(11, [1.1, -1.1], [-2.6, 0.8], [0.4, -0.4]), 900)
    : cv.animate(Array.from({ length: 13 }, (_, i) => { const k = i && i < 12 ? 1 - i / 20 : 0; return { ...o, translate: `${[1.6, -1.6, 0.8][i % 3] * k}px ${[-2.4, 1][i % 2] * k}px`, rotate: `${[0.7, -0.7][i % 2] * k}deg` }; }), how(760));
};

const SAY = {
  offline: 'No internet right now. Your expenses are safe on this phone.', server: 'Google Sheets had a problem. Kharcha will try again.', busy: 'Google Sheets is busy. Kharcha will try again.', setup: 'The Google link isn’t set up right. Check that the script is deployed for “Anyone”.', script: 'Your Google script needs its update. Until then, everything is kept safely on this phone.',
  no_passcode: 'No passcode is set yet. Open your Sheet and choose Kharcha > Set passcode.', passcode: 'That passcode isn’t right.', wait: 'Too many wrong tries. Wait 15 minutes, then try again.', key: 'Please sign in again.', bad_request: 'That didn’t work. Try again.', blocked: 'Notifications are blocked. Allow them for Kharcha in your phone’s Settings.'
};

if (VIEW) Object.assign(SAY, { offline: 'No internet right now. Try again in a moment.', no_passcode: 'This isn’t switched on yet.', key: 'Please type the passcode again.', server: 'Google had a problem. Try again in a moment.', busy: 'Google is busy. Try again in a moment.', setup: 'This isn’t switched on yet.' });

/* ---------- small parts ---------- */
const Icon = ({ d, size = 24, w = 2.6 }) => html`<svg width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=${w} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d.split(/(?=M)/).map((x, i) => html`<path key=${i} d=${x} />`)}</svg>`;
const Pic = ({ cat, size = 20 }) => { const p = A.ART[cat]; return html`<svg class="pic" width=${size} height=${size} viewBox="0 0 100 100" aria-hidden="true"><path d=${p.a} fill="currentColor" />${p.s && html`<path d=${p.s} fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" />`}${p.c && html`<path class="cf" d=${p.c} />`}${p.k && html`<path class="cs" d=${p.k} stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />`}</svg>`; }; // the parts cut out are painted in the colour behind (--cut). iPhone loses masks when things shrink to nothing
const wide = {}; // how wide each digit is, so numbers sit as tightly as normal text
const width = (ch, weight) => { const k = weight + ch; if (!(k in wide)) { const c = (width.c = width.c || document.createElement('canvas').getContext('2d')); c.font = weight + ' 100px Rubik'; wide[k] = c.measureText(ch).width / 100; } return wide[k]; };
const Roll = ({ text, weight = 800, tight = 0.03, coin }) => html`<span class="roll" role="text" aria-label=${text}>${[...text].map((ch, i) => { const at = text.length - i; if (coin && ch === '₹') return html`<span key=${at} class="coin" aria-hidden="true">₹<u></u></span>`; return html`<span key=${at} aria-hidden="true" style=${{ width: (width(ch, weight) - tight).toFixed(3) + 'em' }}>${/\d/.test(ch) ? html`<i style=${{ transform: `translateY(${-ch * 10}%)`, transitionDelay: at * 22 + 'ms' }}>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => html`<b>${n}</b>`)}</i>` : ch}</span>`; })}</span>`;

// the opening, from Blender: the metal plate, a still of the silver rupee, and spin.js, which draws it live
const HERE = new URL('.', document.currentScript.src), METAL = () => METAL.all || (METAL.all = ['plate.jpg', 'silver.webp'].map((f) => { const i = new Image(); i.src = new URL(f, HERE).href; return i; }));
/** The live rupee: { canvas, spin(ms), fast() }, or null where the phone can't. It gets its own thread, so the app can never make it stutter. */
async function silver() {
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = 900; return c; }, src = new URL('spin.js', HERE).href;
  const own = window.Worker && make().transferControlToOffscreen && await new Promise((r) => {
    let w; const no = () => { if (w) w.terminate(); r(null); }, late = setTimeout(no, 1800); try { w = new Worker(src); const canvas = make(), off = canvas.transferControlToOffscreen(); w.onerror = () => { clearTimeout(late); no(); };
      w.onmessage = ({ data }) => { if (data === 'no') { clearTimeout(late); no(); } if (data === 'ready') { clearTimeout(late); r({ canvas, show: () => w.postMessage({ show: 1 }), fast: () => w.postMessage({ fast: 4 }), end: () => w.terminate(), spin: (ms) => new Promise((done) => { const t = setTimeout(done, ms + 900); w.onmessage = (e) => { if (e.data === 'done') { clearTimeout(t); done(); } }; w.postMessage({ go: ms }); }) }); } }; w.postMessage({ canvas: off }, [off]); } catch (_) { clearTimeout(late); no(); }
  });
  if (own) return own;
  try { // no thread here: draw it on the page
    if (!window.Spin) await new Promise((r, x) => { const e = document.createElement('script'); e.src = src; e.onload = r; e.onerror = x; document.head.append(e); }); const canvas = make(), draw = await window.Spin(canvas); let speed = 1; draw(0);
    return { canvas, show: () => draw(0), fast: () => { speed = 4; }, end() {}, spin: (ms) => new Promise((done) => { let t = 0, last = 0; const tick = (n) => { if (last) t += (n - last) * speed; last = n; draw(Math.min(1, t / ms)); if (t < ms) requestAnimationFrame(tick); else done(); }; requestAnimationFrame(tick); }) };
  } catch (_) { return null; }
}

class Drawing extends Component { // a chalk picture that is rubbed out and drawn again when it changes
  componentDidMount() { const p = this.props; if (p.wait) return; Chalk.show(this.el, p.name, p.hue, { still: still() || p.instant, wipe: false }); if (p.ride) drive(this.el, p.ride); }
  componentDidUpdate(old) {
    const p = this.props; if (p.wait) { if (!old.wait) Chalk.blank(this.el); return; }
    if (old.name !== p.name || old.wait || (p.ride && old.ride !== p.ride) || old.again !== p.again) { Chalk.show(this.el, p.name, p.hue, { still: still() || p.quiet, wipe: !old.wait, time: p.time || 900 }); if (p.ride) drive(this.el, p.ride); } else if (old.h !== p.h || old.dark !== p.dark) Chalk.show(this.el, p.name, p.hue, { still: true });
  }
  shouldComponentUpdate(n) { const p = this.props; return ['name', 'wait', 'h', 'dark', 'ride', 'again'].some((k) => n[k] !== p[k]); }
  componentWillUnmount() { Chalk.stop(this.el); }
  render({ zoom }) { return html`<canvas aria-hidden="true" ref=${(e) => { if (e) { this.el = e; e.zoom = zoom || 1; } }}></canvas>`; }
}
const Flick = ({ on, label, onClick }) => html`<button class=${'flick' + (on ? ' on' : '')} role="switch" aria-checked=${!!on} aria-label=${label} onClick=${onClick}><i></i></button>`;
const Tick = () => html`<span class="tick"><svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true"><path pathLength="1" d="M11 24C14 26 17 30 19.500 34C23 26 30 16 38 9" /></svg></span>`;
const Seg = ({ label, options, value, onPick }) => { const at = options.findIndex((o) => o[0] === value); return html`<div class="seg" role="group" aria-label=${label}><span class="thumb" style=${{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${at * 100}%)` }}></span>${options.map(([id, name]) => html`<button type="button" aria-pressed=${id === value} class=${id === value ? 'on' : ''} onClick=${() => onPick(id)}>${name}</button>`)}</div>`; };

/* every button squashes under the finger and springs back */
addEventListener('pointerdown', (ev) => {
  const b = ev.target.closest && ev.target.closest('button'); if (!b || still() || !b.animate) return;
  const blob = b.querySelector('.blob'); if (blob) blob.animate([{ opacity: 1, transform: 'scale(.55)' }, { opacity: 1, transform: 'scale(1)', offset: 0.35 }, { opacity: 0, transform: 'scale(1.12)' }], { duration: 420, easing: 'ease-out' });
  const s = b.offsetWidth > 200 ? 0.97 : 0.9, down = b.animate([{ scale: 1 }, { scale: s }], { duration: 110, easing: 'ease-out', fill: 'forwards' });
  const up = () => { removeEventListener('pointerup', up); removeEventListener('pointercancel', up); down.cancel(); b.animate([{ scale: s }, { scale: 1 }], { duration: 480, easing: SPRING }); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
}, { passive: true });

/* ---------- the page in Safari: a little iPhone shows how to add Kharcha ----------
   Each scene is a class name, and the stylesheet moves everything to its place. Only transform and opacity ever move. */
const UA = navigator.userAgent, ISPHONE = /iPhone|iPad|iPod/.test(UA) || !!Data.guide;
const SAFARI = !!Data.guide || (/Version\/\d/.test(UA) && !/CriOS|FxiOS|EdgiOS|OPT\/|GSA\//.test(UA)); // only Safari shows these buttons
const SAFARI_NOW = +((UA.match(/Version\/(\d+)/) || [])[1] || 0), BAR = Data.guide || (SAFARI_NOW >= 27 ? 'lines' : SAFARI_NOW >= 26 ? 'dots' : 'share'), LINES = BAR === 'lines', DOTS = BAR === 'dots', NEWER = LINES || DOTS;
// where Share is: iOS 27 has a menu on the left of the address bar, iOS 26 has three dots on the right, and before that Share had its own button
const SHARE = 'M12 14.500V3.500M8 7l4-4 4 4M8 10.500H6.500A1.500 1.500 0 0 0 5 12v7.500A1.500 1.500 0 0 0 6.500 21h11a1.500 1.500 0 0 0 1.500-1.500V12a1.500 1.500 0 0 0-1.500-1.500H16', PLUSBOX = 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3M12 8.500v7M8.500 12h7', MORE = 'M5.500 12h.01M12 12h.01M18.500 12h.01', MENU = 'M5 7h14M5 12h14M5 17h14', TABS = 'M9 9h11v11H9zM5 15V4h11', DOWN = 'M12 4v15M5.500 12.500L12 19l6.500-6.500';
const SCENES = [ // name, which step it belongs to, how long it stays
  ['page', 0, 1150], ...(NEWER ? [['dots', 0, 420], ['menu', 0, 1000], ['share', 0, 560]] : [['sharebar', 0, 560]]),
  ...(LINES ? [['sheet', 1, 1250], ['more', 1, 520], ['find', 1, 1150]] : [['sheet', 1, 1000], ['drag', 1, 1150], ['find', 1, 620]]), ['pick', 1, 560],
  ['form', 2, 1250], ['add', 2, 520], ['land', 2, 1300], ['aim', 2, 700], ['tap', 2, 380], ['open', 2, 1500]
];
class Guide extends Component {
  constructor(p) { super(); this.state = { at: 0, held: false }; }
  componentDidMount() { if (!this.props.wait) this.run(); this.seen = () => { if (document.hidden) clearTimeout(this.t); else if (!this.props.wait) this.run(); }; document.addEventListener('visibilitychange', this.seen); }
  componentDidUpdate(old) { if (old.wait && !this.props.wait) this.run(); }
  componentWillUnmount() { clearTimeout(this.t); document.removeEventListener('visibilitychange', this.seen); }
  run() { clearTimeout(this.t); if (still()) return; this.t = setTimeout(() => { const at = (this.state.at + 1) % SCENES.length; this.setState({ at }, () => this.run()); }, SCENES[this.state.at][2]); }
  step(n) { const at = SCENES.findIndex((x) => x[1] === n), end = SCENES.map((x) => x[1]).lastIndexOf(n); this.setState({ at: still() ? [end, end, end][n] : at }, () => this.run()); }
  render({ onWeb, wait }, { at }) {
    const [name, on] = SCENES[at], long = SCENES.reduce((t, x) => t + (x[1] === on ? x[2] : 0), 0), Key = ({ d, w = 2.4 }) => html`<span class="gkey"><${Icon} size=${19} w=${w} d=${d} /></span>`;
    const line = (d, t, hot) => html`<div class=${'gl' + (hot ? ' hot' : '')}><span>${t}</span><${Icon} size=${17} w=${2.2} d=${d} /></div>`, icon = html`<img alt="" src=${new URL('icon.webp', HERE).href} />`;
    const steps = [
      [NEWER ? html`Tap <${Key} d=${LINES ? MENU : MORE} w=${LINES ? 2.8 : 4.2} /> then <b>Share</b> <${Key} d=${SHARE} />` : html`Tap <b>Share</b> <${Key} d=${SHARE} />`, LINES ? 'Left side of the address bar' : DOTS ? 'Bottom right of Safari' : 'Bottom of Safari'],
      [html`Choose <b>Add to Home Screen</b>`, LINES ? 'Tap View More to find it' : 'Scroll down if you don’t see it'],
      [html`Tap <b>Add</b>`, NEWER && SCENES.findIndex((x) => x[0] === 'land') > at ? 'Leave “Open as Web App” on' : 'Then open it from your Home Screen']
    ];
    return html`<main class=${'sheet hello guide g-' + name + (LINES ? ' g-lines' : DOTS ? '' : ' g-old') + (wait ? ' g-wait' : '')}>
      <h2 data-in>Put Kharcha on<br />your iPhone</h2>
      <div class="gcard" ref=${(e) => { if (e) this.props.card(e); }}><div class="gphone" aria-hidden="true">
        <div class="ghome">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => html`<i key=${i} class=${i === 6 ? 'slot' : ''}></i>`)}</div>
        <div class="gpage"><span class="gmark" ref=${(e) => { if (e) this.props.mark(e); }}>${icon}</span><strong>Kharcha</strong>
          <div class="gbar">${LINES ? html`<span class="gb"><${Icon} size=${15} w=${3} d="M14.500 5l-7 7 7 7" /></span><span class="gurl"><span class="gmore"><${Icon} size=${16} w=${2.8} d=${MENU} /></span>Kharcha</span><span class="gb"><${Icon} size=${16} w=${2.4} d=${TABS} /></span>` : DOTS ? html`<span class="gb"><${Icon} size=${15} w=${3} d="M14.500 5l-7 7 7 7" /></span><span class="gurl">Kharcha</span><span class="gb gmore"><${Icon} size=${17} w=${4.2} d=${MORE} /></span>` : html`<span class="gurl">Kharcha</span><span class="grow"><${Icon} size=${17} w=${2.6} d="M14.500 5l-7 7 7 7" /><${Icon} size=${17} w=${2.6} d="M9.500 5l7 7-7 7" /><span class="gsh"><${Icon} size=${19} w=${2.4} d=${SHARE} /></span><${Icon} size=${17} w=${2.4} d="M12 6.500C10 5 7 4.500 3.500 5v13.500c3.500-.5 6.500 0 8.500 1.500c2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500v13.500" /><${Icon} size=${17} w=${2.4} d="M9 9h11v11H9zM5 15V4h11" /></span>`}</div>
        </div>
        ${NEWER && html`<div class="gmenu">${line(SHARE, 'Share', true)}${line('M7 4h10v16l-5-4-5 4z', 'Bookmark')}${line('M12 5v14M5 12h14', 'New Tab')}</div>`}
        <div class="gshade"></div>
        <div class="gsheet"><u></u><div class="gwin"><div class="glist">${line('M9 9h11v11H9zM5 15V4h11', 'Copy')}${line('M7 4h10v16l-5-4-5 4z', 'Add Bookmark')}${line('M5 6h14M5 12h14M5 18h9', 'Reading List')}${line('M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M15.500 15.500L20.500 20.500', 'Find on Page')}${LINES && html`<div class="gvm">${line('M6 9l6 6 6-6', 'View More')}</div>`}${line(PLUSBOX, 'Add to Home Screen', true)}${line('M4 20l1-4L16 5l3 3L8 19z', 'Markup')}</div></div></div>
        <div class="gform"><div class="gtop"><span>Cancel</span><b>Add</b></div><div class="gname"><span class="gmark"></span><strong>Kharcha</strong></div>${NEWER && html`<div class="gweb"><span>Open as Web App</span><em></em></div>`}</div>
        <div class="gicon">${icon}</div><div class="gopen"><span class="gmark">${icon}</span></div>
        <div class="gfinger"><i></i></div>
      </div></div>
      <ol class="gsteps">${steps.map(([t, small], i) => html`<li key=${i} data-in><button class=${i === on ? 'on' : ''} aria-current=${i === on ? 'step' : null} onClick=${() => this.step(i)}><u key=${on + '-' + (i === on)} style=${{ animationDuration: long + 'ms' }}></u><span class="gn">${i + 1}</span><span class="gt"><span>${t}</span><small><span class="swap" key=${small}>${small}</span></small></span></button></li>`)}</ol>
      <div class=${'gfoot' + (LINES ? ' left' : DOTS ? '' : ' mid')}><button onClick=${onWeb}>Use it here instead</button>${!/iPad/.test(UA) && html`<span class="ghere" aria-hidden="true"><span>${NEWER ? 'It’s here' : 'Here'}</span><${Icon} size=${22} w=${3.2} d=${DOWN} /></span>`}</div>
    </main>`;
  }
}

class App extends Component {
  constructor() {
    super();
    this.state = { kind: 'month', pick: this.favourite(), dark: Data.look === 'dark', intro: !still() && (!this.locked() || (this.guiding() && SAFARI)), ready: still(), quiet: false, warp: false, slid: '', coin: null, inked: 0, settings: false, done: null, again: 0, ride: '', monthly: false, view: 'cal', cal: '', dayOn: '', search: false, q: '', pal: null, palMode: 'more', palAmt: '', palFor: '', reps: false, rep: null, toast: null, sorting: false, editing: '', add: false, analyst: false, detail: '', month: '', months: false, owed: false, noting: null, splitting: false, lending: false, friend: '', lendAmt: '', lendFor: '', note: '', day: Data.today, who: [], all: false, tick: '', cat: 'Food', pay: 'UPI', typed: '', gone: '', busy: false, open: '', pop: null, ...this.size() };
    if (this.state.intro) this.metal = silver();
    this.dark = Data.look === 'dark'; root.classList.toggle('dark', this.dark); this.day = Data.today;
    Data.listen(() => this.forceUpdate());
  }
  locked() { return !!Data.guide || (Data.online && !Data.signedIn); }
  guiding() { return this.locked() && ISPHONE && !(this.state && this.state.web) && !(navigator.standalone === true || matchMedia('(display-mode: standalone)').matches); } // in the browser, before it is on the Home Screen
  favourite() { const t = Data.today, l = C.between(C.rupees(Data.list), t.slice(0, 7) + '-01', t); return l.length ? C.byCat(l.map(place))[0].name : (this.state && this.state.pick) || 'Swiggy'; }
  size() { // a 390-wide stage that covers the whole screen, a hair over every edge so no line of background can show
    const w = innerWidth, framed = w > 500, safe = document.getElementById('safe'), cs = safe && getComputedStyle(safe), t = cs ? parseFloat(cs.paddingTop) || 0 : 0, b = cs ? parseFloat(cs.paddingBottom) || 0 : 0;
    const full = window.fullHeight(); // iPhone leaves the clock's height out of innerHeight, though the app is drawn there too
    const h = full - (framed ? 32 : 0), top = t ? t - 8 : 0, foot = Math.max(0, b - 14), over = framed ? 0 : 1, s = Math.floor(390 * Math.min((w + over) / 390, (h - top - foot) / 700, 1.35) + 0.01) / 390, H = framed ? Math.min(860, h / s) : (h + over) / s;
    root.style.setProperty('--full', full + 'px');
    return { s, H, framed, x: framed ? (w - 390 * s) / 2 : Math.floor((w - 390 * s) / 2), y: framed ? (full - H * s) / 2 : -0.5, top: Math.round(top / s), foot: Math.round(foot / s) };
  }
  componentDidMount() {
    addEventListener('resize', () => { if (!/^INPUT$/.test(document.activeElement.tagName)) this.setState(this.size()); }); // the keyboard must not resize the app
    addEventListener('keydown', (e) => this.key(e)); addEventListener('click', (e) => this.pass(e), true);
    addEventListener('focusout', () => setTimeout(() => { if (!/^INPUT$/.test(document.activeElement.tagName)) { scrollTo(0, 0); this.setState(this.size()); } }, 120)); [80, 400, 1200].forEach((ms) => setTimeout(() => this.setState(this.size()), ms));
    this.swipes(); this.cardSwipe(); addEventListener('scroll', () => { if (scrollX || scrollY) scrollTo(0, 0); }); document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.shut(); else { this.newDay(); this.fresh(); } }); addEventListener('pagehide', () => this.shut());
    addEventListener('online', () => Data.sync()); setInterval(() => { if (document.hidden) return; this.newDay(); if (Data.waiting) Data.sync(); }, 20000);
    const first = document.getElementById('first'); if (!this.state.intro && first) first.remove(); this.repeats();
    if (!VIEW || !this.state.intro) this.fresh(); if (this.state.intro) this.opening().then(() => { if (VIEW) this.fresh(); if (!this.locked()) this.news(); }); else { this.setState({ ready: true }); if (!this.locked()) this.news(); }
  }
  componentDidUpdate() { const s = this.state, m = document.querySelector('meta[name=theme-color]'), v = (this.locked() || s.intro || s.done || (s.add && Data.addLight) ? 'bright' : this.layer() ? (s.analyst && !s.detail ? 'an' : 'deep') : 'ground'); const c = color(v); if (m && m.content !== c) m.content = c; if (!s.framed && this.back !== v) { root.style.background = `var(--${v})`; this.back = v; } if (this.was && !this.locked()) { this.was = false; this.setState({ intro: !still(), ready: still(), pick: this.favourite() }, () => { if (!still()) this.opening(); }); } else if (this.locked() && !s.intro) this.was = true; }

  async fresh() { // view only: with no internet it says how old the numbers are
    await Data.sync(); if (!VIEW || Data.status !== 'offline' || !Data.when || this.locked()) return; const t = new Date(Data.when), d = C.of(t); this.say('No internet. Updated ' + (d === Data.today ? 'at ' + t.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : C.shortDate(d)));
  }

  /* ---------- the calendar moving on ---------- */
  newDay() { // at midnight, or when the app is opened on another day: a new month starts by itself
    const t = Data.today; if (t === this.day) return; const s = this.state, moved = t.slice(0, 7) !== this.day.slice(0, 7); this.day === s.day && !s.editing && this.setState({ day: t }); this.day = t;
    if (moved) this.setState({ month: '', kind: 'month' }, () => this.news()); else { this.forceUpdate(); this.news(); }
    this.repeats();
  }
  news() { // a week, a half month or a month has just finished: show its total once
    if (Data.second || Data.demo || this.locked()) return; const t = Data.today, s = this.state; if (!Data.seen) { Data.seen = C.addDays(t, -1); return; } if (s.busy || s.done || this.layer()) return;
    const all = C.rupees(Data.list), p = C.finished(t).filter((x) => x.b > Data.seen && C.between(all, x.a, x.b).length)[0]; if (p) this.show({ done: p }, 'doneBox', this.boardEl, 36);
  }
  closeDone() { Data.seen = this.state.done.b; this.hide({ done: null }, 'doneBox'); }

  /* ---------- the second page: five quick taps on the big total ---------- */
  knock() { if (VIEW) return; const t = Date.now(); this.knocks = (this.knocks || []).filter((x) => t - x < 2200).concat(t); if (this.knocks.length < 5 || this.state.busy) return; this.knocks = []; if (Data.second) this.leave(); else this.enter(); }
  enter() { this.turn(true); }
  leave() { this.turn(false); }
  async turn(on) { if (VIEW) return; // a black hole opens on Home and swallows it piece by piece, down to a single dot. Then it bursts, and the other page flies out of it
    if (this.state.busy || this.sp || this.turning) return; const run = (this.turning = {}), gone = () => this.turning !== run, end = () => { this.turning = null; this.setState({ quiet: false, busy: false, warp: false }); }; root.dataset.tint = tint();
    const swap = async () => { root.classList.add('flip'); root.classList.toggle('sea', on); Data.second = on; await new Promise((ok) => this.setState({ ...this.home(), ready: true, quiet: true, busy: true }, ok)); void root.offsetWidth; root.classList.remove('flip'); };
    if (still()) { await swap(); return end(); }
    await new Promise((ok) => this.setState({ busy: true, warp: true, toast: null }, ok)); const times = on ? [860, 220, 900] : [720, 160, 820], at = { x: 195, y: this.state.H * 0.45 }, mocha = tint() === 'dark' ? ['#000', '#d8a983', '#f6ede2'] : ['#f3ece1', '#d3a27c', '#f8efe4'], green = [this.dark ? '#0b1f04' : '#f1f6ec', '#97ea63', '#e3fad2'], [a, b] = on ? [green, mocha] : [mocha, green];
    Chalk.space(this.spaceEl, { ...at, from: a[0], hole: on ? '#0c0603' : '#030a01', to: b[0], dust: [a[2], b[2]], ring: [a[1], b[1]], times, fast: () => (hurry ? 4 : 1) });
    const fell = await this.orbit(at, times[0], true); if (gone()) return; const seen = (v) => { this.mainEl.style.visibility = this.navEl.style.visibility = v; }; seen('hidden'); await swap(); await wait(times[1]); if (gone()) return seen(''); fell.forEach((x) => x.cancel()); const flying = this.orbit(at, times[2] + 120, false); seen(''); const out = await flying; out.forEach((x) => x.cancel()); if (!gone()) end();
  }
  orbit({ x, y }, time, falling) { // every piece of the page on its own curve, into the hole or out of it
    const S = this.state.s, b = this.box.getBoundingClientRect(), list = [...this.mainEl.querySelectorAll('.say, .top .ring, .total .roll > span, .seg, .board, .bars button, .apple'), ...this.navEl.querySelectorAll('button')].map((el) => { const r = el.getBoundingClientRect(), dx = (r.left + r.width / 2 - b.left) / S - x, dy = (r.top + r.height / 2 - b.top) / S - y; return { el, d: Math.hypot(dx, dy), a: Math.atan2(dy, dx), dx, dy }; }), far = Math.max(...list.map((p) => p.d)), N = 28, hole = (t) => { const k = Math.min(1, t * 1.04); return (Math.hypot(195, Math.max(y, this.state.H - y)) + 30) * k * k * k * (k * (6 * k - 15) + 10); }; // how far the hole has opened
    return Promise.all(list.map(({ el, d, a, dx, dy }) => { const late = (d / far) * 0.26, turn = 0.95, ink = el.matches('.say, .total span') && getComputedStyle(el).color;
      const frames = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, u = falling ? Math.max(0, (t - late) / (1 - late)) : Math.min(1, t / (0.7 + late)), p = falling ? u * u * u : Math.pow(1 - u, 3.4), w = a + turn * p, q = d * (1 - p); // in: slowly, then all at once. Out: all at once, then a soft landing
        return { transform: `translate(${(Math.cos(w) * q - dx).toFixed(2)}px, ${(Math.sin(w) * q - dy).toFixed(2)}px) rotate(${(0.42 * p).toFixed(3)}rad) scale(${Math.max(0.01, 1 - 0.985 * p).toFixed(3)})`, opacity: Math.max(0, Math.min(1, (0.97 - p) * 7)).toFixed(2), ...(ink ? { color: falling && hole(t) > q - 46 ? color('bright') : ink } : {}) }; });
      return play(el, frames, { duration: time, fill: 'both' }); }));
  }
  melt(change) { const run = (this.turning = {}); if (!still()) root.classList.add('melt'); change(); setTimeout(() => { if (this.turning !== run) return; this.turning = null; root.classList.remove('melt'); this.setState({ inked: this.state.inked + 1 }); }, still() ? 0 : 760); }
  home() { return { month: '', kind: 'month', pick: this.favourite(), add: false, analyst: false, detail: '', months: false, dayOn: '', search: false, q: '', owed: false, pal: null, reps: false, rep: null, act: false, tryIt: '', noting: null, splitting: false, lending: false, friend: '', lendAmt: '', lendFor: '', settings: false, open: '', pop: null, tick: '', editing: '', typed: '', note: '', who: [], monthly: false, toast: null }; }
  shut() { // leaving the app closes the second page at once, whatever was open on it
    this.knocks = []; if (this.turning) { this.turning = null; [this.mainEl, this.navEl].forEach((el) => el && el.getAnimations({ subtree: true }).forEach((a) => a.cancel())); this.mainEl.style.visibility = this.navEl.style.visibility = ''; this.setState({ busy: false, ready: true, quiet: false, warp: false }); } root.classList.remove('melt'); if (!Data.second) return; root.classList.add('flip'); root.classList.remove('sea'); Data.second = false; if (this.sp) this.sp.done();
    this.setState({ ...this.home(), ready: true, busy: false }); setTimeout(() => root.classList.remove('flip'), 60);
  }
  async opening() { // the metal rupee of the opening picture is already there. It turns, the light goes round the metal, and it becomes the rupee of your total
    const first = document.getElementById('first'), frame = () => new Promise((r) => requestAnimationFrame(r)), soon = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
    const [live] = await Promise.all([soon(this.metal, 2600), soon(Promise.all(METAL().map((i) => i.decode().catch(() => {}))), 2500)]), box = this.introEl; if (!box) return; await frame(); await frame(); if (first) first.remove();
    let spun = Promise.resolve();
    if (live) { // the still hands over to the live one, then everything moves by itself: nothing here waits for the app
      this.live = live; box.append(live.canvas); live.show(); const eye = document.createElement('canvas'); eye.width = eye.height = 24; const look = eye.getContext('2d', { willReadFrequently: true }), seen = () => { look.clearRect(0, 0, 24, 24); look.drawImage(live.canvas, 0, 0, 24, 24); return look.getImageData(0, 0, 24, 24).data.some((v, i) => i % 4 === 3 && v > 200); };
      for (let i = 0; i < 60 && !seen(); i++) await frame(); await frame(); await frame(); box.querySelector('img').style.visibility = 'hidden'; // never hide the still before the live one is really on the screen
      play(this.plateEl, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-64deg)' }], { duration: 1650, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'both' }); if (hurry) live.fast(); spun = live.spin(1050); await Promise.race([spun, wait(980)]);
    }
    const guide = this.guiding(), sum = guide ? this.markEl : this.totalEl; if (sum) sum.classList.add('land'); this.setState({ ready: true }); await frame(); const spot = sum && (guide ? sum : sum.querySelector('.coin u')), go = [this.fold()]; if (guide) this.rise(this.box);
    if (spot && this.introEl) { const a = box.getBoundingClientRect(), b = spot.getBoundingClientRect(), S = this.state.s, k = b.width / a.width, x = (b.left + b.width * 0.5 - a.left - a.width * 0.5) / S, y = (b.top + b.height * 0.5 - a.top - a.height * 0.5) / S; // it lifts a little, then drops into its place in the total and stays there
      go.push(play(box, [{ transform: 'translate(0px, 0px) scale(1)', opacity: 1, easing: 'cubic-bezier(.4,0,.6,1)' }, { transform: `translate(${x * 0.18}px, ${y * 0.3}px) scale(1.06)`, opacity: 1, offset: 0.26, easing: 'cubic-bezier(.5,0,.15,1)' }, { transform: `translate(${x}px, ${y}px) scale(${k})`, opacity: 1, offset: 0.8 }, { transform: `translate(${x}px, ${y}px) scale(${k})`, opacity: 0 }], { duration: 720, fill: 'forwards' }), (async () => { await wait(560); sum.classList.remove('land'); if (spot.isConnected) spot.animate([{ scale: '1.16' }, { scale: '.96', offset: 0.5 }, { scale: '1' }], { duration: 380, easing: 'ease-out' }); })()); }
    await Promise.all([...go, spun]); if (sum) sum.classList.remove('land'); if (live) live.end(); this.live = null; this.setState({ intro: false });
  }
  async fold() { // the metal folds into the big card. Four boxes slide inside each other, which the phone can do at its full speed. Cutting out a shape would not be
    const [a, b, c, d] = this.folds, q = this.rect(this.boardEl), O = 16, t = q.t + O, f = q.b + O, w = this.box.offsetWidth + 2 * O, k = (w - q.l - q.r - 2 * O) / w, x = (q.l - q.r) / 2, how = { duration: 600, easing: SMOOTH, fill: 'both' }, move = (el, y, more = '') => play(el, [{ transform: 'translate(0px, 0px) scale(1, 1)' }, { transform: `translate(${more || '0px'}, ${y}px) scale(${el === a ? k : 1}, 1)` }], how);
    await Promise.all([move(a, 0, x + 'px'), move(b, t), move(c, -(t + f)), move(d, f), play(this.plateEl.parentNode, [{ opacity: 1 }, { opacity: 1, offset: 0.1 }, { opacity: 0, offset: 0.55 }, { opacity: 0 }], { duration: 600, fill: 'both' }), play(a, [{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 680, fill: 'both' })]);
  }

  /* ---------- growing and shrinking ---------- */
  rect(el) { const a = el.getBoundingClientRect(), b = this.box.getBoundingClientRect(), s = this.state.s; return { t: (a.top - b.top) / s, l: (a.left - b.left) / s, r: (b.right - a.right) / s, b: (b.bottom - a.bottom) / s, round: Math.min(a.width, a.height) / s / 2 }; }
  surface(el) { if (el.matches('.row')) el = el.querySelector('.front'); for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && c !== 'transparent' && !/, 0\)$/.test(c)) return c; } return color('ground'); }
  async clip(sheet, from, grow, round, pairs) { // the screen takes on the colour of what it grows from and shrinks into, and melts into it at the end, so nothing ever blinks
    if (still() || !sheet || !from || !from.isConnected) return; const q = this.rect(from), small = `inset(${q.t}px ${q.r}px ${q.b}px ${q.l}px round ${round || q.round}px)`, big = 'inset(-15px -15px -15px -15px round 50px)', how = { duration: grow ? 560 : 500, easing: SMOOTH, fill: 'both' }, own = getComputedStyle(sheet).backgroundColor, its = this.surface(from), shade = (c) => { const m = c.match(/[\d.]+/g) || [0, 0, 0]; return (+m[0] + +m[1] + +m[2]) / (/^color/.test(c) ? 3 : 765); }, far = Math.abs(shade(own) - shade(its)) > 0.6 ? color('bright') : null, flying = !!pairs;
    const all = [play(sheet, [{ clipPath: grow ? small : big }, { clipPath: grow ? big : small }], how), play(sheet, grow ? [{ backgroundColor: its, opacity: flying ? 1 : 0, offset: 0 }, { backgroundColor: its, opacity: 1, offset: 0.1 }, ...(far ? [{ backgroundColor: far, offset: 0.24 }] : []), { backgroundColor: own, offset: 0.46 }, { backgroundColor: own, opacity: 1, offset: 1 }] : [{ backgroundColor: own, opacity: 1, offset: 0 }, ...(far ? [{ backgroundColor: far, offset: 0.22 }] : []), { backgroundColor: its, offset: 0.44 }, { backgroundColor: its, opacity: 1, offset: 0.62 }, { backgroundColor: its, opacity: 0, offset: 1 }], { ...how, easing: 'linear' }), ...this.fly(pairs, grow, how)];
    if (!grow) this.redraw(from);
    const done = await Promise.all(all); if (grow) done.forEach((a) => a.cancel());
  }
  redraw(el) { // the little icon is drawn line by line while the screen fades into its button
    if (!el.matches('.ring, .plus')) return; const all = [...el.querySelectorAll('svg path')], n = el.querySelector('.count'), step = Math.min(150, 420 / Math.max(1, all.length));
    all.forEach((p, i) => { p.setAttribute('pathLength', '1'); p.animate([{ strokeDasharray: '1 1.2', strokeDashoffset: 1.02 }, { strokeDasharray: '1 1.2', strokeDashoffset: 0 }], { duration: 460, delay: 330 + i * step, easing: 'ease-in-out', fill: 'backwards' }).finished.catch(() => {}).then(() => p.removeAttribute('pathLength')); });
    if (n) n.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 460, delay: 1020, easing: SPRING, fill: 'backwards' });
  }
  fly(pairs, grow, how) { // a sketch, a name or an amount that is on both screens travels between its two places
    const S = this.state.s, list = (pairs ? pairs() : []).filter(([a, b]) => a && b && a.isConnected && b.isConnected).map(([a, b, pic]) => { const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(), ca = getComputedStyle(a), cb = getComputedStyle(b), k = pic ? A.height / B.height : parseFloat(ca.fontSize) / parseFloat(cb.fontSize); return [b, { transform: `translate(${(pic ? A.right - B.right : A.left - B.left) / S}px, ${(A.top - B.top) / S}px) scale(${k})`, color: ca.color }, { transform: 'none', color: cb.color }, pic]; });
    return list.map(([b, there, here, pic]) => { b.style.transformOrigin = pic ? '100% 0' : '0 0'; return play(b, grow ? [there, here] : [here, there], how); });
  }
  rise(sheet) { if (still() || !sheet) return; [...sheet.querySelectorAll('[data-in]')].forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: 90 + i * 45, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }));
    sheet.querySelectorAll('.duel div').forEach((el, i) => el.animate([{ transform: 'scaleY(.2)' }, { transform: 'none' }], { duration: 850, delay: 180 + i * 110, easing: SPRING, fill: 'backwards' })); }
  greet() { if (still() || !this.mainEl) return; [...this.mainEl.children].forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: i * 32, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' })); } // Home arriving
  say(text, undo) { const id = Math.random(); this.setState({ toast: { id, text, undo } }); clearTimeout(this.hush); this.hush = setTimeout(() => this.setState({ toast: null }), undo ? 5000 : 3200); }
  fade(sheet, keep) { if (still() || !sheet) return; [...sheet.children].filter((el) => !(keep && el.matches('.hero'))).forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: keep ? 90 : 150, fill: 'forwards' })); }
  async show(change, ref, from, round, pairs) { if (this.state.busy) return; (this.from = this.from || {})[ref] = [from, round, pairs]; await new Promise((ok) => this.setState({ ...change, busy: true }, ok)); const box = this[ref].querySelector('[data-type]'); if (box) box.focus({ preventScroll: true }); this.rise(this[ref]); await this.clip(this[ref], from, true, round, pairs); this.setState({ busy: false }); }
  async hide(change, ref, to, round) { if (this.state.busy) return; if (document.activeElement) document.activeElement.blur(); this.setState({ busy: true }); const [from, was, pairs] = this.from[ref], back = to ? null : pairs; this.fade(this[ref], back); if (!back) await wait(60); await this.clip(this[ref], to || from, false, round || was, back); this.setState({ ...change, busy: false }); }

  /* ---------- taps ---------- */
  openAdd() { if (VIEW) return; this.show({ add: true, typed: '', gone: '', editing: '', cat: this.state.pick, ride: '', monthly: false, pay: 'UPI', note: '', day: Data.today, who: [], all: false, stay: false }, 'addBox', this.plusEl); }
  addOn(day, from, round) { if (VIEW) return; this.show({ add: true, typed: '', gone: '', editing: '', cat: this.state.pick, ride: '', monthly: false, pay: 'UPI', note: '', day, who: [], all: false, stay: true }, 'addBox', from, round); } // from the calendar: it goes back to the calendar
  closeAdd() { this.hide({ add: false, editing: '' }, 'addBox'); }
  openEdit(e, from) { // the same screen as adding, filled in
    if (VIEW) return;
    const o = e.owed || [], names = [...new Set(o.map((x) => x.who))], each = o.filter((x) => x.who === names[0]).reduce((t, x) => t + x.amt, 0), ride = e.cat === 'Travel' ? C.ride(e.name) : ''; this.show({ add: true, editing: e.id, typed: String(e.amt / 100), gone: '', cat: e.cat, pay: e.pay, day: e.d, ride, monthly: false, note: e.name === e.cat || e.name === ride ? '' : ride && e.name.startsWith(ride + ', ') ? e.name.slice(ride.length + 2) : e.name, who: names, all: !!o.length && each * names.length > e.amt * 0.99 }, 'addBox', from, 34, () => [[from.querySelector('.front > b'), this.typedEl]]);
  }
  openAnalyst() { if (!this.state.analyst) this.show({ analyst: true }, 'anBox', this.anBtn); }
  goHome() { // Home opens out of its own button, from the Analyst or from another month
    const s = this.state; if (!s.analyst && !s.month) return this.setState({ again: s.again + 1 }); if (this.sp || s.busy) return;
    this.spread(() => { root.classList.add('flip'); return new Promise((ok) => this.setState({ analyst: false, month: '', kind: 'month', open: '', ready: still(), pick: s.month ? this.favourite() : s.pick }, ok)); }, null, 'home', this.homeEl);
  }
  openMonths(from = this.sayEl) { this.show({ months: true, view: 'cal', cal: this.state.month || Data.today.slice(0, 7) }, 'monBox', from, 23); }
  pickMonth(m) { this.setState({ month: m === Data.today.slice(0, 7) ? '' : m, kind: 'month' }); this.hide({ months: false }, 'monBox'); }
  openOwed() { this.show({ owed: true, tick: '', sure: '' }, 'oweBox', this.owedEl, 24); }
  openSearch(from) { this.show({ search: true, q: '', open: '', sorting: false }, 'findBox', from); }
  openDay(d, from) { this.show({ dayOn: d, open: '' }, 'dayBox', from, 24); }
  pickRide(ride) { this.wasRide = ride; const n = this.state.note; this.setState({ ride: ride === this.state.ride ? '' : ride, note: C.ride(n) ? '' : n }); }
  title() { const s = this.state; return s.cat === 'Travel' && s.ride ? (s.note ? (C.ride(s.note) === s.ride ? s.note : s.ride + ', ' + s.note) : s.ride) : s.note || s.cat; }
  repeats() { // adds whatever repeats and is due. The month is remembered, so opening the app twice never adds it twice
    if (VIEW || Data.second || this.locked()) return; const names = []; let changed = false;
    const next = (Data.repeats || []).map((r) => { const days = C.due(r, Data.today); if (!days.length) return r; changed = true; names.push(r.name + ' ' + C.money(r)); days.forEach((d) => Data.add({ id: 'rep-' + r.id + '-' + d.slice(0, 7), d, name: r.name, cat: r.cat, amt: r.amt, pay: r.pay, cur: r.cur, owed: [] })); return { ...r, last: days[days.length - 1].slice(0, 7) }; });
    if (changed) { Data.repeats = next; this.say('Added ' + people(names)); }
  }
  openNote(from) { this.show({ noting: { text: this.state.note } }, 'noteBox', from, 21); }
  keepNote() { const n = this.state.noting, text = n.text.trim().replace(/\s+/g, ' ').slice(0, 40); this.setState({ note: text }); this.hide({ noting: null, open: '' }, 'noteBox'); }
  openSplit(from) { this.show({ splitting: true, friend: '' }, 'splitBox', from, 21); }
  addFriend(name) { const n = name.replace(/[,()\d|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 16), who = this.state.who; if (n && who.length < 5 && !who.some((x) => x.toLowerCase() === n.toLowerCase())) this.setState({ who: who.concat(n[0].toUpperCase() + n.slice(1)) }); this.setState({ friend: '' }); }
  keepSplit() { if ((this.state.friend || '').trim()) this.addFriend(this.state.friend); this.hide({ splitting: false }, 'splitBox'); }
  share() { const s = this.state, amt = Math.round(+s.typed * 100), n = s.who.length; return n ? Math.floor(amt / (n + (s.all ? 0 : 1)) / 100) * 100 || Math.floor(amt / (n + (s.all ? 0 : 1))) : 0; } // whole rupees, so nobody owes ₹33.33
  openLend(from) { this.show({ lending: true, friend: '', lendAmt: '', lendFor: '' }, 'lendBox', from, 23); }
  keepLend(e) {
    if (e) e.preventDefault(); const s = this.state, clean = (t, n) => t.replace(/\s+/g, ' ').trim().slice(0, n), who = clean(s.friend.replace(/[,()\d|]/g, ' '), 16), amt = Math.round(parseFloat(s.lendAmt) * 100);
    const miss = !who ? 'friend2' : !(amt > 0 && amt <= 1e10) ? 'lend-amt' : ''; if (miss) { const el = document.getElementById(miss); el.focus({ preventScroll: true }); if (!still()) el.animate(SHAKE, { duration: 340 }); return; }
    Data.lend(who[0].toUpperCase() + who.slice(1), amt, clean(s.lendFor, 40) || 'Lent'); this.hide({ lending: false }, 'lendBox');
  }
  /* who owes you: one row for each friend, however many times you paid for them */
  debts() { return Data.list.concat(Data.lent).flatMap((e) => (e.owed || []).map((o, i) => ({ e, o, i }))).sort((x, y) => (x.e.d < y.e.d ? 1 : x.e.d > y.e.d ? -1 : (y.e.at || 0) - (x.e.at || 0))); }
  friends() { const m = new Map(); this.debts().filter((x) => !x.o.paid).forEach((x) => { const key = x.o.who.toLowerCase() + '|' + x.e.cur, g = m.get(key) || { key, who: x.o.who, cur: x.e.cur, amt: 0, items: [] }; g.amt += x.o.amt; g.items.push(x); m.set(key, g); }); return [...m.values()]; }
  write(map) { const old = [...map.keys()].map((id) => { const e = Data.list.concat(Data.lent).find((x) => x.id === id); return [id, e.owed]; }); map.forEach((owed, id) => Data.change(id, { owed: this.neat(owed) })); return () => old.forEach(([id, owed]) => Data.change(id, { owed })); } // gives back the way to undo it
  neat(owed) { const o = []; owed.forEach((x) => { const same = o.find((y) => y.who.toLowerCase() === x.who.toLowerCase() && y.paid === x.paid); if (same) same.amt += x.amt; else o.push({ ...x }); }); return o; } // one line for what is open and one for what is paid
  payback(g, amt) { // the oldest money is paid back first
    const map = new Map(); let left = amt; [...g.items].reverse().forEach(({ e, o }) => { if (!left) return; const take = Math.min(left, o.amt); left -= take; map.set(e.id, (map.get(e.id) || e.owed).flatMap((x) => (x === o ? [...(take < o.amt ? [{ ...o, amt: o.amt - take }] : []), { ...o, amt: take, paid: true }] : [x]))); }); return this.write(map);
  }
  async settle(g, el) { // the tick is drawn, the row folds away, and it comes off what you spent
    if (this.state.busy) return; this.setState({ busy: true, tick: g.key }); const joined = this.join(this.oweBox, 1, this.friends().length === 1); await wait(480);
    if (el && !still()) await play(el, [{ height: '68px', marginBottom: '8px', opacity: 1 }, { height: '0px', marginBottom: '0px', opacity: 0 }], { duration: 300, easing: 'ease-in-out', fill: 'forwards' });
    await joined; this.setState({ busy: false, tick: '' }); this.say(g.who + ' paid ' + C.money(g), this.payback(g, g.amt));
  }
  join(box, part, stay) { const cv = box && box.querySelector('.hero canvas'); return !cv || still() ? Promise.resolve() : new Promise((ok) => { Chalk.join(cv, ON_DEEP, { part, stay, met: ok }).then(ok); }); } // the two halves of the note come together: all the way for everything, part of the way for a part
  unpay({ e, o }) { this.write(new Map([[e.id, e.owed.map((x) => (x === o ? { ...o, paid: false } : x))]])); }
  async forget({ e, o }, el) { // takes one amount off. If it came from an expense, the expense itself stays
    if (this.state.busy) return; const row = el.closest('.debt'); if (row && !still()) await play(row, FOLD, { duration: 420, easing: 'ease-in-out', fill: 'forwards' });
    if (/^lent-/.test(e.id)) { Data.drop(e.id); this.say('Deleted ' + C.money({ amt: o.amt, cur: e.cur }), () => Data.restore(e)); } else this.say('Deleted ' + C.money({ amt: o.amt, cur: e.cur }), this.write(new Map([[e.id, e.owed.filter((x) => x !== o)]])));
  }
  openPal(g, from) { this.show({ pal: { key: g.key, who: g.who, cur: g.cur }, palMode: 'more', palAmt: '', palFor: '' }, 'palBox', from, 34, () => [[from.querySelector('.who strong'), this.palBox.querySelector('.cap .name')], [from.querySelector('.who .roll'), this.palBox.querySelector('.cap .roll')]]); }
  async keepPal(ev) {
    ev.preventDefault(); const s = this.state, g = this.friends().find((x) => x.key === s.pal.key), amt = Math.round(parseFloat(s.palAmt) * 100), box = document.getElementById('pal-amt'); if (!(amt > 0 && amt <= 1e10)) { box.focus({ preventScroll: true }); if (!still()) box.parentElement.animate(SHAKE, { duration: 340 }); return; }
    if (s.palMode === 'more') { Data.lend(s.pal.who, amt, s.palFor.replace(/\s+/g, ' ').trim().slice(0, 40) || 'Lent', s.pal.cur); this.setState({ palAmt: '', palFor: '' }); document.activeElement.blur(); return; }
    if (!g || s.busy) return; const paid = Math.min(amt, g.amt), full = paid === g.amt; document.activeElement.blur(); this.setState({ busy: true }); await this.join(this.palBox, full ? 1 : 0.35 + 0.45 * (paid / g.amt), full); this.setState({ busy: false }); const undo = this.payback(g, paid); this.setState({ palAmt: '' }); this.say(g.who + ' paid ' + C.money({ amt: paid, cur: g.cur }), undo); if (full) setTimeout(() => this.state.pal && this.hide({ pal: null }, 'palBox', this.oweBox.querySelector('.plusone')), still() ? 0 : 900);
  }
  openDetail(name, el, round) { const at = (q) => this.detBox.querySelector(q); this.show({ detail: name, open: '', sorting: false }, 'detBox', el, round, () => (name === CARD ? [[el.querySelector('span'), at('.cap .name')], [el.querySelector('.roll'), at('.cap .roll')]] : [[el.querySelector('canvas'), at('.hero canvas'), true], [el.querySelector('.cap .name'), at('.cap .name')], [el.querySelector('.cap .amt'), at('.cap .amt')]])); }
  closeDetail() { this.hide({ detail: '', open: '' }, 'detBox'); }
  type(t) {
    const s = this.state, v = s.typed; let n = v;
    if (t === '⌫') n = v.slice(0, -1); else if (t === '.') n = v.includes('.') ? v : (v || '0') + '.'; else if (!/\.\d\d$/.test(v) && v.replace(/\D/g, '').length < 6) n = (v + t).replace(/^0+(?=\d)/, '');
    this.setState({ typed: n, gone: t === '⌫' && v ? { ch: v.slice(-1), id: Math.random() } : '' });
  }
  async save(amt, name) {
    const s = this.state; if (s.busy) return;
    if (!(amt > 0)) { if (!still()) this.typedEl.animate([0, -12, 11, -8, 5, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 380 }); return; }
    const usd = s.pay === CARD, old = s.editing && Data.list.find((x) => x.id === s.editing), each = name ? 0 : this.share(), had = (who) => ((old && old.owed) || []).reduce((t, o) => t + (o.who === who && o.paid ? o.amt : 0), 0), e = { d: s.day, name: name || this.title(), cat: s.cat, amt: Math.round(amt * 100), pay: s.pay, cur: usd ? 'USD' : 'INR', owed: each ? s.who.flatMap((who) => { const paid = Math.min(each, had(who)); return [...(paid < each ? [{ who, amt: each - paid, paid: false }] : []), ...(paid ? [{ who, amt: paid, paid: true }] : [])]; }) : [] }, bar = usd ? CARD : place(e).cat;
    if (old) { await this.hide({ add: false, editing: '', open: '' }, 'addBox'); Data.change(old.id, e); return; }
    if (s.monthly) { Data.repeats = (Data.repeats || []).concat({ id: Date.now().toString(36), name: e.name, cat: e.cat, amt: e.amt, cur: e.cur, pay: e.pay, day: C.dayOf(e.d), last: e.d.slice(0, 7), from: e.d.slice(0, 7) }); setTimeout(() => this.say(e.name + ' will add itself every ' + C.nth(C.dayOf(e.d))), still() ? 0 : 900); }
    if (s.stay) { await this.hide({ add: false }, 'addBox'); Data.add(e); return; } // back to the calendar, where the day turns greener
    const month = s.day.slice(0, 7) === Data.today.slice(0, 7) ? '' : s.day.slice(0, 7);
    if (s.analyst) this.setState({ analyst: false });
    await new Promise((ok) => this.setState({ month, kind: 'month', ...(usd ? {} : { pick: bar }) }, ok));
    await this.hide({ add: false, editing: '' }, 'addBox', usd ? this.appleEl : this.barsEl.children[order().indexOf(bar)], 22); // the screen folds into its bar, then the bar grows
    const bin = usd ? this.appleEl : this.barsEl.children[order().indexOf(bar)]; await this.dropCoin(bin); Data.add(e); if (!still()) bin.animate([{ scale: '1 1' }, { scale: '1.12 .9', offset: 0.18 }, { scale: '.95 1.06', offset: 0.46 }, { scale: '1.02 .985', offset: 0.72 }, { scale: '1 1' }], { duration: 620, easing: 'ease-out' });
    const id = Math.random(); this.setState({ pop: { cat: bar, text: '+' + C.money(e), id } }); setTimeout(() => this.state.pop && this.state.pop.id === id && this.setState({ pop: null }), 1700);
  }
  async dropCoin(bin) { // a chalk coin falls into the bar
    if (still() || !bin) return; const S = this.state.s, b = this.box.getBoundingClientRect(), r = bin.getBoundingClientRect(), x = (r.left + r.width / 2 - b.left) / S - 23, y = (r.top - b.top) / S - 6; await new Promise((ok) => this.setState({ busy: true, coin: { x } }, ok)); Chalk.whole(this.coinEl, 'Coin', { f: color('bright'), l: color('night'), d: color('night') });
    await play(this.coinEl, [{ transform: 'translateY(-60px) rotate(-200deg)', easing: 'cubic-bezier(.3,.08,.85,.6)' }, { transform: `translateY(${y}px) rotate(0deg)`, opacity: 1, offset: 0.86 }, { transform: `translateY(${y + 26}px) scale(.3)`, opacity: 0 }], { duration: 500, fill: 'both' }); this.setState({ busy: false, coin: null });
  }
  async remove(id, el) { if (VIEW) return; const e = Data.list.find((x) => x.id === id); if (!e || this.state.busy) return; if (el && !still()) await play(el, FOLD, { duration: 460, easing: 'ease-in-out', fill: 'forwards' }); this.setState({ open: '' }); Data.drop(id); this.say('Removed ' + e.name + ' ' + C.money(e), () => Data.restore(e)); }
  theme() { // every tap counts: a tap while the colour is still spreading turns it around
    this.dark = !this.dark; Data.look = this.dark ? 'dark' : 'light'; const sp = this.sp; if (sp && sp.kind === 'theme' && !sp.over) { sp.back = !sp.back; if (sp.anim) sp.anim.playbackRate *= -1; return; }
    const set = (dark) => () => { root.classList.add('flip'); root.classList.toggle('dark', dark); return new Promise((ok) => this.setState({ dark }, ok)); }; this.spread(set(this.dark), set(!this.dark), 'theme', this.themeEl);
  }
  async spread(change, undo, kind, from) { // the new screen spreads out of the button you tapped, or melts in when there is no button
    while (this.sp) await this.sp.done(); const calmly = () => { clearTimeout(this.calmer); this.calmer = setTimeout(() => root.classList.remove('flip'), 80); }, arrive = () => { if (kind !== 'home') return; clearTimeout(this.calmer); void root.offsetWidth; root.classList.remove('flip'); this.greet(); this.setState({ ready: true }); };
    if (!document.startViewTransition || still() || document.hidden) { await change(); arrive(); return calmly(); }
    const sp = (this.sp = { kind, back: false }); sp.done = () => sp.over || (sp.over = (async () => { if (sp.back && undo) await undo(); sp.go.skipTransition(); await sp.go.finished.catch(() => {}); this.sp = null; arrive.did || arrive(); calmly(); })());
    const b = from && from.getBoundingClientRect(), x = b && b.left + b.width / 2, y = b && b.top + b.height / 2, far = b && Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)); if (kind === 'theme') sp.rect = b;
    sp.go = document.startViewTransition(change); sp.go.ready.then(() => {
      if (sp.over || sp.back) return sp.done(); arrive.did = true; arrive(); const small = `circle(0px at ${x}px ${y}px)`, full = `circle(${far}px at ${x}px ${y}px)`;
      root.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 6e4, pseudoElement: '::view-transition-old(root)' }); // keeps the other screen in place until we say so
      sp.anim = root.animate({ clipPath: [small, full] }, { duration: 560, easing: SMOOTH, fill: 'both', pseudoElement: '::view-transition-new(root)' }); if (hurry) sp.anim.playbackRate = 4; sp.anim.onfinish = sp.done;
    }).catch(sp.done);
  }
  async pass(e) { // a tap that lands while something is still moving
    if (this.dragged) { this.dragged = false; e.stopPropagation(); e.preventDefault(); return; } if (!e.isTrusted) return;
    const s = this.state, x = e.clientX, y = e.clientY, last = this.tapped, now = Date.now(); this.tapped = { x, y, t: now }; if ((e.target.closest && e.target.closest('.stage')) || !(this.sp || s.busy || s.intro)) return;
    if (this.sp && this.sp.rect) { const r = this.sp.rect; if (x > r.left - 4 && x < r.right + 4 && y > r.top - 4 && y < r.bottom + 4) return this.theme(); }
    if (last && now - last.t < 380 && Math.hypot(last.x - x, last.y - y) < 34) return; // a double tap by accident is still one tap
    const mine = (this.queued = {}); hurry = true; [...pauses].forEach((go) => go()); moving.forEach((a) => { a.playbackRate = 4; }); if (this.live) this.live.fast(); if (this.sp) await this.sp.done();
    for (let i = 0; i < 90 && (this.state.busy || this.state.intro); i++) await new Promise((r) => setTimeout(r, 16)); hurry = false; if (this.queued !== mine) return;
    const el = document.elementFromPoint(x, y), b = el && el.closest('button, h1.total'); if (b) b.click();
  }

  /* ---------- the screen on top, and swiping it away ---------- */
  layer() { // [its element, close it with its animation, what changes when it is swiped away]
    const s = this.state, go = (on, ref, close, change) => on && [ref, close, change];
    return go(s.noting, 'noteBox', () => this.keepNote(), () => ({ noting: null, note: s.noting.text.trim().replace(/\s+/g, ' ').slice(0, 40) })) || go(s.splitting, 'splitBox', () => this.keepSplit(), () => ({ splitting: false })) || go(s.done, 'doneBox', () => this.closeDone(), null)
      || go(s.rep, 'repForm', () => this.hide({ rep: null }, 'repForm'), () => ({ rep: null })) || go(s.reps, 'repBox', () => this.hide({ reps: false }, 'repBox'), () => ({ reps: false })) || go(s.act, 'actBox', () => this.hide({ act: false }, 'actBox'), () => ({ act: false })) || go(s.settings, 'setBox', () => this.closeSettings(), () => ({ settings: false })) || go(s.lending, 'lendBox', () => this.hide({ lending: false }, 'lendBox'), () => ({ lending: false })) || go(s.add, 'addBox', () => this.closeAdd(), () => ({ add: false, editing: '' }))
      || go(s.pal, 'palBox', () => this.hide({ pal: null }, 'palBox'), () => ({ pal: null })) || go(s.owed, 'oweBox', () => this.hide({ owed: false }, 'oweBox'), () => ({ owed: false })) || go(s.dayOn, 'dayBox', () => this.hide({ dayOn: '', open: '' }, 'dayBox'), () => ({ dayOn: '', open: '' })) || go(s.search, 'findBox', () => this.hide({ search: false, open: '' }, 'findBox'), () => ({ search: false, open: '' }))
      || go(s.months, 'monBox', () => this.hide({ months: false }, 'monBox'), () => ({ months: false })) || go(s.detail, 'detBox', () => this.closeDetail(), () => ({ detail: '', open: '' })) || go(s.analyst, 'anBox', () => this.goHome(), () => ({ analyst: false })) || null;
  }
  cardSwipe() { // the big card follows the finger to the category before or after it
    let d = null; const S = () => this.state.s, put = (x) => { d.x = x; [...d.own, d.ghost].forEach((el) => { el.style.translate = x + 'px 0'; }); };
    const ready = (dir) => { if (d.dir === dir) return; if (d.ghost) d.ghost.remove(); const l = order(), s = this.state; d.dir = dir; d.next = l[(l.indexOf(s.pick) + dir + l.length) % l.length]; const g = (d.ghost = document.createElement('span')); g.className = 'ghost'; g.style.left = dir * d.w + 'px'; const cv = document.createElement('canvas'), cap = this.boardEl.querySelector('.cap').cloneNode(true), b = this.barsEl.children[l.indexOf(d.next)], amt = b.getAttribute('aria-label').split(', ').pop(); cv.zoom = s.s; cap.querySelector('.name').textContent = d.next; const q = cap.querySelector('.amt'); q.textContent = amt; q.style.fontSize = amt.length > 6 ? '27px' : '33px'; g.append(cv, cap); this.boardEl.append(g); Chalk.whole(cv, d.next, ON_DEEP); };
    const end = async () => { const o = d, go = Math.abs(o.x) > 84 || (Math.abs(o.x) > 22 && Math.abs(o.x) / (Date.now() - o.t) > 0.35); d = null; if (!o.ghost) return; this.dragged = true; setTimeout(() => { this.dragged = false; }, 60); this.setState({ busy: true }); const to = go ? -o.dir * o.w : 0;
      const done = await Promise.all([...o.own, o.ghost].map((el) => play(el, [{ translate: o.x + 'px 0' }, { translate: to + 'px 0' }], { duration: go ? 340 : 300, easing: SMOOTH, fill: 'both' }))); if (go) { root.classList.add('settle'); await new Promise((ok) => this.setState({ pick: o.next, slid: o.next, quiet: true }, ok)); }
      done.forEach((a) => a.cancel()); [...o.own].forEach((el) => { el.style.translate = ''; }); o.ghost.remove(); this.setState({ busy: false, quiet: false }); void root.offsetWidth; requestAnimationFrame(() => root.classList.remove('settle')); };
    addEventListener('pointerdown', (e) => { if (d || this.state.busy || this.sp || this.turning || this.layer() || !this.boardEl || !this.boardEl.contains(e.target)) return; d = { x0: e.clientX, y0: e.clientY, x: 0, t: Date.now(), w: this.boardEl.offsetWidth, own: [this.boardEl.querySelector('canvas'), this.boardEl.querySelector('.cap')] }; });
    addEventListener('pointermove', (e) => { if (!d) return; const x = (e.clientX - d.x0) / S(); if (!d.ghost && (Math.abs(x) < 9 || Math.abs(e.clientY - d.y0) > Math.abs(e.clientX - d.x0))) return; ready(x < 0 ? 1 : -1); put(x); });
    ['pointerup', 'pointercancel'].forEach((k) => addEventListener(k, () => { if (d) end(); }));
  }
  swipes() { // from the left edge, the screen follows your finger
    let d = null; const s = () => this.state.s, end = async (go) => { const { el, x } = d, change = d.change; d = null; if (!x) return; this.dragged = true; setTimeout(() => { this.dragged = false; }, 60); this.setState({ busy: true }); await play(el, [{ translate: x + 'px 0' }, { translate: go ? '400px 0' : '0 0' }], { duration: go ? 240 : 300, easing: SMOOTH, fill: 'forwards' }).then((a) => { el.classList.remove('dragging'); el.style.translate = ''; if (!go) a.cancel(); }); this.setState({ busy: false, ...(go ? change() : {}) }); };
    addEventListener('pointerdown', (e) => { const top = !d && !this.state.busy && !this.sp && this.box && this.layer(); if (!top || !top[2] || e.clientX - this.box.getBoundingClientRect().left > 28) return; d = { el: this[top[0]], change: top[2], x0: e.clientX, y0: e.clientY, x: 0, t: Date.now() }; });
    addEventListener('pointermove', (e) => { if (!d) return; const x = (e.clientX - d.x0) / s(); if (!d.x && (x < 9 || Math.abs(e.clientY - d.y0) > (e.clientX - d.x0) * 1.2)) return; if (!d.x && document.activeElement) document.activeElement.blur(); d.x = Math.max(1, x); d.el.classList.add('dragging'); d.el.style.translate = d.x + 'px 0'; });
    addEventListener('pointerup', () => { if (d) end(d.x > 130 || (d.x > 36 && d.x / (Date.now() - d.t) > 0.45)); }); addEventListener('pointercancel', () => { if (d) end(false); });
  }
  key(e) { const s = this.state; if (e.metaKey || e.ctrlKey) return; if (e.key === 'Escape') { const top = this.layer(); if (top) top[1](); else if (s.month) this.goHome(); } else if (s.add && !s.noting && !s.splitting) { if (/^[\d.]$/.test(e.key)) this.type(e.key); else if (e.key === 'Backspace') this.type('⌫'); } }

  /* ---------- screens ---------- */
  render(_, s) {
    const real = Data.today, past = !!s.month, today = past ? s.month + '-' + C.p2(C.daysIn(s.month)) : real, m = C.monthName(today), all = Data.list.map(net), [a, b] = C.range(s.kind, today), now = C.between(C.rupees(all), a, b).map(place), bars = order(), of = (n) => C.sum(now.filter((e) => e.cat === n)), usd = C.between(C.dollars(all), today.slice(0, 7) + '-01', today), most = Math.max(1, ...bars.map(of));
    const go = s.ready, pick = s.pick, short = m.slice(0, 3), say = (Data.second ? 'Private, ' : '') + (s.kind === 'week' ? (Data.second ? 'week' : 'This week') : s.kind === 'half' ? '1 to 15 ' + short : s.kind === 'rest' ? '16 to ' + C.daysIn(today.slice(0, 7)) + ' ' + short : Data.second ? short : m), pop = s.pop;
    const debts = Data.list.concat(Data.lent), due = this.friends(), dueOf = (cur) => C.sum(debts.filter((e) => e.cur === cur).flatMap(waiting)), owes = [dueOf('INR') || !dueOf('USD') ? C.rs(dueOf('INR')) : '', dueOf('USD') ? C.usd(dueOf('USD')) : ''].filter(Boolean), over = !!s.done || (!!this.layer() && !(s.analyst && this.layer()[0] === 'anBox'));
    const stage = { height: s.H + 'px', transform: `translate(${s.x}px, ${s.y}px) scale(${s.s})`, '--top': s.top + 'px', '--foot': s.foot + 'px' }; root.classList.toggle('framed', s.framed);
    if (this.locked()) return html`<div class=${'stage' + (s.framed ? ' round' : '') + (s.intro ? ' busy' : '')} ref=${(e) => { if (e) this.box = e; }} style=${stage}>${this.welcome(s)}${s.intro && this.metalPlate()}</div>`;
    return html`<div class=${'stage' + (s.framed ? ' round' : '') + (s.busy || s.intro ? ' busy' : '')} ref=${(e) => { if (e) this.box = e; }} style=${stage}>
      ${s.warp && html`<canvas class="space-cv" aria-hidden="true" ref=${(e) => { if (e) { this.spaceEl = e; e.zoom = s.s; } }}></canvas>`}
      <main class="sheet" inert=${over || s.analyst} ref=${(e) => { if (e) this.mainEl = e; }}>
        <div class="top"><button class="say" aria-label=${say + ", choose a month"} ref=${(e) => { if (e) this.sayEl = e; }} onClick=${() => this.openMonths()}><span class="swap" key=${say}>${say}</span><${Icon} size=${18} w=${3.4} d="M5 9l7 7 7-7" /></button>${VIEW ? html`<button class="ring theme owes" aria-label="Search" onClick=${(e) => this.openSearch(e.currentTarget)}><${Icon} size=${22} w=${2.6} d="M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M15.500 15.500L20.500 20.500" /></button>` : html`<button class="ring theme owes" ref=${(e) => { if (e) this.owedEl = e; }} aria-label=${'Who owes you, ' + owes.join(' and ')} onClick=${() => this.openOwed()}><${Icon} size=${23} w=${2.4} d="M9 11a3.500 3.500 0 1 0 0-7a3.500 3.500 0 0 0 0 7M2.500 20c0-3.800 2.900-6 6.500-6s6.500 2.200 6.500 6M16 4.300a3.500 3.500 0 0 1 0 6.400M18.500 14.600c1.900 .9 3 2.700 3 5.400" />${due.length > 0 && html`<span class="count" key=${due.length}>${due.length}</span>`}</button><button class="ring theme cog" aria-label="Settings" onClick=${(e) => this.openSettings(e.currentTarget)}><${Icon} size=${23} w=${2.6} d="M4 8h9M19 8h1M4 16h1M11 16h9M16 5.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5M8 13.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5" />${this.trouble() && html`<span class="dot2"></span>`}</button>`}${Data.second ? html`<button class="ring theme" key="lock" aria-label="Close this page" ref=${(e) => { if (e) this.lockEl = e; }} onClick=${() => this.leave()}><span class="turn"><${Icon} size=${22} d="M6.500 11h11a1.500 1.500 0 0 1 1.500 1.500v6a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 18.500v-6A1.500 1.500 0 0 1 6.500 11M8 11V8a4 4 0 0 1 8 0v3" /></span></button>` : html`<button class="ring theme" key="look" aria-label=${s.dark ? 'Light colours' : 'Dark colours'} ref=${(e) => { if (e) this.themeEl = e; }} onClick=${() => this.theme()}><span class="turn" key=${String(s.dark)}><${Icon} size=${22} d=${s.dark ? 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2.500v1.500M12 20v1.500M2.500 12H4M20 12h1.500M5.300 5.300l1 1M17.700 17.700l1 1M5.300 18.700l1-1M17.700 6.300l1-1' : 'M20 14.5A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z'} /></span></button>`}</div>
        <h1 class="total" ref=${(e) => { if (e) this.totalEl = e; }} onClick=${() => this.knock()}><${Roll} coin text=${C.rs(go ? C.sum(now) : 0)} /></h1>
        <${Seg} label="Which days" options=${kinds(!past, C.daysIn(today.slice(0, 7)))} value=${s.kind} onPick=${(kind) => this.setState({ kind })} />
        <button class="board" aria-label=${'See every ' + pick + ' expense'} ref=${(e) => { if (e) this.boardEl = e; }} onClick=${() => this.openDetail(pick, this.boardEl, 36)}>
          <${Drawing} name=${pick} quiet=${s.quiet} again=${s.again} hue=${ON_DEEP} wait=${!go || s.intro} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} />
          <span class="cap"><span class="name"><span class=${s.slid === pick ? 'plain' : 'swap'} key=${pick}>${pick}</span></span><span class="amt" style=${{ fontSize: C.rs(of(pick)).length > 6 ? '27px' : '33px' }}><${Roll} text=${C.rs(go ? of(pick) : 0)} /></span></span>
        </button>
        <div class=${'bars' + (bars.length > 7 ? ' eight' : '')} ref=${(e) => { if (e) this.barsEl = e; }}>${bars.map((n, i) => html`<button key=${n} class=${n === pick ? 'on' : ''} aria-pressed=${n === pick} aria-label=${n + ', ' + C.rs(of(n))} style=${{ height: go ? `calc(44px + (100% - 44px) * ${(of(n) / most).toFixed(4)})` : '44px', transitionDelay: s.intro ? 200 + i * 60 + 'ms' : '0ms' }} onClick=${() => this.setState({ pick: n, slid: n === s.pick ? s.slid : '' })}><span class="dot"><${Pic} cat=${n} /></span>${pop && pop.cat === n && html`<span class="pop" key=${pop.id}>${pop.text}</span>`}</button>`)}</div>
        <div class="pair"><button class="apple" ref=${(e) => { if (e) this.appleEl = e; }} aria-label=${'Apple Card, ' + C.usd(C.sum(usd))} onClick=${() => this.openDetail(CARD, this.appleEl, 24)}><span>Apple Card</span><${Roll} text=${C.usd(go ? C.sum(usd) : 0)} weight=${700} tight=${0} />${pop && pop.cat === CARD && html`<span class="pop" key=${pop.id}>${pop.text}</span>`}</button></div>
        <div class="space"></div>
      </main>
      ${s.analyst && this.analyst(s, all, today)}
      <nav ref=${(e) => { if (e) this.navEl = e; }} class=${s.analyst ? 'an' : ''} aria-label="Screens" inert=${over}>
        <button class=${s.analyst || past ? '' : 'on'} ref=${(e) => { if (e) this.homeEl = e; }} aria-label=${past ? 'Back to ' + C.monthName(real) : 'Home'} onClick=${() => this.goHome()}><${Icon} d="M4 11l8-7 8 7v7.500a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /></button>
        ${VIEW ? html`<button class="add" onClick=${() => this.openMonths(this.plusEl)}><span>Calendar</span><span class="plus" ref=${(e) => { if (e) this.plusEl = e; }}><${Icon} size=${25} w=${2.6} d="M6.500 5.500h11a2.500 2.500 0 0 1 2.500 2.500v9.500a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 17.500V8a2.500 2.500 0 0 1 2.500-2.500M4 10.500h16M8.500 3v4M15.500 3v4" /></span></button>` : html`<button class="add" onClick=${() => this.openAdd()}><span>Add</span><span class="plus" ref=${(e) => { if (e) this.plusEl = e; }}><${Icon} size=${26} w=${3} d="M12 5v14M5 12h14" /></span></button>`}
        <button class=${s.analyst ? 'on' : ''} aria-label="Analyst" ref=${(e) => { if (e) this.anBtn = e; }} onClick=${() => this.openAnalyst()}><${Icon} w=${3.2} d="M5 20v-6M12 20V5M19 20v-10" /></button>
      </nav>
      ${s.detail && this.detail(s, now, usd)}
      ${s.months && this.months(s, all, real)}
      ${s.search && this.finder(s)}
      ${s.dayOn && this.oneDay(s, all)}
      ${s.owed && this.owing(s, owes, due)}
      ${s.pal && this.palPage(s, due)}
      ${s.add && this.adder(s, Data.list)}
      ${s.lending && this.lender(s)}
      ${s.settings && this.options(s)}
      ${s.act && this.acting(s)}
      ${s.reps && this.repeating(s)}
      ${s.rep && this.repPage(s)}
      ${s.done && this.finished(s)}
      ${s.splitting && this.splitter(s)}
      ${s.noting && this.noter(s)}
      ${s.coin && html`<canvas class="coin" aria-hidden="true" style=${{ left: s.coin.x + 'px' }} ref=${(e) => { if (e) { this.coinEl = e; e.zoom = s.s; } }}></canvas>`}
      ${s.toast && html`<div class=${'toast' + (over ? ' low' : '')} key=${s.toast.id} role="status"><span>${s.toast.text}</span>${s.toast.undo && html`<button onClick=${() => { s.toast.undo(); this.setState({ toast: null }); }}>Undo</button>`}</div>`}
      ${s.intro && this.metalPlate()}
    </div>`;
  }
  adder(s, all) {
    const list = order(s.cat), step = list.length > 7 ? 38 : 44, seen = {}; all.filter((e) => e.cat === s.cat && (!s.ride || s.cat !== 'Travel' || C.ride(e.name) === s.ride) && (e.cur === 'USD') === (s.pay === CARD)).forEach((e) => { const k = e.name + '|' + e.amt; seen[k] = (seen[k] || 0) + 1; });
    const usual = Object.keys(seen).sort((x, y) => seen[y] - seen[x]).slice(0, 2).map((k) => k.split('|')), at = list.indexOf(s.cat), sign = s.pay === CARD ? '$' : '₹', text = s.typed || '0', more = +s.typed > 0 || s.note || s.who.length || s.monthly || s.day !== Data.today, size = Math.min(92, 300 / (text.length + 0.8)), KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
    return html`<section class=${'sheet addsheet' + (Data.addLight ? '' : ' dim')} role="dialog" aria-modal="true" aria-label=${s.editing ? 'Edit expense' : 'Add an expense'} inert=${!!s.noting || s.splitting} ref=${(e) => { if (e) this.addBox = e; }}>
      <div class="top"><h2><span class="swap" key=${s.cat}>${s.cat}</span></h2><button class="ring" aria-label="Close" onClick=${() => this.closeAdd()}><${Icon} w=${3} d="M6 6l12 12M18 6L6 18" /></button></div>
      <div class=${'cats' + (list.length > 7 ? ' eight' : '')} data-in role="group" aria-label="What it was for"><span class="bases">${list.map((n) => html`<i key=${n}></i>`)}</span><span class="ball" style=${{ transform: `translateX(${(at * (346 - step)) / (list.length - 1)}px)` }}></span>${list.map((n) => html`<button key=${n} aria-label=${n} aria-pressed=${n === s.cat} class=${n === s.cat ? 'on' : ''} onClick=${() => this.setState({ cat: n })}><${Pic} cat=${n} size=${22} /></button>`)}</div>
      <div class=${'hero' + (s.cat === 'Travel' ? ' travel' : '')} key="hero"><div class="rides" role="group" aria-label="Which ride" inert=${s.cat !== 'Travel'}>${C.RIDES.map((r, i) => html`<i key=${'b' + r} style=${{ gridColumn: i + 1, transitionDelay: (s.cat === 'Travel' ? 60 + i * 45 : (3 - i) * 25) + 'ms' }}></i>`)}<span class=${'slide' + (s.ride ? ' on' : '')} style=${{ transform: `translateX(calc(${Math.max(0, C.RIDES.indexOf(s.ride || this.wasRide))} * (100% + 8px)))` }}></span>${C.RIDES.map((r, i) => html`<button key=${r} aria-pressed=${r === s.ride} class=${r === s.ride ? 'on' : ''} style=${{ gridColumn: i + 1, transitionDelay: (s.cat === 'Travel' ? 60 + i * 45 : (3 - i) * 25) + 'ms' }} onClick=${() => this.pickRide(r)}><span>${r}</span></button>`)}</div><${Drawing} name=${s.cat === 'Travel' && s.ride ? PICTURE[s.ride] : s.cat} ride=${s.cat === 'Travel' ? s.ride : ''} hue=${Data.addLight ? ON_BRIGHT : ON_DEEP} h=${s.H + (s.cat === 'Travel')} zoom=${s.s} time=${750} /><div class="typed" role="status" aria-label=${sign + text} ref=${(e) => { if (e) this.typedEl = e; }} style=${{ fontSize: size + 'px' }}><span key=${sign}>${sign}</span>${[...text].map((ch, i) => html`<span key=${i + ch}>${ch}</span>`)}${s.gone && html`<span class="gone" key=${s.gone.id}>${s.gone.ch}</span>`}</div></div>
      <div class="usual" data-in>${more ? html`
        <label class=${'tool' + (s.day !== Data.today ? ' set' : '')} key="day"><span>${s.day === Data.today ? 'Today' : s.day === C.addDays(Data.today, -1) ? 'Yesterday' : C.shortDate(s.day)}</span><input type="date" aria-label="Date" value=${s.day} max=${Data.today} onClick=${(e) => { try { e.target.showPicker(); } catch (_) {} }} onChange=${(e) => { const v = e.target.value; this.setState({ day: C.okDate(v) && v <= Data.today ? v : Data.today }); }} /></label>
        <button class=${'tool' + (s.note ? ' set' : '')} key="note" style="animation-delay:50ms" onClick=${(e) => this.openNote(e.currentTarget)}><span>${s.note || 'Note'}</span></button>
        <button class=${'tool' + (s.who.length ? ' set' : '')} key="split" style="animation-delay:100ms" onClick=${(e) => this.openSplit(e.currentTarget)}><span>${s.who.length ? people(s.who) : 'Split'}</span></button>${!s.editing && !Data.second && html`
        <button class=${'tool' + (s.monthly ? ' set' : '')} key="monthly" aria-pressed=${s.monthly} style="animation-delay:150ms" onClick=${() => this.setState({ monthly: !s.monthly })}><span>Monthly</span></button>`}` : usual.map(([n, v], i) => html`<button key=${s.cat + s.pay + n + v} style=${{ animationDelay: i * 60 + 'ms' }} onClick=${() => this.save(v / 100, n)}>${n} ${C.money({ amt: +v, cur: s.pay === CARD ? 'USD' : 'INR' })}</button>`)}</div>
      <div class="keys" data-in>${KEYS.map((k) => html`<button aria-label=${k === '⌫' ? 'Delete' : k === '.' ? 'Point' : k} onClick=${() => this.type(k)}><span class="blob"></span><span>${k === '⌫' ? html`<${Icon} size=${30} w=${2.2} d="M8.500 5H20a1.500 1.500 0 0 1 1.500 1.500v11A1.500 1.500 0 0 1 20 19H8.500L2.500 12zM12 9.500l5 5M17 9.500l-5 5" />` : k}</span></button>`)}</div>
      <div data-in><${Seg} label="Paid with" options=${PAYS.map((p) => [p, p])} value=${s.pay} onPick=${(pay) => this.setState({ pay })} /></div>
      <button class="save" data-in onClick=${() => this.save(+s.typed)}>Save</button>
    </section>`;
  }
  sortBtn(s) { return html`<button class="plusone sorter" aria-expanded=${s.sorting} aria-label=${'Sorted by ' + C.SORTS.find((x) => x[0] === Data.sort)[1].toLowerCase()} onClick=${() => this.setState({ sorting: !s.sorting })}><${Icon} size=${19} w=${3} d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" /><span class="swap" key=${Data.sort}>${C.SORTS.find((x) => x[0] === Data.sort)[1]}</span></button>`; }
  sortRow(s) { return s.sorting && html`<div class="rides sorts" key="sorts" role="group" aria-label="Sort by">${C.SORTS.map(([k, name], i) => html`<button key=${k} aria-pressed=${k === Data.sort} class=${k === Data.sort ? 'on' : ''} style=${{ animationDelay: i * 45 + 'ms' }} onClick=${(e) => this.sort(k, e.currentTarget.closest('.sheet'))}>${name}</button>`)}</div>`; }
  async sort(how, sheet) { // every row slides to its new place
    const list = sheet.querySelector('.list'), rows = () => [...list.querySelectorAll('.row')], from = new Map(rows().map((el) => [el.dataset.id, el.getBoundingClientRect().top])); Data.sort = how; await new Promise((ok) => this.setState({ sorting: false, open: '' }, ok)); list.scrollTop = 0; if (still()) return;
    rows().forEach((el) => { const was = from.get(el.dataset.id), go = was === undefined ? 0 : (was - el.getBoundingClientRect().top) / this.state.s; if (Math.abs(go) > 1) el.animate([{ transform: `translateY(${Math.max(-760, Math.min(760, go))}px)` }, { transform: 'none' }], { duration: 520, easing: SMOOTH }); });
  }
  row(e, i, say) { // one expense: tap it to edit or remove
    const s = this.state, on = s.open === e.id; if (VIEW) { const ride = s.detail === 'Travel' && !s.dayOn && !s.search && C.ride(e.name), inside = html`<span><strong>${e.name}</strong><small>${say || C.shortDate(e.d)}, ${e.pay}</small></span><b>${C.money(e)}</b>`; return html`<div class="row" key=${e.id} data-id=${e.id} data-in=${i < 8 ? true : null}>${ride ? html`<button class="front" aria-pressed=${on} onClick=${() => this.setState({ open: on ? '' : e.id })}>${inside}</button>` : html`<div class="front">${inside}</div>`}</div>`; }
    return html`<div class=${'row' + (on ? ' open' : '')} key=${e.id} data-id=${e.id} data-in=${i < 8 ? true : null}><button class="pen" tabindex=${on ? 0 : -1} onClick=${(ev) => this.openEdit(Data.list.find((x) => x.id === e.id), ev.currentTarget.parentElement)}>Edit</button><button class="bin" tabindex=${on ? 0 : -1} onClick=${(ev) => this.remove(e.id, ev.currentTarget.closest('.row'))}>Remove</button><button class="front" aria-expanded=${on} onClick=${() => this.setState({ open: on ? '' : e.id })}><span><strong>${e.name}</strong><small>${say || C.shortDate(e.d)}, ${waiting(e).length ? people(waiting(e).map((o) => o.who)) + (waiting(e).length > 1 ? ' owe you' : ' owes you') : e.pay}</small></span><b>${C.money(e)}</b></button></div>`;
  }
  detail(s, now, usd) {
    const card = s.detail === CARD, list = C.sorted(card ? usd : now.filter((e) => e.cat === s.detail), Data.sort), total = C.sum(list), shown = s.detail === 'Travel' && s.open && list.find((e) => e.id === s.open), ride = shown ? C.ride(shown.name) : '';
    return html`<section class="sheet detail" role="dialog" aria-modal="true" aria-label=${s.detail} ref=${(e) => { if (e) this.detBox = e; }}>
      <div class="top"><button class="ring" aria-label="Back" onClick=${() => this.closeDetail()}><${Icon} w=${3} d="M14.500 5l-7 7 7 7" /></button>${list.length > 1 && this.sortBtn(s)}</div>
      <div class="hero"><${Drawing} name=${ride ? PICTURE[ride] : s.detail} ride=${ride} hue=${ON_DEEP} instant=${!card} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} /><div class="cap"><span class="name">${s.detail}</span><span class="amt" style=${{ fontSize: (card ? C.usd(total) : C.rs(total)).length > 6 || card ? '34px' : '44px' }}><${Roll} text=${card ? C.usd(total) : C.rs(total)} /></span></div></div>
      ${this.sortRow(s)}
      <div class="list" key="list">${list.length ? list.map((e, i) => this.row(e, i)) : html`<p class="none">Nothing here yet.</p>`}</div>
    </section>`;
  }
  months(s, all, real) { // a calendar of one month, or every month as bars
    const now = real.slice(0, 7), on = s.month || now, first = all.reduce((t, e) => (e.d < t ? e.d : t), real).slice(0, 7), list = []; for (let m = now; m >= first && list.length < 60; m = C.addMonths(m, -1)) list.push([m, C.sum(C.rupees(all).filter((e) => e.d.slice(0, 7) === m))]); const most = Math.max(1, ...list.map((x) => x[1]));
    return html`<section class="sheet detail months" role="dialog" aria-modal="true" aria-label="Calendar" ref=${(e) => { if (e) this.monBox = e; }}>
      <div class="top"><button class="ring" aria-label="Back" onClick=${() => this.hide({ months: false }, 'monBox')}><${Icon} w=${3} d="M14.500 5l-7 7 7 7" /></button><button class="ring gear" aria-label="Search" onClick=${(e) => this.openSearch(e.currentTarget)}><${Icon} size=${22} w=${2.8} d="M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M15.500 15.500L20.500 20.500" /></button></div>
      <div class="hero"><${Drawing} name="Months" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} /></div>
      <div data-in><${Seg} label="Show" options=${[['cal', 'Calendar'], ['list', 'Months']]} value=${s.view} onPick=${(view) => this.setState({ view })} /></div>
      ${s.view === 'cal' ? this.calendar(s, all, real, first) : html`<div class="list" key="list">${list.map(([m, amt], i) => html`<button class=${'month' + (m === on ? ' on' : '')} key=${m} data-in=${i < 8 ? true : null} aria-pressed=${m === on} onClick=${() => this.pickMonth(m)}><i style=${{ width: `calc(68px + (100% - 68px) * ${(amt / most).toFixed(3)})`, animationDelay: 60 + i * 60 + 'ms' }}></i><strong>${C.monthName(m)}${m.slice(0, 4) !== now.slice(0, 4) ? ' ' + m.slice(0, 4) : ''}</strong><b>${C.rs(amt)}</b></button>`)}</div>`}
    </section>`;
  }
  calendar(s, all, real, first) { // the greener a day, the more you spent
    const m = s.cal || real.slice(0, 7), now = real.slice(0, 7), days = C.daysIn(m), gap = (C.weekday(m + '-01') + 6) % 7, sums = {}, cards = {}; all.forEach((e) => { if (e.d.slice(0, 7) !== m) return; if (e.cur === 'USD') cards[e.d] = 1; else sums[e.d] = (sums[e.d] || 0) + e.amt; });
    const most = Math.max(1, ...Object.values(sums)), total = Object.values(sums).reduce((t, x) => t + x, 0), soon = {}; if (!Data.second && m >= now) (Data.repeats || []).forEach((r) => { const d = C.onDay(m, r.day); if (d > real) soon[d] = r.name; }); const go = (n) => this.setState({ cal: C.addMonths(m, n), turn: n });
    return html`<div class="cal" key="cal" data-in>
      <div class="which"><button class="ring" aria-label="Month before" disabled=${m <= first} onClick=${() => go(-1)}><${Icon} w=${3} d="M14.500 5l-7 7 7 7" /></button><span class="swap" key=${m}><strong>${C.monthName(m)}</strong><b>${C.rs(total)}</b></span><button class="ring" aria-label="Month after" disabled=${m >= now} onClick=${() => go(1)}><${Icon} w=${3} d="M9.500 5l7 7-7 7" /></button></div>
      <div class="week" aria-hidden="true">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => html`<span>${d}</span>`)}</div>
      <div class=${'days ' + (s.turn < 0 ? 'back' : 'next')} key=${m} style=${{ gridTemplateRows: `repeat(${Math.ceil((gap + days) / 7)}, minmax(0, 56px))` }}>${Array.from({ length: days }, (_, i) => { const d = m + '-' + C.p2(i + 1), amt = sums[d] || 0, k = amt ? 0.16 + 0.84 * Math.pow(amt / most, 0.7) : 0, later = d > real; return html`<button key=${d} disabled=${later || (VIEW && !amt && !cards[d])} class=${'day' + (d === real ? ' today' : '') + (later ? ' later' : '') + (k > 0.5 ? ' lit' : '')} style=${{ gridColumnStart: i ? null : gap + 1, animationDelay: i * 9 + 'ms' }} aria-label=${C.shortDate(d) + ', ' + (amt ? C.rs(amt) : later ? soon[d] || 'not yet' : VIEW ? 'nothing spent' : 'nothing spent, tap to add')} onClick=${(e) => (amt || cards[d] ? this.openDay(d, e.currentTarget.firstChild) : this.addOn(d, e.currentTarget.firstChild, 23))}><i style=${{ background: k ? `color-mix(in oklab, var(--lift), var(--bright) ${Math.round(k * 100)}%)` : null }}>${i + 1}${soon[d] && html`<em></em>`}</i></button>`; })}</div>
      <p class="tip">${Object.keys(soon).length && total ? people(Object.keys(soon).sort().map((d) => soon[d] + ' on the ' + C.nth(C.dayOf(d)))) + ' will add itself.' : VIEW ? 'Tap a day to see it.' : 'Tap a day to see it, or an empty one to add.'}</p>
    </div>`;
  }
  oneDay(s, all) {
    const list = all.filter((e) => e.d === s.dayOn).sort((x, y) => (y.at || 0) - (x.at || 0)), rs = C.sum(C.rupees(list)), usd = C.sum(C.dollars(list)), top = C.byCat(C.rupees(list).map(place))[0], text = rs || !usd ? C.rs(rs) : C.usd(usd);
    return html`<section class="sheet detail" role="dialog" aria-modal="true" aria-label=${C.shortDate(s.dayOn)} ref=${(e) => { if (e) this.dayBox = e; }}>
      <div class="top"><button class="ring" aria-label="Back" onClick=${() => this.hide({ dayOn: '', open: '' }, 'dayBox')}><${Icon} w=${3} d="M14.500 5l-7 7 7 7" /></button>${!VIEW && html`<button class="plusone" onClick=${(e) => this.addOn(s.dayOn, e.currentTarget)}><${Icon} size=${20} w=${3.2} d="M12 5v14M5 12h14" />Add</button>`}</div>
      <div class="hero"><${Drawing} name=${rs ? top.name : usd ? CARD : 'Months'} hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} /><div class="cap"><span class="name">${C.dayName(s.dayOn).replace(' ', '\n').split('\n').map((t, i) => (i ? html`<br />${t} ${C.monthName(s.dayOn)}` : t))}</span><span class="amt" style=${{ fontSize: text.length > 6 ? '34px' : '44px' }}><${Roll} text=${text} /></span></div></div>
      <div class="list">${list.length ? list.map((e, i) => this.row(e, i, e.cat)) : html`<p class="none">Nothing on this day.</p>`}</div>
    </section>`;
  }
  finder(s) {
    const found = C.sorted(C.find(Data.list, s.q).map(net), Data.sort), rs = C.sum(C.rupees(found)), usd = C.sum(C.dollars(found)), count = {}; Data.list.forEach((e) => { if (e.name !== e.cat) count[e.name] = (count[e.name] || 0) + 1; }); const often = Object.keys(count).sort((a, b) => count[b] - count[a]).slice(0, 5), text = [rs || !usd ? C.rs(rs) : '', usd ? C.usd(usd) : ''].filter(Boolean).join(' + ');
    return html`<section class="sheet detail finder" role="dialog" aria-modal="true" aria-label="Search" ref=${(e) => { if (e) this.findBox = e; }}>
      <div class="top"><button class="ring" aria-label="Back" onClick=${() => this.hide({ search: false, open: '' }, 'findBox')}><${Icon} w=${3} d="M14.500 5l-7 7 7 7" /></button>${found.length > 1 && this.sortBtn(s)}</div>
      <div class="hero"><${Drawing} name="Search" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} /><div class="cap"><span class="name">${s.q.trim() ? found.length + (found.length === 1 ? ' time' : ' times') : 'Search'}</span>${s.q.trim() && html`<span class="amt" style=${{ fontSize: text.length > 7 ? '27px' : '40px' }}><${Roll} text=${text} /></span>`}</div></div>
      <form class="write" data-in onSubmit=${(e) => { e.preventDefault(); document.activeElement.blur(); }}><input id="find" data-type aria-label="Search every month" placeholder=${VIEW ? "Petrol, Swiggy, December" : "Petrol, Rohan, December"} maxlength="40" autocomplete="off" enterkeyhint="search" value=${s.q} onInput=${(e) => this.setState({ q: e.target.value, open: '' })} />${s.q && html`<button type="button" class="ring" aria-label="Clear" onClick=${() => { this.setState({ q: '', open: '' }); document.getElementById('find').focus({ preventScroll: true }); }}><${Icon} w=${3} d="M6 6l12 12M18 6L6 18" /></button>`}</form>
      ${found.length > 1 && this.sortRow(s)}
      <div class="list" key="list">${!s.q.trim() ? html`<div class="friends" data-in>${often.map((n) => html`<button key=${n} onClick=${() => this.setState({ q: n })}>${n}</button>`)}</div>` : found.length ? found.slice(0, 80).map((e) => this.row(e, 99)) : html`<p class="none">Nothing with “${s.q.trim()}”.</p>`}</div>
    </section>`;
  }
  owing(s, owes, open) {
    const done = this.debts().filter((x) => x.o.paid), what = (e) => (e.name === 'Lent' ? 'Money you gave' : e.name);
    return html`<section class="sheet detail owing" role="dialog" aria-modal="true" aria-label="Who owes you" ref=${(e) => { if (e) this.oweBox = e; }}>
      <div class="top"><button class="ring" aria-label="Back" onClick=${() => this.hide({ owed: false }, 'oweBox')}><${Icon} w=${3} d="M14.500 5l-7 7 7 7" /></button><button class="plusone" onClick=${(e) => this.openLend(e.currentTarget)}><${Icon} size=${20} w=${3.2} d="M12 5v14M5 12h14" />Add</button></div>
      <div class="hero"><${Drawing} quiet=${true} name=${open.length || !done.length ? 'Owed' : 'Whole'} hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} /><div class="cap"><span class="name">Who owes<br />you</span><span class="amt" style=${{ fontSize: owes.join('').length > 7 ? '30px' : '44px' }}>${owes.map((t, i) => html`<${Roll} key=${i} text=${(i ? ' + ' : '') + t} />`)}</span></div></div>
      <div class="list">${open.map((g) => html`<div class=${'debt' + (s.tick === g.key ? ' on' : '')} key=${g.key} data-in><button class="tickme" aria-label=${g.who + ' paid all of ' + C.money(g)} onClick=${(ev) => this.settle(g, ev.currentTarget.parentElement)}><${Tick} /></button><button class="who" aria-label=${`${g.who}, ${C.money(g)}, open`} onClick=${(ev) => this.openPal(g, ev.currentTarget.parentElement)}><strong>${g.who}</strong><b><${Roll} text=${C.money(g)} weight=${700} /></b><${Icon} size=${18} w=${3.2} d="M9 5l7 7-7 7" /></button></div>`)}${!open.length && html`<p class="none">${done.length ? 'All settled. Nobody owes you anything.' : 'Nobody owes you anything. Tap Add, or use Split when you add an expense.'}</p>`}
      ${done.length > 0 && html`<h3>Paid back</h3>`}${done.map((x) => html`<div class="debt on" key=${x.e.id + x.o.who + 'paid'}><button class="tickme" aria-label=${x.o.who + ' has not paid after all'} onClick=${() => this.unpay(x)}><${Tick} /></button><div class="who"><span><strong>${x.o.who}</strong><small>${what(x.e)}</small></span><b>${C.money({ amt: x.o.amt, cur: x.e.cur })}</b></div></div>`)}</div>
    </section>`;
  }
  palPage(s, open) { // one friend: add more, or write down what they paid
    const g = open.find((x) => x.key === s.pal.key) || { ...s.pal, amt: 0, items: [] }, more = s.palMode === 'more', sign = g.cur === 'USD' ? '$' : '₹', amt = Math.round(parseFloat(s.palAmt) * 100) || 0;
    return html`<section class="sheet detail side lend pal" role="dialog" aria-modal="true" aria-label=${g.who} ref=${(e) => { if (e) this.palBox = e; }}>
      <div class="top"><button class="ring" aria-label="Back" onClick=${() => this.hide({ pal: null }, 'palBox')}><${Icon} w=${3} d="M14.500 5l-7 7 7 7" /></button></div>
      <div class="hero"><${Drawing} quiet=${true} name=${g.amt ? 'Owed' : 'Whole'} hue=${ON_DEEP} instant=${true} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} /><div class="cap"><span class="name">${g.who}</span><span class="amt"><${Roll} text=${C.money(g)} /></span></div></div>
      <div data-in style="margin-top:14px"><${Seg} label="What happened" options=${[['more', 'Owes me more'], ['paid', 'Paid me back']]} value=${s.palMode} onPick=${(palMode) => this.setState({ palMode, palAmt: '' })} /></div>
      <form onSubmit=${(e) => this.keepPal(e)} data-in>
        <div class=${'duo' + (more ? '' : ' paid')}><label class="write rupee"><span>${sign}</span><input id="pal-amt" aria-label="Amount" inputmode="decimal" placeholder="0" maxlength="9" autocomplete="off" value=${s.palAmt} onInput=${(e) => this.setState({ palAmt: e.target.value.replace(/[^\d.]/g, '') })} /></label>${more ? html`<div class="write" key="for"><input aria-label="What for" placeholder="What for" maxlength="40" autocomplete="off" enterkeyhint="done" value=${s.palFor} onInput=${(e) => this.setState({ palFor: e.target.value })} /></div>` : html`<button type="button" class="allofit" key="all" onClick=${() => this.setState({ palAmt: String(g.amt / 100) })}>All of it</button>`}</div>
        <button class="save">${more ? (amt ? 'Add ' + C.money({ amt, cur: g.cur }) : 'Add') : amt && amt < g.amt ? C.money({ amt: g.amt - amt, cur: g.cur }) + ' will be left' : 'Paid back'}</button>
      </form>
      <div class="list">${g.items.map((x, i) => html`<div class="debt thin" key=${x.e.id + x.o.who} data-in=${i < 8 ? true : null}><div class="who"><strong>${x.e.name === 'Lent' ? 'Money you gave' : x.e.name}</strong><b>${C.money({ amt: x.o.amt, cur: x.e.cur })}</b></div><button class="del" aria-label=${'Delete ' + C.money({ amt: x.o.amt, cur: x.e.cur })} onClick=${(ev) => this.forget(x, ev.currentTarget)}><${Icon} size=${20} w=${2.4} d="M4 7h16M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10 11v5.500M14 11v5.500" /></button></div>`)}</div>
    </section>`;
  }
  lender(s) {
    const known = [...new Set(Data.list.concat(Data.lent).slice().reverse().flatMap((e) => (e.owed || []).map((o) => o.who)))].slice(0, 4), set = (k) => (e) => this.setState({ [k]: e.target.value });
    return html`<section class="sheet detail side lend" role="dialog" aria-modal="true" aria-label="Add who owes you" ref=${(e) => { if (e) this.lendBox = e; }}>
      <div class="top"><button class="ring" aria-label="Close" onClick=${() => this.hide({ lending: false }, 'lendBox')}><${Icon} w=${3} d="M6 6l12 12M18 6L6 18" /></button></div>
      <div class="hero"><${Drawing} name="Owed" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} /><div class="cap"><span class="name big">Who owes<br />you?</span></div></div>
      <form onSubmit=${(e) => this.keepLend(e)}>
        <div class="write" data-in><input id="friend2" data-type aria-label="Friend’s name" placeholder="Friend’s name" maxlength="16" autocomplete="off" autocapitalize="words" enterkeyhint="next" value=${s.friend} onInput=${set('friend')} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('lend-amt').focus({ preventScroll: true }); } }} /></div>
        ${known.length > 0 && html`<div class="friends" data-in>${known.map((n) => html`<button type="button" key=${n} class=${s.friend === n ? 'in' : ''} onClick=${() => { this.setState({ friend: n }); document.getElementById('lend-amt').focus({ preventScroll: true }); }}>${n}</button>`)}</div>`}
        <div class="duo" data-in><label class="write rupee"><span>₹</span><input id="lend-amt" aria-label="Amount" inputmode="decimal" placeholder="0" maxlength="9" autocomplete="off" value=${s.lendAmt} onInput=${(e) => this.setState({ lendAmt: e.target.value.replace(/[^\d.]/g, '') })} /></label><div class="write"><input id="lend-for" aria-label="What for" placeholder="What for" maxlength="40" autocomplete="off" enterkeyhint="done" value=${s.lendFor} onInput=${set('lendFor')} /></div></div>
        <button class="save" data-in>Save</button>
        <p class="tip" data-in>This isn’t counted as spending. For something you paid for, use Split when you add it.</p>
      </form>
    </section>`;
  }
  noter(s) {
    const n = s.noting, done = () => this.keepNote();
    return html`<section class="sheet detail side" role="dialog" aria-modal="true" aria-label="Note" ref=${(e) => { if (e) this.noteBox = e; }}>
      <div class="hero"><${Drawing} name="Note" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} /><div class="cap"><span class="name big">What was<br />it for?</span></div></div>
      <form class="write" data-in onSubmit=${(e) => { e.preventDefault(); done(); }}><input id="note" aria-label="Note" placeholder="Dinner after class" maxlength="40" autocomplete="off" enterkeyhint="done" value=${n.text} data-type onInput=${(e) => this.setState({ noting: { ...n, text: e.target.value } })} /><button class="ring" aria-label="Done"><${Icon} w=${3.2} d="M5 13l4.500 4.500L19 7" /></button></form>
    </section>`;
  }
  splitter(s) {
    const cur = s.pay === CARD ? 'USD' : 'INR', each = this.share(), total = Math.round(+s.typed * 100), mine = total - each * s.who.length, known = [...new Set(Data.list.slice().reverse().flatMap((e) => (e.owed || []).map((o) => o.who)))].filter((n) => !s.who.includes(n)).slice(0, 3), f = s.friend || '';
    return html`<section class="sheet detail side" role="dialog" aria-modal="true" aria-label="Split" ref=${(e) => { if (e) this.splitBox = e; }}>
      <div class="hero"><${Drawing} name="Owed" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} /><div class="cap"><span class="name big">Who owes<br />you?</span></div></div>
      <form class="write" data-in onSubmit=${(e) => { e.preventDefault(); if (f.trim()) this.addFriend(f); else this.keepSplit(); }}><input id="friend" aria-label="Friend’s name" placeholder="Friend’s name" maxlength="16" autocomplete="off" autocapitalize="words" enterkeyhint="done" value=${f} onInput=${(e) => this.setState({ friend: e.target.value })} /><button class="ring" aria-label="Add this friend"><${Icon} w=${3.2} d="M12 5v14M5 12h14" /></button></form>
      <div class="friends" data-in>${s.who.map((n) => html`<button key=${n} class="in" aria-label=${'Take out ' + n} onClick=${() => this.setState({ who: s.who.filter((x) => x !== n) })}>${n}<${Icon} size=${15} w=${3.4} d="M6 6l12 12M18 6L6 18" /></button>`)}${s.who.length < 5 && known.map((n) => html`<button key=${n} onClick=${() => this.addFriend(n)}>${n}</button>`)}</div>
      <div data-in><${Seg} label="How to split" options=${[['even', 'Split equally'], ['all', 'They pay it all']]} value=${s.all ? 'all' : 'even'} onPick=${(k) => this.setState({ all: k === 'all' })} /></div>
      <div class="sums" data-in>${s.who.length > 0 && total > 0 ? html`<p><span>${s.who.length > 1 ? 'Each friend owes you' : s.who[0] + ' owes you'}</span><${Roll} text=${C.money({ amt: each, cur })} weight=${800} /></p><p><span>Your share</span><${Roll} text=${C.money({ amt: mine, cur })} weight=${800} /></p>` : ''}</div>
      <button class="save" onClick=${() => this.keepSplit()}>Done</button>
    </section>`;
  }
  /* ---------- settings, signing in, finished totals ---------- */
  trouble() { return !Data.second && (Data.full || ['script', 'setup', 'key'].includes(Data.status)); }
  openSettings(from) { this.show({ settings: true, pocketText: Data.pocket ? String(Data.pocket / 100) : '', trouble: '', sure: false }, 'setBox', from); }
  closeSettings() { this.hide({ settings: false }, 'setBox'); }
  setPocket(text) { const t = text.replace(/[^\d]/g, '').slice(0, 7), n = (+t || 0) * 100; this.setState({ pocketText: t }); if (n !== Data.pocket) Data.pocket = n; }
  async push() { if (this.pushing) return; this.pushing = true; let r = ''; try { r = Data.pushed ? await Data.pushOff() : await Data.pushOn(); } catch (_) { r = 'bad_request'; } this.pushing = false; this.setState({ trouble: r ? SAY[r] || SAY.bad_request : '' }); }
  options(s) {
    const n = Data.waiting, sync = Data.demo ? 'This is a preview. Nothing is saved.' : Data.full ? 'This phone is out of space, so new expenses may not be kept.' : Data.status !== 'ok' && SAY[Data.status] ? SAY[Data.status] : n ? n + (n === 1 ? ' change' : ' changes') + ' waiting to reach your Google Sheet.' : 'Everything is saved in your Google Sheet.';
    return html`<section class="sheet detail side" role="dialog" aria-modal="true" aria-label="Settings" ref=${(e) => { if (e) this.setBox = e; }}>
      <div class="top"><button class="ring" aria-label="Back" onClick=${() => this.closeSettings()}><${Icon} w=${3} d="M14.500 5l-7 7 7 7" /></button></div>
      <div class="hero"><${Drawing} name="Rupee" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} /><div class="cap"><span class="name big">Settings</span></div></div>
      <div class="knobs">
        ${Data.second ? html`<div class="knob" key="mocha" data-in><span>Darker mocha<small>Only for this page</small></span><${Flick} on=${Data.mochaDark} label="Darker mocha" onClick=${() => { if (!this.turning) this.melt(() => { Data.mochaDark = !Data.mochaDark; root.dataset.tint = tint(); this.forceUpdate(); }); }} /></div>` : html`<label class="knob" key="pocket" data-in><span>Monthly pocket money</span><span class="cash">₹<input id="pocket" aria-label="Monthly pocket money" inputmode="numeric" autocomplete="off" placeholder="0" value=${s.pocketText} onInput=${(e) => this.setPocket(e.target.value)} /></span></label>`}
        ${!Data.second && Data.online && html`<div class="knob" data-in><span>Notifications<small>${Data.canPush() ? 'If you forget a day, and when totals are ready' : 'Open Kharcha from your Home Screen to use these'}</small></span>${Data.canPush() && html`<button class=${'flick' + (Data.pushed ? ' on' : '')} role="switch" aria-checked=${Data.pushed} aria-label="Notifications" onClick=${() => this.push()}><i></i></button>`}</div>`}
        ${!Data.second && html`<div class="knob" data-in><span>Light green Add screen<small>${Data.addLight ? 'It is light green' : 'It is dark green now'}</small></span><${Flick} on=${Data.addLight} label="Light green Add screen" onClick=${() => { Data.addLight = !Data.addLight; this.forceUpdate(); }} /></div>
        <div class="knob" data-in><span>Prints on Home<small>${Data.prints ? 'It has its own bar' : 'Its money is counted in Others'}</small></span><${Flick} on=${Data.prints} label="Prints on Home" onClick=${() => { Data.prints = !Data.prints; this.setState({ pick: this.favourite() }); }} /></div>
        <button class="knob" data-in onClick=${(e) => this.show({ reps: true }, 'repBox', e.currentTarget, 34)}><span>Repeats<small>${(Data.repeats || []).length ? people(Data.repeats.map((r) => r.name)) : 'Things that add themselves every month'}</small></span><${Icon} size=${20} w=${3.2} d="M9 5l7 7-7 7" /></button>
        ${(Data.demo || Data.online) && html`<button class="knob" data-in onClick=${(e) => this.show({ act: true, tryIt: '' }, 'actBox', e.currentTarget, 34)}><span>Action button<small>Press it, say it, and it’s saved</small></span><${Icon} size=${20} w=${3.2} d="M9 5l7 7-7 7" /></button>`}`}
        <p class="state" data-in role="status">${Data.second ? '' : s.trouble || sync}</p>
        ${!Data.second && Data.online && Data.signedIn && html`<button class="out" data-in onClick=${() => { if (!s.sure) return this.setState({ sure: true }); this.setState({ ...this.home(), sure: false }); Data.logout(); }}>${s.sure ? (n ? 'Tap again. Unsaved changes will be lost' : 'Tap again to sign out') : 'Sign out'}</button>`}
      </div>
    </section>`;
  }
  async copy(what) { // the key is made once, and can only add. iPhone lets it be copied while it is still on its way
    const told = (t) => { this.setState({ copied: { what, t } }); clearTimeout(this.uncopy); this.uncopy = setTimeout(() => this.setState({ copied: null }), 2200); }; if (Data.demo) return told('Only in the app'); if (this.copying) return; this.copying = true; let bad = ''; const text = async () => { if (what === 'link') return Data.link; if (!Data.sayKey) bad = await Data.makeKey(); if (bad) throw new Error(bad); return Data.sayKey; };
    try { if (what === 'link' || Data.sayKey) await navigator.clipboard.writeText(await text()); else await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text().then((t) => new Blob([t], { type: 'text/plain' })) })]); } catch (_) { bad = bad || (Data.sayKey || what === 'link' ? 'again' : 'offline'); }
    this.copying = false; if (bad && bad !== 'again') this.say(SAY[bad] || SAY.bad_request); else told(bad ? 'Tap once more' : 'Copied');
  }
  acting(s) {
    const r = s.tryIt.trim() ? C.read(s.tryIt, Data.today, {}) : null, when = (d) => (d === Data.today ? '' : d === C.addDays(Data.today, -1) ? ', yesterday' : ', ' + C.shortDate(d));
    return html`<section class="sheet detail side dim acting" role="dialog" aria-modal="true" aria-label="Action button" ref=${(e) => { if (e) this.actBox = e; }}>
      <div class="top"><button class="ring" aria-label="Back" onClick=${() => this.hide({ act: false }, 'actBox')}><${Icon} w=${3} d="M14.500 5l-7 7 7 7" /></button></div>
      <div class="hero"><${Drawing} name="Button" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} /><div class="cap"><span class="name big">Just<br />say it</span></div></div>
      <div class="write" data-in><input id="try" aria-label="Try what you would say" placeholder="Try it here" maxlength="200" autocomplete="off" autocorrect="off" enterkeyhint="done" value=${s.tryIt} onInput=${(e) => this.setState({ tryIt: e.target.value })} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }} />${s.tryIt && html`<button class="ring" aria-label="Clear" onClick=${() => this.setState({ tryIt: '' })}><${Icon} size=${20} w=${3.2} d="M6 6l12 12M18 6L6 18" /></button>`}</div>
      <div class="list" data-in>${!r ? html`<div class="tries swap" key="tries">${['uh chai 30, no wait, 20', 'petrol 500 cash yesterday', 'netflix 12 on card', 'samosa 30 and auto 60'].map((t) => html`<button key=${t} onClick=${() => this.setState({ tryIt: t })}>${t}</button>`)}</div>` : r.ask ? html`<p class="tip swap" key="ask">${r.ask.replace(/ Nothing was saved\.$/, '')}</p>` : r.items.map((e, i) => html`<div class="debt swap" key=${i + e.name + e.cat}><div class="who"><span class="ring"><${Pic} cat=${e.cat} size=${22} /></span><span><strong>${e.name}</strong><small>${(e.name === e.cat ? '' : e.cat + ', ') + e.pay + when(e.d)}</small></span><b>${C.money(e)}</b></div></div>`)}
      ${r && !r.ask && html`<p class="tip" key="undo">Nothing is saved here. With the button, say “undo” to take back the last one.</p>`}</div>
      <p class="for" data-in>For the shortcut</p>
      <div class="copies" data-in>${['link', 'key'].map((w) => { const t = s.copied && s.copied.what === w ? s.copied.t : 'Copy ' + w; return html`<button key=${w} class=${'copy-' + w} onClick=${() => this.copy(w)}><span class="swap" key=${t}>${t}</span></button>`; })}</div>
    </section>`;
  }
  repFirst(day) { const t = Data.today, m = t.slice(0, 7), d = C.onDay(m, day); return d >= t ? d : C.onDay(C.addMonths(m, 1), day); } // a day that has already passed starts next month
  repNext(r, day) { // when it comes next. This month is skipped only if this month's one has really been added
    const m = Data.today.slice(0, 7), old = (Data.repeats || []).find((x) => x.id === r.id); if (old && old.day === day) return C.onDay(C.addMonths(old.last, 1), day); return old && (old.from === m || Data.list.some((e) => e.id === 'rep-' + old.id + '-' + m)) ? C.onDay(C.addMonths(m, 1), day) : this.repFirst(day);
  }
  openRep(r, from) { this.show({ rep: r ? { id: r.id, name: r.name, amt: String(r.amt / 100), cat: r.cat, day: r.day, pay: r.pay } : { name: '', amt: '', cat: 'Entertainment', day: C.dayOf(Data.today), pay: 'UPI' } }, 'repForm', from, r ? 34 : 23); }
  keepRep(ev) {
    ev.preventDefault(); const r = this.state.rep, name = r.name.replace(/\s+/g, ' ').trim().slice(0, 40), amt = Math.round(parseFloat(r.amt) * 100), miss = !(amt > 0 && amt <= 1e10) ? 'rep-amt' : !name ? 'rep-name' : ''; if (miss) { const el = document.getElementById(miss); el.focus({ preventScroll: true }); if (!still()) el.parentElement.animate(SHAKE, { duration: 340 }); return; }
    const old = (Data.repeats || []).find((x) => x.id === r.id), next = { ...old, id: r.id || Date.now().toString(36), name: name[0].toUpperCase() + name.slice(1), cat: r.cat, amt, cur: r.pay === CARD ? 'USD' : 'INR', pay: r.pay, day: r.day, last: C.addMonths(this.repNext(r, r.day).slice(0, 7), -1) };
    Data.repeats = old ? Data.repeats.map((x) => (x.id === r.id ? next : x)) : (Data.repeats || []).concat(next); this.hide({ rep: null }, 'repForm').then(() => this.repeats());
  }
  repPage(s) {
    const r = s.rep, set = (k) => (v) => this.setState({ rep: { ...this.state.rep, [k]: v } }), list = order(r.cat), step = list.length > 7 ? 38 : 44, from = this.repNext(r, r.day);
    return html`<section class="sheet detail side dim repform" role="dialog" aria-modal="true" aria-label=${r.id ? 'Edit repeat' : 'Add a repeat'} ref=${(e) => { if (e) this.repForm = e; }}>
      <div class="top"><button class="ring" aria-label="Close" onClick=${() => this.hide({ rep: null }, 'repForm')}><${Icon} w=${3} d="M6 6l12 12M18 6L6 18" /></button></div>
      <div class="hero"><${Drawing} name="Repeats" hue=${ON_DEEP} instant=${true} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} /><div class="cap"><span class="name big">Every ${C.nth(r.day)}</span></div></div>
      <form onSubmit=${(e) => this.keepRep(e)}>
        <div class="duo" data-in><label class="write rupee"><span>${r.pay === CARD ? '$' : '₹'}</span><input id="rep-amt" aria-label="Amount" inputmode="decimal" placeholder="0" maxlength="9" autocomplete="off" value=${r.amt} onInput=${(e) => set('amt')(e.target.value.replace(/[^\d.]/g, ''))} /></label><div class="write"><input id="rep-name" aria-label="What repeats" placeholder="Spotify" maxlength="40" autocomplete="off" autocapitalize="words" enterkeyhint="done" value=${r.name} onInput=${(e) => set('name')(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }} /></div></div>
        <div class=${'cats' + (list.length > 7 ? ' eight' : '')} data-in role="group" aria-label="What it is for"><span class="bases">${list.map((n) => html`<i key=${n}></i>`)}</span><span class="ball" style=${{ transform: `translateX(${(list.indexOf(r.cat) * (346 - step)) / (list.length - 1)}px)` }}></span>${list.map((n) => html`<button type="button" key=${n} aria-label=${n} aria-pressed=${n === r.cat} class=${n === r.cat ? 'on' : ''} onClick=${() => set('cat')(n)}><${Pic} cat=${n} size=${22} /></button>`)}</div>
        <p class="which-day" data-in>Which day of the month?</p>
        <div class="dates" data-in role="group" aria-label="Day of the month">${Array.from({ length: 31 }, (_, i) => i + 1).map((n) => html`<button type="button" key=${n} aria-label=${'The ' + C.nth(n)} aria-pressed=${n === r.day} class=${n === r.day ? 'on' : ''} onClick=${() => set('day')(n)}>${n}</button>`)}</div>
        <div data-in><${Seg} label="Paid with" options=${PAYS.map((p) => [p, p])} value=${r.pay} onPick=${set('pay')} /></div>
        <p class="first" data-in><span class="swap" key=${from}>${from === Data.today ? 'Adds itself today, then every month' : 'Next one on ' + C.dayOf(from) + ' ' + C.monthName(from)}${r.day > 28 ? ', or the last day if a month is shorter' : ''}</span></p>
        <button class="save" data-in>Save</button>
      </form>
    </section>`;
  }
  repeating(s) {
    const list = (Data.repeats || []).slice().sort((a, b) => a.day - b.day);
    return html`<section class="sheet detail" role="dialog" aria-modal="true" aria-label="Repeats" ref=${(e) => { if (e) this.repBox = e; }}>
      <div class="top"><button class="ring" aria-label="Back" onClick=${() => this.hide({ reps: false }, 'repBox')}><${Icon} w=${3} d="M14.500 5l-7 7 7 7" /></button><button class="plusone" onClick=${(e) => this.openRep(null, e.currentTarget)}><${Icon} size=${20} w=${3.2} d="M12 5v14M5 12h14" />Add</button></div>
      <div class="hero"><${Drawing} name="Repeats" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second + tint() + s.inked} zoom=${s.s} /><div class="cap"><span class="name big">Every<br />month</span></div></div>
      <div class="list">${list.map((r) => html`<div class="debt" key=${r.id} data-in><button class="who" aria-label=${`${r.name}, ${C.money(r)}, every ${C.nth(r.day)}, change`} onClick=${(ev) => this.openRep(r, ev.currentTarget.parentElement)}><span class="ring"><${Pic} cat=${r.cat} size=${22} /></span><span><strong>${r.name}</strong><small>Every ${C.nth(r.day)}, next ${C.shortDate(C.onDay(C.addMonths(r.last, 1), r.day))}</small></span><b>${C.money(r)}</b></button><button class="del" aria-label=${'Stop ' + r.name} onClick=${async (ev) => { const row = ev.currentTarget.closest('.debt'), was = Data.repeats; if (!still()) await play(row, FOLD, { duration: 420, easing: 'ease-in-out', fill: 'forwards' }); Data.repeats = was.filter((x) => x.id !== r.id); this.forceUpdate(); this.say(r.name + ' won’t repeat', () => { Data.repeats = was; this.forceUpdate(); }); }}><${Icon} size=${20} w=${2.4} d="M4 7h16M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10 11v5.500M14 11v5.500" /></button></div>`)}
      <p class="tip" data-in>${list.length ? 'Tap one to change its amount or date.' : 'Nothing repeats yet. Tap Add for things like Spotify or your phone plan.'}</p></div>
    </section>`;
  }
  async enterPass(e) { e.preventDefault(); const p = (this.state.pass || '').trim(); if (!p || this.state.opening) return; this.setState({ opening: true, trouble: '' }); const r = await Data.login(p); this.setState({ opening: false, pass: r ? this.state.pass : '', trouble: r ? SAY[r] || SAY.bad_request : '' }); }
  metalPlate() { return html`<div class="intro" key="metal" ref=${(e) => { if (e) this.folds = [e, e.firstChild, e.firstChild.firstChild, e.firstChild.firstChild.firstChild]; }}><div><div><div><div><img alt="" src=${METAL()[0].src} ref=${(e) => { if (e) this.plateEl = e; }} /></div></div></div></div></div><div class="silver" key="silver" aria-hidden="true" ref=${(e) => { this.introEl = e; }}><img alt="" src=${METAL()[1].src} /></div>`; }
  welcome(s) {
    if (this.guiding() && SAFARI) return html`<${Guide} wait=${s.intro} card=${(e) => { this.boardEl = e; }} mark=${(e) => { this.markEl = e; }} onWeb=${() => this.setState({ web: true })} />`;
    return html`<main class="sheet hello"><div class="mark"><${Drawing} name="Rupee" hue=${ON_BRIGHT} h=${s.H} zoom=${s.s} /></div><h2>Kharcha</h2>${this.guiding() ? html`<p class="gother">Open this page in <b>Safari</b> to put Kharcha on your Home Screen.</p><button class="save" onClick=${() => this.setState({ web: true })}>Use it here instead</button>`
      : html`<form onSubmit=${(e) => this.enterPass(e)}><input id="pass" type="password" aria-label="Passcode" placeholder="Passcode" autocomplete="current-password" autocapitalize="none" value=${s.pass || ''} onInput=${(e) => this.setState({ pass: e.target.value, trouble: '' })} />${s.trouble && html`<p role="alert">${s.trouble}</p>`}<button class="save">${s.opening ? 'Opening…' : 'Open'}</button></form>`}</main>`;
  }
  finished(s) {
    const p = s.done, all = C.rupees(Data.list.map(net)), l = C.between(all, p.a, p.b), total = C.sum(l), top = C.byCat(l).filter((c) => c.amt).slice(0, 3), o = C.range(p.kind, p.kind === 'week' ? C.addDays(p.a, -7) : C.addMonths(C.monthOf(p.a), -1) + '-01'), was = C.sum(C.between(all, o[0], o[1])), far = Math.abs(total - was);
    return html`<section class="sheet addsheet over" role="dialog" aria-modal="true" aria-label=${C.title(p)} ref=${(e) => { if (e) this.doneBox = e; }}>
      <div class="hero"><${Drawing} name="Months" hue=${ON_BRIGHT} h=${s.H} zoom=${s.s} /></div><h2 data-in>${p.kind === 'week' ? 'Last week' : C.title(p)}</h2><div class="sumup" data-in><${Roll} text=${C.rs(total)} /></div>
      ${was > 0 && far >= 100 && html`<p data-in>${C.rs(far)} ${total > was ? 'more' : 'less'} than the ${p.kind === 'week' ? 'week' : 'month'} before</p>`}
      <div class="tops" data-in>${top.map((c) => html`<div class="move" key=${c.name}><span class="ring"><${Pic} cat=${c.name} size=${22} /></span><span>${c.name}</span><em>${C.rs(c.amt)}</em></div>`)}</div>
      <button class="save" data-in onClick=${() => this.closeDone()}>Done</button>
    </section>`;
  }
  analyst(s, all, today) {
    const r = C.analyse(all, today, s.month || Data.second ? 0 : Data.pocket), prev = C.addMonths(C.monthOf(today), -1), was = r.rows.reduce((t, x) => t + (x.was || 0), 0), top = Math.max(r.total, was, 1), moves = r.rows.filter((x) => x.was !== null && Math.abs(x.amt - x.was) >= 100).sort((x, y) => Math.abs(y.amt - y.was) - Math.abs(x.amt - x.was)).slice(0, 2);
    return html`<section class="sheet analyst" aria-label="Analyst" ref=${(e) => { if (e) this.anBox = e; }}>
      <h2 data-in>${r.headline.replace(' by this day', '').replace(' spent so far', ' spent')}</h2>
      ${r.compare && html`<div class="duel">${[[C.monthName(prev), was], [C.monthName(today), r.total]].map(([n, v]) => html`<div style=${{ height: `calc(92px + (100% - 92px) * ${(Math.max(0, v / top - 0.55) / 0.45).toFixed(3)})` }}><span>${n}</span><b>${C.rs(v)}</b></div>`)}</div>`}
      ${moves.map((x) => html`<div class="move" data-in><span class="ring"><${Pic} cat=${x.name} size=${22} /></span><span>${x.name}</span><em>${C.rs(Math.abs(x.amt - x.was))} ${x.amt > x.was ? 'more' : 'less'}</em></div>`)}
      ${!r.compare && r.rows.slice(0, 5).map((x) => html`<div class="move" data-in key=${'t' + x.name}><span class="ring"><${Pic} cat=${x.name} size=${22} /></span><span>${x.name}</span><em>${C.rs(x.amt)}</em></div>`)}
      ${r.pace && html`<p class="tip" data-in>${r.pace}</p>`}
      ${r.tips[0] && html`<p class="tip" data-in>${s.month ? r.tips[0].text.replace(' so far', '') : r.tips[0].text}.</p>`}
    </section>`;
  }
}
const start = () => render(html`<${App} />`, document.getElementById('app'));
Promise.race([Promise.all(['800 60px Rubik', '600 20px Rubik'].map((f) => document.fonts.load(f, '₹0123 Add'))), new Promise((r) => setTimeout(r, 1500))]).then(start, start);
if (!Data.demo && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const t0 = Date.now(), had = !!navigator.serviceWorker.controller; // a newer version that arrives just after opening is used at once
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && Date.now() - t0 < 6000 && !sessionStorage.getItem('fresh')) { sessionStorage.setItem('fresh', '1'); location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}
})();
