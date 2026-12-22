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
        if (body) requestAnimationFrame(() => body.classList.toggle('lv-long', body.scrollHeight > body.clientHeight + 4));
    }

    function boot() {
        ['journal-feed', 'entries-for-date-view'].forEach((id) => {
            const el = document.getElementById(id);
            const run = () => el.querySelectorAll('.journal-card').forEach(row);
            new MutationObserver(run).observe(el, { childList: true });
            run();
        });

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
        $('.insights-title').textContent = 'תובנות';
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
        $('#fab').setAttribute('aria-label', 'רשומה חדשה');
    }
    document.addEventListener('DOMContentLoaded', boot);
})();
