/* EV Math Trainer — UI (question logic lives in ev.js) */
(function () {
    'use strict';
    const T = window.EVT;
    const $ = (id) => document.getElementById(id);
    const PTS = { easy: 1, medium: 2, hard: 3 };
    const STATS_KEY = 'evt.stats.v1', PREF_KEY = 'evt.prefs.v1';
    const DIFF_RANK = { easy: 1, medium: 2, hard: 3 };
    const DIFF_NAME = ['', 'Easy', 'Medium', 'Hard'];

    const sfx = { click: new Audio('click.mp3'), win: new Audio('success.mp3') };

    const S = {
        diff: null, cats: new Set(Object.keys(T.CATS)), rounds: 10, hint: 'step', sound: true,
        round: 0, score: 0, streak: 0, best: 0, log: [], drill: null, drillDiff: null,
        Q: null, state: 'idle', attempts: 0, shown: 0, t0: 0, timer: null,
    };

    /* ---------- persistence (this browser's localStorage) ---------- */
    function loadPrefs() {
        try {
            const p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
            if (DIFF_RANK[p.diff]) S.diff = p.diff;
            if (Array.isArray(p.cats)) S.cats = new Set(p.cats.filter((c) => T.CATS[c]));
            if (p.rounds !== undefined) S.rounds = p.rounds;
            if (p.hint) S.hint = p.hint;
            if (p.sound !== undefined) S.sound = p.sound;
        } catch (e) { /* ignore */ }
    }
    function savePrefs() {
        try { localStorage.setItem(PREF_KEY, JSON.stringify({ diff: S.diff, cats: [...S.cats], rounds: S.rounds, hint: S.hint, sound: S.sound })); } catch (e) { /* ignore */ }
    }
    function stats() { try { return JSON.parse(localStorage.getItem(STATS_KEY) || '{}'); } catch (e) { return {}; } }
    const META = '_meta';
    const today = () => new Date().toLocaleDateString('en-CA');
    function recordStat(id, ok, ms, diff) {
        const st = stats(); const s = st[id] || { n: 0, ok: 0, ms: 0, h: [] };
        s.n++; if (ok) s.ok++; s.ms += ms;
        // last 8 tries: [right first try?, difficulty, seconds]
        s.h = (s.h || []).concat([[ok ? 1 : 0, DIFF_RANK[diff] || 1, Math.round(ms / 100) / 10]]).slice(-8);
        if (ok) s.hi = Math.max(s.hi || 0, DIFF_RANK[diff] || 0);
        st[id] = s;
        const m = st[META] || { days: [] };
        if (m.days[m.days.length - 1] !== today()) m.days = m.days.concat(today()).slice(-400);
        st[META] = m;
        try { localStorage.setItem(STATS_KEY, JSON.stringify(st)); } catch (e) { /* ignore */ }
    }

    /* ---------- skill score: accuracy × difficulty × speed ---------- */
    const LEVELS = [
        { key: 'new', label: 'Not started' },
        { key: 'learning', label: 'Still learning' },
        { key: 'familiar', label: 'Almost there' },
        { key: 'mastered', label: 'Mastered' },
    ];
    const TARGET = { 1: 15, 2: 30, 3: 50 };   // seconds that count as "fast" per difficulty
    const diffWeight = (d) => [0, 0.55, 0.775, 1][d] || 0.55;   // Easy 55% · Medium 78% · Hard 100%
    function speedWeight(d, sec) {   // within target = full credit, 3× the target or slower = half
        if (sec == null) return 0.8;
        const tg = TARGET[d] || 30;
        return sec <= tg ? 1 : sec >= 3 * tg ? 0.5 : 1 - 0.25 * (sec - tg) / tg;
    }
    function skill(s) {
        if (!s || !s.n) return 0;
        const h = s.h || [];
        const pts = h.reduce((a, [ok, d, sec]) => a + (ok ? diffWeight(d) * speedWeight(d, sec) : 0), 0);
        return Math.round(pts / Math.max(h.length, 5) * 100);   // fewer than 5 tries can't score high yet
    }
    function level(s) {
        if (!s || !s.n) return 0;
        const sc = skill(s), last3 = (s.h || []).slice(-3);
        if (sc >= 80 && last3.length === 3 && last3.every((x) => x[0])) return 3;
        if (sc >= 50) return 2;
        return 1;
    }
    function dayStreak(days) {
        let n = 0; const d = new Date();
        if (days[days.length - 1] !== today()) d.setDate(d.getDate() - 1);   // not played today yet: count from yesterday
        for (let i = days.length - 1; i >= 0; i--) {
            if (days[i] !== d.toLocaleDateString('en-CA')) break;
            n++; d.setDate(d.getDate() - 1);
        }
        return n;
    }

    function play(name) {
        if (!S.sound) return;
        const a = sfx[name];
        try { a.currentTime = 0; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
    }

    /* ---------- markup → HTML ---------- */
    function md(s) {
        return s
            .replace(/\[\[(.+?)\]\]/g, '<b class="chg">$1</b>')
            .replace(/\{\{(.+?)\}\}/g, '<b class="mov">$1</b>')
            .replace(/~~(.+?)~~/g, '<s class="rm">$1</s>')
            .replace(/«(.+?)»/g, '<span class="lbl">$1</span>')
            .replace(/(⟵+)/g, '<span class="shift">$1</span>')
            .replace(/ → /g, ' <span class="arr">→</span> ');
    }
    const fracify = (s) => s.replace(/(?<![\d.])(\d+)\/(\d+)(?![\d.])/g, '<span class="frac"><span>$1</span><span>$2</span></span>');
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    function show(id) { ['setup', 'game', 'summary'].forEach((x) => { $(x).hidden = x !== id; }); }

    /* ================= SETUP ================= */
    function buildSetup() {
        document.querySelectorAll('.diff-btn').forEach((b) => { b.onclick = () => { S.diff = b.dataset.diff; savePrefs(); play('click'); refreshSetup(); }; });
        document.querySelectorAll('#hintModes button').forEach((b) => { b.onclick = () => { S.hint = b.dataset.mode; savePrefs(); refreshSetup(); }; });
        const wrap = $('cats');
        T.TYPES.forEach((t) => {
            const b = document.createElement('button');
            b.className = 'chip'; b.dataset.cat = t.id; b.textContent = `${t.icon} ${t.name}`;
            b.onclick = () => { if (S.cats.has(t.id)) S.cats.delete(t.id); else S.cats.add(t.id); savePrefs(); refreshSetup(); };
            wrap.appendChild(b);
        });
        $('allCats').onclick = () => { S.cats = new Set(Object.keys(T.CATS)); savePrefs(); refreshSetup(); };
        $('noCats').onclick = () => { S.cats = new Set(); savePrefs(); refreshSetup(); };
        $('rounds').value = String(S.rounds);
        $('rounds').onchange = () => { S.rounds = +$('rounds').value; savePrefs(); };
        $('startBtn').onclick = () => { S.drill = null; S.drillDiff = null; play('click'); startGame(); };
    }

    /* ---------- progress (main menu) ---------- */
    const bar = (counts, total) => '<div class="pbar">' + [3, 2, 1].map((l) =>
        counts[l] ? `<span class="lv${l}" style="width:${counts[l] / total * 100}%"></span>` : '').join('') + '</div>';
    function renderProgress() {
        const st = stats(), all = [0, 0, 0, 0];
        let answered = 0, right = 0, skillSum = 0;
        T.TYPES.forEach((t) => { const s = st[t.id]; all[level(s)]++; skillSum += skill(s); if (s) { answered += s.n; right += s.ok; } });
        const total = T.TYPES.length, overall = Math.round(skillSum / total), streak = dayStreak((st[META] || { days: [] }).days);
        $('progressTop').innerHTML = answered
            ? `📈 Skill <b>${overall}%</b> · ${all[3]} of ${total} types mastered${streak ? ` · 🔥 ${streak}-day streak` : ''} · <a href="#progress">see progress ↓</a>`
            : '';
        let html = `<div class="prog-head"><div><b class="big-num">${overall}%</b> skill <span class="muted">· ${all[3]}/${total} mastered</span></div>` +
            `<div class="prog-stats"><span><b>${answered}</b> answered</span><span><b>${answered ? Math.round(right / answered * 100) : 0}%</b> first try</span><span><b>${streak}</b> day streak</span></div></div>` +
            bar(all, total) +
            `<div class="prog-legend">${LEVELS.slice().reverse().map((L, i) => `<span><i class="dot lv${3 - i}"></i>${L.label} <b>${all[3 - i]}</b></span>`).join('')}</div>`;
        html += '<table class="prog-table">' + T.TYPES.map((t) => {
            const s = st[t.id], lv = level(s), h = s ? s.h || [] : [], sc = skill(s);
            const timed = h.filter((x) => x[2] != null), fastN = timed.filter((x) => x[0] && x[2] <= TARGET[x[1]]).length;
            const meta = s ? [`skill <b>${sc}%</b>`, `${Math.round(s.ok / s.n * 100)}% right`, `${(s.ms / s.n / 1000).toFixed(1)}s avg`,
                timed.length ? `${fastN}/${timed.length} fast` : '', s.hi ? `best: ${DIFF_NAME[s.hi]}` : ''].filter(Boolean).join(' · ') : '';
            const diff = S.diff || 'easy';
            return `<tr><td><span class="lvtag lv${lv}">${LEVELS[lv].label}</span></td>` +
                `<td>${t.icon} ${esc(t.name)}${meta ? `<div class="pmeta">${meta}</div>` : ''}</td>` +
                `<td class="recent">${h.map(([ok, d, sec]) => `<i class="${ok ? (sec != null && sec > TARGET[d] ? 'slow' : 'ok') : 'no'}" style="height:${4 + 4 * d}px" title="${DIFF_NAME[d]}${sec != null ? ' · ' + sec + 's' : ''}"></i>`).join('')}</td>` +
                `<td><button class="small drill-p" data-id="${t.id}" data-diff="${diff}">Practice ▶</button></td></tr>`;
        }).join('') + '</table>';
        $('progressBody').innerHTML = html;
        document.querySelectorAll('.drill-p').forEach((b) => {
            b.onclick = () => { S.drill = b.dataset.id; S.drillDiff = b.dataset.diff; S.rounds = S.rounds || 10; startGame(); };
        });
    }
    function resetProgress() {
        if (!confirm('Reset ALL progress? Your mastery levels, streak and history will be erased. Your settings stay. This can\'t be undone.')) return;
        try { localStorage.removeItem(STATS_KEY); } catch (e) { /* ignore */ }
        renderProgress();
    }

    function refreshSetup() {
        renderProgress();
        document.querySelectorAll('.diff-btn').forEach((b) => b.classList.toggle('selected', b.dataset.diff === S.diff));
        document.querySelectorAll('#hintModes button').forEach((b) => b.classList.toggle('selected', b.dataset.mode === S.hint));
        document.querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', S.cats.has(b.dataset.cat)));
        const n = S.cats.size;
        $('poolInfo').textContent = !S.diff ? 'Pick a difficulty.' : n ? `${n} scenario type${n > 1 ? 's' : ''} in the mix. Every question gets fresh random numbers.` : 'Pick at least one scenario type.';
        $('startBtn').disabled = !S.diff || n === 0;
    }

    /* ================= GAME ================= */
    function startGame() {
        S.round = 0; S.score = 0; S.streak = 0; S.best = 0; S.log = [];
        show('game');
        next(false);
    }

    function next(same) {
        if (S.rounds && S.round >= S.rounds && !same) { summary(); return; }
        S.round++;
        const id = same && S.Q ? S.Q.id : S.drill;
        const diff = same && S.Q ? S.Q.diff : (S.drillDiff || S.diff);
        try { S.Q = T.generate(diff, S.cats, id); }
        catch (e) { $('result').textContent = 'Could not make a question. Pick other scenario types.'; return; }
        S.state = 'ask'; S.attempts = 0;
        S.shown = S.hint === 'step' ? 1 : 0;
        renderQuestion();
        renderHint();
        $('answer').value = '';
        $('answer').disabled = false;
        $('submitBtn').textContent = 'Check ⏎';
        $('skipBtn').hidden = false;
        $('afterBtns').hidden = true;
        $('result').className = 'result-box';
        $('result').textContent = 'Type the EV in dollars (e.g. 1.25 or -0.4) and press Enter.';
        updateTop();
        startTimer();
        $('answer').focus();
    }

    function renderQuestion() {
        const Q = S.Q;
        $('tag').innerHTML = `<span class="cat">${Q.icon} ${esc(Q.name)}</span> <span class="dtag ${Q.diff}">${Q.diff}</span>`;
        $('scenario').innerHTML = `<p class="scen-text">${esc(Q.text)}</p>` +
            `<ul class="outcomes">${Q.lines.map((l) => `<li>${fracify(esc(l)).replace(/ → /, ' <span class="arr">→</span> ')}</li>`).join('')}</ul>` +
            `<div class="ev-ask">EV = <span class="qm">?</span></div>`;
    }

    function renderHint(prevShown) {
        const Q = S.Q, done = S.state !== 'ask', total = Q.steps.length;
        const vis = done || S.hint === 'full' ? total : Math.min(S.shown, total);
        let html = '';
        if (done || S.hint !== 'after' || vis > 0) html += `<div class="rule">${fracify(md(esc(Q.rule)))}</div>`;
        if (vis > 0) {
            html += '<ol class="steps">';
            for (let i = 0; i < vis; i++) {
                const fresh = prevShown !== undefined && i >= prevShown ? ' new' : '';
                const blur = i === total - 1 && !done ? ' blurme' : '';
                html += `<li class="${fresh}${blur}"${blur ? ' title="Click to peek at the answer"' : ''}>${fracify(md(esc(Q.steps[i])))}</li>`;
            }
            html += '</ol>';
        } else {
            html += '<div class="hint-hidden">Hint hidden until you answer. Press <kbd>H</kbd> to peek one step.</div>';
        }
        $('hint').innerHTML = html;
        $('hint').querySelectorAll('li.blurme').forEach((li) => { li.onclick = () => li.classList.remove('blurme'); });
        const more = !done && vis < total;
        $('stepBtn').hidden = !more;
        $('allBtn').hidden = !more;
        $('stepBtn').textContent = `💡 Next step (H)  ${vis}/${total}`;
    }

    function revealStep() {
        if (S.state !== 'ask') return;
        const total = S.Q.steps.length, prev = S.hint === 'full' ? total : S.shown;
        if (prev >= total) return;
        S.shown = prev + 1;
        renderHint(prev);
        play('click');
    }
    function revealAll() { if (S.state !== 'ask') return; const prev = S.shown; S.shown = S.Q.steps.length; renderHint(prev); }

    const MISS = {
        close: (raw) => `🟡 <b>${raw}</b> is close (within 1%) but not exact to the cent.`,
        nocost: (raw) => `🟠 <b>${raw}</b> is what the prizes are worth, but you forgot to take off the <b>${T.money(S.Q.cost)}</b> you pay.`,
        sign: (raw) => `🔄 <b>${raw}</b> has the right size but the wrong sign. Is this game worth playing, or losing you money?`,
        wrong: (raw) => `❌ <b>${raw}</b> isn't it.`,
    };
    function submit() {
        if (S.state === 'done') { next(false); return; }
        const raw = $('answer').value;
        const ans = T.parseAnswer(raw);
        if (!ans) { shake(); return; }
        S.attempts++;
        const verdict = T.check(S.Q, ans);
        if (verdict === 'right') { finish(true); return; }
        if (S.attempts === 1) {
            const prev = S.shown; S.shown = S.Q.steps.length; renderHint(prev);
            $('result').className = 'result-box ' + (verdict === 'wrong' ? 'bad' : 'close');
            $('result').innerHTML = `${MISS[verdict](esc(raw))} All steps are open now. Follow them and try once more (half points).`;
            play('click');
            $('answer').select();
            return;
        }
        finish(false);
    }

    function finish(ok, skipped) {
        S.state = 'done';
        const ms = stopTimer();
        const pts = ok ? PTS[S.Q.diff] * (S.attempts === 1 ? 1 : 0.5) : 0;
        S.score += pts;
        const first = ok && S.attempts === 1;
        if (ok) { S.streak++; S.best = Math.max(S.best, S.streak); } else S.streak = 0;
        S.log.push({ id: S.Q.id, name: S.Q.name, icon: S.Q.icon, diff: S.Q.diff, ok, first, ms });
        recordStat(S.Q.id, first, ms, S.Q.diff);
        renderHint();
        const ans = T.answerText(S.Q), secs = (ms / 1000).toFixed(1);
        const verdict = S.Q.a > 0 ? 'worth playing on average' : S.Q.a < 0 ? 'loses money on average' : 'breaks even on average';
        const res = $('result');
        if (ok) {
            res.className = 'result-box ok';
            res.innerHTML = `✅ ${first ? 'Correct!' : 'Got it on the second try.'} EV = <b>${esc(ans)}</b> (${verdict}) · ${secs}s · +${pts} pt${pts === 1 ? '' : 's'}${S.streak >= 3 ? ` · 🔥 ${S.streak} in a row` : ''}`;
            play('win');
        } else {
            res.className = 'result-box bad';
            res.innerHTML = `${skipped ? '⏭ Revealed.' : '❌ Not this time.'} EV = <b>${esc(ans)}</b> (${verdict}). Read the steps, then press <b>R</b> for the same type with new numbers.`;
            play('click');
        }
        $('answer').disabled = true;
        $('skipBtn').hidden = true;
        $('submitBtn').textContent = 'Next ▶';
        $('afterBtns').hidden = false;
        updateTop();
        $('nextBtn').focus();
    }

    function shake() { const el = $('answer'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

    function updateTop() {
        $('scoreDisplay').textContent = `Score ${S.score}`;
        $('roundDisplay').textContent = S.rounds ? `Round ${S.round}/${Math.max(S.rounds, S.round)}` : `Round ${S.round}`;
        $('streakDisplay').textContent = `🔥 ${S.streak}`;
        $('muteBtn').textContent = S.sound ? '🔊' : '🔇';
    }
    function startTimer() {
        stopTimer();
        S.t0 = performance.now();
        S.timer = setInterval(() => { $('timer').textContent = ((performance.now() - S.t0) / 1000).toFixed(1) + 's'; }, 100);
    }
    function stopTimer() { if (S.timer) clearInterval(S.timer); S.timer = null; return S.t0 ? performance.now() - S.t0 : 0; }

    /* ================= SUMMARY ================= */
    function summary() {
        stopTimer();
        if (S.state === 'ask') S.state = 'idle';
        show('summary');
        const n = S.log.length, first = S.log.filter((l) => l.first).length;
        const avg = n ? S.log.reduce((s, l) => s + l.ms, 0) / n / 1000 : 0;
        $('sumStats').innerHTML = [
            ['Score', S.score], ['First-try', n ? Math.round(first / n * 100) + '%' : '–'],
            ['Avg time', n ? avg.toFixed(1) + 's' : '–'], ['Best streak', S.best], ['Questions', n],
        ].map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('');

        const by = {};
        S.log.forEach((l) => { const g = by[l.id] || (by[l.id] = { name: l.name, icon: l.icon, diff: l.diff, n: 0, first: 0, ms: 0 }); g.n++; if (l.first) g.first++; g.ms += l.ms; });
        const life = stats();
        const rows = Object.entries(by).sort((a, b) => a[1].first / a[1].n - b[1].first / b[1].n);
        $('sumTable').innerHTML = rows.length ? '<tr><th>Scenario type</th><th>First try</th><th>Avg time</th><th>All-time</th><th></th></tr>' + rows.map(([id, g]) => {
            const Lf = life[id];
            return `<tr><td>${g.icon} ${esc(g.name)}</td><td>${g.first}/${g.n}</td><td>${(g.ms / g.n / 1000).toFixed(1)}s</td>` +
                `<td>${Lf ? Math.round(Lf.ok / Lf.n * 100) + '% of ' + Lf.n : '–'}</td>` +
                `<td><button class="small drill" data-id="${id}" data-diff="${g.diff}">Drill 10 ▶</button></td></tr>`;
        }).join('') : '<tr><td class="muted">No questions answered this session.</td></tr>';
        document.querySelectorAll('.drill').forEach((b) => {
            b.onclick = () => { S.drill = b.dataset.id; S.drillDiff = b.dataset.diff; S.rounds = 10; startGame(); };
        });
    }

    /* ================= wiring ================= */
    function wire() {
        $('submitBtn').onclick = submit;
        $('skipBtn').onclick = () => { if (S.state === 'ask') finish(false, true); };
        $('stepBtn').onclick = revealStep;
        $('allBtn').onclick = revealAll;
        $('nextBtn').onclick = () => next(false);
        $('sameBtn').onclick = () => next(true);
        $('muteBtn').onclick = () => { S.sound = !S.sound; savePrefs(); updateTop(); };
        $('quitBtn').onclick = summary;
        $('againBtn').onclick = () => startGame();
        $('resetBtn').onclick = resetProgress;
        $('settingsBtn').onclick = () => { S.drill = null; S.drillDiff = null; S.rounds = +$('rounds').value; show('setup'); refreshSetup(); };

        document.addEventListener('keydown', (e) => {
            if ($('game').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
            const k = e.key.toLowerCase();
            if (k === 'enter') { e.preventDefault(); if (S.state === 'done') next(false); else submit(); }
            else if (k === 'h') { e.preventDefault(); revealStep(); }
            else if (k === 'a') { e.preventDefault(); revealAll(); }
            else if (k === 'r') { e.preventDefault(); if (S.state === 'done') next(true); }
            else if (k === 's') { e.preventDefault(); if (S.state === 'ask') finish(false, true); }
        });
    }

    loadPrefs();
    buildSetup();
    wire();
    refreshSetup();
})();
