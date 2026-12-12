/* Taaltje · Speel — small Dutch games built from Bo's own stories and quiz questions.
   Data: window.TT = {nouns, cards, pairs, verbs, names}. Progress lives in localStorage ('tt-speel'). */
(() => {
  const D = window.TT || { nouns: [], cards: [], pairs: [], verbs: [], names: [] };
  // words seen in lower case somewhere: those may be lower-cased when they start a sentence (others are names)
  const LOWER = new Set();
  D.pairs.forEach(p => p.nl.split(/\s+/).forEach(w => { w = w.replace(/^["“„'(]+|["”'.,!?:;)]+$/g, ''); if (w && w === w.toLowerCase()) LOWER.add(w); }));
  const app = document.getElementById('app');
  const K = 'tt-speel';
  let S = {};
  try { S = JSON.parse(localStorage.getItem(K) || '{}'); } catch (e) { S = {}; }
  S.xp = S.xp || 0; S.days = S.days || {}; S.best = S.best || {}; S.lt = S.lt || {};
  if (S.sound === undefined) S.sound = true;
  if (!S.dir) S.dir = 'nl';
  if (!S.mode) S.mode = 'type';
  const save = () => localStorage.setItem(K, JSON.stringify(S));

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
  const LEVELS = [[0, '🥚', 'Ei'], [100, '🐣', 'Kuiken'], [300, '🦆', 'Eend'], [700, '🐄', 'Koe'], [1300, '🌷', 'Tulp'],
    [2200, '🚲', 'Bakfiets'], [3500, '🧀', 'Goudse kaas'], [5500, '🌬️', 'Windmolen'], [8000, '👑', 'Koning']];
  function level(xp = S.xp) {
    let i = 0; LEVELS.forEach((l, j) => { if (xp >= l[0]) i = j; });
    const cur = LEVELS[i], nx = LEVELS[i + 1];
    return { i, cur, nx, pct: nx ? (xp - cur[0]) / (nx[0] - cur[0]) : 1 };
  }
  function streak() {
    let n = 0; const d = new Date();
    if (!S.days[today()]) d.setDate(d.getDate() - 1);
    while (S.days[fmt(d)] > 0) { n++; d.setDate(d.getDate() - 1); }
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

  let nlVoice = null;
  const hasTTS = 'speechSynthesis' in window;
  function pickVoice() {
    const vs = speechSynthesis.getVoices();
    nlVoice = vs.find(v => /^nl[-_]NL/i.test(v.lang) && /xander|claire|ellen|fenna|google|premium|enhanced/i.test(v.name))
      || vs.find(v => /^nl[-_]NL/i.test(v.lang)) || vs.find(v => /^nl/i.test(v.lang)) || null;
  }
  if (hasTTS) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function say(t, slow) {
    if (!hasTTS) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t.replace(/9A\+/g, '9A plus'));
    u.lang = 'nl-NL'; if (nlVoice) u.voice = nlVoice;
    u.rate = slow ? 0.65 : 0.95;
    speechSynthesis.speak(u);
  }
  const voiceWarn = () => (hasTTS && !nlVoice)
    ? `<div class="warn">🔇 Geen Nederlandse stem gevonden. iPhone: Instellingen → Toegankelijkheid → Gesproken materiaal → Stemmen → Nederlands (Xander of Claire downloaden).</div>` : '';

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
    S.xp += n; S.days[t] = before + n; save();
    const pill = document.getElementById('xppill');
    if (pill) { pill.textContent = `+${n} XP`; pill.classList.remove('pop'); void pill.offsetWidth; pill.classList.add('pop'); }
    if (before < GOAL && before + n >= GOAL) { setTimeout(() => { fanfare(); confetti(); toast(`🔥 Dagdoel gehaald! Streak: ${streak()} ${streak() === 1 ? 'dag' : 'dagen'}`); }, 300); }
    const nl = level();
    if (nl.i > lv) setTimeout(() => { fanfare(); confetti(); toast(`${nl.cur[1]} Nieuw niveau: <b>${nl.cur[2]}</b>!`); }, 900);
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
    const r = 34, C = 2 * Math.PI * r;
    app.innerHTML = `
      <div class="hero">
        <div class="ring"><svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="${r}" class="rbg"/><circle cx="40" cy="40" r="${r}" class="rfg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg>
          <div class="rin"><b>${Math.min(td, 999)}</b><span>/${GOAL} XP</span></div></div>
        <div class="hinfo">
          <div class="lv">${L.cur[1]} <b>${L.cur[2]}</b></div>
          <div class="bar"><i style="width:${(L.pct * 100).toFixed(0)}%"></i></div>
          <div class="mut sm">${S.xp} XP${L.nx ? ` · nog ${L.nx[0] - S.xp} tot ${L.nx[1]} ${L.nx[2]}` : ' · max!'}</div>
          <div class="streak">🔥 ${st} ${st === 1 ? 'dag' : 'dagen'} ${td >= GOAL ? '· dagdoel ✅' : td ? '· bijna!' : '· speel vandaag!'}</div>
        </div>
      </div>
      <a class="mix" href="#mix"><b>Dagmix →</b><span>van alles een beetje<br>± 5 minuten</span></a>
      <div class="grid">${GAMES.map(g => `<a class="gc" href="#${g.id}"><div class="ge">${g.e}</div><b>${g.t}</b><span>${g.s}</span><em>${g.best()}</em></a>`).join('')}</div>
      <div class="foot"><button class="btn" id="snd">${S.sound ? '🔊 geluid aan' : '🔇 geluid uit'}</button>
      <span class="mut sm">${D.cards.length} woorden · ${D.nouns.length} de/het · ${D.pairs.length} zinnen, allemaal uit jouw verhalen en quizzen</span></div>`;
    document.getElementById('snd').onclick = () => { S.sound = !S.sound; save(); home(); };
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
        addXP(right * 2);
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
        if (!seenWrong.has(c.id)) { s.b = Math.min(5, s.b + 1); knew++; addXP(S.mode === 'type' ? 8 : 5); } else addXP(2);
        s.due = addDays(BOXDAYS[s.b]); S.lt[c.id] = s;
      } else {
        S.lt[c.id] = { b: 1, due: t }; seenWrong.add(c.id); queue.push(c); addXP(1);
      }
      save();
    }
    function show() {
      if (i >= queue.length) { addXP(0); return endScreen('kaartx', T, knew, total, `<div class="mut">Kaartjes die je nog niet wist komen morgen terug.</div>`); }
      const c = queue[i], front = S.dir === 'nl' ? c.nl : c.en, back = S.dir === 'nl' ? c.en : c.nl;
      const box = (S.lt[c.id] || {}).b || 0, typing = S.mode === 'type';
      const q = S.dir === 'nl' ? 'Wat betekent dit in het Engels?' : 'Hoe zeg je dit in het Nederlands?';
      app.innerHTML = top(T, `<button class="btn sm" id="mode">${typing ? '✍️ typen' : '👆 omdraaien'}</button><button class="btn sm" id="dir">⇄ ${S.dir === 'nl' ? 'NL→EN' : 'EN→NL'}</button>`) + `
        <div class="mut sm center">kaart ${i + 1}/${queue.length} · gekend ${'●'.repeat(box)}${'○'.repeat(5 - box)}</div>
        <div class="flip" id="fl"><div class="face">${esc(front)}${S.dir === 'nl' ? '<button class="spk" id="spk">🔊</button>' : ''}</div>
        <div class="back" id="bk">${esc(back)}${S.dir === 'en' ? '<button class="spk" id="spk2">🔊</button>' : ''}</div>
        <div class="mut sm" id="hint">${q} ${typing ? 'Typ je antwoord hieronder ⌨️' : 'Bedenk het (of zeg het hardop), tik dan op de kaart 👆'}</div></div>
        ${typing ? `<form id="tf" class="tf" autocomplete="off"><input id="ti" lang="${S.dir === 'nl' ? 'en' : 'nl'}" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${S.dir === 'nl' ? 'in het Engels…' : 'in het Nederlands…'}"><button class="btn big on">Check</button></form>
          <div class="center"><button class="btn sm" id="idk">🤷 weet ik niet</button></div><div class="fb" id="fb"></div>` : `
        <div class="mut sm center hide" id="ask">Wist je het? Eerlijk zijn 😇 Niet gekend = komt vandaag terug, gekend = later pas weer.</div><div class="row2 hide" id="ans"><button class="btn big no" id="n">😬 Nog niet</button><button class="btn big ok" id="y">✅ Wist ik</button></div>`}${voiceWarn()}`;
      document.getElementById('dir').onclick = () => { S.dir = S.dir === 'nl' ? 'en' : 'nl'; save(); show(); };
      document.getElementById('mode').onclick = () => { S.mode = typing ? 'flip' : 'type'; save(); show(); };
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
      const ti = document.getElementById('ti'), FB = document.getElementById('fb');
      setTimeout(() => ti.focus(), 50);
      let answered = false;
      function finish(res, typed) {
        answered = true; reveal(); ti.disabled = true;
        document.getElementById('tf').querySelector('button').classList.add('hide'); document.getElementById('idk').classList.add('hide');
        let ok = res.v !== 'no';
        const head = res.v === 'ok' ? '<span class="g">✓ Goed!</span>' : res.v === 'close' ? `<span class="g">✓ Bijna goed</span><div class="tip">${res.note}</div>`
          : typed ? `<span class="r">✗ Niet helemaal</span><div class="tip">jij: “${esc(typed)}” · goed: <b>${esc(back)}</b></div>` : `<span class="r">Geen probleem, nu weet je het 🙂</span>`;
        FB.innerHTML = head + `<div class="row2">${res.v === 'no' && typed ? '<button class="btn" id="ovr">🙋 Ik had het goed</button>' : ''}<button class="btn big on" id="nx">Volgende →</button></div>`;
        if (ok) good(); else bad();
        const go = () => { grade(c, ok); i++; show(); };
        document.getElementById('nx').onclick = go;
        const ov = document.getElementById('ovr'); if (ov) ov.onclick = () => { ok = true; go(); };
        setTimeout(() => document.getElementById('nx').focus(), 50);
      }
      document.getElementById('tf').onsubmit = e => {
        e.preventDefault(); if (answered) return;
        const typed = ti.value.trim(); if (!typed) return;
        finish(judge(typed, back, S.dir === 'nl' ? 'en' : 'nl'), typed);
      };
      document.getElementById('idk').onclick = () => { if (!answered) finish({ v: 'no' }, ''); };
    }
    show();
  }

  // ---------- 👂 Luister ----------
  function luister(n = 8, onDone) {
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
        if (ok) { score++; good(); addXP(peeked ? 5 : 10); } else { bad(); b.classList.add('no'); }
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
          if (tries === 1) score++; good(); addXP(tries === 1 ? 15 : 5); say(q.nl);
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
        if (ok) { score++; good(); addXP(10); } else { bad(); b.classList.add('no'); }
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
        if (p >= 85) { verdict = '🎉 Goed!'; good(); if (tries === 1) { score++; addXP(peeked ? 8 : 15); } else addXP(4); }
        else if (p >= 60) { verdict = '👍 Bijna!'; beep([[520, .15]]); if (tries === 1) addXP(peeked ? 3 : 6); }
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
  function numItem(level) {
    const r = Math.random();
    if (level === 0) { const n = rnd(0, 20); return { n, word: solo(numw(n)) }; }
    if (level === 1) { const n = r < .3 ? rnd(2, 9) * 10 : rnd(21, 99); return { n, word: numw(n) }; }
    if (level === 2) { if (r < .5) { const n = rnd(101, 999); return { n, word: numw(n) }; } const e = rnd(1, 49), c = [0, 10, 25, 50, 75, 95, 99][rnd(0, 6)];
      return { n: e * 100 + c, price: true, word: `${numw(e)} euro${c ? ' ' + numw(c) : ''}`, shown: `€ ${e},${String(c).padStart(2, '0')}` }; }
    if (r < .5) { const y = [rnd(1900, 1999), rnd(2000, 2030), 1964, 1984, 2026][rnd(0, 4)]; return { n: y, year: true, word: yearWord(y), alt: y < 2000 ? numw(y / 100 | 0) + numw(y % 100) : '' }; }
    const n = rnd(1000, 9999); return { n, word: numw(n) };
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
      if (kind === 'schrijf' && it.price) return Object.assign(numItem(2), { price: false }, (() => { const x = rnd(101, 999); return { n: x, word: numw(x), shown: '' }; })());
      return Object.assign(it, { kind });
    });
    let i = 0, score = 0;
    const T2 = { luister: '👂 luister en typ de cijfers', schrijf: '✍️ schrijf het in het Nederlands', tijd: '🕐 hoe laat is het?' };
    function finishQ(ok, close, fbHtml, sayText) {
      if (ok) { score++; good(); addXP(close ? 5 : 10); } else bad();
      if (sayText) say(sayText);
      document.getElementById('fb').innerHTML = fbHtml + `<button class="btn big on next" id="nx">Volgende →</button>`;
      const nx = document.getElementById('nx'); nx.onclick = () => { i++; show(); }; setTimeout(() => nx.focus(), 50);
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
      const prompt = isTime ? `<div class="sent">${esc(timeWord(q.h, q.m))}</div>`
        : listen ? `<button class="play" id="pl">▶</button><div><button class="btn" id="slow">🐢 langzaam</button> <button class="btn" id="peek">👀 lees mee</button></div><div class="nl hide" id="nlw">${esc(q.word)}</div>`
        : `<div class="bignum">${q.shown || q.n}</div>${q.year ? '<div class="mut sm">(een jaartal)</div>' : ''}`;
      app.innerHTML = top(T) + head + `<div class="card center">${prompt}</div>
        <form id="tf" class="tf" autocomplete="off"><input id="ti" ${listen || isTime ? 'inputmode="decimal"' : 'lang="nl"'} autocapitalize="off" autocorrect="off" spellcheck="false"
          placeholder="${isTime ? 'bijv. 2:25' : listen ? (q.price ? 'bijv. 3,50' : 'cijfers…') : 'in woorden…'}"><button class="btn big on">Check</button></form>
        <div class="center"><button class="btn sm" id="idk">🤷 weet ik niet</button></div><div class="fb" id="fb"></div>${listen ? voiceWarn() : ''}`;
      const ti = document.getElementById('ti'); setTimeout(() => ti.focus(), 50);
      const spoken = isTime ? timeWord(q.h, q.m) : q.price ? q.word : String(q.n);
      if (listen) {
        if (!hasTTS || !nlVoice) document.getElementById('nlw').classList.remove('hide');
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
      document.getElementById('idk').onclick = () => { if (done) return; done = true; ti.disabled = true; finishQ(false, false, `<div class="nl">${answerLine}</div><div class="tip">${tip}</div>`, spoken); };
      document.getElementById('tf').onsubmit = e => {
        e.preventDefault(); if (done) return; const typed = ti.value.trim(); if (!typed) return;
        done = true; ti.disabled = true; let ok = false, close = false;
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

  // ---------- router ----------
  const R = { dehet, kaart, luister: () => luister(), bouw: () => bouw(), ww: () => ww(), zeg: () => zeg(), getal: () => getal(), mix };
  function route() {
    if (hasTTS) speechSynthesis.cancel();
    const h = location.hash.slice(1);
    window.scrollTo(0, 0);
    (R[h] || home)();
  }
  window.addEventListener('hashchange', route);
  route();
})();
