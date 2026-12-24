/* ==========================================================================
   Luna — feature layer
   Adds: mood tracking, #hashtag tags + filter bar, writing streaks,
   daily reflection prompt, "on this day" memories, mood/tag insights,
   live word count, and a draggable bottom sheet.

   Data model is UNCHANGED. Entries keep {date, text, imageUrl}. Extra data
   lives inside `text`:
     - tags  = ordinary #hashtags typed in the text
     - mood  = an empty hidden marker <span class="luna-meta" data-mood="1..5">
   Old entries keep working; new entries are readable by older builds.
   ========================================================================== */
(function () {
    'use strict';

    const $ = (s, r) => (r || document).querySelector(s);
    const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const icons = () => { try { window.lucide && window.lucide.createIcons(); } catch (e) { /* noop */ } };

    const MOODS = [
        { v: 1, e: '😞', l: 'קשה' },
        { v: 2, e: '😕', l: 'לא פשוט' },
        { v: 3, e: '😐', l: 'בסדר' },
        { v: 4, e: '🙂', l: 'טוב' },
        { v: 5, e: '😄', l: 'מצוין' }
    ];
    const moodOf = (v) => MOODS[v - 1];

    /* ------------------------------------------------------------------
       Data helpers (read-only against window.appData)
       ------------------------------------------------------------------ */
    const journals = () => (window.appData && window.appData.journals) || [];
    const SKIP_TYPES = new Set(['folder', 'emotion', 'graph']);

    function writingEntries() {
        const out = [];
        journals().forEach((j) => {
            if (!j.entries || SKIP_TYPES.has(j.type)) return;
            Object.keys(j.entries).forEach((id) => {
                const e = j.entries[id];
                if (e && e.date) out.push({ id, journalId: j.id, journalName: j.name, date: e.date, text: e.text || '' });
            });
        });
        return out;
    }
    function scopeEntries() {
        const id = window.appData && window.appData.currentJournalId;
        if (!id) return writingEntries();
        return writingEntries().filter((e) => e.journalId === id);
    }
    function findEntry(journalId, id) {
        const j = journals().find((x) => x.id === journalId);
        return j && j.entries && j.entries[id] ? j.entries[id] : null;
    }

    const textOf = (html) => String(html || '')
        .replace(/<(br|\/div|\/p|\/li|\/h\d)\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;|&#39;/g, "'")
        .replace(/\s+/g, ' ').trim();

    const parseCache = new Map();
    function parse(html) {
        const key = html || '';
        if (parseCache.has(key)) return parseCache.get(key);
        const mm = /data-mood="([1-5])"/.exec(key);
        const tags = new Set();
        const re = /(^|\s)#(\p{L}[\p{L}\p{N}_]{0,29})/gu;
        const t = textOf(key); let m;
        while ((m = re.exec(t))) tags.add(m[2].toLowerCase());
        const res = { mood: mm ? +mm[1] : 0, tags: Array.from(tags), words: t ? t.split(' ').filter(Boolean).length : 0 };
        if (parseCache.size > 800) parseCache.clear();
        parseCache.set(key, res);
        return res;
    }

    const pad = (n) => String(n).padStart(2, '0');
    const dayKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };

    function streakInfo() {
        const days = new Set(writingEntries().map((e) => dayKey(e.date)));
        const d = new Date(); d.setHours(12, 0, 0, 0);
        const today = new Date(d);
        if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);   // streak survives until midnight
        let cur = 0;
        while (days.has(dayKey(d))) { cur++; d.setDate(d.getDate() - 1); }
        let best = 0, run = 0, prev = null;
        Array.from(days).sort().forEach((k) => {
            const t = new Date(`${k}T12:00:00`);
            run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1;
            best = Math.max(best, run); prev = t;
        });
        const week = [];
        for (let i = 6; i >= 0; i--) {
            const x = new Date(today); x.setDate(today.getDate() - i);
            week.push({ on: days.has(dayKey(x)), today: i === 0, label: 'אבגדהוש'[x.getDay()] });
        }
        return { cur, best, week, weekCount: week.filter((w) => w.on).length, total: days.size };
    }

    /* ------------------------------------------------------------------
       Toast
       ------------------------------------------------------------------ */
    function toast(msg) {
        const c = $('#toast-container'); if (!c) return;
        const t = document.createElement('div'); t.className = 'toast-message'; t.textContent = msg; c.appendChild(t);
        setTimeout(() => t.classList.add('show'), 10);
        setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 320); }, 2600);
    }

    /* ------------------------------------------------------------------
       Composer: mood picker, tag shortcuts, live word count
       ------------------------------------------------------------------ */
    let composerMood = 0;

    function ensureMarker(ta, mood) {
        let mk = ta.querySelector('.luna-meta');
        if (!mood) { if (mk) mk.remove(); return; }
        if (!mk) {
            mk = document.createElement('span'); mk.className = 'luna-meta';
            mk.setAttribute('contenteditable', 'false'); ta.appendChild(mk);
        }
        mk.dataset.mood = String(mood);
    }
    function placeCaretAtEnd(ta) {
        const sel = window.getSelection();
        if (sel.rangeCount && ta.contains(sel.anchorNode)) return;
        ta.focus();
        const r = document.createRange(); r.selectNodeContents(ta); r.collapse(false);
        sel.removeAllRanges(); sel.addRange(r);
    }

    function enhanceComposer() {
        const ta = $('#entry-textarea'); const meta = $('#composer-view .composer-metadata');
        if (!ta || !meta || ta.dataset.luna) return;
        ta.dataset.luna = '1';
        const jr = journals().find((j) => j.id === (window.appData && window.appData.currentJournalId));
        if (jr && jr.type === 'graph') return;                       // weight journal: no mood/tags

        const marker = ta.querySelector('.luna-meta');
        composerMood = marker ? +marker.dataset.mood || 0 : 0;

        if (!ta.isContentEditable) {                                 // view mode: read-only badge
            if (composerMood) meta.insertAdjacentHTML('afterend', `<div class="luna-view-mood">${pillHTML(composerMood)}</div>`);
            return;
        }

        const topTags = tagCounts(writingEntries()).slice(0, 8);
        const row = document.createElement('div'); row.className = 'luna-composer-row';
        row.innerHTML = `
            <div class="luna-mood-group" role="radiogroup" aria-label="מצב רוח">
                ${MOODS.map((m) => `<button type="button" class="luna-mood-btn" role="radio" data-v="${m.v}" style="--mood:var(--mood-${m.v})" aria-label="${m.l}" aria-checked="${composerMood === m.v}">${m.e}</button>`).join('')}
            </div>
            <div class="luna-sub"><span class="luna-mood-label"></span><span class="luna-wordcount"></span></div>
            ${topTags.length ? `<div class="luna-tag-row">${topTags.map((t) => `<button type="button" class="luna-tag" data-insert="#${esc(t.tag)}">#${esc(t.tag)}</button>`).join('')}</div>` : ''}`;
        meta.after(row);

        const label = $('.luna-mood-label', row), wc = $('.luna-wordcount', row);
        const paint = () => {
            $$('.luna-mood-btn', row).forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.v === composerMood)));
            label.textContent = composerMood ? moodOf(composerMood).l : 'איך עבר עליך?';
        };
        const count = () => {
            const n = parse(ta.innerHTML).words; wc.textContent = n ? `${n} מילים` : '';
            // show the placeholder when the only thing inside is the hidden mood marker
            ta.classList.toggle('luna-empty-body', n === 0 && !!ta.querySelector('.luna-meta') && !ta.querySelector('img, input, .question-item'));
        };
        paint(); count();
        ta.addEventListener('input', count);

        row.addEventListener('click', (e) => {
            const mb = e.target.closest('.luna-mood-btn');
            if (mb) {
                const v = +mb.dataset.v; composerMood = composerMood === v ? 0 : v;
                ensureMarker(ta, composerMood); paint(); count(); if (navigator.vibrate) navigator.vibrate(8);
                return;
            }
        });
        row.addEventListener('pointerdown', (e) => { if (e.target.closest('.luna-tag')) e.preventDefault(); });   // keep caret
        row.addEventListener('click', (e) => {
            const tb = e.target.closest('.luna-tag'); if (!tb) return;
            placeCaretAtEnd(ta);
            document.execCommand('insertText', false, `${tb.dataset.insert} `);
            count();
        });
    }

    // Before main.js reads innerHTML on save, make sure the marker matches the UI
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#save-btn')) return;
        const ta = $('#entry-textarea');
        if (ta && ta.dataset.luna && ta.isContentEditable) ensureMarker(ta, composerMood);
    }, true);

    /* ------------------------------------------------------------------
       Cards: mood pill + tag chips, filtering
       ------------------------------------------------------------------ */
    const pillHTML = (v) => `<span class="luna-mood-pill" style="--mood:var(--mood-${v})">${moodOf(v).e} ${moodOf(v).l}</span>`;

    function decorate(container) {
        $$('.journal-card:not([data-luna])', container).forEach((card) => {
            card.dataset.luna = '1';
            const entry = findEntry(card.dataset.journalId, card.dataset.id);
            if (!entry) return;
            const p = parse(entry.text);
            card.dataset.lunaMood = p.mood || '';
            card.dataset.lunaTags = p.tags.join(' ');
            if (p.mood) { const md = $('.metadata', card); md && md.insertAdjacentHTML('beforeend', pillHTML(p.mood)); }
            if (p.tags.length) {
                const body = $('.body-text', card);
                body && body.insertAdjacentHTML('afterend', `<div class="luna-tags">${p.tags.slice(0, 6).map((t) => `<button type="button" class="luna-tag" data-tag="${esc(t)}">#${esc(t)}</button>`).join('')}</div>`);
            }
        });
    }

    const filter = { scope: null, tag: null, mood: 0, keep: false };

    function tagCounts(entries) {
        const map = new Map();
        entries.forEach((e) => parse(e.text).tags.forEach((t) => map.set(t, (map.get(t) || 0) + 1)));
        return Array.from(map, ([tag, n]) => ({ tag, n })).sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag, 'he'));
    }

    let barHtml = '';
    function renderFilterBar() {
        const timeline = $('#timeline-view'); if (!timeline) return;
        let bar = $('#luna-filter-bar');
        if (!bar) { bar = document.createElement('div'); bar.id = 'luna-filter-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'סינון'); const sb = $('.search-bar-container', timeline); sb.after(bar); }
        const entries = scopeEntries();
        const moodN = [0, 0, 0, 0, 0, 0]; entries.forEach((e) => { moodN[parse(e.text).mood]++; });
        const tags = tagCounts(entries).slice(0, 14);
        if (filter.tag && !tags.some((t) => t.tag === filter.tag)) filter.tag = null;
        const moods = MOODS.filter((m) => moodN[m.v] > 0);
        const html = [
            ...moods.map((m) => `<button class="luna-chip" data-mood="${m.v}" aria-pressed="${filter.mood === m.v}" aria-label="${m.l}">${m.e} <span class="n">${moodN[m.v]}</span></button>`),
            moods.length && tags.length ? '<span class="luna-bar-sep"></span>' : '',
            ...tags.map((t) => `<button class="luna-chip" data-tag="${esc(t.tag)}" aria-pressed="${filter.tag === t.tag}">#${esc(t.tag)} <span class="n">${t.n}</span></button>`)
        ].join('');
        bar.hidden = !html;
        if (html !== barHtml) { bar.innerHTML = html; barHtml = html; }
    }

    function applyFilter() {
        const feed = $('#journal-feed'); if (!feed) return;
        const scope = (window.appData && window.appData.currentJournalId) || 'all';
        if (filter.scope !== scope) { filter.scope = scope; filter.tag = null; filter.mood = 0; }
        renderFilterBar();
        const active = !!(filter.tag || filter.mood);
        let header = null, any = false;
        Array.from(feed.children).forEach((ch) => {
            if (ch.classList.contains('month-header')) { header = ch; ch.hidden = active; return; }
            if (!ch.classList.contains('journal-card')) return;
            const tags = (ch.dataset.lunaTags || '').split(' ');
            const ok = (!filter.tag || tags.includes(filter.tag)) && (!filter.mood || +ch.dataset.lunaMood === filter.mood);
            ch.hidden = !ok;
            if (ok) { any = true; if (active && header) { header.hidden = false; header = null; } }
        });
        const old = $('.luna-empty', feed);
        if (active && !any) { if (!old) feed.insertAdjacentHTML('beforeend', '<p class="luna-empty">אין רשומות שמתאימות לסינון</p>'); }
        else if (old) old.remove();
    }

    document.addEventListener('click', (e) => {
        const chip = e.target.closest('#luna-filter-bar .luna-chip');
        if (chip) {
            if (chip.dataset.tag) filter.tag = filter.tag === chip.dataset.tag ? null : chip.dataset.tag;
            else filter.mood = filter.mood === +chip.dataset.mood ? 0 : +chip.dataset.mood;
            $$('#luna-filter-bar .luna-chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.tag ? c.dataset.tag === filter.tag : +c.dataset.mood === filter.mood)));
            applyFilter();
            return;
        }
        const tagBtn = e.target.closest('.journal-card .luna-tag');
        if (tagBtn) {                       // don't open the entry; filter by this tag
            e.stopPropagation();
            filter.tag = tagBtn.dataset.tag;
            applyFilter(); $('#journal-feed') && $('#timeline-view') && ($('#timeline-view').scrollTop = 0);
        }
    }, true);

    /* ------------------------------------------------------------------
       Home: streak, on-this-day
       ------------------------------------------------------------------ */
    let homeHtml = '';

    function memories() {
        const now = new Date();
        return writingEntries().filter((e) => {
            const d = new Date(e.date);
            return d.getMonth() === now.getMonth() && d.getDate() === now.getDate() && d.getFullYear() < now.getFullYear() && textOf(e.text).length > 0;
        }).sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 2);
    }

    function renderHome() {
        const anchor = $('#insights-widget-container'); if (!anchor) return;
        let root = $('#luna-home-extras');
        if (!root) { root = document.createElement('section'); root.id = 'luna-home-extras'; root.setAttribute('aria-label', 'היום'); anchor.after(root); }
        if (!journals().length) { root.hidden = true; return; }
        root.hidden = false;

        const s = streakInfo();
        const count = s.cur === 0 ? 'רצף חדש מתחיל היום' : s.cur === 1 ? 'יום אחד ברצף' : `${s.cur} ימים ברצף`;
        const mem = memories();
        const html = `
            <div class="luna-card luna-streak" tabindex="0" role="button" aria-label="Insights">
                <p class="lv-count">${count}</p>
                <div class="luna-week">${s.week.map((d) => `<div class="luna-day${d.on ? ' on' : ''}${d.today ? ' today' : ''}"><b></b>${d.label}</div>`).join('')}</div>
            </div>
            ${mem.map((e) => {
                const yrs = new Date().getFullYear() - new Date(e.date).getFullYear();
                const snippet = textOf(e.text).slice(0, 200);
                return `<div class="journal-card luna-memory-card" data-id="${esc(e.id)}" data-journal-id="${esc(e.journalId)}" role="button" tabindex="0">
                    <p class="luna-eyebrow">ביום הזה · לפני ${yrs === 1 ? 'שנה' : yrs + ' שנים'} · ${esc(e.journalName || '')}</p>
                    <div class="body-text" dir="auto">${esc(snippet)}</div></div>`;
            }).join('')}`;

        if (html === homeHtml) return;
        homeHtml = html; root.innerHTML = html; icons();
    }

    document.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('luna-memory-card')) { e.preventDefault(); e.target.click(); }
    });

    /* ------------------------------------------------------------------
       Insights extras
       ------------------------------------------------------------------ */
    function renderInsights() {
        const host = $('#insights-view .insights-main-stats'); if (!host) return;
        let root = $('#luna-insights-extras');
        if (!root) { root = document.createElement('section'); root.id = 'luna-insights-extras'; host.after(root); }
        const s = streakInfo(), all = writingEntries();

        // 30-day mood series
        const sums = new Map();
        all.forEach((e) => { const p = parse(e.text); if (!p.mood) return; const k = dayKey(e.date); const o = sums.get(k) || { t: 0, n: 0 }; o.t += p.mood; o.n++; sums.set(k, o); });
        const bars = []; let tot = 0, cnt = 0; const today = new Date(); today.setHours(12, 0, 0, 0);
        for (let i = 29; i >= 0; i--) {
            const d = new Date(today); d.setDate(today.getDate() - i);
            const o = sums.get(dayKey(d));
            if (o) { const a = o.t / o.n; tot += o.t; cnt += o.n; bars.push({ a }); } else bars.push({ a: 0 });
        }
        const avg = cnt ? tot / cnt : 0;
        const tags = tagCounts(all).slice(0, 12);

        root.innerHTML = `
            <div class="luna-stat-row">
                <div class="luna-stat"><div class="v">${s.cur}</div><div class="l">רצף נוכחי</div></div>
                <div class="luna-stat"><div class="v">${s.best}</div><div class="l">הרצף הארוך ביותר</div></div>
                <div class="luna-stat"><div class="v">${s.weekCount}/7</div><div class="l">ימים השבוע</div></div>
            </div>
            <div class="luna-card">
                <p class="luna-eyebrow">מצב רוח · 30 ימים אחרונים</p>
                ${cnt ? `<div class="luna-mood-chart" role="img" aria-label="גרף מצב רוח">${bars.map((b) => `<div class="luna-bar" style="height:${b.a ? 14 + (b.a / 5) * 58 : 5}px;${b.a ? `background:var(--mood-${Math.round(b.a)})` : ''}"></div>`).join('')}</div>
                       <div class="luna-mood-sub"><span>ממוצע ${avg.toFixed(1)} · ${moodOf(Math.round(avg)).l}</span><span>${cnt} רישומים</span></div>`
                    : '<p class="luna-empty" style="padding:18px 0 4px">בחר/י מצב רוח בכתיבה, וכאן תופיע המגמה שלך.</p>'}
            </div>
            ${tags.length ? `<div class="luna-card"><p class="luna-eyebrow">תגיות נפוצות</p><div class="luna-tag-cloud">${tags.map((t) => `<button class="luna-chip" data-cloud-tag="${esc(t.tag)}">#${esc(t.tag)} <span class="n">${t.n}</span></button>`).join('')}</div></div>` : ''}`;
    }

    document.addEventListener('click', (e) => {
        const c = e.target.closest('[data-cloud-tag]'); if (!c) return;
        filter.tag = c.dataset.cloudTag; filter.mood = 0; filter.scope = 'all'; filter.keep = true;
        const b = $('#show-all-entries-btn'); b && b.click();
    });


    /* ------------------------------------------------------------------
       FABs: re-parented to <body> so no transformed/scrolling ancestor can
       ever drag them along; visibility follows the active view.
       ------------------------------------------------------------------ */
    function liftFabs() {
        const fab = $('#fab'); if (fab) document.body.appendChild(fab);
        const views = [['timeline-view', 'timeline'], ['journals-list-view', 'list']];
        const sync = () => {
            let cur = '';
            views.forEach(([id, k]) => { const v = document.getElementById(id); if (v && v.style.display !== 'none' && v.style.display !== '') cur = k; });
            document.body.dataset.lunaView = cur;
        };
        views.forEach(([id]) => { const v = document.getElementById(id); if (v) new MutationObserver(sync).observe(v, { attributes: true, attributeFilter: ['style'] }); });
        sync();
    }

    /* ------------------------------------------------------------------
       Loading skeleton for the journals grid (cleared by main.js's render)
       ------------------------------------------------------------------ */
    function skeleton() {
        const c = $('#journals-list-container');
        if (c && !c.children.length) c.innerHTML = Array(6).fill('<div class="luna-skel" aria-hidden="true"></div>').join('');
    }

    /* ------------------------------------------------------------------
       Reorder journals (edit mode): drag the grip, or focus it + arrow keys.
       Order persists as `order` on each sibling; main.js is untouched, we just
       sort its freshly rendered tiles.
       ------------------------------------------------------------------ */
    const LIST = '#journals-list-container';
    const tiles = (c) => $$(':scope > .journal-list-item-wrapper', c);
    const tileId = (w) => w.firstElementChild && w.firstElementChild.dataset.id;

    function applyOrder() {
        const c = $(LIST); if (!c) return;
        const ws = tiles(c); if (!ws.length) return;
        const list = journals(), pos = new Map(list.map((j, i) => [j.id, i]));
        const ord = (w) => { const j = list.find((x) => x.id === tileId(w)); return j && typeof j.order === 'number' ? j.order : Infinity; };
        const sorted = ws.slice().sort((a, b) => (ord(a) - ord(b)) || ((pos.get(tileId(a)) || 0) - (pos.get(tileId(b)) || 0)) || 0);
        if (sorted.some((w, i) => w !== ws[i])) sorted.forEach((w) => c.appendChild(w));
        ws.forEach((w) => {
            if (w.querySelector('.luna-drag')) return;
            const h = document.createElement('button');
            h.className = 'luna-drag'; h.type = 'button'; h.setAttribute('aria-label', 'שינוי סדר');
            h.innerHTML = '<i data-lucide="grip-vertical"></i>';
            w.appendChild(h);
        });
        icons();
    }

    function persistOrder(c) {
        try {
            const uid = window.appData.currentUser.uid, upd = {};
            tiles(c).forEach((w, i) => {
                upd[`${tileId(w)}/order`] = i;
                const item = journals().find((x) => x.id === tileId(w)); if (item) item.order = i;
            });
            window.firebase.database().ref(`users/${uid}/journals`).update(upd);
        } catch (e) { toast('לא ניתן לשמור את הסדר'); }
    }

    // Nothing moves in the DOM while dragging: neighbours slide aside, the order is committed on drop.
    function initReorder() {
        const c = $(LIST); if (!c) return;
        const sc = $('#journals-list-view');
        let st = null;

        c.addEventListener('pointerdown', (e) => {
            const h = e.target.closest('.luna-drag'); if (!h || st) return;
            e.preventDefault();
            const w = h.parentElement, ws = tiles(c), from = ws.indexOf(w);
            const tops = ws.map((t) => t.offsetTop), height = w.offsetHeight;
            const step = ws.length > 1 ? tops[1] - tops[0] : height;
            st = { w, ws, from, to: from, tops, step, id: e.pointerId, y0: e.clientY, y: e.clientY, s0: sc.scrollTop };
            c.classList.add('luna-sorting'); w.classList.add('luna-lifted');
            try { h.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }
            if (navigator.vibrate) navigator.vibrate(12);
            loop();
        });
        c.addEventListener('pointermove', (e) => { if (st && e.pointerId === st.id) st.y = e.clientY; });
        const end = (e) => { if (st && e.pointerId === st.id) drop(); };
        c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);

        function loop() {
            if (!st) return;
            const { w, ws, from, tops, step } = st, vr = sc.getBoundingClientRect();
            const up = vr.top + 90 - st.y, down = st.y - (vr.bottom - 140);   // bottom edge clears the dock
            if (up > 0) sc.scrollTop -= Math.ceil(up / 6);
            else if (down > 0) sc.scrollTop += Math.ceil(down / 6);
            const last = tops.length - 1;
            const dy = Math.max(tops[0] - tops[from], Math.min(tops[last] - tops[from], st.y - st.y0 + sc.scrollTop - st.s0));
            w.style.translate = `0 ${dy}px`;
            const to = Math.max(0, Math.min(last, from + Math.round(dy / step)));
            if (to !== st.to) { st.to = to; if (navigator.vibrate) navigator.vibrate(5); }
            ws.forEach((t, i) => {
                if (t === w) return;
                const shift = i > from && i <= to ? -step : i < from && i >= to ? step : 0;
                t.style.translate = shift ? `0 ${shift}px` : '';
            });
            st.raf = requestAnimationFrame(loop);
        }

        function drop() {
            cancelAnimationFrame(st.raf);
            const { w, ws, from, to } = st; st = null;
            const before = w.getBoundingClientRect().top;
            c.classList.remove('luna-sorting'); w.classList.remove('luna-lifted');
            ws.forEach((t) => { t.style.translate = ''; });
            if (to !== from) c.insertBefore(w, to > from ? ws[to].nextSibling : ws[to]);
            const delta = before - w.getBoundingClientRect().top;
            w.animate({ translate: [`0 ${delta}px`, '0 0'] }, { duration: 200, easing: 'cubic-bezier(.23,1,.32,1)' });
            if (to !== from) persistOrder(c);
        }

        c.addEventListener('keydown', (e) => {
            const h = e.target.closest('.luna-drag'); if (!h) return;
            const dir = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!dir) return;
            e.preventDefault();
            const w = h.parentElement, ws = tiles(c), i = ws.indexOf(w), k = i + dir;
            if (k < 0 || k >= ws.length) return;
            c.insertBefore(w, dir > 0 ? ws[k].nextSibling : ws[k]);
            persistOrder(c); h.focus();
        });
    }

    /* ------------------------------------------------------------------
       Boot — runs after main.js's own DOMContentLoaded handler
       ------------------------------------------------------------------ */
    function watchVisible(el, onShow) {
        if (!el) return;
        let was = false;
        new MutationObserver(() => {
            const vis = el.style.display !== 'none' && el.style.display !== '';
            if (vis && !was) onShow(); was = vis;
        }).observe(el, { attributes: true, attributeFilter: ['style'] });
    }
    function watchChildren(el, fn) {
        if (!el) return;
        const obs = new MutationObserver(() => { obs.disconnect(); try { fn(); } finally { obs.observe(el, { childList: true }); } });
        obs.observe(el, { childList: true });
    }

    function boot() {
        // 1) leaving/entering the timeline resets the filter (created first -> runs first)
        watchVisible($('#timeline-view'), () => { if (!filter.keep) { filter.tag = null; filter.mood = 0; } filter.keep = false; });
        // 2) composer content is rebuilt by main.js on every open
        watchChildren($('#composer-view'), enhanceComposer);
        // 3) feeds
        watchChildren($('#journal-feed'), () => { decorate($('#journal-feed')); applyFilter(); });
        watchChildren($('#entries-for-date-view'), () => decorate($('#entries-for-date-view')));
        // 4) home + insights refresh with every Firebase value event (widget is re-rendered each time)
        watchChildren($('#insights-widget-container'), () => { renderHome(); if ($('#insights-view') && $('#insights-view').style.display === 'block') renderInsights(); });
        watchVisible($('#journals-list-view'), renderHome);
        watchVisible($('#insights-view'), renderInsights);
        renderHome();
        liftFabs();
        skeleton();
        initReorder();
        watchChildren($(LIST), applyOrder);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();

/* Luna UI: theme, menu, diary rows, home, insights */
(function () {
    'use strict';
    const $ = (s, r = document) => r.querySelector(s);
    const icons = () => window.lucide && window.lucide.createIcons();

    /* theme: follows the system until the user picks one */
    const system = matchMedia('(prefers-color-scheme: dark)');
    const saved = () => { try { return localStorage.getItem('luna_theme'); } catch (e) { return null; } };
    const themeBtn = $('#theme-btn');
    function setTheme(t) {
        document.documentElement.dataset.theme = t;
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

        themeBtn.addEventListener('click', () => {
            const next = current() === 'dark' ? 'light' : 'dark';
            try { localStorage.setItem('luna_theme', next); } catch (e) { /* private mode */ }
            setTheme(next);
        });

        /* settings menu: any click outside the gear closes it */
        const gear = $('#lv-settings'), menu = $('.lv-menu');
        const toggle = (open) => { menu.hidden = !open; gear.setAttribute('aria-expanded', String(open)); };
        document.addEventListener('click', (e) => toggle(!!e.target.closest('#lv-settings') && menu.hidden));
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });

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
    /* question of the day (main.js picks it by date) */
    const journals = () => (window.appData && window.appData.journals) || [];
    const diary = () => journals().find((j) => j.type === 'questions_365');
    const onShow = (el, fn) => new MutationObserver(() => { if (el.style.display === 'block') fn(); }).observe(el, { attributes: true, attributeFilter: ['style'] });
    const onKids = (el, fn) => el && new MutationObserver(fn).observe(el, { childList: true });

    const diary365 = () => diary() || journals().find((j) => j.type !== 'folder' && /365/.test(j.name));
    const question = () => window.lunaDailyQuestion();
    function paintHome() {
        const today = $('.lv-today'), card = $('#lv-question');
        const mems = [...document.querySelectorAll('.luna-memory-card')];
        let hint = $('.lv-past');
        const any = mems.length || pool().length;
        if (today && any && !hint) {
            today.append(hint = document.createElement('button'));
            hint.className = 'lv-past';
            hint.addEventListener('click', past);
        }
        if (hint && !any) hint.remove();
        else if (hint) { hint.innerHTML = `<i data-lucide="history"></i>${mems.length ? 'ביום הזה' : 'מהעבר'}`; icons(); }
        if (!card || !window.appData.currentUser) return;
        setTimeout(nudge, 900);
        card.hidden = !journals().length;
        const j = diary365();
        $('p', card).textContent = j ? question() : 'שאלה אחת ביום, שנה שלמה.';
        $('span', card).textContent = !j ? 'יצירת יומן 365' : '';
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
        const q = question();
        window.showTimelineView(j.id); $('#fab').click();
        if (j.type !== 'questions_365' && !$('#entry-textarea .question-item')) {
            $('#entry-textarea').innerHTML = '<div class="question-item"><div class="question-text"></div><div class="answer-text" contenteditable="true"></div></div><div><br></div>';
            $('#entry-textarea .question-text').textContent = q;
        }
        const field = $('#entry-textarea .answer-text'); if (field) field.focus();
    }
    const plain = (html) => (new DOMParser().parseFromString(String(html || '').replace(/<(br|\/div|\/p)[^>]*>/gi, ' $&'), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();
    const lines = (html) => (new DOMParser().parseFromString(String(html || '').replace(/[\r\n]+/g, ' ').replace(/<br[^>]*>|<(?=(div|p|li)\b)/gi, (m) => (m === '<' ? '\n<' : '\n')), 'text/html').body.textContent || '')
        .replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    window.lunaLines = lines;
    const pool = () => journals().filter((j) => !['graph', 'emotion', 'folder', 'template'].includes(j.type))
        .flatMap((j) => Object.entries(j.entries || {}).map(([id, e]) => ({ id, journalId: j.id, name: j.name, date: new Date(e.date), text: lines(e.text) })))
        .filter((e) => Date.now() - e.date > 7 * 864e5 && e.text);
    function past() {
        const now = new Date(), all = pool();
        const onDay = all.filter((e) => e.date.getDate() === now.getDate() && e.date.getMonth() === now.getMonth() && e.date.getFullYear() < now.getFullYear())
            .sort((a, b) => b.date - a.date);
        const root = document.createElement('div');
        root.className = 'luna-sheet-root';
        root.innerHTML = `<div class="luna-sheet-scrim"></div><div class="luna-sheet lv-sheet" role="dialog" aria-modal="true">
            <header><h3></h3><button type="button" class="lv-mix" aria-label="רגע אחר"><i data-lucide="shuffle"></i></button></header><div class="lv-moments" aria-live="polite"></div></div>`;
        root.firstChild.addEventListener('click', () => window.lunaClose(root));
        const list = $('.lv-moments', root), mix = $('.lv-mix', root);

        const show = (items, today) => {
            $('h3', root).textContent = today ? 'ביום הזה' : 'רגע מהעבר';
            list.replaceChildren(...items.map((e) => {
                const item = document.createElement('button');
                item.type = 'button';
                item.innerHTML = '<b></b><small></small><span dir="auto"></span>';
                item.children[0].textContent = today ? e.date.getFullYear() : e.date.toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
                item.children[1].textContent = e.name;
                item.children[2].textContent = e.text;
                item.addEventListener('click', () => {
                    root.remove();
                    const card = document.createElement('div'); // main.js opens any .journal-card
                    card.className = 'journal-card'; card.hidden = true;
                    card.dataset.id = e.id; card.dataset.journalId = e.journalId;
                    document.body.append(card); card.click(); card.remove();
                });
                return item;
            }));
        };

        // a shuffled deck: every moment comes up once before any repeats
        let deck = [], current = onDay.length ? null : all[Math.floor(Math.random() * all.length)];
        const draw = () => {
            if (!deck.length) {
                deck = all.filter((e) => e !== current);
                for (let i = deck.length - 1; i > 0; i--) {
                    const k = Math.floor(Math.random() * (i + 1));
                    [deck[i], deck[k]] = [deck[k], deck[i]];
                }
            }
            return (current = deck.pop() || current);
        };
        let busy = false, turns = 0;
        mix.addEventListener('click', async () => {
            if (busy) return;
            busy = true;
            if (navigator.vibrate) navigator.vibrate(8);
            const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (!still) {
                $('svg', mix).animate({ rotate: [`${turns * 180}deg`, `${++turns * 180}deg`] }, { duration: 360, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'forwards' });
                await list.animate({ opacity: [1, 0], filter: ['blur(0px)', 'blur(4px)'] }, { duration: 130, easing: 'ease-out', fill: 'forwards' }).finished;
            }
            show([draw()], false);
            list.getAnimations().forEach((a) => a.cancel());
            if (!still) list.animate({ opacity: [0, 1], transform: ['translateY(10px)', 'none'] }, { duration: 260, easing: 'cubic-bezier(.23,1,.32,1)' });
            busy = false;
        });

        show(onDay.length ? onDay : [current], onDay.length > 0);
        mix.hidden = all.length < 2 && !onDay.length;
        document.body.append(root);
        icons();
    }
    /* evening nudge: once a day, only if nothing was written yet */
    function nudge() {
        const now = new Date(), today = now.toDateString();
        let seen; try { seen = localStorage.getItem('luna_nudge'); } catch (e) { return; }
        if (now.getHours() < 19 || seen === today || !journals().length || !window.appData.currentUser) return;
        if ($('#journals-list-view').style.display !== 'block' || $('#composer-view').classList.contains('visible') || $('.luna-sheet-root, .lv-fade')) return;
        const pad = (n) => String(n).padStart(2, '0');
        const key = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        if (journals().some((j) => (j.emojis && j.emojis[key]) || Object.values(j.entries || {}).some((e) => new Date(e.date).toDateString() === today))) return;
        localStorage.setItem('luna_nudge', today);
        const root = document.createElement('div');
        root.className = 'luna-sheet-root';
        root.innerHTML = `<div class="luna-sheet-scrim"></div><div class="luna-sheet lv-nudge" role="dialog" aria-modal="true" aria-labelledby="lv-nudge-title">
            <i class="lv-moon" aria-hidden="true"></i><h3 id="lv-nudge-title">הירח כבר עלה</h3><p>היום עוד לא השאיר כאן מילים. שורה אחת לפני שהוא נגמר?</p>
            <button type="button" data-a="write">להשאיר שורה</button><button type="button" data-a="later">לא הלילה</button></div>`;
        root.addEventListener('click', (e) => {
            const a = e.target.closest('[data-a]')?.dataset.a;
            if (a === 'write') {
                root.remove();
                const home = journals().filter((j) => !j.type || j.type === 'default');
                const target = home.find((j) => j.name === 'מחשבות') || home[0];
                if (!target) return answer();
                window.showTimelineView(target.id); $('#fab').click();
            } else if (a === 'later' || e.target === root.firstChild) window.lunaClose(root);
        });
        document.body.append(root);
    }
    function daily() {
        const card = document.createElement('div');
        card.id = 'lv-question'; card.tabIndex = 0; card.setAttribute('role', 'button'); card.hidden = true;
        card.innerHTML = '<p></p><span></span><button type="button" class="lv-swap" aria-label="שאלה אחרת"><i data-lucide="shuffle"></i></button>';
        card.addEventListener('click', (e) => {
            if (!e.target.closest('.lv-swap')) return answer();
            window.lunaSwapQuestion();
            paintHome();
        });
        card.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === card) answer(); });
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

    window.lunaClose = (root) => {
        root.classList.add('closing');
        setTimeout(() => root.remove(), 220);
    };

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

/* Past answer + long press on a tile writes a new entry */
(function () {
    'use strict';
    const $ = (s, r = document) => r.querySelector(s);
    const journals = () => (window.appData && window.appData.journals) || [];
    const plain = (html) => (new DOMParser().parseFromString(String(html || '').replace(/<(br|\/div|\/p)[^>]*>/gi, ' $&'), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();

    /* after answering: reveal what you wrote last time to the same question */
    window.lunaThen = (question) => {
        const old = journals().flatMap((j) => Object.values(j.entries || {})).map((e) => {
            const doc = new DOMParser().parseFromString(e.text || '', 'text/html');
            const q = doc.querySelector('.question-text'), a = doc.querySelector('.answer-text');
            return q && a && q.textContent.trim() === question && a.textContent.trim() ? { date: new Date(e.date), answer: window.lunaLines(a.innerHTML) } : null;
        }).filter(Boolean).sort((a, b) => b.date - a.date)[0];
        if (!old) return;
        const root = document.createElement('div');
        root.className = 'luna-sheet-root';
        root.innerHTML = '<div class="luna-sheet-scrim"></div><div class="luna-sheet lv-then" role="dialog"><small></small><h3></h3><p dir="auto"></p><button type="button">סגירה</button></div>';
        $('small', root).textContent = `ב-${old.date.toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })} ענית:`;
        $('h3', root).textContent = question;
        $('p', root).textContent = old.answer;
        root.firstChild.onclick = $('button', root).onclick = () => window.lunaClose(root);
        document.body.append(root);
    };

    document.addEventListener('DOMContentLoaded', () => {
        const grid = $('#journals-list-container');
        let timer, start, held = false;
        const cancel = () => clearTimeout(timer);
        grid.addEventListener('pointerdown', (e) => {
            held = false;
            const tile = e.target.closest('.journal-list-item');
            if (!tile || tile.classList.contains('folder') || $('#journals-list-view').classList.contains('edit-mode')) return;
            start = e;
            timer = setTimeout(() => {
                const j = journals().find((x) => x.id === tile.dataset.id);
                if (!j || j.type === 'emotion') return;
                if (navigator.vibrate) navigator.vibrate(10);
                window.showTimelineView(j.id);
                $('#fab').click();
                held = true; // only now, so the click above isn't swallowed
            }, 450);
        });
        grid.addEventListener('pointermove', (e) => { if (start && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 10) cancel(); });
        ['pointerup', 'pointercancel'].forEach((t) => grid.addEventListener(t, cancel));
        grid.addEventListener('contextmenu', (e) => e.preventDefault());
        // the click that ends a long press must not open the journal
        document.addEventListener('click', (e) => { if (held) { held = false; e.stopPropagation(); e.preventDefault(); } }, true);
        document.addEventListener('keydown', () => { held = false; }, true);
        document.addEventListener('pointerdown', () => { held = false; }, true);
    });
})();

/* Vanishing page: the words thin out into air and you're back home. Never stored unless you undo and keep it */
(function () {
    'use strict';
    const EASE = 'cubic-bezier(.23,1,.32,1)';

    const tint = (color) => { const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = color; };

    /* page and letters leave together: the dark thins into home while each letter swells, blurs and is gone */
    async function evaporate(root, area) {
        const r = area.getBoundingClientRect(), scrolled = area.scrollTop;
        const ghost = document.createElement('div');
        ghost.className = 'lv-ghost';
        ghost.dir = /[\u0590-\u05FF]/.test(area.value) ? 'rtl' : 'ltr';
        ghost.setAttribute('aria-hidden', 'true');
        ghost.style.cssText = `top:${r.top}px;left:${r.left}px;width:${r.width}px`;
        const byLetter = area.value.length <= 320;   // long pages go word by word, to stay smooth
        const bits = [];
        area.value.split(/(\s+)/).forEach((part) => {
            if (!part.trim()) return ghost.append(part);
            const word = document.createElement('span');
            word.className = 'lv-word';
            (byLetter ? Array.from(part) : [part]).forEach((ch) => {
                const bit = document.createElement('span');
                bit.textContent = ch;
                word.append(bit); bits.push(bit);
            });
            ghost.append(word);
        });
        root.append(ghost);
        // show only what was on screen
        const shown = bits.filter((bit) => {
            const top = bit.parentElement.offsetTop - scrolled;
            const on = top > -10 && top < r.height - 10;
            if (!on) bit.style.visibility = 'hidden';
            return on;
        });
        ghost.style.marginTop = `${-scrolled}px`;
        area.style.visibility = 'hidden';
        root.querySelectorAll('button').forEach((b) => b.animate({ opacity: [1, 0] }, { duration: 250, fill: 'forwards' }));
        setTimeout(() => tint('#F6F5EF'), 1100);

        const rand = (a, b) => a + Math.random() * (b - a);
        shown.forEach((bit) => {
            const x = rand(-40, 24), y = rand(-90, -30), turn = rand(-12, 12), size = rand(2, 2.8);
            bit.animate([
                { opacity: 1, filter: 'blur(0px)', transform: 'none' },
                { opacity: .85, filter: 'blur(.5px)', transform: `translate(${x * .25}px,${y * .25}px) rotate(${turn * .4}deg) scale(1.45)`, offset: .4 },
                { opacity: 0, filter: 'blur(9px)', transform: `translate(${x}px,${y}px) rotate(${turn}deg) scale(${size})` }
            ], { duration: rand(1100, 1600), delay: rand(0, 700), easing: 'cubic-bezier(.4,.1,.6,1)', fill: 'both' });
        });
        // light ink on the dark page turns to wine as the page turns light
        ghost.animate({ color: ['#F6F5EF', '#452829'] }, { duration: 800, delay: 500, easing: 'ease-in-out', fill: 'forwards' });
        await root.animate([
            { backgroundColor: 'rgba(0,0,0,1)', backdropFilter: 'blur(22px)', webkitBackdropFilter: 'blur(22px)' },
            { backgroundColor: 'rgba(0,0,0,0)', backdropFilter: 'blur(0px)', webkitBackdropFilter: 'blur(0px)' }
        ], { duration: 2000, delay: 200, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'forwards' }).finished;
        await Promise.all(ghost.getAnimations({ subtree: true }).map((a) => a.finished));
        root.remove();
    }

    function open(text = '') {
         
        const root = document.createElement('div');
        root.className = 'lv-fade';
        root.dir = 'rtl';
        root.innerHTML = `
            <button type="button" data-a="close">סגירה</button>
            <textarea dir="rtl" placeholder="\u2067מה היית כותבת אם אף אחד, כולל את, לא יקרא?\u2069" autocomplete="off"></textarea>
            <div>
              <button type="button" data-a="release">לשחרר</button>
              <button type="button" data-a="keep" hidden>לשמור ביומן</button>
            </div>
         `;
         document.body.append(root);

       
        tint('#000000');
        const area = root.querySelector('textarea');
        area.value = text;
        root.querySelector('[data-a=keep]').hidden = !text;
        area.focus();
        root.addEventListener('click', (e) => {
            const a = e.target.closest('button')?.dataset.a;
            if (a === 'close') { tint('#F6F5EF'); root.remove(); }
            if (a === 'keep' && area.value.trim()) { window.lunaKeep(area.value.trim()); tint('#F6F5EF'); root.remove(); }
            if (a === 'release' && area.value.trim()) release(root, area);
        });
    }

    function release(root, area) {
        const text = area.value;
        area.blur(); area.readOnly = true;
        root.style.pointerEvents = 'none';
        if (navigator.vibrate) navigator.vibrate(15);
        const after = () => {
            const note = document.createElement('div');
            note.className = 'lv-released';
            note.setAttribute('role', 'status');
            note.innerHTML = '<span>הדף שוחרר</span><button type="button">החזרה</button>';
            document.body.append(note);
            const timer = setTimeout(() => note.remove(), 6000);
            note.querySelector('button').onclick = () => { clearTimeout(timer); note.remove(); open(text); };
        };
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
            root.animate({ opacity: [1, 0] }, { duration: 400, easing: EASE }).onfinish = () => { tint('#F6F5EF'); root.remove(); after(); };
            return;
        }
        // wait a moment for the keyboard to close, so the sheet is full height
        setTimeout(() => evaporate(root, area).then(after), 280);
    }

    document.addEventListener('DOMContentLoaded', () => document.getElementById('fade-btn').addEventListener('click', () => open()));
})();
