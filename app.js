/* Kharcha: the screens. Drawn on a 390-wide stage that is scaled to the phone. */
(function () {
'use strict';
const { h, render, Component, html } = window.htmPreact, C = window.Core, A = window.Art, Store = window.Store;
const clamp = (x) => Math.max(0, Math.min(1, x)), ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isPhone = /iPhone|iPad|iPod/.test(navigator.userAgent);
const GAP = 5, SPRING = 'cubic-bezier(.32,1.28,.42,1)';
const typing = () => !!document.activeElement && /^(INPUT)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'date';

const Icon = ({ d, size = 20, w = 2.4 }) => html`<svg width=${size} height=${size} viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width=${w} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${d} /></svg>`;
const Pic = ({ cat, fill, back, style }) => { const p = A.ART[cat]; return html`<svg class="pic" viewBox="0 0 100 100" aria-hidden="true" style=${style}><path d=${p.a} fill=${fill} />${p.s && html`<path d=${p.s} fill="none" stroke=${fill} stroke-width="7" stroke-linecap="round" />`}${p.c && html`<path d=${p.c} fill=${back} />`}${p.k && html`<path d=${p.k} fill="none" stroke=${back} stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />`}</svg>`; };
const Logo = ({ size }) => html`<svg width=${size} height=${size} viewBox="38 30 144 172" aria-hidden="true">${A.mark.map(([d, c]) => html`<path d=${d} fill="none" stroke=${c} stroke-width="25" />`)}</svg>`;
const Sheet = ({ title, onClose, children }) => html`<div class="shade" onClick=${(e) => { if (e.target === e.currentTarget) onClose(); }}><section class="sheet" role="dialog" aria-modal="true" aria-label=${title}>
  <header><h2>${title}</h2><button class="round" aria-label="Close" onClick=${onClose}><${Icon} d="M5 5l10 10M15 5L5 15" /></button></header>${children}</section></div>`;
const Pick = ({ label, options, value, onPick }) => html`<div class="pick" role="group" aria-label=${label}>${options.map(([id, name]) => html`<button type="button" aria-pressed=${id === value} class=${id === value ? 'on' : ''} onClick=${() => onPick(id)}>${name}</button>`)}</div>`;

const SAY = {
  offline: 'No internet right now. Try again in a moment.', server: 'Google Sheets had a problem. Try again in a moment.', busy: 'Google Sheets is busy. Try again in a moment.', setup: 'The Google link isn’t set up right. Check that the script is deployed for “Anyone”.',
  no_passcode: 'No passcode is set yet. Open your Sheet and choose Kharcha > Set passcode.', passcode: 'That passcode isn’t right.', wait: 'Too many wrong tries. Wait 15 minutes, then try again.', key: 'Please sign in again.', bad_request: 'That didn’t work. Try again.', blocked: 'Notifications are blocked. Allow them for Kharcha in your phone’s Settings.'
};

/* ---------- small forms ---------- */
class Edit extends Component { // change or remove one expense
  constructor(p) { super(p); const e = p.entry; this.state = { amt: String(e.amt / 100), name: e.name, cat: e.cat, pay: e.pay, d: e.d, sure: false, bad: '' }; }
  save(ev) {
    ev.preventDefault(); const s = this.state, e = this.props.entry, amt = Math.round(C.calc(s.amt.replace(/,/g, '')) * 100);
    if (!(amt > 0) || amt > 1e10) return this.setState({ bad: 'Enter an amount.' }); if (!C.okDate(s.d) || s.d > this.props.today) return this.setState({ bad: 'Pick a date up to today.' });
    this.props.onSave({ ...e, amt, name: s.name.trim().slice(0, 60) || 'Expense', cat: s.cat, d: s.d, pay: s.pay, cur: s.pay === 'Apple Card' ? 'USD' : 'INR' });
  }
  render({ hue, today, onClose, onDrop, entry }, s) {
    return html`<${Sheet} title="Edit expense" onClose=${onClose}><form onSubmit=${(e) => this.save(e)} autocomplete="off">
      <div class="two"><label class="amount"><span>${s.pay === 'Apple Card' ? '$' : '₹'}</span><input id="edit-amt" aria-label="Amount" inputmode="decimal" value=${s.amt} onInput=${(e) => this.setState({ amt: e.target.value, bad: '' })} /></label>
      <input id="edit-name" class="field" aria-label="What it was" value=${s.name} maxlength="60" onInput=${(e) => this.setState({ name: e.target.value })} /></div>
      <div class="chips">${C.CATS.map((c) => html`<button type="button" aria-pressed=${s.cat === c} style=${{ background: s.cat === c ? hue[c] : 'transparent', color: s.cat === c ? '#000' : 'inherit', borderColor: hue[c] }} onClick=${() => this.setState({ cat: c })}>${c}</button>`)}</div>
      <${Pick} label="Paid with" options=${[['UPI', 'UPI'], ['Cash', 'Cash'], ['Apple Card', 'Apple Card']]} value=${s.pay} onPick=${(pay) => this.setState({ pay })} />
      <input id="edit-date" class="field" type="date" aria-label="Date" value=${s.d} max=${today} onInput=${(e) => this.setState({ d: e.target.value, bad: '' })} />
      ${s.bad && html`<p class="bad" role="alert">${s.bad}</p>`}
      <div class="ends"><button type="button" class="line" onClick=${() => (s.sure ? onDrop(entry) : this.setState({ sure: true }))}>${s.sure ? 'Tap again to delete' : 'Delete'}</button><button class="solid">Save</button></div>
    </form></${Sheet}>`;
  }
}
class Settings extends Component {
  constructor(p) { super(p); const n = Store.s.set.pocket; this.state = { pocket: n ? String(n / 100) : '', msg: '', busy: false, sure: false }; }
  pocket(text) { const t = text.replace(/[^\d.]/g, ''), n = Math.round((parseFloat(t) || 0) * 100); this.setState({ pocket: t }); if (n !== Store.s.set.pocket && n <= 1e10) Store.settings({ pocket: n }); }
  async push() { if (this.state.busy) return; this.setState({ busy: true, msg: '' }); let r = ''; try { r = Store.s.push ? await Store.pushOff() : await Store.pushOn(); } catch (_) { r = 'bad_request'; } this.setState({ busy: false, msg: r ? SAY[r] || SAY.bad_request : '' }); }
  render({ onClose }, s) {
    const S = Store.s, n = S.ops.length, sync = !Store.online ? 'Saved on this phone only' : n ? n + (n === 1 ? ' change' : ' changes') + ' waiting to reach your Google Sheet' : Store.status === 'ok' ? 'Everything is saved in your Google Sheet' : SAY[Store.status] || '';
    return html`<${Sheet} title="Settings" onClose=${onClose}>
      <label class="row"><span>Monthly pocket money</span><span class="small-amount">₹<input id="pocket" inputmode="numeric" placeholder="0" value=${s.pocket} onInput=${(e) => this.pocket(e.target.value)} /></span></label>
      <div class="row"><span>Look</span><${Pick} label="Look" options=${[['dark', 'Dark'], ['light', 'Light'], ['auto', 'Phone']]} value=${S.theme} onPick=${(theme) => Store.keep({ theme })} /></div>
      ${Store.online && html`<div class="row"><span>Notifications<small>${Store.canPush() ? 'If you forget a day, and when totals are ready' : 'Add Kharcha to your Home Screen to use these'}</small></span>${Store.canPush() && html`<button class=${'switch' + (S.push ? ' on' : '')} role="switch" aria-checked=${!!S.push} aria-label="Notifications" disabled=${s.busy} onClick=${() => this.push()}><i /></button>`}</div>`}
      ${s.msg && html`<p class="bad" role="alert">${s.msg}</p>`}
      <p class="quiet">${Store.full ? 'This phone is out of space, so new expenses may not be kept.' : sync}</p>
      ${Store.online && S.key && html`<button class="line wide" onClick=${() => { if (s.sure) { Store.logout(); onClose(); } else this.setState({ sure: true }); }}>${s.sure ? (n ? 'Tap again. Changes not yet saved will be lost' : 'Tap again to sign out') : 'Sign out'}</button>`}
    </${Sheet}>`;
  }
}
class Welcome extends Component {
  state = { pass: '', msg: '', busy: false, web: false };
  async go(e) { e.preventDefault(); const pass = this.state.pass.trim(); if (!pass || this.state.busy) return; this.setState({ busy: true, msg: '' }); const r = await Store.login(pass); if (r) this.setState({ busy: false, msg: SAY[r] || SAY.bad_request }); }
  render(_, s) {
    if (isPhone && !standalone() && !s.web) return html`<div class="welcome"><${Logo} size="120" /><h1>Kharcha</h1><ol><li>Tap the Share button in Safari</li><li>Choose Add to Home Screen</li><li>Open Kharcha from your Home Screen</li></ol><button class="line wide" onClick=${() => this.setState({ web: true })}>Use it here instead</button></div>`;
    return html`<form class="welcome" onSubmit=${(e) => this.go(e)}><${Logo} size="120" /><h1>Kharcha</h1><input id="pass" class="field" type="password" aria-label="Passcode" placeholder="Passcode" autocomplete="current-password" autocapitalize="none" value=${s.pass} onInput=${(e) => this.setState({ pass: e.target.value, msg: '' })} />${s.msg && html`<p class="bad" role="alert">${s.msg}</p>`}<button class="solid wide" disabled=${s.busy}>${s.busy ? 'Opening…' : 'Open'}</button></form>`;
  }
}

/* ---------- the app ---------- */
class App extends Component {
  state = { tab: 'today', period: 'month', text: '', k: 1, from: 0, ready: true, sweep: 1, grown: 1, open: null, sheet: null, notice: null, fly: null, hit: null, pick: null, month: null, tip: 0, cap: 63, fit: this.measure() };
  plan = (() => { try { return JSON.parse(localStorage.getItem('kharcha-plan')); } catch (_) { return null; } })();
  /* ---- fitting the phone ---- */
  measure() {
    const W = innerWidth, full = Math.max(innerHeight, this.tallest && this.wide === W ? this.tallest : 0), v = window.visualViewport, kb = !!(v && typing() && v.height < full * 0.82);
    if (!kb && !typing()) { this.tallest = innerHeight; this.wide = W; }
    const stage = Math.min(W, 460), scale = stage / 390, high = kb ? v.height : typing() ? full : innerHeight, probe = document.getElementById('safe'), cs = probe ? getComputedStyle(probe) : null;
    const top = cs ? parseFloat(cs.paddingTop) || 0 : 0, foot = cs ? parseFloat(cs.paddingBottom) || 0 : 0;
    return { scale, x: (W - stage) / 2, y: kb ? v.offsetTop : 0, H: high / scale, kb, top: Math.max(16, top / scale + 6), foot: kb ? 0 : 54 + Math.max(6, (foot / scale) * 0.62) };
  }
  refit = () => { const f = this.measure(), o = this.state.fit; if (Object.keys(f).some((k) => f[k] !== o[k])) this.setState({ fit: f }); if (!typing() && (scrollX || scrollY)) scrollTo(0, 0); };
  componentDidMount() {
    Store.listen(() => this.setState({})); this.refit(); const soon = () => [0, 80, 350, 900].forEach((ms) => setTimeout(this.refit, ms));
    addEventListener('resize', soon); addEventListener('orientationchange', () => { this.tallest = 0; soon(); }); addEventListener('pageshow', soon); document.addEventListener('focusin', soon); document.addEventListener('focusout', soon);
    if (window.visualViewport) ['resize', 'scroll'].forEach((n) => visualViewport.addEventListener(n, this.refit)); setInterval(this.refit, 1500);
    let left = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) { left = Date.now(); return; } soon(); this.setState({}); Store.sync(); if (Date.now() - left > 60000) this.news(); });
    addEventListener('online', () => Store.sync()); setInterval(() => { if (!document.hidden) { this.setState({}); if (Store.s.ops.length) Store.sync(); } }, 60000);
    matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => this.setState({}));
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.setState({ sheet: null, open: null }); });
    const cap = () => { const g = document.createElement('canvas').getContext('2d'); g.font = "700 100px 'Anek Latin', system-ui, sans-serif"; const c = g.measureText('H').actualBoundingBoxAscent; if (c > 30) this.setState({ cap: c }); };
    cap(); if (document.fonts) document.fonts.load("700 100px 'Anek Latin'", 'H₹').then(cap, () => {});
    Store.sync(); if (!this.locked()) this.opening();
  }
  componentDidUpdate() { const now = this.locked(); if (this.was && !now) this.opening(); this.was = now; }
  opening() { this.was = false; this.news(); if (still()) return; this.setState({ ready: false, k: 0, from: 0 }); setTimeout(() => { this.setState({ ready: true }); this.roll(0, 1000); }, 420); }
  locked() { return Store.online && !Store.s.key; }
  today() { return C.of(new Date()); }
  /* a week, a half month or a month has just finished: show its total once */
  news() {
    const today = this.today(), all = C.rupees(Store.s.entries), p = C.finished(today).filter((x) => x.b > (Store.s.seen || '') && C.between(all, x.a, x.b).length)[0];
    if (!Store.s.seen) { Store.keep({ seen: C.addDays(today, -1) }); return; }
    if (p && !this.state.sheet) this.setState({ sheet: { is: 'done', p } });
  }
  /* ---- movement ---- */
  roll(from, ms) { this.run('raf', 'k', ms); this.setState({ from }); }
  run(slot, key, ms, end) {
    cancelAnimationFrame(this[slot]); if (still()) { this.setState({ [key]: 1 }); if (end) end(); return; }
    const t0 = performance.now(), step = (t) => { const v = clamp((t - t0) / ms); this.setState({ [key]: v }); if (v < 1) this[slot] = requestAnimationFrame(step); else if (end) end(); };
    this.setState({ [key]: 0 }); this[slot] = requestAnimationFrame(step);
  }
  show(tab) { this.setState({ tab, open: null, fly: null, month: null, pick: null }); this.flying = false; if (document.activeElement) document.activeElement.blur(); if (tab === 'totals') this.run('dial', 'sweep', 900); if (tab === 'analyst' && !still()) { this.setState({ grown: 0 }); setTimeout(() => this.setState({ grown: 1 }), 60); } }
  /* ---- adding ---- */
  areaH() { const f = this.state.fit; return Math.max(150, f.H - f.top - 158 - (f.kb ? 0 : 54) - 62 - (f.kb ? 10 : f.foot)); }
  blocks(list) {
    const cats = C.byCat(list).filter((c) => c.amt), H = this.areaH(), key = H + cats.map((c) => c.name + c.amt).join(); if (key !== this.bkey) { this.bkey = key; const f = C.fit(cats, 0, 0, 362, H, GAP, this.plan); this.at = f.at; if (f.plan && !this.state.fit.kb) { this.plan = f.plan; try { localStorage.setItem('kharcha-plan', JSON.stringify(f.plan)); } catch (_) {} } } return this.at;
  }
  listFor(period, today) { const r = C.range(period, today); return C.between(C.rupees(Store.s.entries), r[0], r[1]); }
  submit = (e) => {
    e.preventDefault(); if (this.flying) return; const today = this.today(), got = C.parse(this.state.text, today, Store.s.set.learn);
    if (!got) { if (this.state.text.trim()) this.say('Add an amount too, like “swiggy 240”.'); return; }
    this.setState({ text: '', open: null }); if (still()) return this.land([got]);
    const f = this.state.fit, r = this.blocks(this.listFor(this.state.period, today))[got.cat], y0 = f.H - (f.kb ? 10 : f.foot) - 50, by = f.top + 158;
    const to = got.cur === 'USD' ? [290, y0 - 52] : r ? [14 + r.x + r.w / 2 - 34, by + r.y + r.h / 2 - 20] : [160, by + this.areaH() / 2], base = { color: got.cur === 'USD' ? '#d6d6d6' : A.hue(this.light())[got.cat], text: C.money(got) };
    this.flying = true; const t0 = performance.now(), step = (t) => {
      if (!this.flying) return this.land([got]); const k = clamp((t - t0) / 520), g = k * k * (3 - 2 * k), up = Math.sin(k * Math.PI);
      if (k >= 1) return this.land([got]); this.setState({ fly: { ...base, at: `translate(${18 + (to[0] - 18) * g}px,${y0 + (to[1] - y0) * g - up * 46}px) rotate(${up * -7}deg) scale(${1 + 0.25 * up})` } }); this.air = requestAnimationFrame(step);
    }; this.air = requestAnimationFrame(step);
  };
  paste = (e) => { const t = e.clipboardData.getData('text'); if (!/\n/.test(t.trim())) return; e.preventDefault(); const got = t.split(/\n/).map((l) => C.parse(l, this.today(), Store.s.set.learn)).filter(Boolean); if (got.length) { this.setState({ text: '', open: null }); this.land(got); } else this.say('No amounts found in what you pasted.'); };
  land(got) {
    this.flying = false; const today = this.today(); let period = this.state.period; const last = got[got.length - 1], r = C.range(period, today);
    if (last.cur === 'INR' && (last.d < r[0] || last.d > r[1])) period = 'month'; const before = C.sum(this.listFor(period, today)), made = got.map(({ said, ...e }) => Store.put({ ...e, at: Date.now() }));
    this.setState({ fly: null, period, hit: last.cur === 'USD' || still() ? null : last.cat }); this.roll(before, 800); setTimeout(() => this.setState({ hit: null }), 190);
    this.say(made.length > 1 ? made.length + ' expenses added' : last.said || last.d !== today ? 'Added to ' + C.shortDate(last.d) : last.name + ' added', () => { made.forEach((e) => Store.drop(e.id)); this.setState({ notice: null }); this.roll(C.sum(this.listFor(this.state.period, today)), 1); });
  }
  say(text, undo) { clearTimeout(this.quiet); this.setState({ notice: { text, undo } }); this.quiet = setTimeout(() => this.setState({ notice: null }), 5000); }
  light() { const t = Store.s.theme; return t === 'light' || (t === 'auto' && matchMedia('(prefers-color-scheme: light)').matches); }
  save = (e) => { const auto = C.guess(e.name, Store.s.set.learn), k = e.name.toLowerCase().trim(); if (auto !== e.cat && k && k !== 'expense' && k.length <= 40) Store.settings({ learn: { ...Store.s.set.learn, [k]: e.cat } }); Store.put(e); this.setState({ sheet: null }); };
  remove = (e) => { Store.drop(e.id); this.setState({ sheet: null }); this.say(e.name + ' deleted', () => { const { id, up, ...x } = e; Store.put({ ...x, at: Date.now() }); this.setState({ notice: null }); }); };

  /* ---- Today ---- */
  Today(today, hue) {
    const s = this.state, light = this.light(), tone = A.tone(light), f = s.fit, list = this.listFor(s.period, today), total = C.sum(list), month = C.sum(this.listFor('month', today)), pocket = Store.s.set.pocket, first = s.from === 0 && s.k < 1;
    const at = this.blocks(list), H = this.areaH(), cats = C.byCat(list), empty = !list.length, shown = s.ready ? s.from + (total - s.from) * ease(s.k) : 0, chrome = !s.ready ? 0 : first ? ease(s.k * 2 - 0.3) : 1;
    const seen = C.parse(s.text, today, Store.s.set.learn), text = C.rs(shown), calm = still(), ghosts = empty ? C.fit(C.CATS.map((name, i) => ({ name, amt: [9, 8, 7, 4, 3, 3, 3][i] })), 0, 0, 362, H, GAP).at : null, r = C.range(s.period, today);
    const note = s.notice ? html`<span class="told">${s.notice.text}${s.notice.undo && html` <button onClick=${s.notice.undo}>Undo</button>`}</span>` : s.period === 'week' ? C.shortDate(r[0]) + ' to ' + C.shortDate(r[1]) : s.period === 'half' ? '1 to 15 ' + C.monthName(C.monthOf(today)) + (C.dayOf(today) > 15 ? ', finished' : '')
      : !pocket ? html`<button onClick=${() => this.setState({ sheet: { is: 'settings' } })}>Add your pocket money</button>` : month > pocket ? C.rs(month - pocket) + ' over your pocket money' : C.rs(pocket - month) + ' of pocket money left';
    return html`<div class="screen"><div class="top" style=${{ opacity: chrome }}><h1 style=${{ fontSize: Math.min(76, 296 / (text.length * 0.515)) + 'px' }} aria-label=${C.rs(total)}>${text}</h1><div class="note" aria-live="polite">${note}</div>
        <button class="gear" aria-label="Settings" onClick=${() => this.setState({ sheet: { is: 'settings' } })}><${Icon} size="24" w="2" d="M3 6h7M15 6h2M3 14h2M10 14h7M12.500 3.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5M7.500 11.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5" /></button></div>
      <div class="tabs3" style=${{ opacity: chrome }}>${[['week', 'This week'], ['half', '1 to 15'], ['month', 'Month']].map(([id, name]) => html`<button aria-pressed=${s.period === id} class=${s.period === id ? 'on' : ''} onClick=${() => { if (s.period !== id) { this.setState({ period: id, open: null }); this.roll(total, 650); } }}>${name}</button>`)}</div>
      <div class="area" style=${{ height: H + 'px' }}>
        ${ghosts && s.ready && C.CATS.map((name) => { const g = ghosts[name], small = Math.min(g.w, g.h) < 84; return html`<button key=${'g' + name} class="ghost" style=${{ left: g.x + 'px', top: g.y + 'px', width: g.w + 'px', height: g.h + 'px', borderColor: hue[name], borderRadius: small ? '14px' : '20px' }} onClick=${() => { this.setState({ text: name.toLowerCase() + ' ' }); const i = document.getElementById('entry'); i.focus(); }}>${name}</button>`; })}
        ${C.CATS.map((name, n) => {
          const c = cats.find((x) => x.name === name), open = s.open === name && c.amt > 0, has = at[name]; let b = has || { x: 181, y: H / 2, w: 0, h: 0 }; if (open) b = { x: 0, y: 0, w: 362, h: H }; if (!s.ready && has) b = { x: 116 + b.x * 0.36, y: H * 0.24 + b.y * 0.36, w: b.w * 0.36, h: b.h * 0.36 };
          const amt = C.rs(c.amt), small = Math.min(b.w, b.h) < 84, low = b.h < 58 && !open, flat = low && b.w >= 110, pad = small ? (low && !flat ? 7 : 12) : 15, room = Math.max(10, b.w - pad * 2), tall = b.h > b.w * 1.5, art = open ? 76 : Math.min(b.w * (tall ? 0.7 : 0.5), b.h * 0.5, 132), pic = s.ready && b.h >= 120 && b.w >= 90 && !(open && f.kb) && (tall || open || b.w > art + name.length * 10 + 28);
          const wait = first ? n * 32 : 0, mv = calm ? 'none' : ['left', 'top', 'width', 'height'].map((q) => `${q} .7s ${SPRING} ${wait}ms`).join(',');
          return html`<div key=${name} class="block" style=${{ left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', opacity: b.w > 1 ? 1 : 0, zIndex: open ? 3 : s.hit === name ? 2 : 1, transform: s.hit === name ? 'scale(1.06)' : 'none', transition: calm ? 'none' : mv + ',transform .19s ease-out', borderRadius: !s.ready ? '8px' : small ? '14px' : '20px', background: hue[name], pointerEvents: b.w > 1 ? 'auto' : 'none' }}>
            <${Pic} cat=${name} fill=${tone[name]} back=${hue[name]} style=${{ left: b.w - art - (tall ? b.w * 0.15 : 12) + 'px', top: (open ? b.h - art - 14 : tall ? b.h * 0.3 : 13) + 'px', width: art + 'px', height: art + 'px', opacity: pic ? 1 : 0, transform: pic ? 'none' : 'rotate(-24deg) scale(.5)', transition: calm ? 'none' : `${mv},opacity .3s,transform .6s cubic-bezier(.3,1.6,.4,1)` }} />
            <button class="face" aria-expanded=${open} aria-label=${name + ', ' + amt} tabindex=${b.w > 1 ? 0 : -1} style=${{ padding: pad + 'px', flexDirection: flat ? 'row' : 'column', alignItems: flat ? 'center' : 'stretch', opacity: s.ready ? 1 : 0 }} onClick=${() => this.setState({ open: open ? null : name })}><span style=${{ fontSize: (open ? 26 : flat ? 15 : Math.max(13, Math.min(low ? 15 : 20, room / (name.length * 0.56)))) + 'px' }}>${name}</span><b hidden=${!flat && b.h < 45} style=${{ fontSize: (flat ? 17 : Math.max(14, Math.min(open ? 60 : 54, room / (amt.length * 0.55), b.h * 0.36))) + 'px' }}>${amt}</b></button>
            ${open && html`<div class="items">${list.filter((e) => e.cat === name).sort((a, x) => (a.d < x.d ? 1 : a.d > x.d ? -1 : (x.at || x.up) - (a.at || a.up))).map((e) => html`<button key=${e.id} onClick=${() => this.setState({ sheet: { is: 'edit', entry: e } })}><span class="when">${C.shortDate(e.d)}</span><span class="what">${e.name}</span><b>${C.rsFull(e.amt)}</b></button>`)}</div>`}
          </div>`;
        })}
      </div>
      <div style=${{ opacity: chrome }}>${!f.kb && this.Apple(C.monthOf(today))}
        <form class="entry" onSubmit=${this.submit}><input id="entry" aria-label="Add an expense" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck=${false} enterkeyhint="done" placeholder="swiggy 240" value=${s.text} onInput=${(e) => this.setState({ text: e.target.value.slice(0, 200) })} onPaste=${this.paste} />
          ${seen && html`<span class="tag" style=${{ background: seen.cur === 'USD' ? '#d6d6d6' : hue[seen.cat] }}>${seen.cur === 'USD' ? 'Apple Card' : seen.cat}${/[+*/x×÷-]\s*\d/.test(s.text) ? ' ' + C.money(seen) : ''}${seen.pay === 'Cash' ? ', cash' : ''}${seen.said ? ', ' + C.shortDate(seen.d) : ''}</span>`}
          <button aria-label="Add expense" onPointerDown=${(e) => e.preventDefault()}><${Icon} w="2.6" d="M10 3v14M3 10h14" /></button></form></div></div>`;
  }
  Apple(m, gap) { const l = C.between(C.dollars(Store.s.entries), m + '-01', m + '-31'); return html`<button class="apple" style=${gap ? { marginTop: gap } : null} onClick=${() => l.length && this.setState({ sheet: { is: 'apple', m } })}><span>Apple Card</span><b>${C.usd(C.sum(l))}</b></button>`; }

  /* ---- Totals ---- */
  Totals(today, hue) {
    const s = this.state, light = this.light(), now = C.monthOf(today), m = s.month || now, n = C.daysIn(m), f = s.fit, all = C.live(Store.s.entries), inr = C.rupees(all), last = m === now ? C.dayOf(today) : n, pick = Math.min(s.pick || last, last), date = (d) => m + '-' + C.p2(d);
    const rows = m === now ? [['week', 'This week', today], ['half', '1 to 15 ' + C.monthName(m), date(1)], ['month', C.monthName(m) + ' so far', date(1)]] : [['half', '1 to 15 ' + C.monthName(m), date(1)], ['rest', '16 to ' + n + ' ' + C.monthName(m), date(1)], ['month', C.monthName(m), date(1)]];
    const kind = rows.some((r) => r[0] === s.period) ? s.period : 'month', lit = C.range(kind, rows.find((r) => r[0] === kind)[2]);
    const days = Array.from({ length: n }, (_, i) => inr.filter((e) => e.d === date(i + 1))), sums = days.map(C.sum), most = Math.max(1, ...sums), D = Math.max(230, Math.min(376, f.H - f.top - 52 - 225 - 52 - f.foot - 8)), k = D / 376;
    const IN = 88, LONG = 176, turn = (d) => ((d - 1) / n) * Math.PI * 2 - Math.PI / 2, spot = (d, r) => [195 + Math.cos(turn(d)) * r, 188 + Math.sin(turn(d)) * r], ln = (d, a, b, c, w, o) => { const p = spot(d, a), q = spot(d, b); return html`<line x1=${p[0]} y1=${p[1]} x2=${q[0]} y2=${q[1]} stroke=${c} stroke-width=${w} opacity=${o} />`; };
    const rays = []; days.forEach((l, i) => { const d = i + 1, g = ease(s.sweep * 1.9 - (i / n) * 0.9), on = date(d) >= lit[0] && date(d) <= lit[1] ? 1 : 0.2, future = date(d) > today; let r = IN; if (!l.length) rays.push(ln(d, IN, IN + 5, future ? 'var(--faint)' : 'var(--dim)', 5, 1)); l.slice().sort((a, b) => C.CATS.indexOf(a.cat) - C.CATS.indexOf(b.cat)).forEach((e) => { const z = (e.amt / most) * (LONG - IN) * g; rays.push(ln(d, r, r + Math.max(0.6, z - 1.6), hue[e.cat], d === pick ? 16 : 11, on)); r += z; }); });
    const firstM = all.reduce((a, e) => (e.d < a ? e.d : a), today).slice(0, 7), move = (by) => { let d = pick + by, mm = m; if (d < 1) { mm = C.addMonths(m, -1); if (mm < firstM) return; d = C.daysIn(mm); } else if (d > last) { if (m >= now) return; mm = C.addMonths(m, 1); d = 1; } this.setState({ pick: d, month: mm === now ? null : mm }); };
    const aim = (e) => { const b = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 390 - 195, y = ((e.clientY - b.top) / b.height) * 376 - 188; if (Math.hypot(x, y) < 50) return; const d = (Math.round(((Math.atan2(y, x) + Math.PI * 2.5) % (Math.PI * 2)) / (Math.PI * 2) * n) % n) + 1; if (d <= last && d !== pick) this.setState({ pick: d }); };
    const mine = all.filter((e) => e.d === date(pick)).sort((a, b) => (b.at || b.up) - (a.at || a.up)), kn = spot(pick, IN - 11);
    return html`<div class="screen"><div class="dial" style=${{ height: D + 'px' }}><svg viewBox="0 0 390 376" style=${{ width: 390 * k + 'px', height: D + 'px' }} role="img" aria-label=${'Spending for each day of ' + C.monthName(m) + '. ' + C.dayName(date(pick)) + ', ' + C.rs(sums[pick - 1])} onPointerDown=${(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {} aim(e); }} onPointerMove=${(e) => { if (e.buttons || e.pressure > 0) aim(e); }}>
          ${rays}<circle cx=${kn[0]} cy=${kn[1]} r="5.5" fill="var(--ink)" /><text x="195" y="194" text-anchor="middle" font-size=${Math.min(46, 270 / C.rs(sums[pick - 1]).length)} font-weight="600" letter-spacing="-1.4" fill="var(--ink)">${C.rs(sums[pick - 1])}</text><text x="195" y="219" text-anchor="middle" font-size="17" fill="var(--dim)">${C.dayName(date(pick))}</text></svg>
        <button class="month" onClick=${() => this.setState({ sheet: { is: 'months' } })}>${C.monthName(m)}<${Icon} size="16" d="M5 8l5 5 5-5" /></button>
        <button class="step" style="left:0" aria-label="Previous day" onClick=${() => move(-1)}><${Icon} d="M12.5 4L6.5 10l6 6" /></button><button class="step" style="right:0" aria-label="Next day" onClick=${() => move(1)}><${Icon} d="M7.5 4l6 6-6 6" /></button></div>
      <div class="day">${mine.length ? mine.map((e) => html`<button key=${e.id} style=${{ background: e.cur === 'USD' ? '#d6d6d6' : hue[e.cat] }} onClick=${() => this.setState({ sheet: { is: 'edit', entry: e } })}>${e.name} <b>${C.money(e)}</b></button>`) : html`<span>Nothing spent</span>`}</div>
      ${rows.map(([id, name, on]) => { const r = C.range(id, on), x = C.split(C.between(inr, r[0], r[1])); return html`<button key=${id} class=${'sum' + (kind === id ? ' on' : '')} aria-pressed=${kind === id} onClick=${() => this.setState({ period: id })}><span><b>${name}</b><small>UPI ${C.rs(x.upi)}, cash ${C.rs(x.cash)}</small></span><strong>${C.rs(x.all)}</strong></button>`; })}
      ${this.Apple(m, '2px')}</div>`;
  }

  /* ---- Analyst ---- */
  Analyst(today, hue) {
    const s = this.state, a = C.analyse(Store.s.entries, today, Store.s.set.pocket), f = s.fit, light = this.light(), tip = a.tips.length ? a.tips[s.tip % a.tips.length] : null, max = a.rows.length, room = Math.max(190, Math.min(56 * max + 20, 400, f.H - f.top - f.foot - 116 - (tip ? 112 : 0) - (a.pace ? 58 : 0) - 14)), side = Math.max(70, ...a.rows.map((c) => C.rs(c.amt).length * 9.4)), least = 19, spare = room - 12 * Math.max(0, max - 1) - least * max;
    return html`<div class="screen think"><h1>${a.headline}</h1><p class="why">${a.reason}</p>
      ${max > 0 && html`<div class="words" style=${{ height: room + 'px' }}>${a.rows.map((c, i) => { const hh = least + (c.amt / Math.max(1, a.total)) * spare * s.grown; return html`<div key=${c.name} style=${{ height: hh + 'px', transition: still() ? 'none' : `height .8s cubic-bezier(.3,1.35,.4,1) ${i * 45}ms` }}><svg viewBox=${`0 0 300 ${s.cap}`} preserveAspectRatio="none" role="img" aria-label=${c.name}><text x="0" y=${s.cap} font-size="100" font-weight="700" textLength="300" lengthAdjust="spacingAndGlyphs" fill=${(light ? A.DEEP : hue)[c.name]}>${c.name.toUpperCase()}</text></svg><span style=${{ width: side + 'px' }}><b>${C.rs(c.amt)}</b>${a.compare && hh > 42 && html`<small>${(c.amt < c.was ? '−' : '+') + C.rs(Math.abs(c.amt - c.was))}</small>`}</span></div>`; })}</div>`}
      ${tip && html`<button class="tip" style=${{ background: hue[tip.cat] }} onClick=${() => this.setState({ tip: (s.tip + 1) % a.tips.length })}><span>${tip.text}</span>${a.tips.length > 1 && html`<${Icon} d="M7.5 4l6 6-6 6" />`}</button>`}
      ${a.pace && html`<p class="pace">${a.pace}</p>`}</div>`;
  }

  /* ---- things that slide up ---- */
  Over(today, hue) {
    const s = this.state.sheet, close = () => this.setState({ sheet: null }); if (!s) return null; const all = Store.s.entries;
    if (s.is === 'settings') return html`<${Settings} onClose=${close} />`;
    if (s.is === 'edit') return html`<${Edit} key=${s.entry.id} entry=${s.entry} today=${today} hue=${hue} onClose=${close} onSave=${this.save} onDrop=${this.remove} />`;
    if (s.is === 'apple') return html`<${Sheet} title=${'Apple Card, ' + C.monthName(s.m)} onClose=${close}><div class="plain">${C.between(C.dollars(all), s.m + '-01', s.m + '-31').sort((a, b) => (a.d < b.d ? 1 : -1)).map((e) => html`<button key=${e.id} onClick=${() => this.setState({ sheet: { is: 'edit', entry: e } })}><span class="when">${C.shortDate(e.d)}</span><span class="what">${e.name}</span><b>${C.usd(e.amt)}</b></button>`)}</div></${Sheet}>`;
    if (s.is === 'months') { const now = C.monthOf(today), set = new Set([now, ...C.live(all).map((e) => C.monthOf(e.d))]); return html`<${Sheet} title="Months" onClose=${close}><div class="plain">${[...set].sort().reverse().map((m) => html`<button key=${m} onClick=${() => { this.setState({ sheet: null, month: m === now ? null : m, pick: null, period: 'month' }); this.run('dial', 'sweep', 900); }}><span class="what">${C.monthName(m)} ${m.slice(0, 4)}</span><b>${C.rs(C.sum(C.between(C.rupees(all), m + '-01', m + '-31')))}</b></button>`)}</div></${Sheet}>`; }
    if (s.is === 'done') {
      const p = s.p, l = C.between(C.rupees(all), p.a, p.b), x = C.split(l), top = C.byCat(l).filter((c) => c.amt).slice(0, 3), before = p.kind === 'week' ? C.addDays(p.a, -7) : C.addMonths(C.monthOf(p.a), -1) + '-01', o = C.range(p.kind, before), was = C.sum(C.between(C.rupees(all), o[0], o[1])), end = () => { Store.keep({ seen: p.b }); close(); };
      return html`<${Sheet} title=${C.title(p)} onClose=${end}><div class="big">${C.rs(x.all)}</div><p class="quiet left">UPI ${C.rs(x.upi)}, cash ${C.rs(x.cash)}${was > 0 && Math.abs(x.all - was) >= 100 ? html`<br />${C.rs(Math.abs(x.all - was))} ${x.all > was ? 'more' : 'less'} than the ${p.kind === 'week' ? 'week' : 'month'} before` : ''}</p>
        <div class="tops">${top.map((c) => html`<div key=${c.name} style=${{ background: hue[c.name], flex: Math.max(0.55, c.amt / top[0].amt) + ' 1 0px' }}><span>${c.name}</span><b>${C.rs(c.amt)}</b></div>`)}</div><button class="solid wide" onClick=${end}>Done</button></${Sheet}>`;
    }
    return null;
  }
  render(_, s) {
    const light = this.light(), hue = A.hue(light), today = this.today(), f = s.fit, root = document.documentElement; if (root.dataset.look !== (light ? 'light' : 'dark')) { root.dataset.look = light ? 'light' : 'dark'; document.querySelector('meta[name=theme-color]').content = light ? '#ffffff' : '#000000'; }
    const stage = { height: f.H + 'px', transform: `translate(${f.x}px,${f.y}px) scale(${f.scale})`, paddingTop: f.top + 'px' };
    if (this.locked()) return html`<main id="stage" style=${stage}><${Welcome} /></main>`;
    const busy = !s.ready && s.tab === 'today';
    return html`<main id="stage" style=${stage}>${s.tab === 'today' ? this.Today(today, hue) : s.tab === 'totals' ? this.Totals(today, hue) : this.Analyst(today, hue)}
      ${!f.kb && html`<nav aria-label="Screens" style=${{ height: f.foot + 'px', opacity: busy ? 0 : 1 }}>${[['today', 'Today'], ['totals', 'Totals'], ['analyst', 'Analyst']].map(([id, name]) => html`<button aria-current=${s.tab === id ? 'page' : null} class=${s.tab === id ? 'on' : ''} onClick=${() => this.show(id)}>${name}</button>`)}</nav>`}
      ${s.fly && html`<div class="fly" aria-hidden="true" style=${{ background: s.fly.color, transform: s.fly.at }}>${s.fly.text}</div>`}
      ${this.Over(today, hue)}</main>`;
  }
}
render(html`<${App} />`, document.getElementById('app'));
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
