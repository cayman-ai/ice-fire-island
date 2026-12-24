/* 旋律產生器：音樂邏輯（生成、音階、和弦、簡譜、節奏練習、匯出入）。瀏覽器和 Node 都能用。 */
(function (root) {
  'use strict';
  const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
  const MAJ = SCALES.major;
  const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const NAT = [0, 2, 4, 5, 7, 9, 11];
  const KEYS = [
    ['C', 'major'], ['G', 'major'], ['D', 'major'], ['A', 'major'], ['F', 'major'], ['B♭', 'major'], ['E♭', 'major'],
    ['A', 'minor'], ['E', 'minor'], ['D', 'minor'], ['C', 'minor'], ['G', 'minor'], ['B', 'minor']
  ];
  const TONICS = ['C', 'G', 'D', 'A', 'E', 'B', 'F', 'B♭', 'E♭', 'A♭'];
  const LO = -2, HI = 9; // 低音 6 到高音 3
  const BEATS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
  const mod = (a, n) => ((a % n) + n) % n;

  // 五聲、布魯斯音階：[級數(0=1), 升降]
  const SCALE_DEFS = {
    majPent: { name: '大調五聲', mode: 'major', notes: [[0, 0], [1, 0], [2, 0], [4, 0], [5, 0]], partner: 'minPent' },
    minPent: { name: '小調五聲', mode: 'minor', notes: [[0, 0], [2, 0], [3, 0], [4, 0], [6, 0]], partner: 'majPent' },
    majBlues: { name: '大調布魯斯', mode: 'major', notes: [[0, 0], [1, 0], [2, -1], [2, 0], [4, 0], [5, 0]], partner: 'minBlues', blues: true },
    minBlues: { name: '小調布魯斯', mode: 'minor', notes: [[0, 0], [2, 0], [3, 0], [4, -1], [4, 0], [6, 0]], partner: 'majBlues', blues: true }
  };
  const SCALE_IDS = Object.keys(SCALE_DEFS);
  const Q = { '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], m: [0, 3, 7], M: [0, 4, 7] };

  const MOODS = {
    happy: {
      name: '開心', mode: 'major', tempo: [104, 120], acc: 'block',
      prog: { major: [[0, 5, 3, 4], [0, 3, 0, 4], [0, 2, 3, 4], [0, 3, 1, 4]], minor: [[0, 6, 5, 4], [0, 2, 6, 4], [0, 5, 6, 4]] },
      rh: [[1, 1, 1, 1], [1, .5, .5, 1, 1], [.5, .5, 1, 1, 1], [1, 1, .5, .5, 1], [1.5, .5, 1, 1], [1, 1, 2]],
      cad: [[1, 1, 2], [1.5, .5, 2], [1, .5, .5, 2]]
    },
    sad: {
      name: '憂傷', mode: 'minor', tempo: [66, 80], acc: 'arp',
      prog: { minor: [[0, 5, 3, 4], [0, 3, 5, 4], [0, 6, 5, 4], [0, 2, 3, 4]], major: [[0, 5, 1, 4], [0, 2, 5, 4], [0, 5, 3, 4]] },
      rh: [[2, 1, 1], [1, 1, 2], [3, 1], [1.5, .5, 2], [2, 2], [1, .5, .5, 2]],
      cad: [[2, 2], [1, 1, 2], [1.5, .5, 2], [4]]
    },
    lively: {
      name: '輕快', mode: 'major', tempo: [126, 140], acc: 'off',
      prog: { major: [[0, 4, 5, 4], [0, 3, 4, 4], [0, 5, 3, 4], [0, 3, 0, 4]], minor: [[0, 6, 5, 4], [0, 3, 6, 4], [0, 5, 6, 4]] },
      rh: [[.5, .5, .5, .5, 1, 1], [1, .5, .5, .5, .5, 1], [.5, 1, .5, 1, 1], [.5, .5, 1, .5, .5, 1], [1.5, .5, .5, .5, 1]],
      cad: [[.5, .5, 1, 2], [1, 1, 2], [.5, .5, .5, .5, 2]]
    },
    gentle: {
      name: '溫柔', mode: 'major', tempo: [72, 88], acc: 'arp',
      prog: { major: [[0, 5, 1, 4], [0, 3, 0, 4], [0, 2, 5, 4], [0, 3, 1, 4]], minor: [[0, 5, 3, 4], [0, 3, 5, 4], [0, 2, 3, 4]] },
      rh: [[2, 2], [1, 1, 2], [3, 1], [2, 1, 1], [1.5, .5, 2], [1, 1, 1, 1]],
      cad: [[2, 2], [1, 1, 2], [4]]
    }
  };
  const MOOD_IDS = Object.keys(MOODS);

  function parseTonic(n) {
    const L = LETTERS.indexOf(n[0]);
    let pc = NAT[L];
    if (n.indexOf('♭') >= 0) pc--;
    if (n.indexOf('♯') >= 0) pc++;
    return { L, pc: mod(pc, 12) };
  }
  // 一般小調在屬和弦（V）上，第 7 級升半音（導音）；五聲、布魯斯不升
  function semi(mode, d, chord) {
    const idx = mod(d, 7), oct = Math.floor(d / 7);
    return oct * 12 + SCALES[mode][idx] + (mode === 'minor' && idx === 6 && chord === 4 ? 1 : 0);
  }
  function nSemi(m, n, bar) { return semi(m.mode, n.d, m.sc ? -1 : bar.c) + (n.a || 0); }
  const ACC = { '-2': '𝄫', '-1': '♭', '0': '', '1': '♯', '2': '𝄪' };
  // 簡譜一律以大調為準：小調的 3 寫成 ♭3
  function labelN(m, n, bar) {
    if (n.r) return { acc: '', num: '0', oct: 0, rest: true };
    const idx = mod(n.d, 7), oct = Math.floor(n.d / 7);
    const s = nSemi(m, n, bar) - oct * 12;
    return { acc: ACC[s - MAJ[idx]] || '', num: String(idx + 1), oct };
  }
  function barTones(m, bar) {
    if (bar.q && Q[bar.q]) { const r = semi(m.mode, bar.c, -1); return Q[bar.q].map(x => r + x); }
    return [bar.c, bar.c + 2, bar.c + 4].map(d => semi(m.mode, d, bar.c));
  }
  function chordName(m, bar) {
    const t = parseTonic(m.key), tones = barTones(m, bar);
    const rootPc = mod(t.pc + tones[0], 12), letter = (t.L + bar.c) % 7;
    const acc = ACC[mod(rootPc - NAT[letter] + 6, 12) - 6];
    let q;
    if (bar.q) q = { '7': '7', m7: 'm7', m: 'm', M: '' }[bar.q];
    else {
      const third = tones[1] - tones[0], fifth = tones[2] - tones[0];
      q = fifth === 6 ? '°' : third === 3 ? 'm' : '';
    }
    return LETTERS[letter] + acc + q;
  }
  function keyName(m) {
    if (m.sc && SCALE_DEFS[m.sc]) return m.key + ' ' + SCALE_DEFS[m.sc].name;
    return m.key + (m.mode === 'minor' ? ' 小調' : ' 大調');
  }
  function tonicMidi(key) { const pc = parseTonic(key).pc; return 60 + pc - (pc >= 7 ? 12 : 0); }

  // ---- 一般大小調生成 ----
  const pick = (rng, a) => a[Math.floor(rng() * a.length)];
  const clamp = (d) => Math.max(LO, Math.min(HI, d));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function nearest(cur, cands) {
    let best = cands[0];
    for (const c of cands) if (Math.abs(c - cur) < Math.abs(best - cur)) best = c;
    return best;
  }
  function chordToneNear(rng, cur, chord, avoid) {
    const set = [chord % 7, (chord + 2) % 7, (chord + 4) % 7];
    const cands = [];
    for (let d = LO; d <= HI; d++) if (set.indexOf(mod(d, 7)) >= 0) cands.push(d);
    const cost = (d) => Math.abs(d - cur) + (d < 0 ? 1.5 : 0) + (d > 8 ? 1 : 0);
    cands.sort((a, b) => cost(a) - cost(b));
    let pool = cands.filter(d => Math.abs(d - cur) <= 4 && d !== avoid);
    if (avoid !== null && avoid !== undefined) pool = pool.filter(d => d !== cur);
    if (rng() < 0.65) pool = pool.filter(d => d !== cur);
    if (!pool.length) pool = cands;
    return pick(rng, pool.slice(0, 3));
  }
  function stepFrom(rng, cur, trend) {
    const r = rng();
    const size = r < 0.72 ? 1 : r < 0.9 ? 2 : 0;
    let dir = rng() < 0.5 ? -1 : 1;
    if (trend) dir = rng() < 0.7 ? trend : -trend;
    if (cur >= 7 && rng() < 0.6) dir = -1;
    if (cur <= 0 && rng() < 0.6) dir = 1;
    let d = cur + dir * size;
    if (d < LO || d > HI) d = cur - dir * size;
    return clamp(d);
  }
  function genBar(rng, chord, pattern, prev, end) {
    const notes = [];
    let t = 0, cur = prev, trend = rng() < 0.5 ? -1 : 1;
    for (let i = 0; i < pattern.length; i++) {
      const b = pattern[i], last = i === pattern.length - 1;
      let d;
      if (last && end === 'full') d = nearest(cur, [0, 7]);
      else if (last && end === 'half') d = nearest(cur, [1, 4, 8]);
      else if (end === 'full' && i === pattern.length - 2) d = nearest(cur, [-1, 1, 6, 8]);
      else if (t === 0 || t === 2 || b >= 2) d = chordToneNear(rng, cur, chord, notes.length > 1 && notes[notes.length - 1].d === notes[notes.length - 2].d ? cur : null);
      else d = stepFrom(rng, cur, trend);
      d = clamp(d);
      notes.push({ d, b });
      cur = d; t += b;
    }
    return { c: chord, n: notes };
  }
  const lastNote = (bar) => { for (let i = bar.n.length - 1; i >= 0; i--) if (!bar.n[i].r) return bar.n[i]; return null; };
  const lastD = (bar) => { const n = lastNote(bar); return n ? n.d : 4; };

  function genPhrase1(rng, mood, mode) {
    const prog = pick(rng, mood.prog[mode]);
    const bars = [];
    let prev = pick(rng, [2, 4, 4, 7]);
    for (let i = 0; i < 4; i++) {
      const bar = genBar(rng, prog[i], i === 3 ? pick(rng, mood.cad) : pick(rng, mood.rh), prev, i === 3 ? 'half' : null);
      bars.push(bar); prev = lastD(bar);
    }
    return bars;
  }
  function closing(rng, mood, b6, prevBars) {
    const b7 = genBar(rng, 4, pick(rng, mood.rh), lastD(b6), null);
    const b8 = genBar(rng, 0, pick(rng, mood.cad), lastD(b7), 'full');
    return prevBars.concat([b6, b7, b8]);
  }
  function genPhrase2(rng, mood, mode, p1) {
    const b5 = clone(p1[0]);
    let b6 = clone(p1[1]);
    if (rng() < 0.5) b6 = genBar(rng, p1[1].c, p1[1].n.map(x => x.b), lastD(b5), null);
    return closing(rng, mood, b6, [b5]);
  }
  function freshPhrase2(rng, mood, mode, first) {
    const prog = pick(rng, mood.prog[mode]);
    const rh5 = first ? first.n.map(x => x.b) : pick(rng, mood.rh);
    const b5 = genBar(rng, prog[0], rh5, pick(rng, [2, 4, 7]), null);
    const b6 = genBar(rng, prog[1], pick(rng, mood.rh), lastD(b5), null);
    return closing(rng, mood, b6, [b5]);
  }
  function moodOf(m) { return MOODS[m.mood] ? m.mood : (m.mode === 'minor' ? 'sad' : 'happy'); }

  // ---- 五聲、布魯斯生成（只用音階裡的音） ----
  function scalePool(m) {
    const def = SCALE_DEFS[m.sc], pool = [];
    for (let oct = -1; oct <= 1; oct++) {
      for (const [idx, a] of def.notes) {
        const d = oct * 7 + idx;
        if (d < LO || d > HI) continue;
        pool.push({ d, a, s: semi(m.mode, d, -1) + a });
      }
    }
    return pool.sort((x, y) => x.s - y.s);
  }
  function poolNote(p) { const o = { d: p.d }; if (p.a) o.a = p.a; return o; }
  // pattern 裡負數是休止符
  function genPoolBar(rng, m, pool, bar, pattern, prevI, end) {
    const pcs = barTones(m, bar).map(x => mod(x, 12));
    const isCT = (i) => pcs.indexOf(mod(pool[i].s, 12)) >= 0;
    const near = (from, test, maxD) => {
      const c = [];
      for (let i = 0; i < pool.length; i++) if (test(i) && Math.abs(i - from) <= maxD) c.push(i);
      c.sort((a, b) => Math.abs(a - from) - Math.abs(b - from));
      return c;
    };
    let lastSound = -1;
    for (let i = pattern.length - 1; i >= 0; i--) if (pattern[i] > 0) { lastSound = i; break; }
    const notes = [];
    let t = 0, cur = prevI, trend = rng() < 0.5 ? -1 : 1;
    pattern.forEach((v, i) => {
      if (v < 0) { notes.push({ r: 1, b: -v }); t += -v; return; }
      let k;
      if (i === lastSound && end === 'full') k = near(cur, j => mod(pool[j].s, 12) === 0, 99)[0];
      else if (i === lastSound && end === 'ct') k = near(cur, j => isCT(j) && mod(pool[j].s, 12) !== 0, 99)[0];
      else if (t === 0 || t === 2 || v >= 2) {
        let c = near(cur, isCT, 3);
        if (rng() < 0.6) c = c.filter(j => j !== cur);
        if (!c.length) c = near(cur, isCT, 99);
        k = pick(rng, c.slice(0, 3));
      } else {
        const r = rng(), size = r < 0.72 ? 1 : r < 0.9 ? 2 : 0;
        let dir = rng() < 0.7 ? trend : -trend;
        if (pool[cur].d >= 7 && rng() < 0.6) dir = -1;
        if (pool[cur].d <= 0 && rng() < 0.6) dir = 1;
        k = cur + dir * size;
        if (k < 0 || k >= pool.length) k = cur - dir * size;
      }
      if (k === undefined || k < 0 || k >= pool.length) k = cur;
      notes.push(Object.assign(poolNote(pool[k]), { b: v }));
      cur = k; t += v;
    });
    return { bar: Object.assign({}, bar, { n: notes }), last: cur };
  }
  const tonicIndex = (pool) => { let best = 0; pool.forEach((p, i) => { if (p.s === 0) best = i; }); return best; };
  const BLUES_CALL = [[1, .5, .5, 1, 1], [.5, .5, .5, .5, 1, 1], [-.5, .5, .5, .5, 1, 1], [1.5, .5, 1, 1], [.5, .5, 1, .5, .5, 1], [-1, .5, .5, 1, 1]];
  const BLUES_RESP = [[1, 1, -2], [.5, .5, 1, -2], [1.5, .5, -2], [1, 1, 2], [-1, 1, 2]];
  const BLUES_END = [[2, -2], [3, -1], [4], [1, 3]];
  const MIN_PENT_PROG = [[0, 5, 6, 6], [0, 3, 0, 6], [0, 6, 3, 6], [0, 3, 5, 6]];

  function bluesChords(rng, sc) {
    const seq = [0, rng() < 0.5 ? 3 : 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 0];
    const minor = SCALE_DEFS[sc].mode === 'minor';
    return seq.map(c => ({ c, q: minor ? (c === 4 ? '7' : 'm7') : '7' }));
  }
  function genBlues(rng, m) {
    const pool = scalePool(m), chords = bluesChords(rng, m.sc), bars = [];
    let cur = tonicIndex(pool) + pick(rng, [0, 1, 2]);
    const add = (i, pattern, end) => { const r = genPoolBar(rng, m, pool, chords[i], pattern, cur, end); bars[i] = r.bar; cur = r.last; };
    add(0, pick(rng, BLUES_CALL)); add(1, pick(rng, BLUES_CALL)); add(2, pick(rng, BLUES_RESP)); add(3, pick(rng, BLUES_END), 'full');
    // 第 5、6 小節重複開頭的樂句（布魯斯常見的 A A B）
    bars[4] = Object.assign({}, chords[4], { n: clone(bars[0].n) });
    bars[5] = Object.assign({}, chords[5], { n: clone(bars[1].n) });
    cur = Math.max(0, pool.findIndex(p => p.d === lastD(bars[5]) && (p.a || 0) === (lastNote(bars[5]).a || 0)));
    add(6, pick(rng, BLUES_RESP)); add(7, pick(rng, BLUES_END), 'ct');
    add(8, pick(rng, BLUES_CALL)); add(9, pick(rng, BLUES_CALL)); add(10, pick(rng, BLUES_RESP.filter(p => p[p.length - 1] > 0)), 'full'); add(11, pick(rng, BLUES_END), 'full');
    return bars;
  }
  function genPent(rng, m, mood) {
    const pool = scalePool(m), minor = m.mode === 'minor';
    const prog = minor ? pick(rng, MIN_PENT_PROG) : pick(rng, mood.prog.major);
    const chords = prog.concat([prog[0], prog[1], minor ? pick(rng, [3, 6]) : 4, 0]).map(c => ({ c }));
    const bars = [];
    let cur = tonicIndex(pool) + pick(rng, [1, 2, 3]);
    cur = Math.min(cur, pool.length - 1);
    for (let i = 0; i < 8; i++) {
      if (i === 4) { bars[4] = Object.assign({}, chords[4], { n: clone(bars[0].n) }); cur = Math.max(0, pool.findIndex(p => p.d === lastD(bars[4]))); continue; }
      const cad = i === 3 || i === 7;
      const r = genPoolBar(rng, m, pool, chords[i], cad ? pick(rng, mood.cad) : pick(rng, mood.rh), cur, i === 7 ? 'full' : i === 3 ? 'ct' : null);
      bars[i] = r.bar; cur = r.last;
    }
    return bars;
  }

  function generateCore(opts, rng) {
    rng = rng || Math.random; opts = opts || {};
    const sc = SCALE_DEFS[opts.scale] ? opts.scale : null;
    const moodId = MOODS[opts.mood] ? opts.mood : pick(rng, MOOD_IDS);
    const mood = MOODS[moodId];
    let key, mode;
    const wantMode = sc ? SCALE_DEFS[sc].mode : mood.mode;
    if (opts.key) { const p = opts.key.split('|'); key = p[0]; mode = sc ? wantMode : p[1]; }
    else { const k = pick(rng, KEYS.filter(k => k[1] === wantMode)); key = k[0]; mode = k[1]; }
    if (sc) {
      const m = { v: 1, key, mode, sc, mood: moodId, bars: [] };
      if (SCALE_DEFS[sc].blues) { m.tempo = Math.round(84 + rng() * 20); m.bars = genBlues(rng, m); delete m.mood; }
      else { m.tempo = Math.round(mood.tempo[0] + rng() * (mood.tempo[1] - mood.tempo[0])); m.bars = genPent(rng, m, mood); }
      return m;
    }
    const tempo = Math.round(mood.tempo[0] + rng() * (mood.tempo[1] - mood.tempo[0]));
    const p1 = genPhrase1(rng, mood, mode);
    return { v: 1, key, mode, tempo, mood: moodId, bars: p1.concat(genPhrase2(rng, mood, mode, p1)) };
  }
  // 把最後一小節換成回到主音（1 級和弦）的結尾
  function finishLast(o, rng) {
    const i = o.bars.length - 1, prev = i > 0 ? o.bars[i - 1] : null;
    if (o.sc && SCALE_DEFS[o.sc]) {
      const pool = scalePool(o), blues = SCALE_DEFS[o.sc].blues;
      let cur = tonicIndex(pool);
      if (prev) { const ln = lastNote(prev); const k = pool.findIndex(p => ln && p.d === ln.d && (p.a || 0) === (ln.a || 0)); if (k >= 0) cur = k; }
      const chord = blues ? { c: 0, q: SCALE_DEFS[o.sc].mode === 'minor' ? 'm7' : '7' } : { c: 0 };
      const pattern = blues ? pick(rng, BLUES_END) : pick(rng, MOODS[moodOf(o)].cad);
      o.bars[i] = genPoolBar(rng, o, pool, chord, pattern, cur, 'full').bar;
    } else {
      o.bars[i] = genBar(rng, 0, pick(rng, MOODS[moodOf(o)].cad), prev ? lastD(prev) : 4, 'full');
    }
  }
  const MAX_BARS = 64;
  // opts.bars：要幾小節（1～64）；不給就用原本的長度（一般 8、布魯斯 12）
  function generate(opts, rng) {
    rng = rng || Math.random; opts = opts || {};
    const n = opts.bars ? Math.max(1, Math.min(MAX_BARS, Math.round(Number(opts.bars)) || 8)) : 0;
    const first = generateCore(opts, rng);
    if (!n || n === first.bars.length) return first;
    const o = clone(first);
    const more = { scale: first.sc || null, key: first.key + '|' + first.mode, mood: first.mood };
    while (o.bars.length < n) o.bars = o.bars.concat(generateCore(more, rng).bars);
    if (o.bars.length > n) { o.bars = o.bars.slice(0, n); finishLast(o, rng); }
    return o;
  }
  function halfSize(m) { return Math.max(1, Math.floor(m.bars.length / 2)); }
  function regenHalf(m, half, rng) {
    rng = rng || Math.random;
    const n = m.bars.length, h = halfSize(m);
    const fresh = generate({ scale: m.sc && SCALE_DEFS[m.sc] ? m.sc : null, key: m.key + '|' + m.mode, mood: m.mood, bars: n }, rng);
    const out = clone(m);
    out.bars = half === 0 ? fresh.bars.slice(0, h).concat(clone(m.bars.slice(h))) : clone(m.bars.slice(0, h)).concat(fresh.bars.slice(h));
    return out;
  }
  // 大小調切換：一般調直接換；五聲、布魯斯換成對應的另一種，每個音換到最近的音
  const PENT_CHORD = { toMinor: { 4: 6, 1: 3 }, toMajor: { 6: 4, 5: 5 } };
  function switchMode(m) {
    const o = clone(m);
    if (!m.sc || !SCALE_DEFS[m.sc]) { o.mode = m.mode === 'major' ? 'minor' : 'major'; return cleanTechniques(o); }
    const to = SCALE_DEFS[m.sc].partner, def = SCALE_DEFS[to];
    o.sc = to; o.mode = def.mode;
    const pool = scalePool(o);
    o.bars = m.bars.map(bar => {
      let nb;
      if (def.blues) nb = { c: bar.c, q: def.mode === 'minor' ? (bar.c === 4 ? '7' : 'm7') : '7' };
      else nb = { c: (def.mode === 'minor' ? PENT_CHORD.toMinor : PENT_CHORD.toMajor)[bar.c] ?? bar.c };
      nb.n = bar.n.map(n => {
        if (n.r) return { r: 1, b: n.b };
        const s = nSemi(m, n, bar);
        let best = pool[0];
        for (const p of pool) if (Math.abs(p.s - s) < Math.abs(best.s - s) || (Math.abs(p.s - s) === Math.abs(best.s - s) && p.s < best.s)) best = p;
        const r = Object.assign(poolNote(best), { b: n.b });
        if (n.tq) { r.tq = n.tq; if (n.bf) r.bf = n.bf; }
        return r;
      });
      return nb;
    });
    return cleanTechniques(o);
  }


  // ---- 吉他技巧：搥弦(h)、勾弦(p)、推弦(b) ----
  // 搥弦、勾弦標在「第二個音」上：前一個音撥弦，這個音不再撥弦。推弦標在推到的音上，bf 是推多少（1＝半音、2＝全音）。
  const TECHS = { h: '搥弦', p: '勾弦', b: '推弦' };
  function scalePcs(m) {
    if (m.sc && SCALE_DEFS[m.sc]) return scalePool(m).map(p => mod(p.s, 12));
    return SCALES[m.mode].map(x => x);
  }
  function legOk(m, bar, i) {
    const n = bar.n[i], pv = bar.n[i - 1];
    if (!n || !pv || n.r || pv.r || pv.b > 1) return 0;
    const diff = nSemi(m, n, bar) - nSemi(m, pv, bar);
    if (diff >= 1 && diff <= 3) return 'h';
    if (diff <= -1 && diff >= -3) return 'p';
    return 0;
  }
  function stripTechniques(m) {
    const o = clone(m);
    o.bars.forEach(bar => bar.n.forEach(n => { delete n.tq; delete n.bf; }));
    return o;
  }
  function cleanTechniques(m) {
    m.bars.forEach(bar => bar.n.forEach((n, i) => {
      if (n.r) { delete n.tq; delete n.bf; return; }
      if (n.tq === 'h' || n.tq === 'p') {
        const pv = bar.n[i - 1];
        if (legOk(m, bar, i) !== n.tq || (pv && pv.tq)) delete n.tq;
        delete n.bf;
      } else if (n.tq === 'b') { if (n.bf !== 1 && n.bf !== 2) n.bf = 1; }
      else { delete n.tq; delete n.bf; }
    }));
    return m;
  }
  function hasTechniques(m) { return m.bars.some(bar => bar.n.some(n => n.tq)); }
  // which：要加技巧的小節編號；不給就是全部（會先清掉原有的）
  function addTechniques(m, rng, which) {
    rng = rng || Math.random;
    const o = which ? clone(m) : stripTechniques(m);
    const idx = which || o.bars.map((_, i) => i);
    const pcs = scalePcs(o), blues = !!(o.sc && SCALE_DEFS[o.sc] && SCALE_DEFS[o.sc].blues);
    const lastBar = o.bars.length - 1;
    idx.forEach(bi => {
      const bar = o.bars[bi]; if (!bar) return;
      let legs = 0, bends = 0;
      bar.n.forEach(n => { delete n.tq; delete n.bf; });
      bar.n.forEach((n, i) => {
        if (n.r) return;
        const pv = bar.n[i - 1];
        const lg = legOk(o, bar, i);
        if (lg && !(pv && pv.tq) && legs < 2 && rng() < 0.35) { n.tq = lg; legs++; return; }
        const isLast = bi === lastBar && i === bar.n.length - 1;
        if (n.b >= 1 && !isLast && bends < 1 && rng() < (blues ? 0.3 : 0.15)) {
          const s = nSemi(o, n, bar);
          const whole = pcs.indexOf(mod(s - 2, 12)) >= 0 && pcs.indexOf(mod(s, 12)) >= 0;
          n.tq = 'b'; n.bf = whole && rng() < 0.7 ? 2 : 1; bends++;
        }
      });
    });
    return cleanTechniques(o);
  }

  // ---- 音階示範 ----
  const DEMO_SCALES = [
    { id: 'major', name: '一般大調', mode: 'major', notes: [0, 1, 2, 3, 4, 5, 6].map(i => [i, 0]) },
    { id: 'minor', name: '一般小調（自然小調）', mode: 'minor', notes: [0, 1, 2, 3, 4, 5, 6].map(i => [i, 0]) }
  ].concat(SCALE_IDS.map(id => ({ id, name: SCALE_DEFS[id].name, mode: SCALE_DEFS[id].mode, notes: SCALE_DEFS[id].notes, sc: id })));
  // 上行到高音 1 再下行；回傳顯示用的音和播放順序
  function scaleDemo(key, id) {
    const def = DEMO_SCALES.find(x => x.id === id);
    const m = { key, mode: def.mode, sc: def.sc || 'demo', bars: [] };
    const up = def.notes.map(([idx, a]) => ({ d: idx, a })).concat([{ d: 7, a: 0 }]);
    const base = tonicMidi(key);
    const shown = up.map(n => {
      const o = { d: n.d }; if (n.a) o.a = n.a;
      return Object.assign(o, { label: labelN({ mode: def.mode, sc: 'demo' }, o, { c: 0 }), midi: base + semi(def.mode, n.d, -1) + (n.a || 0) });
    });
    const order = shown.map((_, i) => i).concat(shown.map((_, i) => i).reverse().slice(1));
    const mel = order.map((el, k) => ({ i: k, el, t: k, b: k === order.length - 1 ? 2 : 1, midi: shown[el].midi }));
    return { name: def.name, shown, ev: { mel, acc: [], beats: order.length + 1 } };
  }

  // ---- 播放用事件（拍為單位） ----
  function events(m, withAcc) {
    const base = tonicMidi(m.key), mel = [], acc = [];
    let t = 0, i = 0;
    m.bars.forEach((bar, bi) => {
      bar.n.forEach(n => {
        if (!n.r) {
          const e = { i, bar: bi, t, b: n.b, midi: base + nSemi(m, n, bar) };
          const pv = mel[mel.length - 1];
          if ((n.tq === 'h' || n.tq === 'p') && pv && pv.bar === bi && Math.abs(pv.t + pv.b - t) < 1e-9) e.leg = n.tq;
          if (n.tq === 'b') e.bend = n.bf === 2 ? 2 : 1;
          mel.push(e);
        }
        i++; t += n.b;
      });
    });
    if (withAcc) {
      const blues = m.sc && SCALE_DEFS[m.sc] && SCALE_DEFS[m.sc].blues;
      const style = blues ? 'blues' : MOODS[m.mood] ? MOODS[m.mood].acc : 'block';
      m.bars.forEach((bar, bi) => {
        const s = bi * 4, tones = barTones(m, bar).map(x => x + base - 12);
        const bass = tones[0] - 12;
        if (style === 'blues') {
          const r = tones[0] - 12, third = tones[1] - tones[0];
          [0, third, 7, 9, 10, 9, 7, third].forEach((iv, j) => acc.push({ t: s + j * .5, b: .5, midi: r + iv, bass: 1 }));
          [1, 3].forEach(o => tones.slice(1).forEach(x => acc.push({ t: s + o, b: .4, midi: x })));
        } else if (style === 'arp') {
          acc.push({ t: s, b: 4, midi: bass, bass: 1 });
          [0, 1, 2, 1, 0, 1, 2, 1].forEach((k, j) => acc.push({ t: s + j * .5, b: .5, midi: tones[k] }));
        } else if (style === 'off') {
          acc.push({ t: s, b: 1, midi: bass, bass: 1 }, { t: s + 2, b: 1, midi: bass, bass: 1 });
          [.5, 1.5, 2.5, 3.5].forEach(o => tones.forEach(x => acc.push({ t: s + o, b: .4, midi: x })));
        } else {
          acc.push({ t: s, b: 2, midi: bass, bass: 1 }, { t: s + 2, b: 2, midi: bass, bass: 1 });
          [0, 2].forEach(o => tones.forEach(x => acc.push({ t: s + o, b: 1.8, midi: x })));
        }
      });
    }
    return { mel, acc, beats: m.bars.length * 4 };
  }

  // ---- 簡譜文字 ----
  function noteText(m, n, bar) {
    const l = labelN(m, n, bar);
    let s = (n.tq === 'h' ? 'H' : n.tq === 'p' ? 'P' : n.tq === 'b' ? (n.bf === 2 ? 'B全' : 'B½') : '') + l.acc + l.num;
    if (l.oct > 0) s += '\u0307'.repeat(l.oct);
    if (l.oct < 0) s += '\u0323'.repeat(-l.oct);
    if (n.b === .5) s += '_';
    else if (n.b === .25) s += '__';
    else if (n.b === 1.5) s += '.';
    else if (n.b >= 2) s += (n.r ? ' 0' : ' -').repeat(n.b - 1);
    return s;
  }
  function barText(m, bar) {
    let out = '', prevShort = false;
    bar.n.forEach((n, i) => {
      const e = n.b < 1;
      out += (i === 0 ? '' : (e && prevShort ? '' : ' ')) + noteText(m, n, bar);
      prevShort = e;
    });
    return out;
  }
  function toText(m, name) {
    const lines = [];
    if (name) lines.push(name);
    lines.push('1=' + m.key + '（' + keyName(m) + '）　4/4　♩=' + m.tempo);
    for (let i = 0; i < m.bars.length; i += 4) {
      const part = m.bars.slice(i, i + 4);
      lines.push('| ' + part.map(b => barText(m, b)).join(' | ') + ' |');
    }
    lines.push('和弦：' + m.bars.map(b => chordName(m, b)).join(' '));
    if (hasTechniques(m)) lines.push('H＝搥弦　P＝勾弦　B½／B全＝推弦推半音／全音（寫的是推到的音）');
    return lines.join('\n');
  }

  // ---- 節奏練習 ----
  // 每一級是單小節的節奏庫，出題時挑兩個不同的小節接成兩小節
  const RHYTHMS = {
    easy: { name: '初級', list: [[1, 1, 1, 1], [2, 2], [1, 1, 2], [2, 1, 1], [1, 2, 1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, 1, 1], [1, 1, 1, -1], [2, -1, 1], [-1, 1, 2], [3, 1], [1, 3], [4], [2, -2], [1, -1, 2], [-2, 1, 1], [1, -1, 1, -1]] },
    mid: { name: '中級', list: [[.5, .5, 1, 1, 1], [1, .5, .5, 1, 1], [1, 1, .5, .5, 1], [1, 1, 1, .5, .5], [.5, .5, .5, .5, 2], [.5, .5, .5, .5, 1, 1], [1.5, .5, 2], [1.5, .5, 1, 1], [1, 1.5, .5, 1], [1, .5, .5, -1, 1], [-.5, .5, 1, 1, 1], [1, -.5, .5, 1, 1], [.5, .5, 1, .5, .5, 1], [.5, .5, .5, .5, .5, .5, 1], [2, .5, .5, 1], [-1, .5, .5, .5, .5, 1], [1, 1, -.5, .5, 1], [.5, .5, -1, .5, .5, 1]] },
    hard: { name: '進階', list: [[.5, 1, .5, 1, 1], [.5, 1, 1, 1, .5], [-.5, .5, -.5, .5, 1, 1], [1.5, 1.5, 1], [.25, .25, .5, 1, 1, 1], [.5, .25, .25, 1, .5, .5, 1], [-.5, 1, .5, -.5, .5, 1], [.75, .25, 1, .75, .25, 1], [1, .5, 1, .5, 1], [-.5, .5, .25, .25, .5, 1, 1], [.25, .25, .25, .25, 1, .5, .5, 1], [1, .75, .25, .5, .5, 1], [.5, 1, .5, .5, 1, .5], [-.5, 1, 1, 1, .5], [.25, .25, .5, .25, .25, .5, 1, 1], [1, -.25, .25, .5, 1, 1], [.75, .25, .5, .5, -.5, .5, 1], [.5, .5, .25, .25, .25, .25, 1, 1]] }
  };
  const recentBars = [];
  function pickRhythm(level, rng, prev) {
    rng = rng || Math.random;
    const list = RHYTHMS[level].list, key = (p) => JSON.stringify(p);
    const avoid = new Set(recentBars.slice(-6));
    let fresh = list.filter(p => !avoid.has(key(p)));
    if (fresh.length < 2) fresh = list.slice();
    let a, b, out, tries = 0;
    do {
      a = pick(rng, fresh); b = pick(rng, fresh.filter(p => key(p) !== key(a)));
      out = a.concat(b);
    } while (prev && key(out) === key(prev) && ++tries < 20);
    recentBars.push(key(a), key(b));
    if (recentBars.length > 12) recentBars.splice(0, recentBars.length - 12);
    return out;
  }
  function onsets(pattern) { const o = []; let t = 0; pattern.forEach((v, i) => { if (v > 0) o.push({ i, t }); t += Math.abs(v); }); return o; }
  // 期待時間和拍下的時間都用秒；回傳每個音的判定和分數
  function judge(expect, taps, good, ok) {
    good = good || 0.07; ok = ok || 0.15;
    const used = new Set();
    const res = expect.map(e => {
      let best = -1;
      taps.forEach((t, j) => { if (!used.has(j) && Math.abs(t - e) <= ok && (best < 0 || Math.abs(t - e) < Math.abs(taps[best] - e))) best = j; });
      if (best < 0) return { kind: 'miss' };
      used.add(best);
      const err = taps[best] - e;
      return { kind: Math.abs(err) <= good ? 'good' : err < 0 ? 'early' : 'late', ms: Math.round(err * 1000) };
    });
    const extra = taps.length - used.size;
    const pts = res.reduce((a, r) => a + (r.kind === 'good' ? 1 : r.kind === 'miss' ? 0 : 0.5), 0);
    const score = Math.max(0, Math.round(100 * (pts - extra * 0.25) / Math.max(1, expect.length)));
    return { res, extra, score };
  }

  // ---- 檢查、匯出、匯入 ----
  function validMelody(m) {
    if (!m || typeof m !== 'object' || !Array.isArray(m.bars)) return null;
    if (TONICS.indexOf(m.key) < 0) return null;
    if (m.mode !== 'major' && m.mode !== 'minor') return null;
    if (m.sc !== undefined && !(SCALE_DEFS[m.sc] && SCALE_DEFS[m.sc].mode === m.mode)) return null;
    if (m.bars.length < 1 || m.bars.length > MAX_BARS) return null;
    const bars = [];
    for (const bar of m.bars) {
      if (!bar || !Number.isInteger(bar.c) || bar.c < 0 || bar.c > 6 || !Array.isArray(bar.n) || !bar.n.length || bar.n.length > 16) return null;
      if (bar.q !== undefined && !Q[bar.q]) return null;
      let sum = 0; const n = [];
      for (const x of bar.n) {
        if (!x || BEATS.indexOf(x.b) < 0) return null;
        if (x.r) { n.push({ r: 1, b: x.b }); sum += x.b; continue; }
        if (!Number.isInteger(x.d) || x.d < -14 || x.d > 21) return null;
        if (x.a !== undefined && [-1, 0, 1].indexOf(x.a) < 0) return null;
        const o = { d: x.d, b: x.b }; if (x.a) o.a = x.a;
        if (x.tq === 'h' || x.tq === 'p') o.tq = x.tq;
        else if (x.tq === 'b') { o.tq = 'b'; o.bf = x.bf === 2 ? 2 : 1; }
        n.push(o); sum += x.b;
      }
      if (sum !== 4) return null;
      const nb = { c: bar.c, n }; if (bar.q) nb.q = bar.q;
      bars.push(nb);
    }
    const tempo = Math.max(40, Math.min(300, Math.round(Number(m.tempo) || 90)));
    const out = { v: 1, key: m.key, mode: m.mode, tempo, bars };
    if (m.sc) out.sc = m.sc;
    if (MOODS[m.mood]) out.mood = m.mood;
    return cleanTechniques(out);
  }
  function b64e(s) {
    const bytes = new TextEncoder().encode(s); let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64d(s) {
    const bin = atob(s);
    return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
  }
  const PREFIX = 'MELODY1:';
  function exportList(items) {
    return PREFIX + b64e(JSON.stringify({ v: 1, items: items.map(x => ({ name: x.name, t: x.t, m: x.m })) }));
  }
  function importText(text) {
    let s = String(text || '').replace(/\s+/g, '');
    if (!s) return { ok: false, err: '是空的' };
    if (s.indexOf(PREFIX) === 0) s = s.slice(PREFIX.length);
    let data;
    try { data = JSON.parse(b64d(s)); } catch (e) {
      try { data = JSON.parse(String(text)); } catch (e2) { return { ok: false, err: '看不懂這串文字' }; }
    }
    const raw = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : null);
    if (!raw) return { ok: false, err: '看不懂這串文字' };
    const items = []; let skipped = 0;
    for (const x of raw.slice(0, 500)) {
      const m = validMelody(x && x.m);
      if (!m) { skipped++; continue; }
      items.push({ name: String((x && x.name) || '匯入的旋律').slice(0, 40), t: Number(x.t) || Date.now(), m });
    }
    return { ok: items.length > 0, items, skipped, err: items.length ? '' : '裡面沒有可用的旋律' };
  }

  // ---- 內建範例 ----
  const EX_BARS = [
    { c: 0, n: [{ d: 2, b: 1 }, { d: 4, b: 1 }, { d: 7, b: 2 }] },
    { c: 5, n: [{ d: 5, b: 1 }, { d: 4, b: .5 }, { d: 2, b: .5 }, { d: 4, b: 2 }] },
    { c: 3, n: [{ d: 3, b: 1 }, { d: 5, b: 1 }, { d: 7, b: 1 }, { d: 8, b: 1 }] },
    { c: 4, n: [{ d: 9, b: 1 }, { d: 8, b: .5 }, { d: 6, b: .5 }, { d: 7, b: 2 }] }
  ];
  const EXAMPLES = [
    { name: '範例：四小節旋律（C 大調）', t: 1, m: { v: 1, key: 'C', mode: 'major', tempo: 92, bars: clone(EX_BARS) } },
    { name: '範例：四小節旋律（C 小調）', t: 2, m: { v: 1, key: 'C', mode: 'minor', tempo: 84, bars: clone(EX_BARS) } }
  ];

  const api = {
    MAX_BARS, SCALES, KEYS, MOODS, MOOD_IDS, SCALE_DEFS, SCALE_IDS, DEMO_SCALES, RHYTHMS, LO, HI, EXAMPLES,
    semi, nSemi, labelN, barTones, chordName, keyName, tonicMidi, scalePool, halfSize,
    generate, regenHalf, switchMode, scaleDemo, events, toText, barText,
    pickRhythm, onsets, judge,
    TECHS, addTechniques, stripTechniques, cleanTechniques, hasTechniques,
    validMelody, exportList, importText, clone
  };
  root.Music = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
