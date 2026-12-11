// ./bulud date/time picker (in the site's design)
//   <input type="datetime-local" data-picker [min="now"]> → the browser's own field is hidden and replaced by a button + calendar popup.
//   The value stays in the same input (YYYY-MM-DDTHH:MM), so forms read it as before. BuludDate.enhance(root) handles newly rendered HTML.
(() => {
    'use strict';
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avq', 'sen', 'okt', 'noy', 'dek'];
    const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
    const pad = n => String(n).padStart(2, '0');
    // <input type="date" data-picker>: date only (no time), value: YYYY-MM-DD
    const isDate = input => input.type === 'date';
    const dayVal = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const toVal = (d, dateOnly) => dateOnly ? dayVal(d) : `${dayVal(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const fromVal = v => { const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/.exec(v || ''); return m ? new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : null; };
    const label = (d, dateOnly) => `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` + (dateOnly ? '' : `, ${pad(d.getHours())}:${pad(d.getMinutes())}`);
    const sameDay = (a, b) => a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
    const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';

    let pop = null, current = null;   // the open popup and its input
    function close() { pop?.remove(); pop = null; current = null; document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', key, true); }
    const outside = e => { if (pop && !pop.contains(e.target) && !e.target.closest('.dp-field')) close(); };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };

    function set(input, d) {
        input.value = d ? toVal(d, isDate(input)) : '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        sync(input);
    }
    function sync(input) {
        const btn = input._dpBtn;
        if (!btn) return;
        const d = fromVal(input.value);
        btn.querySelector('.dp-text').textContent = d ? label(d, isDate(input)) : (input.dataset.placeholder || 'Pick a date');
        btn.classList.toggle('is-empty', !d);
        btn.querySelector('.dp-clear').hidden = !d || input.hasAttribute('data-required');
    }
    const minOf = input => (input.getAttribute('min') === 'now' ? new Date() : fromVal(input.getAttribute('min')));

    function open(input) {
        close();
        current = input;
        const min = minOf(input);
        const sel = fromVal(input.value);
        const dateOnly = isDate(input);
        // If nothing is chosen: tomorrow 12:00 (today for date-only fields)
        const base = sel || (() => { const t = new Date(); if (!dateOnly) t.setDate(t.getDate() + 1); t.setHours(dateOnly ? 0 : 12, 0, 0, 0); return t; })();
        const QUICK = dateOnly ? [['0d', 'Today'], ['1d', 'Tomorrow'], ['7d', '1 week'], ['30d', '1 month']] : [['1d', 'Tomorrow'], ['7d', '1 week'], ['30d', '1 month'], ['90d', '3 months']];
        let view = new Date(base.getFullYear(), base.getMonth(), 1);
        let pick = sel ? new Date(sel) : null;
        let hh = base.getHours(), mm = base.getMinutes();
        pop = document.createElement('div');
        pop.className = 'dp-pop';
        pop.setAttribute('role', 'dialog');
        pop.setAttribute('aria-label', 'Pick a date');
        document.body.appendChild(pop);
        const draw = () => {
            const first = (new Date(view.getFullYear(), view.getMonth(), 1).getDay() + 6) % 7;   // Monday = 0
            const n = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
            const today = new Date();
            let cells = '';
            for (let i = 0; i < first; i++) cells += '<span></span>';
            for (let d = 1; d <= n; d++) {
                const day = new Date(view.getFullYear(), view.getMonth(), d, 23, 59);
                const off = min && day < min;
                cells += `<button type="button" class="dp-day${sameDay(day, today) ? ' is-today' : ''}${sameDay(day, pick) ? ' is-on' : ''}" data-d="${d}"${off ? ' disabled' : ''}>${d}</button>`;
            }
            const prevOff = min && new Date(view.getFullYear(), view.getMonth(), 0, 23, 59) < min;
            pop.innerHTML = `
                <div class="dp-head"><button type="button" class="dp-nav" data-nav="-1" aria-label="Previous month"${prevOff ? ' disabled' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg></button>
                    <b>${MONTHS[view.getMonth()]} ${view.getFullYear()}</b>
                    <button type="button" class="dp-nav" data-nav="1" aria-label="Next month"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></button></div>
                <div class="dp-week">${DAYS.map(d => `<span>${d}</span>`).join('')}</div>
                <div class="dp-days">${cells}</div>
                ${dateOnly ? '' : `<div class="dp-time"><span>Time</span>
                    <input type="number" class="dp-h" min="0" max="23" value="${pad(hh)}" aria-label="Hour"><b>:</b><input type="number" class="dp-m" min="0" max="59" step="5" value="${pad(mm)}" aria-label="Minute"></div>`}
                <div class="dp-quick">${QUICK.map(([q, l]) => `<button type="button" data-q="${q}">${l}</button>`).join('')}</div>
                <div class="dp-foot"><button type="button" class="dp-btn" data-act="clear">Clear</button><button type="button" class="dp-btn is-primary" data-act="ok"${pick ? '' : ' disabled'}>Done</button></div>`;
            place();
        };
        const place = () => {
            const r = input._dpBtn.getBoundingClientRect(), pr = pop.getBoundingClientRect();
            const top = r.bottom + pr.height + 8 > innerHeight ? Math.max(8, r.top - pr.height - 6) : r.bottom + 6;
            pop.style.left = Math.max(8, Math.min(innerWidth - pr.width - 8, r.left)) + 'px';
            pop.style.top = top + 'px';
        };
        const readTime = () => {
            if (dateOnly) { hh = 0; mm = 0; return; }
            hh = Math.max(0, Math.min(23, parseInt(pop.querySelector('.dp-h').value, 10) || 0));
            mm = Math.max(0, Math.min(59, parseInt(pop.querySelector('.dp-m').value, 10) || 0));
        };
        const commit = () => {
            if (!pick) return;
            readTime();
            const d = new Date(pick.getFullYear(), pick.getMonth(), pick.getDate(), hh, mm);
            // Date only: compare with the end of the day (so today can be chosen)
            if (min && (dateOnly ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59) : d) < min) { pop.querySelector('.dp-time')?.classList.add('is-bad'); return; }
            set(input, d);
            close();
            input._dpBtn.focus();
        };
        pop.addEventListener('click', e => {
            const nav = e.target.closest('[data-nav]'), day = e.target.closest('[data-d]'), q = e.target.closest('[data-q]'), act = e.target.closest('[data-act]');
            if (nav) { readTime(); view = new Date(view.getFullYear(), view.getMonth() + +nav.dataset.nav, 1); draw(); }
            else if (day) { readTime(); pick = new Date(view.getFullYear(), view.getMonth(), +day.dataset.d); draw(); }
            else if (q) {
                const d = new Date(); d.setDate(d.getDate() + parseInt(q.dataset.q, 10)); d.setSeconds(0, 0);
                if (dateOnly) d.setHours(0, 0, 0, 0); else d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5);
                set(input, d); close(); input._dpBtn.focus();
            } else if (act?.dataset.act === 'clear') { set(input, null); close(); input._dpBtn.focus(); }
            else if (act?.dataset.act === 'ok') commit();
        });
        pop.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.dp-h, .dp-m')) { e.preventDefault(); commit(); } });
        pop.addEventListener('input', e => { if (e.target.matches('.dp-h, .dp-m')) pop.querySelector('.dp-time').classList.remove('is-bad'); });
        draw();
        setTimeout(() => { document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', key, true); });
        (pop.querySelector('.dp-day.is-on') || pop.querySelector('.dp-day.is-today:not([disabled])') || pop.querySelector('.dp-day:not([disabled])'))?.focus();
    }

    function enhance(root = document) {
        root.querySelectorAll('input[type="datetime-local"][data-picker]:not([data-dp]), input[type="date"][data-picker]:not([data-dp])').forEach(input => {
            input.dataset.dp = '1';
            input.classList.add('dp-native');
            input.tabIndex = -1;
            input.setAttribute('aria-hidden', 'true');
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'dp-field ' + (input.className.replace('dp-native', '').trim());
            btn.innerHTML = `${ICON}<span class="dp-text"></span><span class="dp-clear" role="button" aria-label="Clear" title="Clear">${X}</span>`;
            input.after(btn);
            input._dpBtn = btn;
            btn.addEventListener('click', e => {
                if (e.target.closest('.dp-clear')) { e.stopPropagation(); set(input, null); return; }
                current === input ? close() : open(input);
            });
            input.form?.addEventListener('reset', () => setTimeout(() => sync(input)));
            sync(input);
        });
    }
    window.addEventListener('resize', close);
    document.addEventListener('scroll', e => { if (pop && !pop.contains(e.target)) close(); }, true);
    window.BuludDate = { enhance, sync };
    // Fields added to the page later (forms and dialogs drawn by JS) are handled automatically too
    let t = 0;
    const auto = () => {
        enhance();
        new MutationObserver(() => { clearTimeout(t); t = setTimeout(enhance, 30); }).observe(document.body, { childList: true, subtree: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
})();
