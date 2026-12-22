/* Luna v2 UI layer. Keeps the LunaMotion stub used by luna-features.js. Data is read-only. */
(function () {
    'use strict';
    window.LunaMotion = {
        play: () => Promise.resolve(), pop() {}, countUp(el, n) { if (el) el.textContent = String(n); },
        reduced: () => true, isRTL: () => true, EASE_OUT: [0.23, 1, 0.32, 1], EASE_DRAWER: [0.32, 0.72, 0, 1]
    };
    const $ = (s, r = document) => r.querySelector(s);
    const icons = () => window.lucide && window.lucide.createIcons();

    /* theme: follows the system until the user picks one */
    const system = matchMedia('(prefers-color-scheme: dark)');
    const saved = () => { try { return localStorage.getItem('luna_theme'); } catch (e) { return null; } };
    let themeBtn;
    function setTheme(t) {
        document.documentElement.dataset.theme = t;
        document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.content = t === 'dark' ? '#000000' : '#F6F5EF'; });
        const cs = $('meta[name=color-scheme]'); if (cs) cs.content = t;
        if (!themeBtn) return;
        themeBtn.innerHTML = `<i data-lucide="${t === 'dark' ? 'sun' : 'moon'}"></i>`;
        themeBtn.setAttribute('aria-label', t === 'dark' ? 'מצב בהיר' : 'מצב כהה');
        icons();
    }
    const current = () => saved() || (system.matches ? 'dark' : 'light');
    setTheme(current());
    system.addEventListener('change', () => setTheme(current()));

    /* any Hebrew in a block makes it RTL, even when it opens with English or a link */
    function bidi(el, deep = true) {
        const blocks = deep ? el.querySelectorAll('div,p,li,blockquote,label') : [];
        [el, ...blocks].forEach((b) => {
            const t = b.textContent, dir = /[\u0590-\u05FF]/.test(t) || !/[A-Za-z]/.test(t) ? 'rtl' : 'ltr';
            if (b.getAttribute('dir') !== dir) b.setAttribute('dir', dir);
        });
    }

    function row(card) {
        if (card.classList.contains('lv-row')) return;
        const j = ((window.appData && window.appData.journals) || []).find((x) => x.id === card.dataset.journalId || x.id === window.appData.currentJournalId);
        const id = card.dataset.id || '';
        const emoji = /^emoji-(\d{4}-\d{2}-\d{2})/.exec(id);
        const entry = j && j.entries && j.entries[id];
        const d = emoji ? new Date(emoji[1] + 'T12:00:00') : entry && new Date(entry.date);
        if (!d) return;
        card.classList.add('lv-row');
        if (d.toDateString() === new Date().toDateString()) card.classList.add('lv-now');
        card.insertAdjacentHTML('afterbegin', `<div class="lv-date"><b>${d.getDate()}</b>${d.toLocaleDateString('he-IL', { weekday: 'short' })}</div>`);
        const meta = $('.metadata', card);
        if (meta && meta.firstChild) meta.firstChild.textContent = emoji ? '' : d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
        const body = $('.body-text', card);   // never edit its contents: main.js saves it back
        if (body) bidi(body);
        if (body) requestAnimationFrame(() => body.classList.toggle('lv-long', body.scrollHeight > body.clientHeight + 4));
    }

    function boot() {
        ['journal-feed', 'entries-for-date-view'].forEach((id) => {
            const el = document.getElementById(id);
            const run = () => el.querySelectorAll('.journal-card').forEach(row);
            new MutationObserver(run).observe(el, { childList: true });
            run();
        });

        const composer = $('#composer-view');
        new MutationObserver(() => {
            const ta = $('#entry-textarea'); if (!ta) return;
            bidi(ta, !ta.isContentEditable);   // edit mode: leave saved markup untouched until typing
            ta.addEventListener('input', () => bidi(ta));
        }).observe(composer, { childList: true });

        const list = $('#journals-list-view');
        const today = document.createElement('h1');
        today.className = 'lv-today';
        const paintDate = () => {
            const d = new Date();
            today.innerHTML = `<small>${d.toLocaleDateString('he-IL', { weekday: 'long' })}</small>${d.toLocaleDateString('he-IL', { day: 'numeric', month: 'long' })}`;
        };
        paintDate();
        list.prepend(today);
        document.addEventListener('visibilitychange', paintDate);

        themeBtn = document.createElement('button');
        themeBtn.className = 'header-action-btn';
        themeBtn.addEventListener('click', () => {
            const next = current() === 'dark' ? 'light' : 'dark';
            try { localStorage.setItem('luna_theme', next); } catch (e) { /* private mode */ }
            setTheme(next);
        });
        $('.journals-list-header').prepend(themeBtn);
        setTheme(document.documentElement.dataset.theme);

        /* clearer back arrows (RTL) and Hebrew titles */
        ['back-to-journals-btn', 'back-to-journals-from-insights-btn', 'back-to-timeline-from-graph-btn'].forEach((id) => {
            document.getElementById(id).innerHTML = '<i data-lucide="chevron-right"></i>';
        });
        $('.graph-title').textContent = 'גרף משקל';
        icons();

        const view = $('#timeline-view');
        let last = 0;
        view.addEventListener('scroll', () => {
            const y = view.scrollTop, fab = $('#fab');
            if (Math.abs(y - last) < 8) return;
            fab.classList.toggle('lv-compact', y > last && y > 80);
            last = y;
        }, { passive: true });
        $('#fab').setAttribute('aria-label', 'רגע חדש');
        $('#fab').innerHTML = '<i data-lucide="feather"></i>';
        icons();
        daily(); insights();
    }
    /* question of the day = next question of the 365 diary */
    const journals = () => (window.appData && window.appData.journals) || [];
    const diary = () => journals().find((j) => j.type === 'questions_365');
    const onShow = (el, fn) => new MutationObserver(() => { if (el.style.display === 'block') fn(); }).observe(el, { attributes: true, attributeFilter: ['style'] });
    const onKids = (el, fn) => el && new MutationObserver(fn).observe(el, { childList: true });

    const diary365 = () => diary() || journals().find((j) => j.type !== 'folder' && /365/.test(j.name));
    let cache = {};
    function question(j) {
        if (j.type !== 'questions_365') return ($('#luna-prompt-card .luna-prompt-text') || {}).textContent || '';
        const key = j.id + ':' + (j.lastQuestionIndex ?? -1), composer = $('#composer-view');
        if (cache.key === key || composer.classList.contains('visible')) return cache.text || '';
        // main.js keeps the 365 list private: let it build the entry off screen and read the question
        const data = window.appData, prev = data.currentJournalId, push = history.pushState;
        history.pushState = () => {};
        try {
            data.currentJournalId = j.id; $('#fab').click();
            cache = { key, text: ($('#composer-view .question-text') || {}).textContent || '' };
        } finally {
            composer.classList.remove('visible'); composer.innerHTML = '';
            history.pushState = push; data.currentJournalId = prev;
        }
        return cache.text;
    }
    function paintHome() {
        const today = $('.lv-today'), num = $('.luna-streak-num'), card = $('#lv-question');
        const streak = $('.luna-streak');
        if (streak) { streak.tabIndex = 0; streak.setAttribute('role', 'button'); streak.setAttribute('aria-label', 'Insights'); }
        if (streak && num && !$('.lv-count', streak)) {
            const n = +num.textContent, line = document.createElement('p');
            line.className = 'lv-count';
            line.textContent = n === 0 ? 'רצף חדש מתחיל היום' : n === 1 ? 'יום אחד ברצף' : `${n} ימים ברצף`;
            streak.prepend(line);
        }
        const mems = [...document.querySelectorAll('.luna-memory-card')];
        let hint = $('.lv-past');
        if (today && mems.length && !hint) {
            today.append(hint = document.createElement('button'));
            hint.className = 'lv-past';
            hint.innerHTML = '<i data-lucide="history"></i>ביום הזה';
            hint.addEventListener('click', past);
            icons();
        } else if (hint && !mems.length) hint.remove();
        if (!card || !window.appData.currentUser) return;
        card.hidden = !journals().length;
        const j = diary365();
        const done = j && Object.values(j.entries || {}).some((e) => new Date(e.date).toDateString() === new Date().toDateString());
        $('p', card).textContent = j ? question(j) : 'שאלה אחת ביום, שנה שלמה.';
        $('span', card).textContent = !j ? 'יצירת יומן 365' : done ? 'נענתה היום ✓' : '';
    }
    function answer() {
        const j = diary365();
        if (!j) {
            window.openNewJournalModal();
            $('#new-journal-name-input').value = '365';
            $('#new-journal-type-select').value = 'questions_365';
            $('#create-new-journal-btn').click();
            return;
        }
        const q = question(j);
        window.showTimelineView(j.id); $('#fab').click();
        if (j.type !== 'questions_365') {
            $('#entry-textarea').innerHTML = '<div class="question-item"><div class="question-text"></div><div class="answer-text" contenteditable="true"></div></div><div><br></div>';
            $('#entry-textarea .question-text').textContent = q;
        }
        const field = $('#entry-textarea .answer-text'); if (field) field.focus();
    }
    function past() {
        const root = document.createElement('div');
        root.className = 'luna-sheet-root';
        root.innerHTML = '<div class="luna-sheet-scrim"></div><div class="luna-sheet lv-sheet" role="dialog" aria-label="ביום הזה"><h3>ביום הזה</h3></div>';
        root.firstChild.addEventListener('click', () => root.remove());
        document.querySelectorAll('.luna-memory-card').forEach((card) => {
            const j = journals().find((x) => x.id === card.dataset.journalId), e = j && j.entries && j.entries[card.dataset.id];
            if (!e) return;
            const item = document.createElement('button');
            item.innerHTML = '<b></b><span></span>';
            item.firstChild.textContent = new Date(e.date).getFullYear();
            item.lastChild.textContent = $('.body-text', card).textContent;
            bidi(item.lastChild);
            item.addEventListener('click', () => { root.remove(); card.click(); });
            root.lastChild.append(item);
        });
        document.body.append(root);
    }
    function daily() {
        const card = document.createElement('button');
        card.id = 'lv-question'; card.type = 'button'; card.hidden = true;
        card.innerHTML = '<p></p><span></span><i data-lucide="feather"></i>';
        card.addEventListener('click', answer);
        $('#journals-list-view').append(card);
        icons();
        // the streak panel opens Insights (through the stats strip, which main.js already wires up)
        const openInsights = (e) => {
            if (!e.target.closest('.luna-streak') || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return;
            e.preventDefault();
            const widget = $('.insights-widget'); if (widget) widget.click();
        };
        document.addEventListener('click', openInsights);
        document.addEventListener('keydown', openInsights);
        const run = () => queueMicrotask(paintHome);
        onKids($('#luna-home-extras'), run);
        onKids($('#insights-widget-container'), run);
        onShow($('#journals-list-view'), run);
        document.addEventListener('visibilitychange', run);
        run();
    }

    /* Insights: three fixed tabs and one chart, nothing reflows */
    const METRICS = [['entries', 'Entries'], ['days', 'Days'], ['words', 'Words']];
    let metric = 'entries', year = 'all', box;
    function collect() {
        const make = () => ({ entries: 0, words: 0, days: new Set() });
        const total = make(), months = Array.from({ length: 12 }, make), years = new Set([new Date().getFullYear()]);
        journals().forEach((j) => Object.values(j.entries || {}).forEach((e) => {
            const d = new Date(e.date); if (isNaN(d)) return;
            years.add(d.getFullYear());
            if (year !== 'all' && d.getFullYear() !== year) return;
            const words = String(e.text || '').replace(/<[^>]*>|&nbsp;/g, ' ').trim().split(/\s+/).filter(Boolean).length;
            [total, months[d.getMonth()]].forEach((b) => { b.entries++; b.words += words; b.days.add(d.toDateString()); });
        }));
        return { total, months, years: [...years].sort((a, b) => b - a) };
    }
    const val = (b) => metric === 'days' ? b.days.size : b[metric];
    function draw() {
        if (!box) return;
        const { total, months, years } = collect();
        const values = months.map(val), max = Math.max(1, ...values), best = values.indexOf(Math.max(...values));
        box.style.setProperty('--tab', METRICS.findIndex((m) => m[0] === metric));
        METRICS.forEach(([k]) => {
            const b = $(`[data-m=${k}]`, box);
            b.setAttribute('aria-pressed', k === metric);
            $('b', b).textContent = (k === 'days' ? total.days.size : total[k]).toLocaleString('en-US');
        });
        $('.lv-years', box).innerHTML = ['all', ...years].map((y) => `<button data-y="${y}" aria-pressed="${y === year}">${y === 'all' ? 'All time' : y}</button>`).join('');
        $('.lv-best', box).textContent = values[best] ? `Strongest month: ${new Date(2026, best).toLocaleString('en-US', { month: 'long' })} (${values[best].toLocaleString('en-US')})` : 'Nothing written here yet';
        box.querySelectorAll('.lv-bars i').forEach((bar, i) => {
            bar.style.setProperty('--h', values[i] / max);
            bar.classList.toggle('top', i === best && values[i] > 0);
        });
    }
    function insights() {
        const view = $('#insights-view');
        box = document.createElement('section');
        box.className = 'lv-ins'; box.dir = 'ltr';
        box.innerHTML = `<div class="lv-tabs">${METRICS.map(([k, l]) => `<button data-m="${k}"><b></b>${l}</button>`).join('')}</div>
            <div class="lv-years"></div><div class="lv-bars">${[...'JFMAMJJASOND'].map((m) => `<span><i></i>${m}</span>`).join('')}</div><p class="lv-best"></p>`;
        $('.insights-main-stats').before(box);
        box.addEventListener('click', (e) => {
            const b = e.target.closest('button'); if (!b) return;
            if (b.dataset.m) metric = b.dataset.m; else year = b.dataset.y === 'all' ? 'all' : +b.dataset.y;
            draw();
        });
        onShow(view, () => {            // bars grow each time the screen opens
            box.classList.add('lv-zero'); draw();
            requestAnimationFrame(() => requestAnimationFrame(() => box.classList.remove('lv-zero')));
        });
        onKids($('#insights-widget-container'), () => { if (view.style.display === 'block') draw(); });
    }
    document.addEventListener('DOMContentLoaded', boot);
})();
