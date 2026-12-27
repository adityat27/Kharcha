/* Kharcha: the screens. Drawn on a 390-wide stage that is scaled to the phone.
   One rule for movement: a screen grows out of the thing you tapped, and goes back into it. */
(function () {
'use strict';
const { render, Component, html } = window.htmPreact, C = window.Core, A = window.Art, Data = window.Data, Chalk = window.Chalk;
const calm = matchMedia('(prefers-reduced-motion: reduce)'), still = () => calm.matches, root = document.documentElement;
const ORDER = ['Swiggy', 'Food', 'Fuel', 'Travel', 'Stationery', 'Entertainment', 'Prints'], PAYS = ['UPI', 'Cash', 'Apple Card'], CARD = 'Apple Card';
const kinds = (now, last) => [now ? ['week', 'Week'] : ['half', '1 to 15'], now ? ['half', '1 to 15'] : ['rest', '16 to ' + last], ['month', 'Month']];
// what an expense really cost you: the amount, less whatever friends have paid back
const net = (e) => { const back = (e.owed || []).reduce((t, o) => t + (o.paid ? o.amt : 0), 0); return back ? { ...e, amt: e.amt - back } : e; };
const waiting = (e) => (e.owed || []).filter((o) => !o.paid), people = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0] || '');
const color = (n) => getComputedStyle(root).getPropertyValue('--' + n).trim();
const ON_DEEP = { get f() { return color('pale'); }, get l() { return color('pale'); }, get d() { return color('deep'); } }, ON_BRIGHT = { get f() { return color('pale'); }, get l() { return color('night'); }, get d() { return color('night'); } };
const SEA = { bright: '#5fdcdf', f: '#d9f7f5', l: '#06282f', d: '#06282f' }; // the second page's colours, needed a moment before it opens
const SMOOTH = 'cubic-bezier(.32,.72,0,1)', SPRING = 'cubic-bezier(.34,1.45,.5,1)';
const wait = (ms) => new Promise((r) => setTimeout(r, still() ? 0 : ms));

const SAY = {
  offline: 'No internet right now. Your expenses are safe on this phone.', server: 'Google Sheets had a problem. Kharcha will try again.', busy: 'Google Sheets is busy. Kharcha will try again.', setup: 'The Google link isn’t set up right. Check that the script is deployed for “Anyone”.', script: 'Your Google script needs its update. Until then, everything is kept safely on this phone.',
  no_passcode: 'No passcode is set yet. Open your Sheet and choose Kharcha > Set passcode.', passcode: 'That passcode isn’t right.', wait: 'Too many wrong tries. Wait 15 minutes, then try again.', key: 'Please sign in again.', bad_request: 'That didn’t work. Try again.', blocked: 'Notifications are blocked. Allow them for Kharcha in your phone’s Settings.'
};

/* ---------- small parts ---------- */
const Icon = ({ d, size = 24, w = 2.6 }) => html`<svg width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=${w} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${d} /></svg>`;
const Pic = ({ cat, size = 20, back }) => { const p = A.ART[cat], id = 'm' + cat; return html`<svg width=${size} height=${size} viewBox="0 0 100 100" aria-hidden="true"><mask id=${id + size}><rect width="100" height="100" fill="#fff" />${p.c && html`<path d=${p.c} fill="#000" />`}${p.k && html`<path d=${p.k} fill="none" stroke="#000" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />`}</mask><g mask=${`url(#${id + size})`}><path d=${p.a} fill="currentColor" />${p.s && html`<path d=${p.s} fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" />`}</g></svg>`; };
const wide = {}; // how wide each digit is, so numbers sit as tightly as normal text
const width = (ch, weight) => { const k = weight + ch; if (!(k in wide)) { const c = (width.c = width.c || document.createElement('canvas').getContext('2d')); c.font = weight + ' 100px Rubik'; wide[k] = c.measureText(ch).width / 100; } return wide[k]; };
const Roll = ({ text, weight = 800, tight = 0.03 }) => html`<span class="roll" role="text" aria-label=${text}>${[...text].map((ch, i) => { const at = text.length - i; return html`<span key=${at} aria-hidden="true" style=${{ width: (width(ch, weight) - tight).toFixed(3) + 'em' }}>${/\d/.test(ch) ? html`<i style=${{ transform: `translateY(${-ch * 10}%)`, transitionDelay: at * 22 + 'ms' }}>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => html`<b>${n}</b>`)}</i>` : ch}</span>`; })}</span>`;

class Drawing extends Component { // a chalk picture that is rubbed out and drawn again when it changes
  componentDidMount() { const p = this.props; if (p.wait) return; Chalk.show(this.el, p.name, p.hue, { still: still() || p.instant, wipe: false }); }
  componentDidUpdate(old) {
    const p = this.props; if (p.wait) return;
    if (old.name !== p.name || old.wait) Chalk.show(this.el, p.name, p.hue, { still: still(), wipe: !old.wait, time: p.time || 900 }); else if (old.h !== p.h || old.dark !== p.dark) Chalk.show(this.el, p.name, p.hue, { still: true });
  }
  shouldComponentUpdate(n) { const p = this.props; return n.name !== p.name || n.wait !== p.wait || n.h !== p.h || n.dark !== p.dark; }
  componentWillUnmount() { Chalk.stop(this.el); }
  render({ zoom }) { return html`<canvas aria-hidden="true" ref=${(e) => { if (e) { this.el = e; e.zoom = zoom || 1; } }}></canvas>`; }
}
const Seg = ({ label, options, value, onPick }) => { const at = options.findIndex((o) => o[0] === value); return html`<div class="seg" role="group" aria-label=${label}><span class="thumb" style=${{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${at * 100}%)` }}></span>${options.map(([id, name]) => html`<button aria-pressed=${id === value} class=${id === value ? 'on' : ''} onClick=${() => onPick(id)}>${name}</button>`)}</div>`; };

/* every button squashes under the finger and springs back */
addEventListener('pointerdown', (ev) => {
  const b = ev.target.closest && ev.target.closest('button'); if (!b || still() || !b.animate) return;
  const blob = b.querySelector('.blob'); if (blob) blob.animate([{ opacity: 1, transform: 'scale(.55)' }, { opacity: 1, transform: 'scale(1)', offset: 0.35 }, { opacity: 0, transform: 'scale(1.12)' }], { duration: 420, easing: 'ease-out' });
  const s = b.offsetWidth > 200 ? 0.97 : 0.9, down = b.animate([{ scale: 1 }, { scale: s }], { duration: 110, easing: 'ease-out', fill: 'forwards' });
  const up = () => { removeEventListener('pointerup', up); removeEventListener('pointercancel', up); down.cancel(); b.animate([{ scale: s }, { scale: 1 }], { duration: 480, easing: SPRING }); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
}, { passive: true });

class App extends Component {
  constructor() {
    super();
    this.state = { kind: 'month', pick: this.favourite(), dark: Data.look === 'dark', intro: !still() && !this.locked(), ready: still(), gate: false, settings: false, done: null, editing: '', add: false, analyst: false, detail: '', month: '', months: false, owed: false, noting: null, splitting: false, lending: false, friend: '', lendAmt: '', lendFor: '', note: '', day: Data.today, who: [], all: false, tick: '', cat: 'Food', pay: 'UPI', typed: '', gone: '', busy: false, open: '', pop: null, ...this.size() };
    this.dark = Data.look === 'dark'; root.classList.toggle('dark', this.dark); this.day = Data.today;
    Data.listen(() => this.forceUpdate());
  }
  locked() { return Data.online && !Data.signedIn; }
  favourite() { const t = Data.today, l = C.between(C.rupees(Data.list), t.slice(0, 7) + '-01', t); return l.length ? C.byCat(l)[0].name : (this.state && this.state.pick) || 'Swiggy'; }
  size() { // a 390-wide stage that covers the whole screen, a hair over every edge so no line of background can show
    const w = innerWidth, framed = w > 500, safe = document.getElementById('safe'), cs = safe && getComputedStyle(safe), t = cs ? parseFloat(cs.paddingTop) || 0 : 0, b = cs ? parseFloat(cs.paddingBottom) || 0 : 0;
    const full = navigator.standalone === true && t > 20 && w < innerHeight ? Math.max(innerHeight, screen.height) : innerHeight; // iPhone leaves the clock's height out of innerHeight, though the app is drawn there too
    const h = full - (framed ? 32 : 0), top = t ? t - 8 : 0, foot = Math.max(0, b - 14), over = framed ? 0 : 1, s = Math.min((w + over) / 390, (h - top - foot) / 700, 1.35), H = framed ? Math.min(860, h / s) : (h + over) / s;
    root.style.setProperty('--full', full + 'px');
    return { s, H, framed, x: (w - 390 * s) / 2, y: framed ? (full - H * s) / 2 : -0.5, top: Math.round(top / s), foot: Math.round(foot / s) };
  }
  componentDidMount() {
    addEventListener('resize', () => { if (!/^INPUT$/.test(document.activeElement.tagName)) this.setState(this.size()); }); // the keyboard must not resize the app
    addEventListener('keydown', (e) => this.key(e)); addEventListener('click', (e) => this.pass(e), true);
    addEventListener('focusout', () => setTimeout(() => { if (!/^INPUT$/.test(document.activeElement.tagName)) { scrollTo(0, 0); this.setState(this.size()); } }, 120)); [80, 400, 1200].forEach((ms) => setTimeout(() => this.setState(this.size()), ms));
    addEventListener('scroll', () => { if (scrollX || scrollY) scrollTo(0, 0); }); document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.shut(); else { this.newDay(); Data.sync(); } }); addEventListener('pagehide', () => this.shut());
    addEventListener('online', () => Data.sync()); setInterval(() => { if (document.hidden) return; this.newDay(); if (Data.waiting) Data.sync(); }, 20000);
    Data.sync(); if (this.state.intro) this.opening().then(() => this.news()); else { this.setState({ ready: true }); if (!this.locked()) this.news(); }
  }
  componentDidUpdate() { const s = this.state, m = document.querySelector('meta[name=theme-color]'), c = s.gate ? SEA.bright : color(this.locked() || s.intro || s.add || s.done ? 'bright' : s.detail || s.months || s.owed || s.settings ? 'deep' : s.analyst ? 'an' : 'ground'); if (m && m.content !== c) m.content = c; if (!s.framed && this.back !== c) root.style.background = this.back = c; if (this.was && !this.locked()) { this.was = false; this.setState({ intro: !still(), ready: still(), pick: this.favourite() }, () => { if (!still()) this.opening(); }); } else if (this.locked()) this.was = true; }

  /* ---------- the calendar moving on ---------- */
  newDay() { // at midnight, or when the app is opened on another day: a new month starts by itself
    const t = Data.today; if (t === this.day) return; const s = this.state, moved = t.slice(0, 7) !== this.day.slice(0, 7); this.day === s.day && !s.editing && this.setState({ day: t }); this.day = t;
    if (moved) this.setState({ month: '', kind: 'month' }, () => this.news()); else { this.forceUpdate(); this.news(); }
  }
  news() { // a week, a half month or a month has just finished: show its total once
    if (Data.second || Data.demo || this.locked()) return; const t = Data.today, s = this.state; if (!Data.seen) { Data.seen = C.addDays(t, -1); return; } if (s.busy || s.add || s.detail || s.months || s.owed || s.analyst || s.settings || s.done) return;
    const all = C.rupees(Data.list), p = C.finished(t).filter((x) => x.b > Data.seen && C.between(all, x.a, x.b).length)[0]; if (p) this.show({ done: p }, 'doneBox', this.boardEl, 36);
  }
  closeDone() { Data.seen = this.state.done.b; this.hide({ done: null }, 'doneBox'); }

  /* ---------- the second page: five quick taps on the big total ---------- */
  knock() { const t = Date.now(); this.knocks = (this.knocks || []).filter((x) => t - x < 2200).concat(t); if (this.knocks.length < 5 || this.state.busy) return; this.knocks = []; if (Data.second) this.leave(); else this.enter(); }
  async enter() {
    await this.show({ gate: true }, 'gateBox', this.totalEl, 30); if (!this.state.gate) return; Chalk.show(this.gateEl, 'Lock', SEA, { wipe: false, time: 480, still: still() }); await wait(760); if (!this.state.gate || document.hidden) return;
    root.classList.add('flip', 'sea'); Data.second = true; await new Promise((ok) => this.setState({ month: '', kind: 'month', pick: this.favourite(), ready: still(), pop: null }, ok)); setTimeout(() => root.classList.remove('flip'), 60);
    this.gateEl.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.8)' }], { duration: 180, fill: 'forwards' }); this.gateBox.animate([{ backgroundColor: SEA.bright }, { backgroundColor: color('deep') }], { duration: 440, easing: 'ease-in', fill: 'forwards' });
    this.setState({ ready: true }); await this.clip(this.gateBox, this.boardEl, false, 36); this.setState({ gate: false });
  }
  home() { return { month: '', kind: 'month', pick: this.favourite(), add: false, analyst: false, detail: '', months: false, owed: false, noting: null, splitting: false, lending: false, friend: '', lendAmt: '', lendFor: '', settings: false, gate: false, open: '', pop: null, tick: '', editing: '', typed: '', note: '', who: [] }; }
  leave() { this.recolour(() => { Data.second = false; root.classList.remove('sea'); return new Promise((ok) => this.setState(this.home(), ok)); }, this.lockEl); }
  shut() { // leaving the app closes the second page at once, whatever was open on it
    this.knocks = []; if (!Data.second && !this.state.gate) return; root.classList.add('flip'); root.classList.remove('sea'); Data.second = false; if (this.spread) this.spread.skipTransition();
    this.setState({ ...this.home(), ready: true, busy: false }); setTimeout(() => root.classList.remove('flip'), 60);
  }
  async opening() { // the rupee is drawn, then its green becomes the big card
    Chalk.show(this.introEl, 'Rupee', ON_BRIGHT, { wipe: false, time: 750 }); await wait(1200);
    this.introEl.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.8)' }], { duration: 200, fill: 'forwards' }); await wait(120);
    this.introBox.animate([{ backgroundColor: color('bright') }, { backgroundColor: ON_DEEP.d }], { duration: 440, easing: 'ease-in', fill: 'forwards' });
    this.setState({ ready: true }); await this.clip(this.introBox, this.boardEl, false, 36); this.setState({ intro: false });
  }

  /* ---------- growing and shrinking ---------- */
  rect(el) { const a = el.getBoundingClientRect(), b = this.box.getBoundingClientRect(), s = this.state.s; return { t: (a.top - b.top) / s, l: (a.left - b.left) / s, r: (b.right - a.right) / s, b: (b.bottom - a.bottom) / s, round: Math.min(a.width, a.height) / s / 2 }; }
  async clip(sheet, from, grow, round) {
    if (still() || !sheet || !from) return; const q = this.rect(from), small = `inset(${q.t}px ${q.r}px ${q.b}px ${q.l}px round ${round || q.round}px)`, big = 'inset(-15px -15px -15px -15px round 50px)';
    const a = sheet.animate([{ clipPath: grow ? small : big }, { clipPath: grow ? big : small }], { duration: grow ? 560 : 440, easing: SMOOTH, fill: 'both' }); await Promise.race([a.finished.catch(() => {}), wait(900)]); if (grow) a.cancel();
  }
  rise(sheet) { if (still() || !sheet) return; [...sheet.querySelectorAll('[data-in]')].forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: 90 + i * 45, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }));
    sheet.querySelectorAll('.duel div').forEach((el, i) => el.animate([{ transform: 'scaleY(.2)' }, { transform: 'none' }], { duration: 850, delay: 180 + i * 110, easing: SPRING, fill: 'backwards' })); }
  fade(sheet) { if (still() || !sheet) return; [...sheet.children].forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' })); }
  async show(change, ref, from, round) { if (this.state.busy) return; (this.from = this.from || {})[ref] = [from, round]; await new Promise((ok) => this.setState({ ...change, busy: true }, ok)); const box = this[ref].querySelector('[data-type]'); if (box) box.focus({ preventScroll: true }); this.rise(this[ref]); await this.clip(this[ref], from, true, round); this.setState({ busy: false }); }
  async hide(change, ref, to, round) { if (this.state.busy) return; if (document.activeElement) document.activeElement.blur(); this.setState({ busy: true }); this.fade(this[ref]); await wait(70); await this.clip(this[ref], to || this.from[ref][0], false, round || this.from[ref][1]); this.setState({ ...change, busy: false }); }

  /* ---------- taps ---------- */
  openAdd() { this.show({ add: true, typed: '', gone: '', editing: '', cat: this.state.pick, pay: 'UPI', note: '', day: Data.today, who: [], all: false }, 'addBox', this.plusEl); }
  closeAdd() { this.hide({ add: false, editing: '' }, 'addBox', this.state.editing ? null : this.plusEl); }
  openEdit(e, from) { // the same screen as adding, filled in
    const o = e.owed || [], each = o.length ? o[0].amt : 0; this.show({ add: true, editing: e.id, typed: String(e.amt / 100), gone: '', cat: e.cat, pay: e.pay, day: e.d, note: e.name === e.cat ? '' : e.name, who: o.map((x) => x.who), all: !!o.length && each * o.length > e.amt * 0.99 }, 'addBox', from, 34);
  }
  openAnalyst() { if (!this.state.analyst) this.show({ analyst: true }, 'anBox', this.anBtn); }
  goHome() { if (this.state.analyst) this.hide({ analyst: false }, 'anBox', this.anBtn); else if (this.state.month) this.setState({ month: '', kind: 'month' }); }
  openMonths() { this.show({ months: true }, 'monBox', this.sayEl, 23); }
  pickMonth(m) { this.setState({ month: m === Data.today.slice(0, 7) ? '' : m, kind: 'month' }); this.hide({ months: false }, 'monBox'); }
  openOwed() { this.show({ owed: true, tick: '', sure: '' }, 'oweBox', this.owedEl, 24); }
  openNote(from) { this.show({ noting: { text: this.state.note } }, 'noteBox', from, 21); }
  keepNote() { const n = this.state.noting, text = n.text.trim().replace(/\s+/g, ' ').slice(0, 40); this.setState({ note: text }); this.hide({ noting: null, open: '' }, 'noteBox'); }
  openSplit(from) { this.show({ splitting: true, friend: '' }, 'splitBox', from, 21); }
  addFriend(name) { const n = name.replace(/[,()\d|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 16), who = this.state.who; if (n && who.length < 5 && !who.some((x) => x.toLowerCase() === n.toLowerCase())) this.setState({ who: who.concat(n[0].toUpperCase() + n.slice(1)) }); this.setState({ friend: '' }); }
  keepSplit() { if ((this.state.friend || '').trim()) this.addFriend(this.state.friend); this.hide({ splitting: false }, 'splitBox'); }
  share() { const s = this.state, amt = Math.round(+s.typed * 100), n = s.who.length; return n ? Math.floor(amt / (n + (s.all ? 0 : 1)) / 100) * 100 || Math.floor(amt / (n + (s.all ? 0 : 1))) : 0; } // whole rupees, so nobody owes ₹33.33
  openLend(from) { this.show({ lending: true, friend: '', lendAmt: '', lendFor: '' }, 'lendBox', from, 23); }
  keepLend(e) {
    if (e) e.preventDefault(); const s = this.state, clean = (t, n) => t.replace(/\s+/g, ' ').trim().slice(0, n), who = clean(s.friend.replace(/[,()\d|]/g, ' '), 16), amt = Math.round(parseFloat(s.lendAmt) * 100);
    const miss = !who ? 'friend2' : !(amt > 0 && amt <= 1e10) ? 'lend-amt' : ''; if (miss) { const el = document.getElementById(miss); el.focus({ preventScroll: true }); if (!still()) el.animate([0, -10, 9, -6, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 340 }); return; }
    Data.lend(who[0].toUpperCase() + who.slice(1), amt, clean(s.lendFor, 40) || 'Lent'); this.hide({ lending: false }, 'lendBox');
  }
  async forget(e, i, el) { // takes one friend off. The expense itself stays where it is
    if (this.state.busy) return; const id = e.id + i; if (this.state.sure !== id) { this.setState({ sure: id }); clearTimeout(this.unsure); this.unsure = setTimeout(() => this.setState({ sure: '' }), 3000); return; }
    const row = el.closest('.debt'); if (row && !still()) await row.animate([{ height: '68px', marginBottom: '8px', opacity: 1, transform: 'none' }, { height: '68px', marginBottom: '8px', opacity: 0, transform: 'translateX(-60%)', offset: 0.5 }, { height: '0px', marginBottom: '0px', opacity: 0, transform: 'translateX(-60%)' }], { duration: 440, easing: 'ease-in-out', fill: 'forwards' }).finished;
    this.setState({ sure: '' }); if (/^lent-/.test(e.id)) Data.drop(e.id); else Data.change(e.id, { owed: e.owed.filter((_, k) => k !== i) });
  }
  async settle(e, i, el) { // the tick is drawn, the row folds away, and it comes off what you spent
    if (this.state.busy) return; const paid = !e.owed[i].paid, id = e.id + i; this.setState({ busy: true, tick: id }); await wait(520);
    if (el && !still()) await el.animate([{ height: '68px', marginBottom: '8px', opacity: 1 }, { height: '0px', marginBottom: '0px', opacity: 0 }], { duration: 300, easing: 'ease-in-out', fill: 'forwards' }).finished;
    this.setState({ busy: false, tick: '' }); Data.change(e.id, { owed: e.owed.map((o, k) => (k === i ? { ...o, paid } : o)) });
  }
  openDetail(name, el, round) { this.show({ detail: name, open: '' }, 'detBox', el, round); }
  closeDetail() { this.hide({ detail: '', open: '' }, 'detBox'); }
  type(t) {
    const s = this.state, v = s.typed; let n = v;
    if (t === '⌫') n = v.slice(0, -1); else if (t === '.') n = v.includes('.') ? v : (v || '0') + '.'; else if (!/\.\d\d$/.test(v) && v.replace(/\D/g, '').length < 6) n = (v + t).replace(/^0+(?=\d)/, '');
    this.setState({ typed: n, gone: t === '⌫' && v ? { ch: v.slice(-1), id: Math.random() } : '' });
  }
  async save(amt, name) {
    const s = this.state; if (s.busy) return;
    if (!(amt > 0)) { if (!still()) this.typedEl.animate([0, -12, 11, -8, 5, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 380 }); return; }
    const usd = s.pay === CARD, old = s.editing && Data.list.find((x) => x.id === s.editing), each = name ? 0 : this.share(), e = { d: s.day, name: name || s.note || s.cat, cat: s.cat, amt: Math.round(amt * 100), pay: s.pay, cur: usd ? 'USD' : 'INR', owed: each ? s.who.map((who) => ({ who, amt: each, paid: !!(old && (old.owed || []).find((o) => o.who === who && o.paid)) })) : [] };
    if (old) { await this.hide({ add: false, editing: '', open: '' }, 'addBox'); Data.change(old.id, e); return; }
    const month = s.day.slice(0, 7) === Data.today.slice(0, 7) ? '' : s.day.slice(0, 7);
    if (s.analyst) this.setState({ analyst: false });
    await new Promise((ok) => this.setState({ month, kind: 'month', ...(usd ? {} : { pick: s.cat }) }, ok));
    await this.hide({ add: false, editing: '' }, 'addBox', usd ? this.appleEl : this.barsEl.children[ORDER.indexOf(s.cat)], 22); // the screen folds into its bar, then the bar grows
    Data.add(e); const id = Math.random(); this.setState({ pop: { cat: usd ? CARD : s.cat, text: '+' + C.money(e), id } }); setTimeout(() => this.state.pop && this.state.pop.id === id && this.setState({ pop: null }), 1700);
  }
  async remove(e) { const el = this.detBox.querySelector(`[data-id="${e.id}"]`); if (el && !still()) await el.animate([{ height: '68px', marginBottom: '8px', opacity: 1, transform: 'none' }, { height: '68px', marginBottom: '8px', opacity: 0, transform: 'translateX(-60%)', offset: 0.5 }, { height: '0px', marginBottom: '0px', opacity: 0, transform: 'translateX(-60%)' }], { duration: 460, easing: 'ease-in-out', fill: 'forwards' }).finished; this.setState({ open: '' }); Data.drop(e.id); }
  theme() { this.dark = !this.dark; Data.look = this.dark ? 'dark' : 'light'; this.recolour(() => { root.classList.toggle('dark', this.dark); return new Promise((ok) => this.setState({ dark: this.dark }, ok)); }, this.themeEl); }
  recolour(change, from) { // the new colours spread out from the button. Quick repeated taps switch at once, so nothing piles up
    const quick = this.spread || Date.now() - (this.turned || 0) < 800; this.turned = Date.now(); this.change = change;
    const flip = () => { root.classList.add('flip'); return this.change(); }; // always the latest choice
    const settle = () => { clearTimeout(this.calmer); this.calmer = setTimeout(() => root.classList.remove('flip'), 80); };
    if (this.spread) this.spread.skipTransition();
    if (quick || !from || !document.startViewTransition || still()) return flip().then(settle);
    const b = from.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)), go = (this.spread = document.startViewTransition(flip));
    go.ready.then(() => root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 520, easing: SMOOTH, pseudoElement: '::view-transition-new(root)' })).catch(() => {});
    go.finished.catch(() => {}).then(() => { this.spread = null; settle(); });
  }
  async pass(e) { // while colours spread, the browser hands every tap to the page itself: finish the spread and give the tap to the button under the finger
    if (!this.spread || e.target !== root || !e.isTrusted) return; const go = this.spread, x = e.clientX, y = e.clientY; go.skipTransition(); await go.finished.catch(() => {});
    const el = document.elementFromPoint(x, y), b = el && el.closest('button'); if (b) b.click();
  }
  key(e) { const s = this.state; if (e.metaKey || e.ctrlKey) return; if (e.key === 'Escape') { if (s.noting) this.keepNote(); else if (s.splitting) this.keepSplit(); else if (s.lending) this.hide({ lending: false }, 'lendBox'); else if (s.settings) this.closeSettings(); else if (s.done) this.closeDone(); else if (s.months && !s.settings) this.hide({ months: false }, 'monBox'); else if (s.add) this.closeAdd(); else if (s.owed) this.hide({ owed: false }, 'oweBox'); else if (s.detail) this.closeDetail(); else this.goHome(); } else if (s.add && !s.noting && !s.splitting) { if (/^[\d.]$/.test(e.key)) this.type(e.key); else if (e.key === 'Backspace') this.type('⌫'); } }

  /* ---------- screens ---------- */
  render(_, s) {
    const real = Data.today, past = !!s.month, today = past ? s.month + '-' + C.p2(C.daysIn(s.month)) : real, m = C.monthName(today), all = Data.list.map(net), [a, b] = C.range(s.kind, today), now = C.between(C.rupees(all), a, b), of = (n) => C.sum(now.filter((e) => e.cat === n)), usd = C.between(C.dollars(all), today.slice(0, 7) + '-01', today), most = Math.max(1, ...ORDER.map(of));
    const go = s.ready, pick = s.pick, spent = Data.second ? 'Private' : 'Spent', say = s.kind === 'week' ? spent + ' this week' : s.kind === 'half' ? '1 to 15 ' + m : s.kind === 'rest' ? '16 to ' + C.daysIn(today.slice(0, 7)) + ' ' + m : Data.second ? 'Private, ' + m : 'Spent in ' + m, pop = s.pop;
    const debts = Data.list.concat(Data.lent), due = debts.flatMap(waiting), dueOf = (cur) => C.sum(debts.filter((e) => e.cur === cur).flatMap(waiting)), owes = [dueOf('INR') || !dueOf('USD') ? C.rs(dueOf('INR')) : '', dueOf('USD') ? C.usd(dueOf('USD')) : ''].filter(Boolean), over = s.months || s.owed || s.add || !!s.detail || !!s.done || s.gate;
    const stage = { height: s.H + 'px', transform: `translate(${s.x}px, ${s.y}px) scale(${s.s})`, '--top': s.top + 'px', '--foot': s.foot + 'px' }; root.classList.toggle('framed', s.framed);
    if (this.locked()) return html`<div class=${'stage' + (s.framed ? ' round' : '')} ref=${(e) => { if (e) this.box = e; }} style=${stage}>${this.welcome(s)}</div>`;
    return html`<div class=${'stage' + (s.framed ? ' round' : '') + (s.busy || s.intro || s.gate ? ' busy' : '')} ref=${(e) => { if (e) this.box = e; }} style=${stage}>
      <main class="sheet" inert=${over || s.analyst}>
        <div class="top"><button class="say" aria-label=${say + ", choose a month"} ref=${(e) => { if (e) this.sayEl = e; }} onClick=${() => this.openMonths()}><span class="swap" key=${say}>${say}</span><${Icon} size=${18} w=${3.4} d="M5 9l7 7 7-7" />${this.trouble() && html`<span class="dot2"></span>`}</button><button class="ring theme owes" ref=${(e) => { if (e) this.owedEl = e; }} aria-label=${'Who owes you, ' + owes.join(' and ')} onClick=${() => this.openOwed()}><${Icon} size=${23} w=${2.4} d="M9 11a3.500 3.500 0 1 0 0-7a3.500 3.500 0 0 0 0 7M2.500 20c0-3.800 2.900-6 6.500-6s6.500 2.200 6.500 6M16 4.300a3.500 3.500 0 0 1 0 6.400M18.500 14.600c1.900 .9 3 2.700 3 5.400" />${due.length > 0 && html`<span class="count" key=${due.length}>${due.length}</span>`}</button>${Data.second ? html`<button class="ring theme" key="lock" aria-label="Close this page" ref=${(e) => { if (e) this.lockEl = e; }} onClick=${() => this.leave()}><span class="turn"><${Icon} size=${22} d="M6.500 11h11a1.500 1.500 0 0 1 1.500 1.500v6a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 18.500v-6A1.500 1.500 0 0 1 6.500 11M8 11V8a4 4 0 0 1 8 0v3" /></span></button>` : html`<button class="ring theme" key="look" aria-label=${s.dark ? 'Light colours' : 'Dark colours'} ref=${(e) => { if (e) this.themeEl = e; }} onClick=${() => this.theme()}><span class="turn" key=${String(s.dark)}><${Icon} size=${22} d=${s.dark ? 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2.500v1.500M12 20v1.500M2.500 12H4M20 12h1.500M5.300 5.300l1 1M17.700 17.700l1 1M5.300 18.700l1-1M17.700 6.300l1-1' : 'M20 14.5A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z'} /></span></button>`}</div>
        <h1 class="total" ref=${(e) => { if (e) this.totalEl = e; }} onClick=${() => this.knock()}><${Roll} text=${C.rs(go ? C.sum(now) : 0)} /></h1>
        <${Seg} label="Which days" options=${kinds(!past, C.daysIn(today.slice(0, 7)))} value=${s.kind} onPick=${(kind) => this.setState({ kind })} />
        <button class="board" aria-label=${'See every ' + pick + ' expense'} ref=${(e) => { if (e) this.boardEl = e; }} onClick=${() => this.openDetail(pick, this.boardEl, 36)}>
          <${Drawing} name=${pick} hue=${ON_DEEP} wait=${!go || s.intro} h=${s.H} dark=${s.dark + "-" + Data.second} zoom=${s.s} />
          <span class="cap"><span class="name"><span class="swap" key=${pick}>${pick}</span></span><span class="amt" style=${{ fontSize: C.rs(of(pick)).length > 6 ? '27px' : '33px' }}><${Roll} text=${C.rs(go ? of(pick) : 0)} /></span></span>
        </button>
        <div class="bars" ref=${(e) => { if (e) this.barsEl = e; }}>${ORDER.map((n, i) => html`<button key=${n} class=${n === pick ? 'on' : ''} aria-pressed=${n === pick} aria-label=${n + ', ' + C.rs(of(n))} style=${{ height: go ? `calc(44px + (100% - 44px) * ${(of(n) / most).toFixed(4)})` : '44px', transitionDelay: s.intro ? 200 + i * 60 + 'ms' : '0ms' }} onClick=${() => this.setState({ pick: n })}><span class="dot"><${Pic} cat=${n} /></span>${pop && pop.cat === n && html`<span class="pop" key=${pop.id}>${pop.text}</span>`}</button>`)}</div>
        <div class="pair"><button class="apple" ref=${(e) => { if (e) this.appleEl = e; }} aria-label=${'Apple Card, ' + C.usd(C.sum(usd))} onClick=${() => this.openDetail(CARD, this.appleEl, 24)}><span>Apple Card</span><${Roll} text=${C.usd(go ? C.sum(usd) : 0)} weight=${700} tight=${0} />${pop && pop.cat === CARD && html`<span class="pop" key=${pop.id}>${pop.text}</span>`}</button></div>
        <div class="space"></div>
      </main>
      ${s.analyst && this.analyst(s, all, today)}
      <nav class=${s.analyst ? 'an' : ''} aria-label="Screens" inert=${over}>
        <button class=${s.analyst || past ? '' : 'on'} aria-label=${past ? 'Back to ' + C.monthName(real) : 'Home'} onClick=${() => this.goHome()}><${Icon} d="M4 11l8-7 8 7v7.500a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /></button>
        <button class="add" onClick=${() => this.openAdd()}><span>Add</span><span class="plus" ref=${(e) => { if (e) this.plusEl = e; }}><${Icon} size=${26} w=${3} d="M12 5v14M5 12h14" /></span></button>
        <button class=${s.analyst ? 'on' : ''} aria-label="Analyst" ref=${(e) => { if (e) this.anBtn = e; }} onClick=${() => this.openAnalyst()}><${Icon} w=${3.2} d="M5 20v-6M12 20V5M19 20v-10" /></button>
      </nav>
      ${s.detail && this.detail(s, now, usd)}
      ${s.months && this.months(s, all, real)}
      ${s.owed && this.owing(s, owes)}
      ${s.add && this.adder(s, Data.list)}
      ${s.lending && this.lender(s)}
      ${s.settings && this.options(s)}
      ${s.done && this.finished(s)}
      ${s.splitting && this.splitter(s)}
      ${s.noting && this.noter(s)}
      ${s.gate && html`<div class="sheet intro" style=${{ background: SEA.bright }} ref=${(e) => { if (e) this.gateBox = e; }}><canvas aria-hidden="true" ref=${(e) => { if (e) { this.gateEl = e; e.zoom = s.s; } }}></canvas></div>`}
      ${s.intro && html`<div class="sheet intro" ref=${(e) => { if (e) this.introBox = e; }}><canvas aria-hidden="true" ref=${(e) => { if (e) this.introEl = e; }}></canvas></div>`}
    </div>`;
  }
  adder(s, all) {
    const seen = {}; all.filter((e) => e.cat === s.cat && (e.cur === 'USD') === (s.pay === CARD)).forEach((e) => { const k = e.name + '|' + e.amt; seen[k] = (seen[k] || 0) + 1; });
    const usual = Object.keys(seen).sort((x, y) => seen[y] - seen[x]).slice(0, 2).map((k) => k.split('|')), at = ORDER.indexOf(s.cat), sign = s.pay === CARD ? '$' : '₹', text = s.typed || '0', more = +s.typed > 0 || s.note || s.who.length || s.day !== Data.today, size = Math.min(92, 300 / (text.length + 0.8)), KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
    return html`<section class="sheet addsheet" role="dialog" aria-modal="true" aria-label=${s.editing ? 'Edit expense' : 'Add an expense'} inert=${!!s.noting || s.splitting} ref=${(e) => { if (e) this.addBox = e; }}>
      <div class="top"><h2><span class="swap" key=${s.cat}>${s.cat}</span></h2><button class="ring" aria-label="Close" onClick=${() => this.closeAdd()}><${Icon} w=${3} d="M6 6l12 12M18 6L6 18" /></button></div>
      <div class="cats" data-in role="group" aria-label="What it was for"><span class="ball" style=${{ transform: `translateX(${(at * (346 - 44)) / 6}px)` }}></span>${ORDER.map((n) => html`<button key=${n} aria-label=${n} aria-pressed=${n === s.cat} class=${n === s.cat ? 'on' : ''} onClick=${() => this.setState({ cat: n })}><${Pic} cat=${n} size=${22} /></button>`)}</div>
      <div class="hero"><${Drawing} name=${s.cat} hue=${ON_BRIGHT} h=${s.H} zoom=${s.s} time=${750} /><div class="typed" role="status" aria-label=${sign + text} ref=${(e) => { if (e) this.typedEl = e; }} style=${{ fontSize: size + 'px' }}><span key=${sign}>${sign}</span>${[...text].map((ch, i) => html`<span key=${i + ch}>${ch}</span>`)}${s.gone && html`<span class="gone" key=${s.gone.id}>${s.gone.ch}</span>`}</div></div>
      <div class="usual" data-in>${more ? html`
        <label class=${'tool' + (s.day !== Data.today ? ' set' : '')} key="day"><span>${s.day === Data.today ? 'Today' : s.day === C.addDays(Data.today, -1) ? 'Yesterday' : C.shortDate(s.day)}</span><input type="date" aria-label="Date" value=${s.day} max=${Data.today} onClick=${(e) => { try { e.target.showPicker(); } catch (_) {} }} onChange=${(e) => { const v = e.target.value; this.setState({ day: C.okDate(v) && v <= Data.today ? v : Data.today }); }} /></label>
        <button class=${'tool' + (s.note ? ' set' : '')} key="note" style="animation-delay:50ms" onClick=${(e) => this.openNote(e.currentTarget)}><span>${s.note || 'Note'}</span></button>
        <button class=${'tool' + (s.who.length ? ' set' : '')} key="split" style="animation-delay:100ms" onClick=${(e) => this.openSplit(e.currentTarget)}><span>${s.who.length ? people(s.who) : 'Split'}</span></button>` : usual.map(([n, v], i) => html`<button key=${s.cat + s.pay + n + v} style=${{ animationDelay: i * 60 + 'ms' }} onClick=${() => this.save(v / 100, n)}>${n} ${C.money({ amt: +v, cur: s.pay === CARD ? 'USD' : 'INR' })}</button>`)}</div>
      <div class="keys" data-in>${KEYS.map((k) => html`<button aria-label=${k === '⌫' ? 'Delete' : k === '.' ? 'Point' : k} onClick=${() => this.type(k)}><span class="blob"></span><span>${k === '⌫' ? html`<${Icon} size=${30} w=${2.2} d="M8.500 5H20a1.500 1.500 0 0 1 1.500 1.500v11A1.500 1.500 0 0 1 20 19H8.500L2.500 12zM12 9.500l5 5M17 9.500l-5 5" />` : k}</span></button>`)}</div>
      <div data-in><${Seg} label="Paid with" options=${PAYS.map((p) => [p, p])} value=${s.pay} onPick=${(pay) => this.setState({ pay })} /></div>
      <button class="save" data-in onClick=${() => this.save(+s.typed)}>Save</button>
    </section>`;
  }
  detail(s, now, usd) {
    const card = s.detail === CARD, list = (card ? usd : now.filter((e) => e.cat === s.detail)).slice().sort((x, y) => (x.d < y.d ? 1 : x.d > y.d ? -1 : y.at - x.at)), total = C.sum(list);
    return html`<section class="sheet detail" role="dialog" aria-modal="true" aria-label=${s.detail} ref=${(e) => { if (e) this.detBox = e; }}>
      <div class="top"><button class="ring" aria-label="Back" onClick=${() => this.closeDetail()}><${Icon} w=${3} d="M14.500 5l-7 7 7 7" /></button></div>
      <div class="hero"><${Drawing} name=${s.detail} hue=${ON_DEEP} instant=${!card} h=${s.H} dark=${s.dark + "-" + Data.second} zoom=${s.s} /><div class="cap"><span class="name">${s.detail}</span><span class="amt" style=${{ fontSize: (card ? C.usd(total) : C.rs(total)).length > 6 || card ? '34px' : '44px' }}><${Roll} text=${card ? C.usd(total) : C.rs(total)} /></span></div></div>
      <div class="list">${list.length ? list.map((e, i) => html`<div class=${'row' + (s.open === e.id ? ' open' : '')} key=${e.id} data-id=${e.id} data-in=${i < 8 ? true : null}><button class="pen" tabindex=${s.open === e.id ? 0 : -1} onClick=${(ev) => this.openEdit(Data.list.find((x) => x.id === e.id), ev.currentTarget.parentElement)}>Edit</button><button class="bin" tabindex=${s.open === e.id ? 0 : -1} onClick=${() => this.remove(e)}>Remove</button><button class="front" aria-expanded=${s.open === e.id} onClick=${() => this.setState({ open: s.open === e.id ? '' : e.id })}><span><strong>${e.name}</strong><small>${C.shortDate(e.d)}, ${waiting(e).length ? people(waiting(e).map((o) => o.who)) + (waiting(e).length > 1 ? ' owe you' : ' owes you') : e.pay}</small></span><b>${C.money(e)}</b></button></div>`) : html`<p class="none">Nothing here yet.</p>`}</div>
    </section>`;
  }
  months(s, all, real) { // every month you have, as bars
    const now = real.slice(0, 7), on = s.month || now, first = all.reduce((t, e) => (e.d < t ? e.d : t), real).slice(0, 7), list = []; for (let m = now; m >= first && list.length < 60; m = C.addMonths(m, -1)) list.push([m, C.sum(C.rupees(all).filter((e) => e.d.slice(0, 7) === m))]); const most = Math.max(1, ...list.map((x) => x[1]));
    return html`<section class="sheet detail" role="dialog" aria-modal="true" aria-label="Your months" ref=${(e) => { if (e) this.monBox = e; }}>
      <div class="top"><button class="ring" aria-label="Back" onClick=${() => this.hide({ months: false }, 'monBox')}><${Icon} w=${3} d="M14.500 5l-7 7 7 7" /></button>${!Data.second && html`<button class="ring gear" aria-label="Settings" onClick=${(e) => this.openSettings(e.currentTarget)}><${Icon} size=${23} w=${2.6} d="M4 8h9M19 8h1M4 16h1M11 16h9M16 5.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5M8 13.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5" />${this.trouble() && html`<span class="dot2"></span>`}</button>`}</div>
      <div class="hero"><${Drawing} name="Months" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second} zoom=${s.s} /><div class="cap"><span class="name big">Your<br />months</span></div></div>
      <div class="list">${list.map(([m, amt], i) => html`<button class=${'month' + (m === on ? ' on' : '')} key=${m} data-in=${i < 8 ? true : null} aria-pressed=${m === on} onClick=${() => this.pickMonth(m)}><i style=${{ width: `calc(68px + (100% - 68px) * ${(amt / most).toFixed(3)})`, animationDelay: 160 + i * 70 + 'ms' }}></i><strong>${C.monthName(m)}${m.slice(0, 4) !== now.slice(0, 4) ? ' ' + m.slice(0, 4) : ''}</strong><b>${C.rs(amt)}</b></button>`)}</div>
    </section>`;
  }
  owing(s, owes) {
    const list = Data.list.concat(Data.lent).flatMap((e) => (e.owed || []).map((o, i) => ({ e, o, i }))).sort((x, y) => (x.e.d < y.e.d ? 1 : x.e.d > y.e.d ? -1 : 0)), open = list.filter((x) => !x.o.paid), done = list.filter((x) => x.o.paid);
    const row = ({ e, o, i }) => { const id = e.id + i, on = o.paid !== (s.tick === id), cash = C.money({ amt: o.amt, cur: e.cur }), sure = s.sure === id; return html`<div class=${'debt' + (on ? ' on' : '')} key=${id + o.who + o.paid} data-in><button class="who" aria-pressed=${o.paid} aria-label=${`${o.who}, ${cash}, ${o.paid ? 'paid' : 'not paid yet'}`} onClick=${(ev) => this.settle(e, i, ev.currentTarget.parentElement)}><span class="tick"><svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true"><path pathLength="1" d="M11 24C14 26 17 30 19.500 34C23 26 30 16 38 9" /></svg></span><span><strong>${o.who}</strong><small>${e.name}, ${C.shortDate(e.d)}</small></span><b>${cash}</b></button><button class=${'del' + (sure ? ' sure' : '')} aria-label=${sure ? 'Tap again to delete ' + o.who : 'Delete ' + o.who} onClick=${(ev) => this.forget(e, i, ev.currentTarget)}>${sure ? 'Delete' : html`<${Icon} size=${20} w=${2.4} d="M4 7h16M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10 11v5.500M14 11v5.500" />`}</button></div>`; };
    return html`<section class="sheet detail owing" role="dialog" aria-modal="true" aria-label="Who owes you" ref=${(e) => { if (e) this.oweBox = e; }}>
      <div class="top"><button class="ring" aria-label="Back" onClick=${() => this.hide({ owed: false }, 'oweBox')}><${Icon} w=${3} d="M14.500 5l-7 7 7 7" /></button><button class="plusone" onClick=${(e) => this.openLend(e.currentTarget)}><${Icon} size=${20} w=${3.2} d="M12 5v14M5 12h14" />Add</button></div>
      <div class="hero"><${Drawing} name="Owed" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second} zoom=${s.s} /><div class="cap"><span class="name">Who owes<br />you</span><span class="amt" style=${{ fontSize: owes.join('').length > 7 ? '30px' : '44px' }}>${owes.map((t, i) => html`<${Roll} key=${i} text=${(i ? ' + ' : '') + t} />`)}</span></div></div>
      <div class="list">${open.map(row)}${!open.length && html`<p class="none">${done.length ? 'All settled. Nobody owes you anything.' : 'Nobody owes you anything. Tap Add, or use Split when you add an expense.'}</p>`}${done.length > 0 && html`<h3>Paid back</h3>`}${done.map(row)}</div>
    </section>`;
  }
  lender(s) {
    const known = [...new Set(Data.list.concat(Data.lent).slice().reverse().flatMap((e) => (e.owed || []).map((o) => o.who)))].slice(0, 4), set = (k) => (e) => this.setState({ [k]: e.target.value });
    return html`<section class="sheet detail side lend" role="dialog" aria-modal="true" aria-label="Add who owes you" ref=${(e) => { if (e) this.lendBox = e; }}>
      <div class="top"><button class="ring" aria-label="Close" onClick=${() => this.hide({ lending: false }, 'lendBox')}><${Icon} w=${3} d="M6 6l12 12M18 6L6 18" /></button></div>
      <div class="hero"><${Drawing} name="Owed" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second} zoom=${s.s} /><div class="cap"><span class="name big">Who owes<br />you?</span></div></div>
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
      <div class="hero"><${Drawing} name="Note" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second} zoom=${s.s} /><div class="cap"><span class="name big">What was<br />it for?</span></div></div>
      <form class="write" data-in onSubmit=${(e) => { e.preventDefault(); done(); }}><input id="note" aria-label="Note" placeholder="Dinner after class" maxlength="40" autocomplete="off" enterkeyhint="done" value=${n.text} data-type onInput=${(e) => this.setState({ noting: { ...n, text: e.target.value } })} /><button class="ring" aria-label="Done"><${Icon} w=${3.2} d="M5 13l4.500 4.500L19 7" /></button></form>
    </section>`;
  }
  splitter(s) {
    const cur = s.pay === CARD ? 'USD' : 'INR', each = this.share(), total = Math.round(+s.typed * 100), mine = total - each * s.who.length, known = [...new Set(Data.list.slice().reverse().flatMap((e) => (e.owed || []).map((o) => o.who)))].filter((n) => !s.who.includes(n)).slice(0, 3), f = s.friend || '';
    return html`<section class="sheet detail side" role="dialog" aria-modal="true" aria-label="Split" ref=${(e) => { if (e) this.splitBox = e; }}>
      <div class="hero"><${Drawing} name="Owed" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second} zoom=${s.s} /><div class="cap"><span class="name big">Who owes<br />you?</span></div></div>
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
      <div class="hero"><${Drawing} name="Rupee" hue=${ON_DEEP} h=${s.H} dark=${s.dark + "-" + Data.second} zoom=${s.s} /><div class="cap"><span class="name big">Settings</span></div></div>
      <div class="knobs">
        <label class="knob" data-in><span>Monthly pocket money</span><span class="cash">₹<input id="pocket" aria-label="Monthly pocket money" inputmode="numeric" autocomplete="off" placeholder="0" value=${s.pocketText} onInput=${(e) => this.setPocket(e.target.value)} /></span></label>
        ${Data.online && html`<div class="knob" data-in><span>Notifications<small>${Data.canPush() ? 'If you forget a day, and when totals are ready' : 'Open Kharcha from your Home Screen to use these'}</small></span>${Data.canPush() && html`<button class=${'flick' + (Data.pushed ? ' on' : '')} role="switch" aria-checked=${Data.pushed} aria-label="Notifications" onClick=${() => this.push()}><i></i></button>`}</div>`}
        <p class="state" data-in role="status">${s.trouble || sync}</p>
        ${Data.online && Data.signedIn && html`<button class="out" data-in onClick=${() => { if (!s.sure) return this.setState({ sure: true }); this.setState({ ...this.home(), sure: false }); Data.logout(); }}>${s.sure ? (n ? 'Tap again. Unsaved changes will be lost' : 'Tap again to sign out') : 'Sign out'}</button>`}
      </div>
    </section>`;
  }
  async enterPass(e) { e.preventDefault(); const p = (this.state.pass || '').trim(); if (!p || this.state.opening) return; this.setState({ opening: true, trouble: '' }); const r = await Data.login(p); this.setState({ opening: false, pass: r ? this.state.pass : '', trouble: r ? SAY[r] || SAY.bad_request : '' }); }
  welcome(s) {
    const phone = /iPhone|iPad|iPod/.test(navigator.userAgent), app = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    return html`<main class="sheet hello"><div class="mark"><${Drawing} name="Rupee" hue=${ON_BRIGHT} h=${s.H} zoom=${s.s} /></div><h2>Kharcha</h2>${phone && !app && !s.web ? html`<ol><li>Tap the Share button in Safari</li><li>Choose Add to Home Screen</li><li>Open Kharcha from there</li></ol><button class="save" onClick=${() => this.setState({ web: true })}>Use it here instead</button>`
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
