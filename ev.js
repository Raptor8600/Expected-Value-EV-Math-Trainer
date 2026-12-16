/* =====================================================================
   EV Math Trainer — scenario generators (pure logic, no DOM, runs in Node)
   ---------------------------------------------------------------------
   Every question is built fresh from random numbers, so answers can't be
   memorised. Each generator returns:
     text    the scenario            e.g. "Pay $4 to spin a prize wheel."
     lines   the outcomes            e.g. ["40% → win $12", "otherwise → lose $6"]
     outs    the maths behind them   [{n, d, v}] = chance n/d of getting $v (v < 0 = a loss)
     cost    what you pay to play (0 if free)
     a       the exact EV in dollars (always a whole number of cents)
     rule    the EV formula with this question's numbers
     steps   numbers-only hint lines, revealed one at a time

   Hint markup (turned into colours by game.js):
     [[x]] new / changed number   {{.}} decimal point that moved
     ~~x~~ zeros removed          ⟵ decimal point moves left (1 arrow = 1 place)
     «x»   short label
   ===================================================================== */
(function (root) {
  'use strict';

  /* ---------- randomness (crypto RNG) ---------- */
  const cr = (root.crypto && root.crypto.getRandomValues) ? root.crypto : require('crypto').webcrypto;
  function rand01() { const u = new Uint32Array(1); cr.getRandomValues(u); return u[0] / 4294967296; }
  const ri = (a, b) => a + Math.floor(rand01() * (b - a + 1));
  const pick = (arr) => arr[Math.floor(rand01() * arr.length)];
  const chance = (p) => rand01() < p;
  function riWhere(a, b, ok) { for (let i = 0; i < 400; i++) { const x = ri(a, b); if (ok(x)) return x; } return null; }

  /* ---------- number helpers ---------- */
  const r = (x) => Math.round(x * 1e9) / 1e9;
  function fmt(x) {
    x = r(x); if (x === 0) return '0';
    return (x < 0 ? '−' : '') + Math.abs(x).toFixed(9).replace(/\.?0+$/, '');
  }
  function money(x) {
    x = r(x); const a = Math.abs(x);
    return (x < 0 ? '−$' : '$') + (Number.isInteger(a) ? String(a) : a.toFixed(2));
  }
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a; };

  /* ---------- markup ---------- */
  const C = (s) => `[[${s}]]`;
  const M = (s) => `{{${s}}}`;
  const X = (s) => `~~${s}~~`;
  const L = (s) => `   «${s}»`;
  const LA = (k) => '⟵'.repeat(k);
  function hiNum(s) { const i = s.indexOf('.'); return i < 0 ? C(s) : C(s.slice(0, i)) + M('.') + C(s.slice(i + 1)); }
  // n ÷ 10^k: drop zeros if it can, otherwise show the decimal point moving left
  function shiftL(n, k) {
    const res = r(n / Math.pow(10, k)), s = fmt(n);
    if (Number.isInteger(n) && s.length > k && s.endsWith('0'.repeat(k))) return `${s.slice(0, -k)}${X('0'.repeat(k))} → ${C(fmt(res))}`;
    return `${hiNum(fmt(res))} ${LA(k)}`;
  }
  // a × b, splitting a two-digit number when both are awkward: 15 × 24 = (10 + 5) × 24
  function mulTxt(a, b) {
    const p = r(a * b);
    if (a >= 10 && a < 100 && b >= 10 && a % 10 && b % 10) {
      const t = a - (a % 10), u = a % 10;
      return `${a} × ${b} = (${t} + ${u}) × ${b} = ${t * b} + ${u * b} = ${p}`;
    }
    if (b >= 10 && b < 100 && a >= 10 && b % 10 && a % 10) return mulTxt(b, a);
    return `${a} × ${b} = ${p}`;
  }

  /* ---------- outcomes ---------- */
  const O = (n, d, v) => ({ n, d, v });
  const pTxt = (o) => (o.d === 100 ? `${o.n}%` : `${o.n}/${o.d}`);
  const val = (o) => r(o.n * o.v / o.d);
  const win = (v) => (v > 0 ? `win ${money(v)}` : v < 0 ? `lose ${money(-v)}` : 'nothing');

  // one outcome's share of the EV, e.g. 40% × 12 → 40 × 12 = 480 → 4.8
  function termLine(o) {
    const V = Math.abs(o.v), m = r(o.n * V / o.d);
    let s;
    if (o.d === 100) s = `${o.n}% × ${V} → ${mulTxt(o.n, V)} → ${shiftL(o.n * V, 2)}`;
    else if (V % o.d === 0) {
      const q = V / o.d;
      s = o.n === 1 ? `1/${o.d} × ${V} → ${V} ÷ ${o.d} = ${C(fmt(m))}`
        : `${o.n}/${o.d} × ${V} → ${V} ÷ ${o.d} = ${q} → ${q} × ${o.n} = ${C(fmt(m))}`;
    } else {
      s = o.n === 1 ? `1/${o.d} × ${V} → ${V} ÷ ${o.d} = ${C(fmt(m))}`
        : `${o.n}/${o.d} × ${V} → ${mulTxt(o.n, V)} → ${o.n * V} ÷ ${o.d} = ${C(fmt(m))}`;
    }
    if (o.v < 0) s += ` → ${C(fmt(-m))}${L('loss')}`;
    return { s, v: o.v < 0 ? -m : m };
  }
  const signedJoin = (vals) => vals.map((v, i) => (i === 0 ? fmt(v) : v < 0 ? `− ${fmt(-v)}` : `+ ${fmt(v)}`)).join(' ');
  function costLine(S, cost) { return `${fmt(S)} − ${fmt(cost)} = ${C(fmt(r(S - cost)))}${L('pay')}`; }
  // the standard chain: each outcome → add them up → take off the cost
  function evSteps(outs, cost, pre) {
    const steps = pre ? pre.slice() : [];
    const terms = outs.filter((o) => o.v !== 0).map(termLine);
    terms.forEach((t) => steps.push(t.s));
    const S = r(terms.reduce((a, t) => a + t.v, 0));
    if (terms.length > 1) steps.push(`${signedJoin(terms.map((t) => t.v))} = ${C(fmt(S))}`);
    if (cost) steps.push(costLine(S, cost));
    return steps;
  }
  function formula(outs, cost) {
    const parts = outs.filter((o) => o.v !== 0);
    let s = 'EV = ' + parts.map((o, i) => `${o.v < 0 ? (i ? '− ' : '−') : i ? '+ ' : ''}${pTxt(o)} × ${Math.abs(o.v)}`).join(' ');
    if (cost) s += ` − ${fmt(cost)}`;
    return s;
  }
  const restLine = (ps) => `100% − ${ps.map((p) => p + '%').join(' − ')} = ${C(100 - ps.reduce((a, b) => a + b, 0) + '%')}${L('the rest')}`;

  // finish a question: exact EV in whole cents, or null (generate() will retry)
  function mk(q) {
    const cost = q.cost || 0;
    const cents = r(q.outs.reduce((a, o) => a + 100 * o.n * o.v / o.d, 0) - 100 * cost);
    if (!Number.isInteger(cents)) return null;
    return Object.assign({ cost, a: cents / 100, rule: formula(q.outs, cost), steps: evSteps(q.outs, cost) }, q, { cost, a: cents / 100 });
  }
  // a cost near the prize value, so EV lands on both sides of 0
  const costNear = (S, lo, hi) => Math.max(1, Math.round(S) + ri(lo, hi));

  /* ---------- percent sets ---------- */
  // k distinct percents, multiples of `step`, that leave at least `left`% over
  function pcts(k, step, left, pool) {
    for (let t = 0; t < 200; t++) {
      const ps = [];
      for (let i = 0; i < k; i++) ps.push(pool ? pick(pool) : step * ri(1, Math.floor((100 - left) / step)));
      if (new Set(ps).size === k && ps.reduce((a, b) => a + b, 0) <= 100 - left) return ps;
    }
    return null;
  }
  const MESSY = [1, 2, 3, 4, 5, 5, 15, 15, 35, 45, 6, 8, 12, 24, 36, 18, 7, 9];
  // sort big percents first, give the rarest outcome the biggest prize
  const desc = (a) => a.slice().sort((x, y) => y - x);
  const asc = (a) => a.slice().sort((x, y) => x - y);

  const ITEMS = ['gift card', 'pair of earbuds', 'video game', 'hoodie', 'smartwatch', 'sticker pack', 'phone case', 'keyboard', 'snack bundle'];
  const PLAYS = { wheel: 'spin the prize wheel', box: 'open a mystery box', loss: 'play a street game' };

  /* =====================================================================
     Scenario types
     ===================================================================== */
  const CATS = { coin: 'Coin flip', die: 'Dice', wheel: 'Prize wheel', raffle: 'Raffle', box: 'Mystery box', loss: 'Win or lose' };
  const ICON = { coin: '🪙', die: '🎲', wheel: '🎡', raffle: '🎟️', box: '📦', loss: '⚖️' };
  const GEN = {};

  /* ---- coin ---- */
  GEN.coin = {
    easy() {
      const X = ri(2, 60), side = pick(['Heads', 'Tails']), other = side === 'Heads' ? 'Tails' : 'Heads';
      return mk({ text: 'Flip a coin. It\'s free.', lines: [`${side} → win ${money(X)}`, `${other} → nothing`], outs: [O(1, 2, X), O(1, 2, 0)] });
    },
    medium() {
      if (chance(0.35)) {   // two coins, paid per head
        const X = ri(2, 20), c = costNear(X, -3, 2);
        return mk({ text: `Pay ${money(c)} to flip 2 coins.`, lines: [`Each head → win ${money(X)}`], cost: c,
          outs: [O(1, 4, 0), O(2, 4, X), O(1, 4, 2 * X)], rule: `EV = (1/2 + 1/2) × ${X} − ${c}`,
          steps: [`1/2 + 1/2 = ${C('1')}${L('average heads')}`, `1 × ${X} = ${C(X)}`, costLine(X, c)] });
      }
      const X = ri(4, 30), Y = chance(0.5) ? 0 : ri(1, X - 1), c = costNear((X + Y) / 2, -3, 2);
      return mk({ text: `Pay ${money(c)} to flip a coin.`, lines: [`Heads → ${win(X)}`, `Tails → ${win(Y)}`], cost: c, outs: [O(1, 2, X), O(1, 2, Y)] });
    },
    hard() {
      if (chance(0.5)) {   // two coins: HH / TT / one of each
        const X = ri(6, 40), Y = ri(2, 20), Z = chance(0.4) ? 0 : ri(1, 10), c = chance(0.5) ? 0 : ri(1, 6);
        const outs = [O(1, 4, X), O(1, 4, -Y), O(2, 4, Z)];
        return mk({ text: c ? `Pay ${money(c)} to flip 2 coins.` : 'Flip 2 coins. Free to play.', cost: c, outs,
          lines: [`Both heads → ${win(X)}`, `Both tails → ${win(-Y)}${c ? ' more' : ''}`, `One of each → ${win(Z)}`],
          steps: evSteps(outs, c, [`1/2 × 1/2 = ${C('1/4')}${L('HH')}`, `1 − 1/4 − 1/4 = ${C('2/4')}${L('HT or TH')}`]) });
      }
      // three coins: all heads vs everything else
      const X = 2 * ri(10, 50), Y = 2 * ri(1, 4), c = chance(0.4) ? ri(1, 3) : 0;
      const outs = [O(1, 8, X), O(7, 8, -Y)];
      return mk({ text: c ? `Pay ${money(c)} to flip 3 coins.` : 'Flip 3 coins. Free to play.', cost: c, outs,
        lines: [`All 3 heads → ${win(X)}`, `Anything else → ${win(-Y)}${c ? ' more' : ''}`],
        steps: evSteps(outs, c, [`1/2 × 1/2 × 1/2 = ${C('1/8')}${L('HHH')}`, `1 − 1/8 = ${C('7/8')}`]) });
    },
  };

  /* ---- dice ---- */
  const FACES = { 1: () => { const f = ri(1, 6); return `Roll a ${f}`; }, 2: () => pick(['Roll 5 or 6', 'Roll 1 or 2', 'Roll 3 or 4']), 3: () => pick(['Roll an even number', 'Roll an odd number', 'Roll 4, 5 or 6', 'Roll 1, 2 or 3']) };
  GEN.die = {
    easy() {
      const k = pick([1, 2, 3]), X = k === 3 ? ri(2, 30) : 3 * ri(1, 10);
      return mk({ text: 'Roll a die. It\'s free.', lines: [`${FACES[k]()} → win ${money(X)}`, 'Anything else → nothing'], outs: [O(k, 6, X), O(6 - k, 6, 0)] });
    },
    medium() {
      const X = 3 * ri(3, 20), Y = 3 * ri(1, 6), c = costNear((X + 2 * Y) / 6, -2, 2), [f1, f2, f3] = pick([['6', '4 or 5', '1, 2 or 3'], ['1', '2 or 3', '4, 5 or 6'], ['6', '1 or 2', '3, 4 or 5']]);
      return mk({ text: `Pay ${money(c)} to roll a die.`, lines: [`Roll a ${f1} → win ${money(X)}`, `Roll ${f2} → win ${money(Y)}`, `Roll ${f3} → nothing`],
        cost: c, outs: [O(1, 6, X), O(2, 6, Y), O(3, 6, 0)] });
    },
    hard() {
      const v = ri(1, 3);
      if (v === 1) {   // prize = k × the roll
        const k = ri(1, 9), c = costNear(3.5 * k, -4, 2);
        return mk({ text: `Pay ${money(c)} to roll a die. You win ${money(k)} × the number you roll.`, lines: [`Roll 1 → ${money(k)}`, '…', `Roll 6 → ${money(6 * k)}`],
          cost: c, outs: [1, 2, 3, 4, 5, 6].map((f) => O(1, 6, k * f)), rule: `EV = (1 + 2 + 3 + 4 + 5 + 6) ÷ 6 × ${k} − ${c}`,
          steps: [`(1 + 6) ÷ 2 = ${C('3.5')}${L('average roll')}`, `3.5 × ${k} = ${C(fmt(3.5 * k))}`, costLine(3.5 * k, c)] });
      }
      if (v === 2) {   // two dice, doubles
        const X = 3 * ri(4, 20), Y = 3 * ri(1, 3), c = chance(0.4) ? ri(1, 3) : 0;
        const outs = [O(1, 6, X), O(5, 6, -Y)];
        return mk({ text: c ? `Pay ${money(c)} to roll 2 dice.` : 'Roll 2 dice. Free to play.', cost: c, outs,
          lines: [`Doubles → win ${money(X)}`, `Anything else → lose ${money(Y)}${c ? ' more' : ''}`],
          steps: evSteps(outs, c, [`6 × 1/36 = 6/36 = ${C('1/6')}${L('doubles')}`, `1 − 1/6 = ${C('5/6')}`]) });
      }
      const X = 3 * ri(4, 15), Y = 3 * ri(1, 4), Z = 3 * ri(1, 3), c = ri(1, 5);   // win / lose / small win
      return mk({ text: `Pay ${money(c)} to roll a die.`, cost: c, outs: [O(1, 6, X), O(3, 6, Z), O(2, 6, -Y)],
        lines: [`Roll a 6 → win ${money(X)}`, `Roll 3, 4 or 5 → win ${money(Z)}`, `Roll 1 or 2 → lose ${money(Y)} more`] });
    },
  };

  /* ---- prize wheel ---- */
  GEN.wheel = {
    easy() {
      const p = pick([10, 20, 25, 30, 40, 50, 60, 75, 80]), X = ri(2, 30);
      return mk({ text: 'Spin a free prize wheel.', lines: [`${p}% → win ${money(X)}`, `${100 - p}% → nothing`], outs: [O(p, 100, X), O(100 - p, 100, 0)] });
    },
    medium() {
      const ps = desc(pcts(2, 10, 10)), vs = asc([ri(2, 9), ri(10, 30)]), S = val(O(ps[0], 100, vs[0])) + val(O(ps[1], 100, vs[1]));
      const c = costNear(S, -3, 2), rest = 100 - ps[0] - ps[1];
      return mk({ text: `Pay ${money(c)} to spin a prize wheel.`, cost: c, outs: [O(ps[0], 100, vs[0]), O(ps[1], 100, vs[1]), O(rest, 100, 0)],
        lines: [`${ps[0]}% → win ${money(vs[0])}`, `${ps[1]}% → win ${money(vs[1])}`, `${rest}% → nothing`] });
    },
    hard() {
      if (chance(0.5)) {   // equal slices
        const N = pick([5, 8, 10, 12, 16, 20]), k = ri(2, 3);
        const cnt = []; let left = N - 1;
        for (let i = 0; i < k; i++) { const n = ri(1, Math.max(1, Math.min(4, left - (k - 1 - i)))); cnt.push(n); left -= n; }
        if (left < 1) return null;
        const vs = desc([ri(25, 80), ri(8, 24), ri(2, 7)]).slice(0, k), cs = asc(cnt);
        const T = cs.reduce((a, n, i) => a + n * vs[i], 0), c = costNear(T / N, -3, 2), zero = N - cs.reduce((a, b) => a + b, 0);
        if ((100 * T) % N) return null;
        return mk({ text: `Pay ${money(c)} to spin a wheel with ${N} equal slices.`, cost: c,
          lines: [...cs.map((n, i) => `${n} slice${n > 1 ? 's' : ''} → ${money(vs[i])}`), `${zero} slice${zero > 1 ? 's' : ''} → nothing`],
          outs: [...cs.map((n, i) => O(n, N, vs[i])), O(zero, N, 0)],
          rule: `EV = (${cs.map((n, i) => `${n} × ${vs[i]}`).join(' + ')}) ÷ ${N} − ${c}`,
          steps: [`${cs.map((n, i) => `${n} × ${vs[i]}`).join(' + ')} = ${cs.map((n, i) => n * vs[i]).join(' + ')} = ${C(T)}${L('all slices')}`,
            `${T} ÷ ${N} = ${C(fmt(T / N))}${L('per spin')}`, costLine(r(T / N), c)] });
      }
      const ps = pcts(3, 1, 20, MESSY); if (!ps) return null;
      const P = desc(ps), vs = [ri(3, 12), ri(13, 40), ri(60, 300)];
      const S = P.reduce((a, p, i) => a + p * vs[i] / 100, 0), c = costNear(S, -4, 2), rest = 100 - P.reduce((a, b) => a + b, 0);
      return mk({ text: `Pay ${money(c)} to spin the big wheel.`, cost: c, outs: [...P.map((p, i) => O(p, 100, vs[i])), O(rest, 100, 0)],
        lines: [...P.map((p, i) => `${p}% → win ${money(vs[i])}`), `${rest}% → nothing`] });
    },
  };

  /* ---- raffle ---- */
  GEN.raffle = {
    easy() {
      const N = pick([2, 3, 4, 5, 6, 8, 10, 20, 25, 40, 50, 100]);
      const X = riWhere(Math.max(2, Math.ceil(N / 2)), N * 3, (x) => (100 * x) % N === 0); if (X == null) return null;
      return mk({ text: `You get a free raffle ticket. ${N} tickets are in the draw.`, lines: [`1 winning ticket → ${money(X)}`], outs: [O(1, N, X), O(N - 1, N, 0)] });
    },
    medium() {
      const N = pick([10, 20, 25, 40, 50, 100]), two = chance(0.5);
      const X = ri(Math.ceil(N / 2), 3 * N), Y = two ? ri(2, Math.max(3, Math.floor(X / 3))) : 0, T = X + Y;
      if ((100 * T) % N) return null;
      const c = costNear(T / N, -2, 2);
      return mk({ text: `Buy 1 raffle ticket for ${money(c)}. ${N} tickets are sold.`, cost: c,
        lines: two ? [`1st prize → ${money(X)}`, `2nd prize → ${money(Y)}`] : [`1 prize → ${money(X)}`],
        outs: two ? [O(1, N, X), O(1, N, Y), O(N - 2, N, 0)] : [O(1, N, X), O(N - 1, N, 0)],
        rule: two ? `EV = (${X} + ${Y}) ÷ ${N} − ${c}` : `EV = ${X} ÷ ${N} − ${c}`,
        steps: [...(two ? [`${X} + ${Y} = ${C(T)}${L('all prizes')}`] : []), `${T} ÷ ${N} = ${C(fmt(T / N))}${L('per ticket')}`, costLine(r(T / N), c)] });
    },
    hard() {
      const N = pick([100, 200, 250, 400, 500, 1000]), k = ri(2, 5), c = pick([1, 2, 3, 5, 10]);
      const P = desc([ri(N / 2, 2 * N), ri(N / 10, N / 2), ri(10, N / 10)].map(Math.round)), T = P.reduce((a, b) => a + b, 0);
      if ((100 * T) % N) return null;
      const per = r(T / N), each = r(per - c);
      return mk({ text: `A raffle sells ${N} tickets at ${money(c)} each. You buy ${k}. What's the EV of your ${k} tickets?`, cost: k * c, multi: true,
        lines: P.map((p, i) => `${['1st', '2nd', '3rd'][i]} prize → ${money(p)}`), outs: P.map((p) => O(k, N, p)),
        rule: `EV = ((${P.join(' + ')}) ÷ ${N} − ${c}) × ${k}`,
        steps: [`${P.join(' + ')} = ${C(T)}${L('all prizes')}`, `${T} ÷ ${N} = ${C(fmt(per))}${L('per ticket')}`, costLine(per, c),
          `${fmt(each)} × ${k} = ${C(fmt(r(each * k)))}${L(`${k} tickets`)}`] });
    },
  };

  /* ---- mystery box ---- */
  GEN.box = {
    easy() {
      const p = pick([10, 20, 25, 30, 40, 50, 60, 75, 80, 90]), X = ri(3, 40), it = pick(ITEMS);
      return mk({ text: 'You get a free mystery box.', lines: [`${p}% → a ${money(X)} ${it}`, `${100 - p}% → empty`], outs: [O(p, 100, X), O(100 - p, 100, 0)] });
    },
    medium() {
      const k = ri(2, 3), full = chance(0.4);
      const ps = full && k === 3 ? pick([[50, 30, 20], [60, 30, 10], [40, 40, 20], [70, 20, 10], [50, 25, 25]]) : pcts(k, 10, 10, [10, 20, 25, 30, 40, 50, 60]);
      if (!ps) return null;
      const P = desc(ps), vs = asc(P.map(() => ri(2, 30))), rest = 100 - P.reduce((a, b) => a + b, 0);
      if (new Set(vs).size < vs.length) return null;
      const S = P.reduce((a, p, i) => a + p * vs[i] / 100, 0), c = costNear(S, -3, 2);
      return mk({ text: `A mystery box costs ${money(c)}.`, cost: c, outs: [...P.map((p, i) => O(p, 100, vs[i])), ...(rest ? [O(rest, 100, 0)] : [])],
        lines: [...P.map((p, i) => `${p}% → a ${money(vs[i])} item`), ...(rest ? [`${rest}% → empty`] : [])] });
    },
    hard() {
      const k = ri(3, 4), ps = pcts(k, 1, 10, MESSY); if (!ps) return null;
      const P = desc(ps), vs = asc(P.map((_, i) => ri([3, 10, 30, 100][i], [9, 29, 90, 500][i])));
      const rest = 100 - P.reduce((a, b) => a + b, 0), S = P.reduce((a, p, i) => a + p * vs[i] / 100, 0), c = costNear(S, -5, 3);
      return mk({ text: `A premium mystery box costs ${money(c)}.`, cost: c, outs: [...P.map((p, i) => O(p, 100, vs[i])), O(rest, 100, 0)],
        lines: [...P.map((p, i) => `${p}% → a ${money(vs[i])} item`), `${rest}% → empty`] });
    },
  };

  /* ---- win or lose ---- */
  GEN.loss = {
    easy() {
      const p = pick([10, 20, 25, 30, 40, 50, 60]), Y = ri(2, 30);
      return mk({ text: 'Someone hands you a free "risk card". You don\'t pay to hold it.', lines: [`${p}% → you lose ${money(Y)}`, `${100 - p}% → nothing happens`], outs: [O(p, 100, -Y), O(100 - p, 100, 0)] });
    },
    medium() {
      const p = pick([20, 25, 30, 40, 50, 60, 70, 75]), X = ri(5, 25), Y = ri(1, 8), q = 100 - p;
      const c = costNear(p * X / 100 - q * Y / 100, -2, 2), outs = [O(p, 100, X), O(q, 100, -Y)];
      return mk({ text: `Pay ${money(c)} to play.`, cost: c, outs, lines: [`${p}% → win ${money(X)}`, `otherwise → lose ${money(Y)} more`],
        steps: evSteps(outs, c, [restLine([p])]) });
    },
    hard() {
      const ps = pcts(2, 5, 10, [5, 10, 15, 20, 25, 30, 35, 40, 45]); if (!ps) return null;
      const P = desc(ps), vs = asc([ri(2, 12), ri(13, 60)]), q = 100 - P[0] - P[1], Y = ri(2, 15);
      const free = chance(0.3), S = P[0] * vs[0] / 100 + P[1] * vs[1] / 100 - q * Y / 100, c = free ? 0 : costNear(S, -3, 2);
      if (!free && c < 1) return null;
      const outs = [O(P[0], 100, vs[0]), O(P[1], 100, vs[1]), O(q, 100, -Y)];
      return mk({ text: free ? 'A free side bet.' : `Pay ${money(c)} to play.`, cost: c, outs,
        lines: [`${P[0]}% → win ${money(vs[0])}`, `${P[1]}% → win ${money(vs[1])}`, `otherwise → lose ${money(Y)}${free ? '' : ' more'}`],
        steps: evSteps(outs, c, [restLine(P)]) });
    },
  };

  /* =====================================================================
     Picking questions + checking answers
     ===================================================================== */
  const DIFFS = ['easy', 'medium', 'hard'];
  const TYPES = Object.keys(CATS).map((id) => ({ id, cat: id, name: CATS[id], icon: ICON[id], diffs: DIFFS }));
  const recent = [];
  function valid(Q) {
    if (!Q || !isFinite(Q.a) || !Q.steps || !Q.steps.length || !Q.outs.length) return false;
    const all = [Q.text, Q.rule, ...Q.lines, ...Q.steps].join('\n');
    return !/NaN|undefined|Infinity|null|e[+-]\d/.test(all);
  }
  function generate(diff, cats, id) {
    const pool = id ? [id] : [...cats].filter((c) => GEN[c]);
    if (!pool.length) throw new Error('No scenario types selected');
    let fallback = null;
    for (let tries = 0; tries < 200; tries++) {
      const cat = pick(pool);
      let Q = null;
      try { Q = GEN[cat][diff](); } catch (e) { Q = null; }
      if (!valid(Q)) continue;
      Q = Object.assign({ multi: false }, Q, { id: cat, cat, name: CATS[cat], icon: ICON[cat], diff });
      const key = Q.text + Q.lines.join('|');
      if (recent.includes(key)) { fallback = Q; continue; }
      recent.push(key); if (recent.length > 60) recent.shift();
      return Q;
    }
    if (fallback) return fallback;
    throw new Error('Could not generate a question');
  }

  function parseAnswer(str) {
    let s = String(str).trim().replace(/[,\s$]/g, '').replace(/[−–—]/g, '-');
    if (/^\(.*\)$/.test(s)) s = '-' + s.slice(1, -1);   // (0.25) = −0.25, accountant style
    if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
    return { v: parseFloat(s) };
  }
  // right = exact to the cent · close = within 1% · plus two common slips
  function check(Q, ans) {
    const a = Q.a, v = ans.v, d = Math.abs(v - a);
    if (d < 0.005) return 'right';
    if (Q.cost && Math.abs(v - (a + Q.cost)) < 0.005) return 'nocost';
    if (a !== 0 && Math.abs(v + a) < 0.005) return 'sign';
    if (a !== 0 && d / Math.abs(a) <= 0.01) return 'close';
    return 'wrong';
  }
  const answerText = (Q) => money(Q.a);

  const api = { TYPES, CATS, ICON, DIFFS, GEN, generate, parseAnswer, check, answerText, fmt, money, pTxt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.EVT = api;
})(typeof window !== 'undefined' ? window : globalThis);
