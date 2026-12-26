/* Taaltje · Speel — small Dutch games built from Bo's own stories and quiz questions.
   Data: window.TT = {nouns, cards, pairs, verbs, names}. Progress lives in localStorage ('tt-speel'). */
(() => {
  const D = window.TT || { nouns: [], cards: [], pairs: [], verbs: [], names: [] };
  // words seen in lower case somewhere: those may be lower-cased when they start a sentence (others are names)
  const LOWER = new Set();
  D.pairs.forEach(p => p.nl.split(/\s+/).forEach(w => { w = w.replace(/^["“„'(]+|["”'.,!?:;)]+$/g, ''); if (w && w === w.toLowerCase()) LOWER.add(w); }));
  const app = document.getElementById('app');
  // v2 = new point system (16 Dec 2026): XP restarted at 0. Word progress, records, settings and the days you practised carry over.
  const K = 'tt-speel2', K_OLD = 'tt-speel';
  let S = null;
  try { S = JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) { S = null; }
  if (!S) {
    let o = {}; try { o = JSON.parse(localStorage.getItem(K_OLD) || '{}'); } catch (e) { o = {}; }
    S = { lt: o.lt || {}, best: o.best || {}, sound: o.sound, dir: o.dir, mode: o.mode, numMode: o.numMode, xp: 0, days: {}, gd: {},
          pd: Object.fromEntries(Object.keys(o.days || {}).filter(d => o.days[d] > 0).map(d => [d, 1])) };
  }
  S.pd = S.pd || {};
  S.xp = S.xp || 0; S.days = S.days || {}; S.best = S.best || {}; S.lt = S.lt || {};
  // a Speel tab opened before the XP reset keeps writing to the old key: credit anything it earns
  try {
    const O = JSON.parse(localStorage.getItem(K_OLD) || '{}'), ox = O.xp || 0, ob = localStorage.getItem('tt-speel-ob');
    // word progress + records made in an old tab: newest card grade wins, records take the max
    for (const [id, x] of Object.entries(O.lt || {})) { const y = (S.lt || {})[id]; if (x.u && (!y || (x.u || 0) > (y.u || 0))) { S.lt = S.lt || {}; S.lt[id] = x; } }
    for (const [g, v] of Object.entries(O.best || {})) { S.best = S.best || {}; if (v > (S.best[g] || 0)) S.best[g] = v; }
    if (ob === null) localStorage.setItem('tt-speel-ob', ox);
    else if (ox > +ob) {
      const n = ox - +ob, d0 = new Date(), td = d0.getFullYear() + '-' + String(d0.getMonth() + 1).padStart(2, '0') + '-' + String(d0.getDate()).padStart(2, '0');
      S.xp += n; S.days[td] = (S.days[td] || 0) + n; S.t = Date.now(); localStorage.setItem('tt-speel-ob', ox);
      localStorage.setItem(K, JSON.stringify(S));
    }
  } catch (e) { }
  if (S.sound === undefined) S.sound = true;
  if (!S.dir) S.dir = 'nl';
  if (!S.mode) S.mode = 'type';
  // progress: localStorage on this device + (when the page was built with sync) a copy in the cloud, merged both ways
  const saveLocal = () => localStorage.setItem(K, JSON.stringify(S));
  let DOC = null, pushT = null, pushing = false, again = false, synced = false;
  const save = () => { S.t = Date.now(); saveLocal(); if (DOC) { clearTimeout(pushT); pushT = setTimeout(push, 1200); } };
  async function push() {
    if (!DOC) return;
    if (pushing) { again = true; return; }
    pushing = true;
    try { await DOC.set(JSON.parse(JSON.stringify(S))); synced = true; syncBadge(); }
    catch (e) { /* conflict: the poll brings the other version, onRemote merges and pushes again */ }
    finally { pushing = false; if (again) { again = false; push(); } }
  }
  function merge(a, b) {  // never lose progress: per card the most recently graded wins, counters take the max
    const m = Object.assign({}, (a.t || 0) >= (b.t || 0) ? b : a, (a.t || 0) >= (b.t || 0) ? a : b);
    m.lt = Object.assign({}, a.lt);
    for (const [id, x] of Object.entries(b.lt || {})) {
      const y = m.lt[id];
      if (!y || (x.u || 0) > (y.u || 0) || (!x.u && !y.u && (x.b || 0) > (y.b || 0))) m.lt[id] = x;
    }
    m.days = Object.assign({}, a.days);
    for (const [d, v] of Object.entries(b.days || {})) m.days[d] = Math.max(m.days[d] || 0, v);
    m.best = Object.assign({}, a.best);
    for (const [g, v] of Object.entries(b.best || {})) m.best[g] = Math.max(m.best[g] || 0, v);
    m.gd = JSON.parse(JSON.stringify(a.gd || {}));
    for (const [d, o] of Object.entries(b.gd || {})) { m.gd[d] = m.gd[d] || {}; for (const [g, v] of Object.entries(o)) m.gd[d][g] = Math.max(m.gd[d][g] || 0, v); }
    m.pd = Object.assign({}, a.pd, b.pd);
    m.xp = Math.max(a.xp || 0, b.xp || 0);
    m.t = Math.max(a.t || 0, b.t || 0);
    return m;
  }
  const canon = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((r, x) => (r[x] = v[x], r), {}) : v);
  function syncBadge() {
    const el = document.getElementById('sync');
    if (el) el.textContent = DOC ? (synced ? '☁️ voortgang bewaard in de cloud' : '☁️ synchroniseren…') : '📱 voortgang alleen op dit toestel';
  }

  // ---------- helpers ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const today = () => fmt(new Date());
  const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return fmt(d); };
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a, n) => shuffle(a).slice(0, n);
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9+ ]/g, ' ').replace(/\s+/g, ' ').trim();
  const words = s => s.split(/\s+/).filter(Boolean);
  const GOAL = 100;
  let CUR = 'home';  // game currently being played (for XP per game; Dagmix sub-rounds count as their own game)
  // 16 levels, each gap bigger than the last; every level gives Cara the turtle a new item
  const LEVELS = [[0, '🥚', 'Ei', 'een ei'], [100, '🐣', 'Kuiken', 'oranje pet'], [250, '😎', 'Stoer', 'zonnebril'],
    [450, '🧗', 'Klimmer', 'krijtzakje'], [700, '🌷', 'Tulp', 'tulp'], [1000, '🧇', 'Stroopwafel', 'stroopwafel'],
    [1400, '👞', 'Klomp', 'klompen'], [1900, '🪢', 'Touw', 'klimtouw'], [2500, '🧣', 'Oranje', 'oranje sjaal'],
    [3200, '🦺', 'Zekeraar', 'klimgordel'], [4000, '🧀', 'Goudse kaas', 'kaaswiel'], [5000, '🌬️', 'Windmolen', 'molenpet'],
    [6200, '🏅', 'Kampioen', 'gouden medaille'], [7600, '🔷', 'Delfts blauw', 'Delfts blauwe cape'], [9200, '✨', 'Legende', 'gouden gloed'],
    [11000, '👑', 'Koning', 'kroon']];

  // ---------- Cara the turtle (Taaltje's own mascot): one SVG, items layered on by level ----------
  // Original cartoon turtle, hand-built SVG. Every item is its own layer so a new level can "pop" it in.
  function turtle(lv, fresh) {
    const O = '#1f5e4e', SK = 'url(#cSkin)', LIMB = 'url(#cLimb)', SHO = '#0f2c5e', BEO = '#b0862f';
    const it = (i, svg) => lv >= i ? `<g class="it${fresh === i ? ' new' : ''}">${svg}</g>` : '';
    const sw = 2.6;  // outline weight
    const s = [];
    // 14 legend: golden glow + twinkling sparkles
    s.push(it(14, `<circle cx="120" cy="128" r="122" fill="url(#cGlow)"/>` + [[26, 34, 1], [214, 52, .85], [22, 186, .7], [214, 196, 1], [70, -18, .55], [176, -14, .6]].map(([x, y, k], n) =>
      `<path class="spark" style="animation-delay:${n * .37}s" d="M${x} ${y - 13 * k} Q${x + 2} ${y - 2} ${x + 13 * k} ${y} Q${x + 2} ${y + 2} ${x} ${y + 13 * k} Q${x - 2} ${y + 2} ${x - 13 * k} ${y} Q${x - 2} ${y - 2} ${x} ${y - 13 * k}Z" fill="#ffe27a" stroke="#e0a800" stroke-width="1"/>`).join('')));
    // 13 Delft-blue cape, flowing behind
    s.push(it(13, `<path d="M84 106 Q20 160 22 244 Q70 236 120 252 Q170 236 218 244 Q220 160 156 106Z" fill="url(#cCape)" stroke="#173f86" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M22 244 Q70 236 120 252 Q170 236 218 244" fill="none" stroke="#1f4e9c" stroke-width="5" stroke-dasharray="2 7" stroke-linecap="round"/>
      ${[[46, 170], [38, 214], [194, 170], [202, 214], [62, 136], [178, 136]].map(([x, y]) => `<g transform="translate(${x} ${y})" stroke="#1f4e9c" fill="none" stroke-width="1.7">
        <circle r="7"/><circle r="2.2" fill="#1f4e9c"/>${[0, 72, 144, 216, 288].map(r => `<path transform="rotate(${r})" d="M0 -7 Q3 -11 0 -14 Q-3 -11 0 -7"/>`).join('')}</g>`).join('')}
      <path d="M84 106 Q120 124 156 106" fill="none" stroke="#173f86" stroke-width="${sw}"/><circle cx="120" cy="117" r="4.5" fill="url(#cGold)" stroke="#a67c00" stroke-width="1.5"/>`));
    // 10 Gouda wheel slung on the back (with a wedge cut out)
    s.push(it(10, `<g transform="rotate(-14 62 126)"><ellipse cx="62" cy="126" rx="36" ry="34" fill="#e9a91a" stroke="#8a5d00" stroke-width="${sw}"/>
      <ellipse cx="62" cy="122" rx="32" ry="29" fill="#f7cf55"/><path d="M62 122 L94 112 A32 29 0 0 1 93 132Z" fill="#fbe08a" stroke="#c9900e" stroke-width="1.5"/>
      <circle cx="50" cy="112" r="4.5" fill="#e0ad2e"/><circle cx="70" cy="136" r="5.5" fill="#e0ad2e"/><circle cx="46" cy="134" r="3" fill="#e0ad2e"/><circle cx="74" cy="106" r="3" fill="#e0ad2e"/>
      <text x="58" y="128" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="9" fill="#b07a00" letter-spacing="1">GOUDA</text></g>`));
    // ground shadow + short pointed tail
    s.push(`<ellipse cx="120" cy="247" rx="66" ry="7.5" fill="rgba(0,15,50,.2)"/>
      <path d="M150 200 Q180 204 196 190 Q186 214 152 216Z" fill="url(#cTail)" stroke="${O}" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M160 205 Q178 205 189 197" fill="none" stroke="#e2fbef" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>`);
    // shell (Delft-blue edge with tile ticks) + white rim
    s.push(`<ellipse cx="120" cy="168" rx="58" ry="61" fill="url(#cShell)" stroke="${SHO}" stroke-width="${sw}"/>
      <path d="M66 150 l-6 -3 M64 172 l-7 0 M67 194 l-6 3 M174 150 l6 -3 M176 172 l7 0 M173 194 l6 3" stroke="#dfe7fb" stroke-width="2" stroke-linecap="round"/><circle cx="66" cy="161" r="2" fill="#dfe7fb"/><circle cx="66" cy="183" r="2" fill="#dfe7fb"/><circle cx="174" cy="161" r="2" fill="#dfe7fb"/><circle cx="174" cy="183" r="2" fill="#dfe7fb"/>
      <ellipse cx="120" cy="170" rx="50" ry="54" fill="#f4efe1" stroke="#cfc4a8" stroke-width="1.6"/>`);
    // feet with toes (6 = klompen instead)
    if (lv < 6) s.push([96, 144].map((x, n) => `<g><path d="M${x - 20} 234 Q${x - 22} 216 ${x} 215 Q${x + 22} 216 ${x + 20} 234 Q${x + 18} 244 ${x} 244 Q${x - 18} 244 ${x - 20} 234Z" fill="${LIMB}" stroke="${O}" stroke-width="${sw}"/>
      <path d="M${x - 8} 243 v-6 M${x + 6} 243 v-6" stroke="${O}" stroke-width="1.8" stroke-linecap="round"/><ellipse cx="${x - 6}" cy="222" rx="7" ry="3" fill="#fff" opacity=".35"/></g>`).join(''));
    s.push(it(6, [0, 1].map(n => `<g ${n ? '' : 'transform="translate(240 0) scale(-1 1)"'}>
      <ellipse cx="138" cy="222" rx="11" ry="8" fill="${LIMB}" stroke="${O}" stroke-width="${sw}"/>
      <path d="M124 244 Q119 232 125 223 Q137 228 150 224 Q163 223 174 219 Q186 215 189 221 Q190 234 177 243 Q150 248 124 244Z" fill="url(#cClog)" stroke="#8a5c0c" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M126 224 Q138 230 150 225" fill="none" stroke="#8a5c0c" stroke-width="2"/>
      <path d="M154 230 Q170 228 182 222" fill="none" stroke="#fff3c0" stroke-width="3" stroke-linecap="round" opacity=".85"/>
      <path d="M125 241 Q150 245 176 241" fill="none" stroke="#b07a18" stroke-width="2" opacity=".7"/>
      <g transform="translate(164 235)"><circle r="3.3" fill="#e63946" stroke="#8f1a24" stroke-width=".8"/><path d="M-7 2 Q-3.5 -2 0 1.5 Q3.5 -2 7 2" fill="none" stroke="#3f8f3a" stroke-width="1.6"/></g></g>`).join('')));
    // belly / plastron
    s.push(`<ellipse cx="120" cy="171" rx="40" ry="49" fill="url(#cBelly)" stroke="${BEO}" stroke-width="${sw}"/>
      <path d="M86 147 Q120 156 154 147 M81 171 Q120 181 159 171 M86 196 Q120 205 154 196" fill="none" stroke="${BEO}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M104 132 Q99 142 101 150 M136 132 Q141 142 139 150" fill="none" stroke="${BEO}" stroke-width="1.5" opacity=".6"/>
      <ellipse cx="106" cy="160" rx="12" ry="5" fill="#fff" opacity=".35" transform="rotate(-8 106 160)"/>`);
    // 9 climbing harness
    s.push(it(9, `<path d="M81 197 Q120 214 159 197 L160 209 Q120 226 80 209Z" fill="#1d3557" stroke="#0b1a2e" stroke-width="2"/>
      <path d="M85 203 Q120 219 155 203" fill="none" stroke="#ff6a13" stroke-width="1.6" stroke-dasharray="3 3"/>
      <path d="M88 212 Q95 228 109 220 M131 220 Q145 228 152 212" fill="none" stroke="#1d3557" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M114 216 h12 v6 h-12Z" fill="#ff6a13" stroke="#a93f05" stroke-width="1.4"/>
      <path d="M120 222 q-7 3 -6 11 q1 6 6 6 q5 0 6 -6 q1 -8 -6 -11" fill="none" stroke="#c7ced6" stroke-width="3"/><path d="M120 225 v10" stroke="#8b949e" stroke-width="1.5"/>`));
    // 3 chalk bag on the right hip
    s.push(it(3, `<path d="M84 205 Q120 216 154 205" fill="none" stroke="#155e55" stroke-width="2.4"/>
      <path d="M150 201 h24 v20 q0 7 -7 7 h-10 q-7 0 -7 -7Z" fill="#2a9d8f" stroke="#155e55" stroke-width="${sw}"/>
      <rect x="148" y="195" width="28" height="8" rx="3.5" fill="#1f7a6f" stroke="#155e55" stroke-width="2"/>
      <path d="M156 199 q-3 6 0 9 M168 199 q3 6 0 9" fill="none" stroke="#e9f5f3" stroke-width="1.3"/><circle cx="162" cy="214" r="4" fill="none" stroke="#e9f5f3" stroke-width="1.5"/><path d="M160 214 l4 0 M162 212 l0 4" stroke="#e9f5f3" stroke-width="1.2"/>
      <circle cx="155" cy="190" r="4.5" fill="#fff"/><circle cx="163" cy="185" r="5.5" fill="#fff"/><circle cx="171" cy="190" r="4" fill="#fff"/><circle cx="160" cy="180" r="2" fill="#fff" opacity=".8"/>`));
    // 7 rope: sash from right shoulder to a coil at the left hip
    const rope = d => `<path d="${d}" fill="none" stroke="#163d8c" stroke-width="7" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#2f74e8" stroke-width="4.6" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#ff9a3c" stroke-width="4.6" stroke-dasharray="1.6 4.4" stroke-linecap="round"/>`;
    s.push(it(7, rope('M76 124 Q112 160 150 210') + rope('M83 120 Q119 156 157 206') + rope('M90 116 Q126 152 164 202') +
      `<path d="M106 136 l16 -14 M132 170 l16 -14" stroke="#ff6a13" stroke-width="5" stroke-linecap="round"/><path d="M106 136 l16 -14 M132 170 l16 -14" stroke="#ffd2b3" stroke-width="1.6" stroke-dasharray="2 2"/>`));
    // arms with stubby fingers
    s.push([[70, 25, 58, 184], [170, -25, 182, 184]].map(([x, r, px, py]) => `<ellipse cx="${x}" cy="164" rx="13.5" ry="24" transform="rotate(${r} ${x} 164)" fill="${LIMB}" stroke="${O}" stroke-width="${sw}"/>
      <path d="M${px - 5} ${py - 2} q2 5 6 4 M${px + 3} ${py} q2 4 5 2" fill="none" stroke="${O}" stroke-width="1.6" stroke-linecap="round"/>
      <ellipse cx="${x + (r > 0 ? 3 : -3)}" cy="152" rx="4" ry="8" transform="rotate(${r} ${x} 164)" fill="#fff" opacity=".3"/>`).join(''));
    // 4 tulip (right hand), 5 stroopwafel (left hand)
    s.push(it(4, `<path d="M180 188 Q187 150 181 116" fill="none" stroke="#2f7a2b" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M183 158 Q202 150 199 128 Q188 143 183 151Z" fill="#5bb04f" stroke="#2f6e2b" stroke-width="1.6"/>
      <path d="M166 114 Q164 96 171 90 L176 102 L181 88 L186 102 L191 90 Q198 96 196 114 Q181 128 166 114Z" fill="url(#cTulip)" stroke="#8f1a24" stroke-width="2" stroke-linejoin="round"/>
      <path d="M172 98 Q172 108 176 113" fill="none" stroke="#ff9aa5" stroke-width="2" stroke-linecap="round" opacity=".8"/>
      <circle cx="180" cy="188" r="8.5" fill="${LIMB}" stroke="${O}" stroke-width="${sw}"/><path d="M176 186 q3 -2 7 0" fill="none" stroke="${O}" stroke-width="1.4"/>`));
    s.push(it(5, `<circle cx="55" cy="178" r="18" fill="#b87531" stroke="#6b3f12" stroke-width="${sw}"/><circle cx="55" cy="178" r="14" fill="#d9a05a"/>
      <g clip-path="url(#cWafel)" stroke="#a8692a" stroke-width="1.5">${[-16, -10, -4, 2, 8, 14].map(o => `<path d="M${55 + o - 16} 162 l32 32 M${55 + o + 16} 162 l-32 32"/>`).join('')}</g>
      <path d="M43 168 Q50 162 58 162" fill="none" stroke="#f0c98a" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="63" cy="189" r="8.5" fill="${LIMB}" stroke="${O}" stroke-width="${sw}"/><path d="M59 187 q3 -2 7 0" fill="none" stroke="${O}" stroke-width="1.4"/>`));
    // 12 gold medal
    s.push(it(12, `<path d="M108 128 L118 152 L122 152 L132 128" fill="none" stroke="#ff6a13" stroke-width="7"/><path d="M108 128 L118 152 L122 152 L132 128" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="2 4"/>
      <circle cx="120" cy="159" r="12" fill="url(#cGold)" stroke="#a67c00" stroke-width="2.4"/><circle cx="120" cy="159" r="8" fill="none" stroke="#c99700" stroke-width="1.2"/>
      <path d="M120 152.5 l2 4.2 4.6 .6 -3.4 3.1 .9 4.6 -4.1 -2.3 -4.1 2.3 .9 -4.6 -3.4 -3.1 4.6 -.6Z" fill="#fff8d6"/>`));
    // head: shading, face
    s.push(`<ellipse cx="120" cy="134" rx="34" ry="6" fill="rgba(0,20,60,.18)"/>
      <ellipse cx="120" cy="82" rx="54" ry="49" fill="${SK}" stroke="${O}" stroke-width="3"/>
      <ellipse cx="97" cy="50" rx="20" ry="9" transform="rotate(-22 97 50)" fill="#fff" opacity=".45"/>
      <ellipse cx="86" cy="102" rx="8.5" ry="5" fill="#ff8fa3" opacity=".4"/><ellipse cx="154" cy="102" rx="8.5" ry="5" fill="#ff8fa3" opacity=".4"/>
      ${[[98, 101], [142, 139]].map(([x, ix]) => `<g class="eye"><ellipse cx="${x}" cy="79" rx="13.5" ry="17.5" fill="#fff" stroke="${O}" stroke-width="2.4"/>
        <ellipse cx="${ix}" cy="82" rx="10" ry="13.5" fill="url(#cIris)"/><ellipse cx="${ix + (ix > x ? 1 : -1)}" cy="84" rx="5.4" ry="7.4" fill="#1a0b06"/>
        <circle cx="${ix - 3.5}" cy="76.5" r="3.8" fill="#fff"/><circle cx="${ix + 3}" cy="89" r="1.7" fill="#fff" opacity=".9"/></g>`).join('')}
      <path d="M102 103 Q120 122 138 103 Q120 110 102 103Z" fill="#7d1f2a" stroke="${O}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M111 111 Q120 118 129 111 Q120 107 111 111Z" fill="#ff8fa0"/>
      <path d="M99 100 q2 3 5 3 M141 100 q-2 3 -5 3" fill="none" stroke="${O}" stroke-width="2" stroke-linecap="round"/>`);
    // 2 sunglasses
    s.push(it(2, `<path d="M81 69 L116 69 L114 89 Q100 97 86 89Z M124 69 L159 69 L154 89 Q140 97 126 89Z" fill="url(#cShade)" stroke="#000" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M116 72 L124 72 M81 71 L68 67 M159 71 L172 67" stroke="#111" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M89 76 l10 -4 M131 76 l10 -4 M92 82 l5 -2 M134 82 l5 -2" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".75"/>`));
    // 8 oranje scarf (striped, fringed)
    s.push(it(8, `<path d="M76 117 Q120 149 164 117 L166 129 Q120 162 74 129Z" fill="#ff6a13" stroke="#a93f05" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M78 123 Q120 154 162 123" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="7 7" opacity=".85"/>
      <path d="M133 135 L142 174 L156 170 L147 131Z" fill="#ff7d2e" stroke="#a93f05" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M136 148 L151 144 M139 160 L153 156" stroke="#fff" stroke-width="2.5" opacity=".85"/>
      <path d="M143 174 l-1 6 M148 173 v6 M153 171 l1 6" stroke="#a93f05" stroke-width="2" stroke-linecap="round"/>`));
    // 0 egg (only while level 0)
    if (lv === 0) s.push(`<g class="it"><path d="M44 164 L57 153 L69 166 L83 150 L97 165 L111 149 L125 165 L139 150 L153 166 L167 151 L180 165 L196 156 C201 207 172 250 120 250 C68 250 39 207 44 164Z" fill="url(#cEgg)" stroke="#bfae8f" stroke-width="${sw}" stroke-linejoin="round"/>
      <ellipse cx="78" cy="202" rx="6" ry="3.5" fill="#e6d7bb"/><ellipse cx="152" cy="216" rx="7" ry="4" fill="#e6d7bb"/><ellipse cx="116" cy="234" rx="4.5" ry="2.8" fill="#e6d7bb"/><ellipse cx="170" cy="188" rx="3.5" ry="2.2" fill="#e6d7bb"/>
      <path d="M60 196 Q62 226 84 238" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"/>
      <g transform="rotate(-14 120 40)"><path d="M82 46 C88 14 152 14 158 46 L148 38 L138 48 L128 37 L117 48 L106 37 L95 47Z" fill="url(#cEgg)" stroke="#bfae8f" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M96 28 Q104 20 116 19" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/></g></g>`);
    // 1 oranje cap (until the crown)
    if (lv >= 1 && lv < 15) s.push(it(1, `<g transform="translate(0 -5)"><ellipse cx="120" cy="70" rx="44" ry="6" fill="rgba(0,20,60,.2)"/>
      <path d="M70 64 C70 18 170 18 170 64Z" fill="url(#cCap)" stroke="#a93f05" stroke-width="3" stroke-linejoin="round"/>
      <path d="M120 22 Q116 44 120 64" fill="none" stroke="#c4480a" stroke-width="1.8"/><path d="M84 46 Q90 30 104 26" fill="none" stroke="#ffb27f" stroke-width="4" stroke-linecap="round" opacity=".8"/>
      <path d="M64 62 Q120 80 176 62 Q120 68 64 62Z" fill="#e2550b" stroke="#a93f05" stroke-width="2.6" stroke-linejoin="round"/>
      <circle cx="120" cy="22" r="4.5" fill="#c4480a" stroke="#a93f05" stroke-width="1.5"/>
      <circle cx="120" cy="46" r="10" fill="#fff" stroke="#a93f05" stroke-width="1.6"/><text x="120" y="52.5" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-weight="700" font-size="16" fill="#002fa7">T</text></g>`));
    // 15 crown
    s.push(it(15, `<path d="M77 52 L79 14 L100 33 L120 3 L140 33 L161 14 L163 52Z" fill="url(#cGold)" stroke="#a67c00" stroke-width="3" stroke-linejoin="round"/>
      <path d="M86 44 L87 26 M120 14 L120 30" stroke="#fff3b0" stroke-width="3" stroke-linecap="round" opacity=".7"/>
      <rect x="76" y="43" width="88" height="12" rx="3" fill="url(#cGold)" stroke="#a67c00" stroke-width="2.6"/>
      <circle cx="79" cy="13" r="4.5" fill="#e63946" stroke="#8f1a24" stroke-width="1.2"/><circle cx="120" cy="2" r="5.5" fill="#1f4e9c" stroke="#0f2c5e" stroke-width="1.2"/><circle cx="161" cy="13" r="4.5" fill="#e63946" stroke="#8f1a24" stroke-width="1.2"/>
      <circle cx="98" cy="49" r="3.2" fill="#2a9d8f"/><path d="M120 45 l4 4 -4 4 -4 -4Z" fill="#e63946"/><circle cx="142" cy="49" r="3.2" fill="#2a9d8f"/>`));
    // 11 windmill sails on top (spinning)
    const base = lv >= 15 ? 4 : 17, hy = lv >= 15 ? -4 : 5, SL = 26;
    s.push(it(11, `<path d="M120 ${base} V${hy}" stroke="#5b3a1a" stroke-width="3.4" stroke-linecap="round"/>
      <g class="mill">${[45, 135, 225, 315].map(r => `<g transform="rotate(${r} 120 ${hy})">
        <path d="M120 ${hy} L120 ${hy - SL}" stroke="#5b3a1a" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M121.4 ${hy - 6} L129 ${hy - 6} L130 ${hy - SL + 1} L121.4 ${hy - SL + 1}Z" fill="#fffdf6" stroke="#5b3a1a" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M121.4 ${hy - 12} h8 M121.4 ${hy - 18} h8.4 M125.4 ${hy - 6} v-19" stroke="#8a6a46" stroke-width=".9"/></g>`).join('')}
        <circle cx="120" cy="${hy}" r="4" fill="#5b3a1a"/><circle cx="120" cy="${hy}" r="1.5" fill="#c9a77a"/></g>`));
    const defs = `<defs>
      <radialGradient id="cSkin" cx=".36" cy=".3" r=".78"><stop offset="0" stop-color="#c9f2df"/><stop offset=".5" stop-color="#7fd1b0"/><stop offset="1" stop-color="#4fa88a"/></radialGradient>
      <linearGradient id="cLimb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#97dcc0"/><stop offset="1" stop-color="#58ad8f"/></linearGradient>
      <linearGradient id="cTail" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#97dcc0"/><stop offset="1" stop-color="#4fa88a"/></linearGradient>
      <radialGradient id="cBelly" cx=".4" cy=".28" r=".8"><stop offset="0" stop-color="#fff7d6"/><stop offset=".55" stop-color="#f4df98"/><stop offset="1" stop-color="#dcbb66"/></radialGradient>
      <linearGradient id="cShell" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#173f86"/><stop offset=".5" stop-color="#3f6fd0"/><stop offset="1" stop-color="#173f86"/></linearGradient>
      <radialGradient id="cIris" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#6b4a36"/><stop offset="1" stop-color="#20140d"/></radialGradient>
      <radialGradient id="cCap" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#ff9a52"/><stop offset=".55" stop-color="#ff6a13"/><stop offset="1" stop-color="#d4500a"/></radialGradient>
      <linearGradient id="cShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3f4a"/><stop offset="1" stop-color="#07080b"/></linearGradient>
      <linearGradient id="cGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe98a"/><stop offset=".55" stop-color="#f5c518"/><stop offset="1" stop-color="#c99700"/></linearGradient>
      <linearGradient id="cClog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe07a"/><stop offset="1" stop-color="#e0a82a"/></linearGradient>
      <linearGradient id="cTulip" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a68"/><stop offset="1" stop-color="#c81d2e"/></linearGradient>
      <linearGradient id="cCape" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dfe7fb"/></linearGradient>
      <radialGradient id="cEgg" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#efe4cc"/></radialGradient>
      <radialGradient id="cGlow"><stop offset="0" stop-color="#ffe27a" stop-opacity="1"/><stop offset=".55" stop-color="#ffd84a" stop-opacity=".45"/><stop offset="1" stop-color="#ffd84a" stop-opacity="0"/></radialGradient>
      <clipPath id="cWafel"><circle cx="55" cy="178" r="14"/></clipPath></defs>`;
    // unique gradient ids per drawing: a duplicate id inside a hidden element breaks the fills in Safari/Chrome
    const u = 'k' + (++carN);
    return `<svg viewBox="0 -30 240 284" class="carasvg" aria-label="Cara, niveau ${lv + 1}">${defs}<g class="bob">${s.join('')}</g></svg>`.replace(/(id="|url\(#)c([A-Z])/g, `$1${u}$2`);
  }
  let carN = 0;
  window.__turtle = turtle;  // for previews
  function levelUpCheck() {
    const i = level().i;
    if (S.seenLv === undefined || S.seenLv > i) { S.seenLv = i; save(); return; }
    if (i <= S.seenLv) return;
    const from = S.seenLv; S.seenLv = i; save();
    const gained = LEVELS.slice(from + 1, i + 1).map(l => l[3]);
    const o = document.createElement('div'); o.className = 'lvup';
    o.innerHTML = `<div class="lvbox"><div class="mono">Niveau ${i + 1} van ${LEVELS.length}</div><div class="cara big">${turtle(i, i)}</div>
      <div class="lvt">${LEVELS[i][1]} ${LEVELS[i][2]}</div><div class="lvi">Cara heeft nu: ${gained.join(', ')}!</div>
      <button class="btn big">Top! 🎉</button></div>`;
    document.body.appendChild(o); fanfare(); confetti();
    o.querySelector('button').onclick = () => o.remove();
  }

  function level(xp = S.xp) {
    let i = 0; LEVELS.forEach((l, j) => { if (xp >= l[0]) i = j; });
    const cur = LEVELS[i], nx = LEVELS[i + 1];
    return { i, cur, nx, pct: nx ? (xp - cur[0]) / (nx[0] - cur[0]) : 1 };
  }
  function streak() {
    let n = 0; const d = new Date();
    const on = x => S.days[x] > 0 || S.pd[x];
    if (!on(today())) d.setDate(d.getDate() - 1);
    while (on(fmt(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  // ---------- sound + speech ----------
  let ac = null;
  function beep(notes) {
    if (!S.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      let t = ac.currentTime;
      notes.forEach(([f, d, type]) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = type || 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02); t += d * 0.8;
      });
    } catch (e) { }
  }
  const good = () => beep([[660, .12], [880, .18]]);
  const bad = () => beep([[180, .25, 'triangle']]);
  const fanfare = () => beep([[523, .12], [659, .12], [784, .12], [1047, .3]]);

  let nlVoice = null, nlVoices = [];
  const hasTTS = 'speechSynthesis' in window;
  // Best Dutch voice first: Premium > Enhanced (iOS puts that in voiceURI, e.g. com.apple.voice.enhanced.nl-NL.Claire,
  // not always in the name) > plain/compact. Siri voices are never offered to web pages by iOS.
  const vId = v => `${v.name} ${v.voiceURI}`;
  const vRank = v => (/premium/i.test(vId(v)) ? 40 : 0) + (/enhanced|verbeterd/i.test(vId(v)) ? 30 : 0) + (/google/i.test(vId(v)) ? 10 : 0)
    + (/^nl[-_]NL/i.test(v.lang) ? 5 : 0) + (v.localService ? 1 : 0);
  const vLabel = v => v.name.replace(/\s*\((enhanced|premium|verbeterd)\)/i, '') + (/premium/i.test(vId(v)) ? ' (Premium)' : /enhanced|verbeterd/i.test(vId(v)) ? ' (Enhanced)' : '')
    + (/^nl[-_]BE/i.test(v.lang) ? ' 🇧🇪' : '');
  function pickVoice() {
    nlVoices = speechSynthesis.getVoices().filter(v => /^nl/i.test(v.lang)).sort((a, b) => vRank(b) - vRank(a));
    nlVoice = (S.voice && nlVoices.find(v => v.voiceURI === S.voice)) || nlVoices[0] || null;
    const sel = document.getElementById('voice');
    if (sel) sel.outerHTML = voiceSel();
    bindVoiceSel();
  }
  const voiceSel = () => nlVoices.length ? `<label class="vsel" id="voice"><span>🗣️ stem</span><select>${nlVoices.map(v =>
    `<option value="${esc(v.voiceURI)}"${v === nlVoice ? ' selected' : ''}>${esc(vLabel(v))}</option>`).join('')}</select></label>` : '<span id="voice"></span>';
  function bindVoiceSel() {
    const s = document.querySelector('#voice select');
    if (s) s.onchange = () => { S.voice = s.value; save(); nlVoice = nlVoices.find(v => v.voiceURI === s.value) || nlVoice; say('Hallo! Zo klink ik.'); };
  }
  if (hasTTS) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  // ---------- voice: pre-recorded neural clips first (speel_audio.py, edge-tts Fenna), device voice as fallback ----------
  // iOS never gives web pages its Enhanced/Siri voices, so the good voice has to come as audio files.
  const AU = new Set(D.au || []);
  const h32 = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); };
  const hasClip = t => AU.has(h32(t));
  const clip = new Audio(); clip.preload = 'auto';
  let unlocked = false;  // iOS: one play() inside a tap unlocks the element for later programmatic plays
  document.addEventListener('pointerdown', () => {
    if (unlocked || !AU.size) return; unlocked = true;
    if (clip.src) return;
    const src = `c/${D.au[0]}.mp3`; clip.muted = true; clip.src = src;
    const p = clip.play(); if (p) p.then(() => { if (clip.src.endsWith(src)) clip.pause(); clip.muted = false; }).catch(() => { clip.muted = false; unlocked = false; });
  }, { capture: true });
  function say(t, slow) {
    const k = h32(t);
    if (AU.has(k)) {
      if (hasTTS) speechSynthesis.cancel();
      clip.pause(); clip.muted = false; clip.src = `c/${k}.mp3`;
      clip.defaultPlaybackRate = clip.playbackRate = slow ? 0.7 : 1;
      if ('preservesPitch' in clip) clip.preservesPitch = true; else if ('webkitPreservesPitch' in clip) clip.webkitPreservesPitch = true;
      // only a broken/missing file falls back to the device voice; Abort (user moved on) / NotAllowed (no tap yet) stay quiet
      const p = clip.play(); if (p) p.catch(e => { if (e && e.name === 'NotSupportedError') ttsSay(t, slow); });
      return;
    }
    ttsSay(t, slow);
  }
  function ttsSay(t, slow) {
    if (!hasTTS) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t.replace(/9A\+/g, '9A plus'));
    u.lang = 'nl-NL'; if (nlVoice) u.voice = nlVoice;
    u.rate = slow ? 0.65 : 0.95;
    speechSynthesis.speak(u);
  }
  const voiceWarn = () => (!AU.size && hasTTS && !nlVoice)
    ? `<div class="warn">🔇 Geen Nederlandse stem gevonden. iPhone: Instellingen → Toegankelijkheid → Gesproken materiaal → Stemmen → Nederlands → Claire (Enhanced) of Xander (Enhanced) downloaden.</div>` : '';

  // ---------- xp, toast, confetti ----------
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = msg;
    document.body.appendChild(t); setTimeout(() => t.classList.add('show'), 10);
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 2200);
  }
  function confetti() {
    const c = document.createElement('canvas'); c.className = 'confetti';
    c.width = innerWidth * 2; c.height = innerHeight * 2; document.body.appendChild(c);
    const x = c.getContext('2d'), cols = ['#002fa7', '#ff6a13', '#ffffff', '#002fa7', '#13151b', '#ff6a13'];
    const P = Array.from({ length: 140 }, () => ({ x: c.width / 2, y: c.height * 0.35, vx: (Math.random() - .5) * 30, vy: -Math.random() * 30 - 8, r: Math.random() * 10 + 6, c: cols[Math.random() * cols.length | 0], a: Math.random() * 6 }));
    let f = 0;
    (function tick() {
      x.clearRect(0, 0, c.width, c.height);
      P.forEach(p => { p.vy += 0.9; p.x += p.vx; p.y += p.vy; p.a += 0.2; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); });
      if (++f < 120) requestAnimationFrame(tick); else c.remove();
    })();
  }
  function addXP(n) {
    if (n <= 0) return;
    const t = today(), before = S.days[t] || 0, lv = level().i;
    S.xp += n; S.days[t] = before + n;
    S.gd = S.gd || {}; const gd = (S.gd[t] = S.gd[t] || {}); gd[CUR] = (gd[CUR] || 0) + n;  // XP per game per day
    save();
    const pill = document.getElementById('xppill');
    if (pill) { pill.textContent = `+${n} XP`; pill.classList.remove('pop'); void pill.offsetWidth; pill.classList.add('pop'); }
    if (before < GOAL && before + n >= GOAL) { setTimeout(() => { fanfare(); confetti(); toast(`🔥 Dagdoel gehaald! Streak: ${streak()} ${streak() === 1 ? 'dag' : 'dagen'}`); }, 300); }
    const nl = level();
    if (nl.i > lv) setTimeout(() => toast(`${nl.cur[1]} Nieuw niveau: <b>${nl.cur[2]}</b>! Cara krijgt een ${nl.cur[3]}`), 900);
  }

  // ---------- layout ----------
  function top(title, extra = '') {
    return `<div class="gtop"><a class="back" href="#">← Speel</a><b>${title}</b><span id="xppill" class="xppill"></span>${extra}</div>`;
  }
  const GAMES = [
    { id: 'dehet', e: '🎯', t: 'De of het?', s: '60 seconden, zoveel mogelijk goed', best: () => S.best.dehet ? `record ${S.best.dehet}` : '' },
    { id: 'kaart', e: '🃏', t: 'Woordjes', s: 'Flashcards die terugkomen tot je ze kent', best: () => { const c = ltCounts(); return `${c.due} klaar · ${c.known} gekend`; } },
    { id: 'luister', e: '👂', t: 'Luister', s: 'Hoor een zin, kies wat het betekent', best: () => S.best.luister ? `record ${S.best.luister}/8` : '' },
    { id: 'zeg', e: '✍️', t: 'Schrijf het', s: 'Zie de Engelse zin, typ hem in het Nederlands', best: () => S.best.zeg ? `record ${S.best.zeg}/6` : '' },
    { id: 'bouw', e: '🧩', t: 'Zinnen bouwen', s: 'Woorden in de goede volgorde', best: () => S.best.bouw ? `record ${S.best.bouw}/6` : '' },
    { id: 'getal', e: '🔢', t: 'Getallen', s: 'Getallen, prijzen en hoe laat het is', best: () => S.best.getal ? `record ${S.best.getal}/10` : '' },
    { id: 'ww', e: '⚡', t: 'Werkwoorden', s: 'Owen ___ (slapen) → slaapt', best: () => S.best.ww ? `record ${S.best.ww}/10` : '' },
  ];
  function home() {
    const L = level(), st = streak(), td = S.days[today()] || 0, pct = Math.min(1, td / GOAL);
    app.innerHTML = `
      <div class="hero">
        <div class="cara">${turtle(L.i)}</div>
        <div class="hinfo">
          <div class="mono ck">Cara · niveau ${L.i + 1}/${LEVELS.length}</div>
          <div class="lv">${L.cur[1]} <b>${L.cur[2]}</b></div>
          <div class="bar"><i style="width:${(L.pct * 100).toFixed(0)}%"></i></div>
          <div class="mut sm">${S.xp} XP${L.nx ? ` · nog ${L.nx[0] - S.xp} tot ${L.nx[1]} ${L.nx[3]}` : ' · max!'}</div>
          <div class="today"><span>vandaag</span><div class="tbar2"><i style="width:${(pct * 100).toFixed(0)}%"></i></div><b>${td}/${GOAL}</b></div>
          <div class="streak">🔥 ${st} ${st === 1 ? 'dag' : 'dagen'} ${td >= GOAL ? '· dagdoel ✅' : td ? '· bijna!' : '· speel vandaag!'}</div>
        </div>
      </div>
      <a class="mix" href="#mix"><b>Dagmix →</b><span>van alles een beetje<br>± 5 minuten</span></a>
      <div class="grid">${GAMES.map(g => `<a class="gc" href="#${g.id}"><div class="ge">${g.e}</div><b>${g.t}</b><span>${g.s}</span><em>${g.best()}</em></a>`).join('')}</div>
      <div class="foot"><div class="mut sm" id="sync"></div><button class="btn" id="snd">${S.sound ? '🔊 geluid aan' : '🔇 geluid uit'}</button>${hasTTS && !AU.size ? voiceSel() : ''}
      <span class="mut sm">${D.cards.length} woorden · ${D.nouns.length} de/het · ${D.pairs.length} zinnen, allemaal uit jouw verhalen en quizzen</span></div>`;
    document.getElementById('snd').onclick = () => { S.sound = !S.sound; save(); home(); };
    bindVoiceSel(); syncBadge(); levelUpCheck();
  }

  // ---------- generic multi-round runner ----------
  // A "round game" renders one question at a time; next() advances; finish() shows the result.
  function endScreen(id, title, score, total, extraHtml = '', ratio) {
    const rec = !S.best[id] || score > S.best[id];
    if (rec) { S.best[id] = score; save(); }
    const pct = ratio !== undefined ? ratio : total ? score / total : 0;
    const msg = pct === 1 ? 'Perfect! Echt Nederlands 🇳🇱' : pct >= .75 ? 'Lekker bezig! 💪' : pct >= .5 ? 'Goed zo, volgende keer meer!' : 'Oefening baart kunst 🧀';
    if (pct >= .75) { fanfare(); if (pct === 1) confetti(); }
    app.innerHTML = top(title) + `<div class="card end"><div class="endscore">${score}${total ? `<span>/${total}</span>` : ''}</div>
      <div class="endmsg">${msg}</div>${rec && score > 0 ? '<div class="rec">🏆 Nieuw record!</div>' : ''}${extraHtml}
      <div class="row2"><a class="btn big" href="#">Klaar</a><button class="btn big on" id="again">Nog een keer</button></div></div>`;
    document.getElementById('again').onclick = () => (id === 'getal' && S.numMode) ? getal(10, null, S.numMode) : route(true);
    levelUpCheck();
  }

  // ---------- 🎯 De of het ----------
  function nounTip(n) {
    if (/(tje|je|pje|kje)$/.test(n.w) && n.a === 'het') return 'Verkleinwoord op -je → altijd <b>het</b>.';
    if (/(ing|heid|teit|tie)$/.test(n.w) && n.a === 'de') return `-${n.w.match(/(ing|heid|teit|tie)$/)[1]} → altijd <b>de</b>.`;
    const tail = D.nouns.filter(m => m.w !== n.w && m.a === n.a && m.w.length >= 3 && n.w.length - m.w.length >= 3 && n.w.endsWith(m.w)).sort((a, b) => b.w.length - a.w.length)[0];
    if (tail) return `Samenstelling: het laatste deel beslist → <b>${tail.a} ${tail.w}</b>, dus <b>${n.a} ${n.w}</b>.`;
    if (/^(ge|be|ver)/.test(n.w) && n.a === 'het') return 'Woorden op ge-/be-/ver- zijn vaak <b>het</b>.';
    return '';
  }
  function dehet() {
    CUR = 'dehet';
    const T = 'De of het?';
    app.innerHTML = top(T) + `<div class="card center"><div class="ge big">🎯</div><p>60 seconden. Tik <b>DE</b> of <b>HET</b>.<br><span class="mut sm">5 goed op rij = combo ×2, 10 = ×3…</span></p>
      <button class="btn big on" id="go">Start</button></div>`;
    document.getElementById('go').onclick = run;
    function run() {
      const deck = shuffle(D.nouns); let i = 0, score = 0, combo = 0, right = 0, misses = [], left = 60, lock = false;
      app.innerHTML = top(T, `<span class="clock" id="clk">60</span>`) + `<div class="rush">
        <div class="tbar"><i id="tb"></i></div>
        <div class="word" id="w"></div><div class="mut" id="en"></div>
        <div class="two"><button class="choice" data-a="de">DE</button><button class="choice" data-a="het">HET</button></div>
        <div class="fb" id="fb"></div>
        <div class="mut sm">score <b id="sc">0</b> · combo <b id="cb">×1</b></div></div>`;
      const W = document.getElementById('w'), EN = document.getElementById('en'), FB = document.getElementById('fb');
      const show = () => { const n = deck[i % deck.length]; W.textContent = n.w; EN.textContent = n.en || ''; };
      show();
      const timer = setInterval(() => {
        left--; document.getElementById('clk').textContent = left;
        document.getElementById('tb').style.width = (left / 60 * 100) + '%';
        if (left <= 0) { clearInterval(timer); finish(); }
      }, 1000);
      app.querySelectorAll('.choice').forEach(b => b.onclick = () => {
        if (lock || left <= 0) return;
        const n = deck[i % deck.length], ok = b.dataset.a === n.a;
        if (ok) {
          combo++; right++; const mult = 1 + Math.floor(combo / 5); score += 10 * mult; good();
          b.classList.add('ok'); FB.innerHTML = `<span class="g">✓ ${n.a} ${n.w}</span>`;
          setTimeout(() => b.classList.remove('ok'), 180); i++; show();
        } else {
          combo = 0; bad(); b.classList.add('no'); misses.push(n); lock = true;
          FB.innerHTML = `<span class="r">✗ <b>${n.a} ${n.w}</b></span><div class="tip">${nounTip(n)}</div>`;
          say(`${n.a} ${n.w}`);
          setTimeout(() => { b.classList.remove('no'); lock = false; i++; show(); }, 1300);
        }
        document.getElementById('sc').textContent = score;
        document.getElementById('cb').textContent = '×' + (1 + Math.floor(combo / 5));
      });
      function finish() {
        addXP(Math.floor(right / 2));  // Bo: toned down, 1 XP per 2 right
        const uniq = [...new Map(misses.map(m => [m.w, m])).values()];
        endScreen('dehet', T, score, 0, `<div class="mut">${right} goed · ${misses.length} fout</div>` +
          (uniq.length ? `<div class="miss"><b>Nog even oefenen:</b>${uniq.map(m => `<div><b>${m.a}</b> ${m.w}${m.en ? ` <span class="mut">· ${esc(m.en)}</span>` : ''}</div>`).join('')}</div>` : ''), right / Math.max(1, right + misses.length));
      }
    }
  }

  // ---------- 🃏 Woordjes (Leitner) ----------
  const BOXDAYS = [0, 1, 2, 4, 8, 16];
  function ltCounts() {
    const t = today(); let due = 0, known = 0, fresh = 0;
    D.cards.forEach(c => { const s = S.lt[c.id]; if (!s) fresh++; else { if (s.due <= t) due++; if (s.b >= 4) known++; } });
    return { due: due + Math.min(fresh, 10), known, fresh };
  }
  // ---------- typed-answer checking (lenient: Bo's focus is understanding, not spelling) ----------
  function lev(a, b) {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  const ART = { nl: /^(de|het|een)\s+/, en: /^(to|the|a|an)\s+/ };
  function variants(target, lang) {
    return target.replace(/\([^)]*\)/g, ' ').split(/[,;/]|\s+or\s+|\s+of\s+/).map(norm).filter(Boolean)
      .map(v => ({ full: v, core: v.replace(ART[lang], '') }));
  }
  function judge(typed, target, lang) {
    const t = norm(typed), tc = t.replace(ART[lang], ''), vs = variants(target, lang);
    for (const v of vs) {
      if (t === v.full || (lang === 'en' && tc === v.core)) return { v: 'ok' };
      if (lang === 'nl' && tc === v.core) {
        const art = (v.full.match(ART.nl) || [])[1];
        return art ? { v: 'close', note: t === tc ? `Vergeet het lidwoord niet: <b>${art} ${v.core}</b>` : `Let op het lidwoord: <b>${art} ${v.core}</b>` } : { v: 'ok' };
      }
    }
    for (const v of vs) {
      const dd = lev(tc, v.core), lim = v.core.length <= 4 ? 1 : v.core.length <= 9 ? 2 : 3;
      if (dd <= lim) return { v: 'close', note: `Spelling: <b>${esc(target)}</b>` };
      if (lang === 'en' && v.core.length >= 4 && tc.length >= 4 && (tc.includes(v.core) || v.core.includes(tc))) return { v: 'close', note: `Precies: <b>${esc(target)}</b>` };
    }
    return { v: 'no' };
  }

  function kaart() {
    CUR = 'kaart';
    const T = 'Woordjes', t = today();
    const due = D.cards.filter(c => S.lt[c.id] && S.lt[c.id].due <= t).sort((a, b) => S.lt[a.id].b - S.lt[b.id].b);
    const fresh = shuffle(D.cards.filter(c => !S.lt[c.id]));
    let queue = due.slice(0, 12).concat(fresh.slice(0, Math.max(4, 12 - due.length))).slice(0, 15);
    queue = shuffle(queue);
    if (!queue.length) { app.innerHTML = top(T) + `<div class="card center"><div class="ge big">🎉</div><p>Alles herhaald voor vandaag!</p></div>`; return; }
    let i = 0, knew = 0; const seenWrong = new Set();
    const total = queue.length;
    function grade(c, ok) {  // Leitner update; ok = knew it
      if (ok) {
        const s = S.lt[c.id] || { b: 0 };
        if (!seenWrong.has(c.id)) { s.b = Math.min(5, s.b + 1); knew++; addXP(5); } else addXP(2);
        s.due = addDays(BOXDAYS[s.b]); s.u = Date.now(); S.lt[c.id] = s;
      } else {
        S.lt[c.id] = { b: 1, due: t, u: Date.now(), m: ((S.lt[c.id] || {}).m || 0) + 1 }; seenWrong.add(c.id); queue.push(c);
      }
      save();
    }
    function show() {
      if (i >= queue.length) { addXP(0); return endScreen('kaartx', T, knew, total, `<div class="mut">Kaartjes die je nog niet wist komen morgen terug.</div>`); }
      const c = queue[i], front = S.dir === 'nl' ? c.nl : c.en, back = S.dir === 'nl' ? c.en : c.nl;
      const box = (S.lt[c.id] || {}).b || 0, typing = S.mode === 'type';
      const q = S.dir === 'nl' ? 'Wat betekent dit in het Engels?' : 'Hoe zeg je dit in het Nederlands?';
      const cardHTML = `<div class="mut sm center">kaart ${i + 1}/${queue.length} · gekend ${'●'.repeat(box)}${'○'.repeat(5 - box)}</div>
        <div class="flip" id="fl"><div class="face">${esc(front)}${S.dir === 'nl' ? '<button class="spk" id="spk">🔊</button>' : ''}</div>
        <div class="back" id="bk">${esc(back)}${S.dir === 'en' ? '<button class="spk" id="spk2">🔊</button>' : ''}</div>
        <div class="mut sm" id="hint">${q} ${typing ? 'Typ je antwoord hieronder ⌨️' : 'Bedenk het (of zeg het hardop), tik dan op de kaart 👆'}</div></div>`;
      // typing mode keeps ONE input alive across cards so the phone keyboard never closes
      const keep = typing && document.getElementById('ktf') && document.getElementById('kc');
      if (keep) document.getElementById('kc').innerHTML = cardHTML;
      else app.innerHTML = top(T, `<button class="btn sm" id="mode">${typing ? '✍️ typen' : '👆 omdraaien'}</button><button class="btn sm" id="dir">⇄ ${S.dir === 'nl' ? 'NL→EN' : 'EN→NL'}</button>`) + `<div id="kc">${cardHTML}</div>
        ${typing ? `<form id="ktf" class="tf" autocomplete="off"><input id="ti" enterkeyhint="go" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn big on" id="kbtn">Check</button></form>
          <div class="center"><button type="button" class="btn sm" id="idk">🤷 weet ik niet</button></div><div class="fb" id="fb"></div>` : `
        <div class="mut sm center hide" id="ask">Wist je het? Eerlijk zijn 😇 Niet gekend = komt vandaag terug, gekend = later pas weer.</div><div class="row2 hide" id="ans"><button class="btn big no" id="n">😬 Nog niet</button><button class="btn big ok" id="y">✅ Wist ik</button></div>`}${voiceWarn()}`;
      document.getElementById('dir').onclick = () => { S.dir = S.dir === 'nl' ? 'en' : 'nl'; save(); app.innerHTML = ''; show(); };
      document.getElementById('mode').onclick = () => { S.mode = typing ? 'flip' : 'type'; save(); app.innerHTML = ''; show(); };
      if (S.dir === 'nl') { setTimeout(() => say(c.nl), 150); document.getElementById('spk').onclick = e => { e.stopPropagation(); say(c.nl); }; }
      const fl = document.getElementById('fl');
      const reveal = () => {
        fl.classList.add('open'); document.getElementById('hint').textContent = '';
        if (S.dir === 'en') { say(c.nl); document.getElementById('spk2').onclick = e => { e.stopPropagation(); say(c.nl); }; }
      };
      if (!typing) {
        fl.onclick = () => {
          if (fl.classList.contains('open')) return;
          reveal(); document.getElementById('ans').classList.remove('hide'); document.getElementById('ask').classList.remove('hide');
        };
        document.getElementById('y').onclick = () => { grade(c, true); good(); i++; show(); };
        document.getElementById('n').onclick = () => { grade(c, false); i++; show(); };
        return;
      }
      const ti = document.getElementById('ti'), FB = document.getElementById('fb'), KB = document.getElementById('kbtn'), IDK = document.getElementById('idk');
      // buttons must not steal focus from the input (that's what drops the keyboard on iOS)
      [KB, IDK, document.getElementById('mode'), document.getElementById('dir')].forEach(el => el.onpointerdown = e => e.preventDefault());
      ti.value = ''; ti.lang = S.dir === 'nl' ? 'en' : 'nl';
      ti.placeholder = S.dir === 'nl' ? 'in het Engels…' : 'in het Nederlands…';
      KB.textContent = 'Check'; IDK.classList.remove('hide'); FB.innerHTML = '';
      if (document.activeElement !== ti) ti.focus();
      if (!keep) setTimeout(() => ti.focus(), 50);
      let answered = false, go = null;
      function finish(res, typed) {
        answered = true; reveal();
        IDK.classList.add('hide');
        let ok = res.v !== 'no';
        const head = res.v === 'ok' ? '<span class="g">✓ Goed!</span>' : res.v === 'close' ? `<span class="g">✓ Bijna goed</span><div class="tip">${res.note}</div>`
          : typed ? `<span class="r">✗ Niet helemaal</span><div class="tip">jij: “${esc(typed)}” · goed: <b>${esc(back)}</b></div>` : `<span class="r">Geen probleem, nu weet je het 🙂</span>`;
        FB.innerHTML = head + (res.v === 'no' && typed ? '<div class="row2"><button type="button" class="btn" id="ovr">🙋 Ik had het goed</button></div>' : '');
        if (ok) good(); else bad();
        ti.value = ''; ti.placeholder = '↵ Enter = volgende kaart'; KB.textContent = 'Volgende →';
        go = () => { grade(c, ok); i++; show(); };
        const ov = document.getElementById('ovr');
        if (ov) { ov.onpointerdown = e => e.preventDefault(); ov.onclick = () => { ok = true; go(); }; }
        ti.focus();
      }
      document.getElementById('ktf').onsubmit = e => {
        e.preventDefault();
        if (answered) return go();
        const typed = ti.value.trim(); if (!typed) return;
        finish(judge(typed, back, S.dir === 'nl' ? 'en' : 'nl'), typed);
      };
      IDK.onclick = () => { if (!answered) finish({ v: 'no' }, ''); };
    }
    show();
  }

  // ---------- 👂 Luister ----------
  function luister(n = 8, onDone) {
    CUR = 'luister';
    const T = 'Luister', pool = D.pairs.filter(p => words(p.nl).length >= 4 && words(p.nl).length <= 13);
    const qs = pick(pool, n); let i = 0, score = 0;
    function show() {
      if (i >= qs.length) { addXP(0); return onDone ? onDone(score) : endScreen('luister', T, score, qs.length); }
      const q = qs[i], len = words(q.en).length;
      const others = shuffle(pool.filter(p => p !== q && Math.abs(words(p.en).length - len) <= 4)).slice(0, 2).map(p => p.en);
      const opts = shuffle([q.en, ...others]);
      app.innerHTML = top(T) + `<div class="mut sm center">${i + 1}/${qs.length} · luister en kies</div>
        <div class="card center"><button class="play" id="pl">▶️</button><div><button class="btn" id="slow">🐢 langzaam</button> <button class="btn" id="peek">👀 lees mee</button></div>
        <div class="nl hide" id="nl">${esc(q.nl)}</div></div>
        <div class="opts">${opts.map((o, k) => `<button class="opt" data-k="${k}">${esc(o)}</button>`).join('')}</div>${voiceWarn()}`;
      const nlEl = document.getElementById('nl');
      if (!hasTTS || !nlVoice) nlEl.classList.remove('hide');
      document.getElementById('pl').onclick = () => say(q.nl);
      document.getElementById('slow').onclick = () => say(q.nl, true);
      let peeked = false;
      document.getElementById('peek').onclick = () => { peeked = true; nlEl.classList.remove('hide'); };
      setTimeout(() => say(q.nl), 250);
      let done = false;
      app.querySelectorAll('.opt').forEach(b => b.onclick = () => {
        if (done) return; done = true;
        const ok = opts[+b.dataset.k] === q.en;
        app.querySelectorAll('.opt').forEach(x => { if (opts[+x.dataset.k] === q.en) x.classList.add('ok'); });
        if (ok) { score++; good(); addXP(peeked ? 1 : 2); } else { bad(); b.classList.add('no'); }
        nlEl.classList.remove('hide');
        app.insertAdjacentHTML('beforeend', `<button class="btn big on next" id="nx">Volgende →</button>`);
        document.getElementById('nx').onclick = () => { i++; show(); };
      });
    }
    show();
  }

  // ---------- 🧩 Zinnen bouwen ----------
  function tilesFor(nl) {
    return words(nl).map((w, k) => {
      let t = w.replace(/^["“„']+|["”'.,!?:;]+$/g, '');
      if (k === 0 && LOWER.has(t.toLowerCase())) t = t.toLowerCase();
      return t;
    }).filter(Boolean);
  }
  function bouw(n = 6, onDone) {
    CUR = 'bouw';
    const T = 'Zinnen bouwen', pool = D.pairs.filter(p => { const l = words(p.nl).length; return l >= 4 && l <= 9 && !/["“:]/.test(p.nl); });
    const qs = pick(pool, n); let i = 0, score = 0;
    function show() {
      if (i >= qs.length) return onDone ? onDone(score) : endScreen('bouw', T, score, qs.length);
      const q = qs[i], target = tilesFor(q.nl);
      let bank = shuffle(target.map((w, k) => ({ w, k })));
      if (bank.every((b, k) => b.w === target[k]) && bank.length > 1) bank = bank.slice(1).concat(bank[0]);
      const line = [];
      app.innerHTML = top(T) + `<div class="mut sm center">${i + 1}/${qs.length} · zet de woorden in de goede volgorde</div>
        <div class="card"><div class="en big">${esc(q.en)}</div></div>
        <div class="line" id="line"></div><div class="bank" id="bank"></div>
        <div class="fb" id="fb"></div><button class="btn big on" id="chk">Check</button>`;
      const L = document.getElementById('line'), B = document.getElementById('bank');
      let locked = false;
      function draw() {
        L.innerHTML = line.map((t, k) => `<button class="tile in" data-from="line" data-k="${k}">${esc(t.w)}</button>`).join('') || '<span class="mut sm">tik of sleep de woorden hierheen…</span>';
        B.innerHTML = bank.map((t, k) => `<button class="tile" data-from="bank" data-k="${k}">${esc(t.w)}</button>`).join('');
        app.querySelectorAll('#line .tile, #bank .tile').forEach(dragify);
      }
      function move(from, k, to, at) {
        const src = from === 'line' ? line : bank, dst = to === 'line' ? line : bank;
        if (src === dst && at > k) at--;
        const [t] = src.splice(k, 1);
        dst.splice(at === undefined ? dst.length : at, 0, t);
        draw();
      }
      const near = (el, x, y, pad) => { const r = el.getBoundingClientRect(); return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad; };
      function insertIndex(x, y) {
        const tiles = [...L.querySelectorAll('.tile')];
        for (let k = 0; k < tiles.length; k++) {
          const r = tiles[k].getBoundingClientRect();
          if (y < r.top || (y <= r.bottom && x < r.left + r.width / 2)) return k;
        }
        return tiles.length;
      }
      function dragify(el) {
        el.addEventListener('pointerdown', e => {
          if (locked || (e.pointerType === 'mouse' && e.button !== 0)) return;
          e.preventDefault();
          const from = el.dataset.from, k = +el.dataset.k, sx = e.clientX, sy = e.clientY;
          const r0 = el.getBoundingClientRect(), ox = sx - r0.left, oy = sy - r0.top;
          let ghost = null, caret = null;
          try { el.setPointerCapture(e.pointerId); } catch (_) { }
          const clearCaret = () => { if (caret) { caret.remove(); caret = null; } };
          const mv = ev => {
            if (!ghost) {
              if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
              ghost = el.cloneNode(true); ghost.classList.add('ghost'); ghost.style.width = r0.width + 'px';
              document.body.appendChild(ghost); el.classList.add('dragging');
            }
            ghost.style.transform = `translate(${ev.clientX - ox}px,${ev.clientY - oy}px) scale(1.08)`;
            clearCaret();
            const over = near(L, ev.clientX, ev.clientY, 28);
            L.classList.toggle('over', over);
            if (over) {
              const idx = insertIndex(ev.clientX, ev.clientY), tiles = [...L.querySelectorAll('.tile')];
              caret = document.createElement('i'); caret.className = 'caret';
              tiles[idx] ? L.insertBefore(caret, tiles[idx]) : L.appendChild(caret);
            }
          };
          const up = ev => {
            el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
            L.classList.remove('over'); clearCaret();
            if (!ghost) { if (ev.type !== 'pointercancel') move(from, k, from === 'line' ? 'bank' : 'line'); return; }
            ghost.remove();
            if (near(L, ev.clientX, ev.clientY, 28)) move(from, k, 'line', insertIndex(ev.clientX, ev.clientY));
            else if (from === 'line') move('line', k, 'bank');
            else draw();
          };
          el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
        });
      }
      draw();
      let tries = 0;
      document.getElementById('chk').onclick = function () {
        if (bank.length) { document.getElementById('fb').innerHTML = '<span class="mut">Gebruik alle woorden 🙂</span>'; return; }
        const ok = line.map(t => t.w.toLowerCase()).join(' ') === target.map(w => w.toLowerCase()).join(' ');
        tries++;
        if (ok) {
          if (tries === 1) score++; good(); addXP(tries === 1 ? 5 : 2); say(q.nl);
          locked = true; L.classList.add('right'); document.getElementById('fb').innerHTML = `<span class="g">✓ ${esc(q.nl)}</span>`;
          this.textContent = 'Volgende →'; this.onclick = () => { i++; show(); };
        } else if (tries === 1) {
          bad(); L.classList.add('shake'); setTimeout(() => L.classList.remove('shake'), 400);
          const firstWrong = line.findIndex((t, k) => t.w.toLowerCase() !== target[k].toLowerCase());
          document.getElementById('fb').innerHTML = `<span class="r">${firstWrong === 0 ? 'Het begin klopt nog niet.' : firstWrong === 1 ? 'Bijna! Het eerste woord is goed.' : `Bijna! De eerste ${firstWrong} woorden zijn goed.`}</span><div class="tip">Tip: in een hoofdzin staat het werkwoord op plek 2.</div>`;
        } else {
          bad(); say(q.nl); locked = true;
          document.getElementById('fb').innerHTML = `<span class="r">Zo moet het:</span><div class="nl">${esc(q.nl)}</div>`;
          this.textContent = 'Volgende →'; this.onclick = () => { i++; show(); };
        }
      };
    }
    show();
  }

  // ---------- ⚡ Werkwoorden ----------
  function stemOf(inf) {
    let s = inf.replace(/en$/, '');
    if (s.length > 2 && s.slice(-1) === s.slice(-2, -1) && !/[aeiou]/.test(s.slice(-1))) s = s.slice(0, -1);
    else if (/[^aeiou][aeiou][^aeiouwj]$/.test(s) && s.length > 2) s = s.slice(0, -1) + s.slice(-2, -1) + s.slice(-1);
    return s.replace(/v$/, 'f').replace(/z$/, 's');
  }
  function ww(n = 10, onDone) {
    CUR = 'ww';
    // balanced across persons (ik / jij / hij-zij / meervoud) so it's not always stam + t
    const grp = v => v.p === 'ik' ? 'ik' : v.p === 'jij' ? 'jij' : ['wij', 'jullie', 'zij', 'zij-mv'].includes(v.p) ? 'mv' : 'hij';
    const G = {}; shuffle(D.verbs).forEach(v => (G[grp(v)] = G[grp(v)] || []).push(v));
    const order = shuffle(Object.keys(G)), qs = [], seen = new Set();
    for (let r = 0; qs.length < n && r < 50; r++) for (const g of order) {
      const v = (G[g] || []).find(x => !seen.has(x.inf + x.q.split(' ').slice(-2).join(' ')));
      if (v && qs.length < n) { seen.add(v.inf + v.q.split(' ').slice(-2).join(' ')); G[g].splice(G[g].indexOf(v), 1); qs.push(v); }
    }
    shuffle(qs);
    const T = 'Werkwoorden'; let i = 0, score = 0;
    function show() {
      if (i >= qs.length) return onDone ? onDone(score) : endScreen('ww', T, score, qs.length);
      const q = qs[i], st = stemOf(q.inf);
      const cands = [q.a, q.inf, st, st + 't', q.a.endsWith('t') ? q.a.slice(0, -1) : q.a + 't'].filter((x, k, a) => x && a.indexOf(x) === k);
      const opts = q.opts ? shuffle(q.opts.length > 3 ? [q.a, ...shuffle(q.opts.filter(o => o !== q.a)).slice(0, 2)] : q.opts) : shuffle([q.a, ...shuffle(cands.slice(1)).slice(0, 2)]);
      app.innerHTML = top(T) + `<div class="mut sm center">${i + 1}/${qs.length}</div>
        <div class="card center"><div class="sent">${esc(q.q).replace('___', '<span class="gap">___</span>')}</div><div class="mut">(${esc(q.inf)})</div></div>
        <div class="opts row">${opts.map(o => `<button class="opt" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div><div class="fb" id="fb"></div>`;
      let done = false;
      app.querySelectorAll('.opt').forEach(b => b.onclick = () => {
        if (done) return; done = true;
        const ok = b.dataset.v === q.a, full = q.q.replace('___', q.a);
        app.querySelectorAll('.opt').forEach(x => { if (x.dataset.v === q.a) x.classList.add('ok'); });
        app.querySelector('.gap').textContent = q.a; app.querySelector('.gap').classList.add(ok ? 'g' : 'r');
        if (ok) { score++; good(); addXP(1); } else { bad(); b.classList.add('no'); }
        let tip = q.tip || '';
        if (q.tip) { }
        else if (/^(wij|we|jullie|zij|ze)\b|\ben\b/i.test(q.q) && q.a === q.inf) tip = 'Meervoud (wij/jullie/zij) = hele werkwoord.';
        else if (q.a === st + 't') tip = `hij/zij/naam → stam + t: ${q.inf} → ${st} → <b>${q.a}</b>`;
        else if (q.a === st && /[td]$/.test(st)) tip = `Stam eindigt al op ${st.slice(-1)} → geen extra t: <b>${q.a}</b>`;
        else if (q.a !== st + 't') tip = `Onregelmatig: ${q.inf} → <b>${q.a}</b>. Gewoon onthouden 🧠`;
        document.getElementById('fb').innerHTML = `${q.en ? `<div class="vtrans">${esc(q.en)}</div>` : ''}<div class="tip">${tip}</div><button class="btn big on next" id="nx">Volgende →</button>`;
        say(full);
        document.getElementById('nx').onclick = () => { i++; show(); };
      });
    }
    show();
  }

  // ---------- ✍️ Schrijf het (was: Zeg het; Bo prefers typing the Dutch sentence) ----------
  const nw = w => norm(w).replace(/ /g, '');
  function wordMatch(a, b) {  // 2 = exact, 1 = small typo, 0 = different
    if (a === b) return 2;
    const l = Math.max(a.length, b.length), d = lev(a, b);
    return (l <= 3 ? false : l <= 6 ? d <= 1 : d <= 2) ? 1 : 0;
  }
  function diffSentence(target, typed) {
    const raw = words(target), tw = raw.map(nw), hw = words(typed).map(nw).filter(Boolean);
    const m = tw.length, n = hw.length, L = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
    for (let a = m - 1; a >= 0; a--) for (let b = n - 1; b >= 0; b--)
      L[a][b] = wordMatch(tw[a], hw[b]) ? 1 + L[a + 1][b + 1] : Math.max(L[a + 1][b], L[a][b + 1]);
    const res = Array(m).fill(0); let a = 0, b = 0;
    while (a < m && b < n) {
      const s = wordMatch(tw[a], hw[b]);
      if (s && L[a][b] === 1 + L[a + 1][b + 1]) { res[a] = s; a++; b++; }
      else if (L[a + 1][b] >= L[a][b + 1]) a++; else b++;
    }
    let got = 0, tot = 0;
    const html = raw.map((w, k) => {
      const c = w.replace(/^["“„'(]+|["”'.,!?:;)]+$/g, '');
      const name = !tw[k] || (c !== c.toLowerCase() && !LOWER.has(c.toLowerCase()));
      if (name && !res[k]) return `<span class="mut">${esc(w)}</span>`;  // names/numbers: free
      tot++; got += res[k] === 2 ? 1 : res[k] === 1 ? 0.75 : 0;
      return `<span class="${res[k] === 2 ? 'g' : res[k] === 1 ? 'o' : 'r'}">${esc(w)}</span>`;
    }).join(' ');
    return { pct: tot ? got / tot : 1, html };
  }
  function zeg(n = 6, onDone) {
    CUR = 'zeg';
    const T = 'Schrijf het', pool = D.pairs.filter(p => { const l = words(p.nl).length; return l >= 3 && l <= 10 && !/["“:]/.test(p.nl); });
    const qs = pick(pool, n); let i = 0, score = 0;
    function show() {
      if (i >= qs.length) return onDone ? onDone(score) : endScreen('zeg', T, score, qs.length);
      const q = qs[i], tw = words(q.nl); let peeked = false, tries = 0, hintN = 0, done = false;
      app.innerHTML = top(T) + `<div class="mut sm center">${i + 1}/${qs.length} · schrijf dit in het Nederlands</div>
        <div class="card center"><div class="en big">${esc(q.en)}</div></div>
        <form id="tf" class="tf col" autocomplete="off"><textarea id="ti" rows="2" lang="nl" autocapitalize="sentences" autocorrect="off" spellcheck="false" placeholder="in het Nederlands…"></textarea><button class="btn big on" id="chk">Check</button></form>
        <div class="row2" id="helps"><button class="btn" id="hint">💡 hint</button><button class="btn" id="hear">🔊 hoor</button><button class="btn" id="idk">🤷 weet ik niet</button></div>
        <div class="fb" id="fb"></div>`;
      const ti = document.getElementById('ti'), FB = document.getElementById('fb'), F = document.getElementById('tf');
      setTimeout(() => ti.focus(), 50);
      ti.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); F.requestSubmit(); } });
      document.getElementById('hint').onclick = () => { peeked = true; hintN = Math.min(tw.length, hintN + 1); FB.innerHTML = `<div class="tip">${esc(tw.slice(0, hintN).join(' '))} …</div>`; };
      document.getElementById('hear').onclick = () => { peeked = true; say(q.nl); };
      const next = () => { i++; show(); };
      document.getElementById('idk').onclick = () => {
        if (done) return; done = true; ti.disabled = true; F.querySelector('button').classList.add('hide'); document.getElementById('helps').classList.add('hide');
        say(q.nl); FB.innerHTML = `<div class="nl">${esc(q.nl)}</div><button class="btn big on next" id="nx">Volgende →</button>`;
        document.getElementById('nx').onclick = next;
      };
      F.onsubmit = e => {
        e.preventDefault(); if (done) return;
        const typed = ti.value.trim(); if (!typed) return;
        tries++;
        const r = diffSentence(q.nl, typed), p = Math.round(r.pct * 100);
        let verdict;
        if (p >= 85) { verdict = '🎉 Goed!'; good(); if (tries === 1) { score++; addXP(peeked ? 3 : 5); } else addXP(2); }
        else if (p >= 60) { verdict = '👍 Bijna!'; beep([[520, .15]]); if (tries === 1) addXP(1); }
        else { verdict = '🙈 Nog niet'; bad(); }
        const final = p >= 85 || tries >= 2;
        if (final) { done = true; ti.disabled = true; F.querySelector('button').classList.add('hide'); document.getElementById('helps').classList.add('hide'); say(q.nl); }
        FB.innerHTML = `<div class="verdict">${verdict} <b>${p}%</b></div>` +
          (final ? `<div class="nl">${r.html}</div><div class="mut sm">groen = goed · oranje = typfoutje · rood = mist of fout</div>`
                 : `<div class="mut sm">Pas je zin aan en check nog een keer, of bekijk het antwoord.</div>`) +
          `<div class="row2">${final ? '' : '<button class="btn" id="show">👀 antwoord</button>'}<button class="btn big on" id="nx">${final ? 'Volgende →' : 'Overslaan →'}</button></div>`;
        document.getElementById('nx').onclick = next;
        const sh = document.getElementById('show');
        if (sh) sh.onclick = () => { done = true; ti.disabled = true; F.querySelector('button').classList.add('hide'); document.getElementById('helps').classList.add('hide'); say(q.nl);
          FB.innerHTML = `<div class="verdict">${verdict} <b>${p}%</b></div><div class="nl">${r.html}</div><div class="mut sm">groen = goed · oranje = typfoutje · rood = mist of fout</div><button class="btn big on next" id="nx">Volgende →</button>`;
          document.getElementById('nx').onclick = next; };
        if (!final) setTimeout(() => ti.focus(), 50);
      };
    }
    show();
  }

  // ---------- 🔢 Getallen (numbers, prices, telling the time) ----------
  const NU = ['nul', 'een', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien', 'elf', 'twaalf', 'dertien', 'veertien', 'vijftien', 'zestien', 'zeventien', 'achttien', 'negentien'];
  const NT = ['', '', 'twintig', 'dertig', 'veertig', 'vijftig', 'zestig', 'zeventig', 'tachtig', 'negentig'];
  function numw(n) {
    if (n < 20) return NU[n];
    if (n < 100) { const t = n / 10 | 0, u = n % 10; if (!u) return NT[t]; return NU[u] + (/e$/.test(NU[u]) ? 'ën' : 'en') + NT[t]; }
    if (n < 1000) { const h = n / 100 | 0, r = n % 100; return (h > 1 ? NU[h] : '') + 'honderd' + (r ? numw(r) : ''); }
    const k = n / 1000 | 0, r = n % 1000; return (k > 1 ? numw(k) : '') + 'duizend' + (r ? ' ' + numw(r) : '');
  }
  const yearWord = y => (y >= 1100 && y < 2000) ? numw(y / 100 | 0) + 'honderd' + (y % 100 ? numw(y % 100) : '') : numw(y);
  const solo = w => w === 'een' ? 'één' : w;
  const nn = s => norm(s).replace(/[\s-]/g, '');
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  function numTip(n, year) {
    if (year) return 'Jaartallen tot 2000: <b>negentien(honderd) vierenzestig</b>. Daarna gewoon: tweeduizend zesentwintig.';
    if (n >= 1000) return 'Na <b>duizend</b> komt een spatie: drieduizend vijfhonderd.';
    if (n >= 100) return '100 = <b>honderd</b> (zonder een), 200 = tweehonderd. Alles aan elkaar: honderdvijfentwintig.';
    if (n > 20 && n % 10) {
      const u = n % 10;
      return (/e$/.test(NU[u]) ? 'Na twee/drie schrijf je <b>ën</b>: tweeëntwintig. ' : '') + 'Eerst de eenheid, dan het tiental: <b>vier-en-twintig</b> = 4 + 20.' + (n >= 80 && n < 90 ? ' En 80 = <b>tachtig</b> (met een t!).' : '');
    }
    if (n >= 80 && n < 90) return '80 = <b>tachtig</b>, de enige met een extra t vooraan.';
    if (n >= 13 && n < 20) return '13–19 = getal + tien. Let op: <b>der</b>tien, <b>veer</b>tien, ach<b>tt</b>ien.';
    return '';
  }
  // a number item: {n, year?, price?, say, word, shown}
  // numbers come from fixed pools when clips exist (every pooled number has a recording)
  const NP = D.np && AU.size ? D.np : null;
  const pickA = a => a[Math.random() * a.length | 0];
  window.__speak = { h32, hasClip, numItem: l => numItem(l), timeWord: (h, m) => timeWord(h, m) };  // for audio coverage tests
  function numItem(level) {
    const r = Math.random();
    if (level === 0) { const n = rnd(0, 20); return { n, word: solo(numw(n)) }; }
    if (level === 1) { const n = r < .3 ? rnd(2, 9) * 10 : rnd(21, 99); return { n, word: numw(n) }; }
    if (level === 2) { if (r < .5) { const n = NP ? pickA(NP.h) : rnd(101, 999); return { n, word: numw(n) }; }
      const [e, c] = NP ? pickA(NP.p) : [rnd(1, 49), [0, 10, 25, 50, 75, 95, 99][rnd(0, 6)]];
      return { n: e * 100 + c, price: true, word: `${numw(e)} euro${c ? ' ' + numw(c) : ''}`, shown: `€ ${e},${String(c).padStart(2, '0')}` }; }
    if (r < .5) { const y = [rnd(1900, 1999), rnd(2000, 2030), 1964, 1984, 2026][rnd(0, 4)]; return { n: y, year: true, word: yearWord(y), alt: y < 2000 ? numw(y / 100 | 0) + numw(y % 100) : '' }; }
    const n = NP ? pickA(NP.k) : rnd(1000, 9999); return { n, word: numw(n) };
  }
  // time phrases (5-minute steps): kwart over, half, vijf voor half…
  const H = h => solo(numw(((h - 1 + 12) % 12) + 1));
  function timeWord(h, m) {
    const nx = h + 1;
    return { 0: `${H(h)} uur`, 5: `vijf over ${H(h)}`, 10: `tien over ${H(h)}`, 15: `kwart over ${H(h)}`, 20: `tien voor half ${H(nx)}`,
      25: `vijf voor half ${H(nx)}`, 30: `half ${H(nx)}`, 35: `vijf over half ${H(nx)}`, 40: `tien over half ${H(nx)}`,
      45: `kwart voor ${H(nx)}`, 50: `tien voor ${H(nx)}`, 55: `vijf voor ${H(nx)}` }[m];
  }
  function clockSVG(h, m) {
    const ah = ((h % 12) + m / 60) * 30, am = m * 6;
    const ticks = Array.from({ length: 12 }, (_, k) => `<line x1="50" y1="${k % 3 ? 9 : 7}" x2="50" y2="${k % 3 ? 13 : 16}" transform="rotate(${k * 30} 50 50)" class="tk${k % 3 ? '' : ' big'}"/>`).join('');
    return `<svg viewBox="0 0 100 100" class="clock-face"><circle cx="50" cy="50" r="46" class="cf"/>${ticks}
      <line x1="50" y1="50" x2="50" y2="27" transform="rotate(${ah} 50 50)" class="hh"/><line x1="50" y1="50" x2="50" y2="15" transform="rotate(${am} 50 50)" class="mh"/><circle cx="50" cy="50" r="3" class="hub"/></svg>`;
  }
  const pad = n => String(n).padStart(2, '0');
  function parseTime(s) {
    s = s.trim(); let h, m;
    const p = s.match(/^(\d{1,2})\s*[:.,h ]\s*(\d{1,2})$/);
    if (p) { h = +p[1]; m = +p[2]; } else if (/^\d{3,4}$/.test(s)) { h = +s.slice(0, -2); m = +s.slice(-2); } else if (/^\d{1,2}$/.test(s)) { h = +s; m = 0; } else return null;
    return { h, m };
  }
  const NMODES = [['luister', '👂', 'Luister', 'hoor het getal, typ de cijfers'], ['schrijf', '✍️', 'Schrijf', 'zie de cijfers, typ het woord'],
    ['tijd', '🕐', 'Hoe laat?', 'kwart over, half drie, vijf voor half…'], ['alles', '🎲', 'Door elkaar', 'van alles een beetje']];
  function getal(n = 10, onDone, force) {
    CUR = 'getal';
    const T = 'Getallen';
    if (!force) {
      app.innerHTML = top(T) + `<p class="sub">Getallen hoor je overal: bij de kassa, op het perron, bij de crèche. Kies je oefening.</p>
        <div class="opts nmodes">${NMODES.map(([id, e, t, s]) => `<button class="opt" data-m="${id}"><b>${e} ${t}</b><span>${s}</span></button>`).join('')}</div>${voiceWarn()}`;
      app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { S.numMode = b.dataset.m; save(); getal(n, onDone, b.dataset.m); });
      return;
    }
    const kinds = force === 'alles' ? null : force;
    const qs = Array.from({ length: n }, (_, k) => {
      const kind = kinds || ['luister', 'schrijf', 'tijd'][k % 3];
      const level = Math.min(3, Math.floor(k * 4 / n));
      if (kind === 'tijd') { const h = rnd(1, 12), m = rnd(0, 11) * 5; return { kind, h, m, dir: Math.random() < .5 ? 'read' : 'clock' }; }
      const it = numItem(kind === 'schrijf' && level === 2 && Math.random() < .5 ? 1 : level);
      if (kind === 'schrijf' && it.price) return Object.assign(numItem(2), { price: false }, (() => { const x = NP ? pickA(NP.h) : rnd(101, 999); return { n: x, word: numw(x), shown: '' }; })());
      return Object.assign(it, { kind });
    });
    let i = 0, score = 0;
    const T2 = { luister: '👂 luister en typ de cijfers', schrijf: '✍️ schrijf het in het Nederlands', tijd: '🕐 hoe laat is het?' };
    const noSteal = el => { if (el) el.onpointerdown = e => e.preventDefault(); };
    let advance = null;  // set after an answer: Enter / the same button goes to the next question
    function finishQ(ok, close, fbHtml, sayText) {
      const pts = { luister: 1, schrijf: 2, tijd: 1 }[qs[i].kind] || 1;  // Bo's XP rates
      if (ok) { score++; good(); addXP(close ? 1 : pts); } else bad();
      if (sayText) say(sayText);
      advance = () => { advance = null; i++; show(); };
      const ti = document.getElementById('ti'), kb = document.getElementById('kbtn');
      if (ti && document.getElementById('ktf') && !document.getElementById('ktf').classList.contains('hide')) {
        // typed question: keep the keyboard up, the Check button becomes Volgende
        document.getElementById('fb').innerHTML = fbHtml;
        ti.value = ''; ti.placeholder = '↵ volgende'; kb.textContent = 'Volgende →';
        document.getElementById('idk').classList.add('hide');
        ti.focus();
      } else {
        document.getElementById('fb').innerHTML = fbHtml + `<button class="btn big on next" id="nx">Volgende →</button>`;
        const nx = document.getElementById('nx'); nx.onclick = () => advance && advance();
      }
    }
    function show() {
      if (i >= qs.length) return onDone ? onDone(score) : endScreen('getal', T, score, qs.length);
      const q = qs[i];
      const head = `<div class="mut sm center">${i + 1}/${qs.length} · ${T2[q.kind]}</div>`;
      if (q.kind === 'tijd' && q.dir === 'clock') {
        const right = timeWord(q.h, q.m);
        const cands = [timeWord(q.h + 1, q.m), timeWord(q.h, (q.m + 30) % 60), timeWord(q.h - 1, q.m), timeWord(q.h, (60 - q.m) % 60)].filter((x, k, a) => x !== right && a.indexOf(x) === k);
        const opts = shuffle([right, ...shuffle(cands).slice(0, 2)]);
        app.innerHTML = top(T) + head + `<div class="clockwrap">${clockSVG(q.h, q.m)}<div class="digi">${q.h}:${pad(q.m)}</div></div>
          <div class="opts">${opts.map(o => `<button class="opt big" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div><div class="fb" id="fb"></div>`;
        let done = false;
        app.querySelectorAll('.opt').forEach(b => b.onclick = () => {
          if (done) return; done = true; const ok = b.dataset.v === right;
          app.querySelectorAll('.opt').forEach(x => { if (x.dataset.v === right) x.classList.add('ok'); }); if (!ok) b.classList.add('no');
          finishQ(ok, false, `<div class="tip">${q.m >= 20 && q.m <= 40 ? `Nederlanders tellen naar het <b>halve</b> uur: ${q.h}:30 = half ${H(q.h + 1)}.` : q.m === 15 || q.m === 45 ? 'kwart over / kwart voor = :15 / :45' : 'over = na het uur, voor = vóór het volgende uur'}</div>`, right);
        });
        return;
      }
      const isTime = q.kind === 'tijd', listen = q.kind === 'luister';
      const im = listen || isTime ? 'decimal' : 'text';
      const prompt = isTime ? `<div class="sent">${esc(timeWord(q.h, q.m))}</div>`
        : listen ? `<button class="play" id="pl">▶</button><div><button class="btn" id="slow">🐢 langzaam</button> <button class="btn" id="peek">👀 lees mee</button></div><div class="nl hide" id="nlw">${esc(q.word)}</div>`
        : `<div class="bignum">${q.shown || q.n}</div>${q.year ? '<div class="mut sm">(een jaartal)</div>' : ''}`;
      const qHTML = head + `<div class="card center">${prompt}</div>`;
      let ti = document.getElementById('ti');
      if (ti && ti.getAttribute('inputmode') === im && document.getElementById('gq')) {
        document.getElementById('gq').innerHTML = qHTML;   // same input stays → keyboard stays up
        document.getElementById('fb').innerHTML = '';
      } else {
        app.innerHTML = top(T) + `<div id="gq">${qHTML}</div>
          <form id="ktf" class="tf" autocomplete="off"><input id="ti" inputmode="${im}" enterkeyhint="go" lang="nl" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn big on" id="kbtn">Check</button></form>
          <div class="center"><button type="button" class="btn sm" id="idk">🤷 weet ik niet</button></div><div class="fb" id="fb"></div>${listen ? voiceWarn() : ''}`;
        ti = document.getElementById('ti');
      }
      ti.value = ''; ti.placeholder = isTime ? 'bijv. 2,25' : listen ? (q.price ? 'bijv. 3,50' : 'cijfers…') : 'in woorden…';
      const kb = document.getElementById('kbtn'), idk = document.getElementById('idk');
      kb.textContent = 'Check'; idk.classList.remove('hide');
      [kb, idk, document.getElementById('pl'), document.getElementById('slow'), document.getElementById('peek')].forEach(noSteal);
      ti.focus(); setTimeout(() => { if (document.activeElement !== ti) ti.focus(); }, 60);
      const spoken = isTime ? timeWord(q.h, q.m) : q.price ? q.word : String(q.n);
      if (listen) {
        if (!hasClip(spoken) && (!hasTTS || !nlVoice)) document.getElementById('nlw').classList.remove('hide');
        setTimeout(() => say(spoken), 250);
        document.getElementById('pl').onclick = () => say(spoken);
        document.getElementById('slow').onclick = () => say(spoken, true);
        document.getElementById('peek').onclick = () => document.getElementById('nlw').classList.remove('hide');
      }
      if (isTime) setTimeout(() => say(spoken), 250);
      let done = false;
      const answerLine = isTime ? `${timeWord(q.h, q.m)} = <b>${q.h}:${pad(q.m)}</b> (of ${q.h + 12}:${pad(q.m)})`
        : `${q.shown || q.n} = <b>${esc(q.word)}</b>${q.alt ? ` <span class="mut">(of: ${esc(q.alt)})</span>` : ''}`;
      const tip = isTime ? (q.m >= 20 && q.m <= 40 ? `“half ${H(q.h + 1)}” = ${q.h}:30, dus een half uur vóór ${H(q.h + 1)}.` : '') : numTip(q.n % (q.price ? 100 : 1e9) || q.n, q.year);
      idk.onclick = () => { if (done) return; done = true; finishQ(false, false, `<div class="nl">${answerLine}</div><div class="tip">${tip}</div>`, spoken); };
      document.getElementById('ktf').onsubmit = e => {
        e.preventDefault();
        if (done) { if (advance) advance(); return; }
        const typed = ti.value.trim(); if (!typed) return;
        done = true; let ok = false, close = false;
        if (isTime) { const t = parseTime(typed); ok = !!t && t.m === q.m && t.h % 12 === q.h % 12; }
        else if (listen) { const v = q.price ? Math.round(parseFloat(typed.replace(/[^\d,.]/g, '').replace(',', '.')) * 100) : parseInt(typed.replace(/\D/g, ''), 10); ok = v === q.n; }
        else {
          const t = nn(typed), targets = [q.word, q.alt].filter(Boolean).map(nn);
          ok = targets.includes(t);
          if (!ok && targets.some(x => lev(t, x) <= (x.length > 12 ? 2 : 1))) { ok = true; close = true; }
        }
        const headl = ok ? (close ? '<span class="g">✓ Bijna goed, let op de spelling</span>' : '<span class="g">✓ Goed!</span>') : `<span class="r">✗ jij: “${esc(typed)}”</span>`;
        finishQ(ok, close, `${headl}<div class="nl">${answerLine}</div>${tip ? `<div class="tip">${tip}</div>` : ''}`, spoken);
      };
    }
    show();
  }

  // ---------- 🎲 Dagmix ----------
  function mix() {
    let total = 0, got = 0;
    const steps = [
      cb => luister(3, s => { got += s; total += 3; cb(); }),
      cb => ww(3, s => { got += s; total += 3; cb(); }),
      cb => bouw(2, s => { got += s; total += 2; cb(); }),
      cb => zeg(2, s => { got += s; total += 2; cb(); }),
      cb => getal(3, s => { got += s; total += 3; cb(); }, 'alles'),
    ];
    let k = 0;
    const next = () => { if (k < steps.length) steps[k++](next); else endScreen('mix', 'Dagmix', got, total); };
    next();
  }


  // ---------- 📈 Voortgang (its own page, voortgang.html, sets window.TT_VIEW) ----------
  const MON = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  const nlDay = d => `${Number(d.slice(8))} ${MON[Number(d.slice(5, 7)) - 1]}`;
  function stats() {
    const t = today(), L = level(), st = streak();
    const ds = [...new Set(Object.keys(S.days).filter(d => S.days[d] > 0).concat(Object.keys(S.pd || {})))].sort();
    let longest = 0, run = 0, prev = null;
    ds.forEach(d => { const x = new Date(d + 'T12:00'); run = prev && (x - prev) < 36 * 3600e3 ? run + 1 : 1; longest = Math.max(longest, run); prev = x; });
    const goalDays = ds.filter(d => S.days[d] >= GOAL).length;
    // XP per day, last 30 days
    const N = 30, days = []; for (let k = N - 1; k >= 0; k--) days.push(addDays(-k));
    const vals = days.map(d => S.days[d] || 0), mx = Math.max(GOAL * 1.25, ...vals);
    const W = 360, H = 150, bw = W / N, y = v => H - v / mx * H;
    const bars = days.map((d, k) => vals[k] ? `<rect x="${(k * bw + 1.5).toFixed(1)}" y="${y(vals[k]).toFixed(1)}" width="${(bw - 3).toFixed(1)}" height="${(H - y(vals[k])).toFixed(1)}" class="${d === t ? 'bt' : vals[k] >= GOAL ? 'bg' : 'bb'}"/>`
      : `<rect x="${(k * bw + 1.5).toFixed(1)}" y="${H - 2}" width="${(bw - 3).toFixed(1)}" height="2" class="b0"/>`).join('');
    const labs = [0, 10, 20, 29].map(k => `<text x="${(k * bw + bw / 2).toFixed(1)}" y="${H + 16}" text-anchor="${k === 29 ? 'end' : k ? 'middle' : 'start'}" class="dl">${k === 29 ? 'vandaag' : nlDay(days[k])}</text>`).join('');
    const chart = `<svg class="xpchart" viewBox="0 0 ${W} ${H + 20}"><line x1="0" x2="${W}" y1="${y(GOAL)}" y2="${y(GOAL)}" class="gl"/>
      <text x="0" y="${y(GOAL) - 5}" class="glt">doel ${GOAL}</text>${bars}<line x1="0" x2="${W}" y1="${H}" y2="${H}" class="ax"/>${labs}</svg>`;
    const last30 = vals.reduce((a, b) => a + b, 0), active30 = vals.filter(v => v > 0).length;
    // words: Leitner boxes
    const bx = [0, 0, 0, 0, 0, 0]; let due = 0;
    D.cards.forEach(c => { const s = S.lt[c.id]; if (!s) return; bx[Math.min(5, s.b || 0)]++; if (s.due <= t) due++; });
    const seen = bx.reduce((a, b) => a + b, 0), fresh = D.cards.length - seen;
    const seg = [['gekend', bx[4] + bx[5], 'k'], ['bijna', bx[3], 'n'], ['aan het leren', bx[0] + bx[1] + bx[2], 'l'], ['nog niet gezien', fresh, 'f']];
    const tot = D.cards.length || 1;
    const segBar = `<div class="wbar">${seg.map(([n, v, c]) => v ? `<i class="w${c}" style="flex:${v}"></i>` : '').join('')}</div>
      <div class="wleg">${seg.map(([n, v, c]) => `<div><span class="dot w${c}"></span><b>${v}</b> ${n}</div>`).join('')}</div>`;
    // hardest words (misses are tracked from now on)
    const hard = D.cards.filter(c => (S.lt[c.id] || {}).m).sort((a, b) => S.lt[b.id].m - S.lt[a.id].m || (S.lt[b.id].u || 0) - (S.lt[a.id].u || 0)).slice(0, 8);
    const hardHTML = hard.length ? `<div class="hard">${hard.map(c => `<div><b>${esc(c.nl)}</b><span>${esc(c.en)}</span><em>${S.lt[c.id].m}× fout</em></div>`).join('')}</div>`
      : `<p class="mut sm">Nog niks. Woorden die je fout hebt in Woordjes komen hier te staan, met de lastigste bovenaan.</p>`;
    // per game: XP today / last 30 days + record
    const gsum = id => days.reduce((a, d) => a + (((S.gd || {})[d] || {})[id] || 0), 0);
    const gtoday = id => ((S.gd || {})[t] || {})[id] || 0;
    const tracked = Object.keys(S.gd || {}).sort()[0];
    const games = GAMES.map(g => `<div class="grow"><span class="ge">${g.e}</span><b>${g.t}</b><span class="gx">${gtoday(g.id) ? `+${gtoday(g.id)} vandaag` : ''}</span><span class="gx2">${gsum(g.id)} XP</span><em>${g.id === 'kaart' ? '' : g.best()}</em></div>`).join('');
    app.innerHTML = `
      <div class="vhero">
        <div class="cara">${turtle(L.i)}</div>
        <div class="mono vk">Totaal</div>
        <div class="vbig">${S.xp}<span> XP</span></div>
        <div class="lv">${L.cur[1]} ${L.cur[2]}</div>
        <div class="bar"><i style="width:${(L.pct * 100).toFixed(0)}%"></i></div>
        <div class="mut sm">${L.nx ? `nog ${L.nx[0] - S.xp} XP tot ${L.nx[1]} ${L.nx[2]}` : 'hoogste niveau!'}</div>
        <div class="vstats">
          <div><b>${st}</b><span>🔥 streak</span></div><div><b>${longest}</b><span>langste</span></div>
          <div><b>${ds.length}</b><span>dagen geoefend</span></div><div><b>${goalDays}</b><span>× dagdoel</span></div>
        </div>
      </div>
      <h2 class="vh">Cara's uitrusting</h2>
      <div class="vsub">${L.i + 1} van ${LEVELS.length} · elk niveau een nieuw item, en elk niveau is verder weg</div>
      <div class="gear">${LEVELS.map((l, k) => k <= L.i ? `<div class="gi on"><span>${l[1]}</span><b>${l[3]}</b><em>${l[2]}</em></div>`
        : `<div class="gi"><span>🔒</span><b>${k === L.i + 1 ? l[3] : '???'}</b><em>${l[0]} XP</em></div>`).join('')}</div>
      <h2 class="vh">XP per dag</h2>
      <div class="vsub">${last30} XP in 30 dagen · ${active30} dagen actief · <span style="color:var(--acc)">■</span> dagdoel gehaald</div>
      ${chart}
      <h2 class="vh">Woordjes</h2>
      <div class="vsub">${seen} van ${D.cards.length} gezien · ${due} klaar om te herhalen</div>
      ${segBar}
      <h2 class="vh">Nog lastig</h2>
      ${hardHTML}
      <h2 class="vh">Per spel</h2>
      <div class="vsub">XP in 30 dagen${tracked ? ` (bijgehouden sinds ${nlDay(tracked)})` : ' (wordt bijgehouden vanaf je volgende spel)'} · records</div>
      <div class="games">${games}</div>
      <p class="foot2 mut sm">${window.TT_ELO ? `Chat-quiz Elo: ${esc(window.TT_ELO)} (gestopt op 15 dec)<br>` : ''}<span id="sync"></span></p>
      <a class="mix" href="speel.html"><b>Speel →</b><span>naar de spelletjes</span></a>`;
    syncBadge();
  }

  // ---------- router ----------
  const R = { dehet, kaart, luister: () => luister(), bouw: () => bouw(), ww: () => ww(), zeg: () => zeg(), getal: () => getal(), mix };
  function route() {
    if (window.TT_VIEW === 'voortgang') return stats();
    if (hasTTS) speechSynthesis.cancel();
    const h = location.hash.slice(1);
    window.scrollTo(0, 0);
    (R[h] || home)();
  }
  if (window.TT_VIEW !== 'voortgang') window.addEventListener('hashchange', route);
  route();

  // ---------- cloud sync (only when the page was built with it; otherwise this device only) ----------
  (async () => {
    if (!window.claude || !window.claude.use) { syncBadge(); return; }
    try {
      DOC = (await window.claude.use('db')).doc('speel/v2');
      syncBadge();
      DOC.onSnapshot(snap => {
        if (!snap.exists) { push(); return; }               // first time: upload what this phone has
        const r = snap.data() || {}, before = canon(S);
        S = merge(S, r); saveLocal();
        synced = true; syncBadge();
        if (canon(S) !== canon(r)) push();                  // the cloud is missing something from this device
        if (canon(S) !== before && !location.hash.slice(1)) route();  // refresh the hub numbers
      }, () => { DOC = null; syncBadge(); });
    } catch (e) { DOC = null; syncBadge(); }
  })();
})();
