// ./bulud Li.nk — short links (standalone build)
// Li.nk (short links)
//   Views (the # part of the URL): linkler (shortening form + list), toplu (bulk), stat/{id}, yaddas (storage)
(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const API = document.querySelector('meta[name="api-base"]').content + 'links.php';
    const CSRF = document.querySelector('meta[name="csrf-token"]').content;
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
    const fmt = b => (b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(2) + ' GB');
    const MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avq', 'sen', 'okt', 'noy', 'dek'];
    const day = d => `${d.getDate()} ${MON[d.getMonth()]}`;
    const date = iso => { const d = new Date(iso); return `${day(d)} ${d.getFullYear()}`; };
    const when = iso => { const d = new Date(iso); return `${date(iso)}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
    // For search: I, İ, ı and i count as the same letter, so "INVOICE" finds "invoice"
    const lower = s => String(s || '').replace(/[Iİı]/g, 'i').toLowerCase();
    const I = {
        plus: svg('<path d="M12 5v14M5 12h14"/>'), x: svg('<path d="M6 6l12 12M18 6 6 18"/>'), check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
        copy: svg('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>'),
        trash: svg('<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-13M9 7V4h6v3"/>'), edit: svg('<path d="M4 20h4L19 9l-4-4L4 16Z"/>'),
        chart: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'), link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
        pause: svg('<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'), play: svg('<path d="M7 5v14l11-7Z"/>'),
        lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'), clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
        open: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'), down: svg('<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>'),
        refresh: svg('<path d="M3 12a9 9 0 0 1 15.3-6.4L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.3 6.4L3 16M3 21v-5h5"/>'), more: svg('<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>'),
        eye: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'), spin: '<span class="qr-spin"></span>',
        ok: svg('<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.5 2.5L16 9.5"/>'), warn: svg('<path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17h.01"/>'),
    };

    /* ================= Server ================= */
    async function request(url, opts = {}) {
        const res = await fetch(url, { credentials: 'same-origin', ...opts });
        let data = null;
        try { data = await res.json(); } catch (e) { /* */ }
        if (res.status === 401) { location.reload(); throw new Error('Sessiya bitib'); }
        if (!data) throw new Error(`Server error (${res.status}).`);
        if (!data.ok) throw Object.assign(new Error(data.error || 'Error'), { data });
        if (data.usage) setUsage(data.usage);
        return data;
    }
    const post = fields => {
        const fd = new FormData();
        Object.entries(fields).forEach(([k, v]) => fd.append(k, v ?? ''));
        return request(API, { method: 'POST', body: fd, headers: { 'X-CSRF-Token': CSRF } });
    };

    /* ================= UI helpers ================= */
    function toast(text, type = 'info') {
        const t = document.createElement('div');
        t.className = 'qr-toast is-' + type;
        t.textContent = text;
        $('toasts').appendChild(t);
        setTimeout(() => t.classList.add('is-out'), 3600);
        setTimeout(() => t.remove(), 4000);
    }
    // Generic dialog: body is any form; it closes when onOk(form) returns true
    function dialog({ title, text = '', body = '', ok = 'Yes', danger = false, onOk = null }) {
        return new Promise(resolve => {
            const w = $('dlg');
            w.innerHTML = `<form class="qr-dlg lk-dlg" role="dialog" aria-modal="true" novalidate><h2>${esc(title)}</h2>${text ? `<p>${text}</p>` : ''}${body}
                <p class="lk-dlg-err" hidden></p>
                <div class="qr-dlg-acts"><button type="button" class="qr-btn" data-v="0">Cancel</button><button type="submit" class="qr-btn ${danger ? 'is-danger' : 'is-primary'}">${esc(ok)}</button></div></form>`;
            w.hidden = false;
            const f = w.querySelector('form');
            const done = v => { w.hidden = true; w.innerHTML = ''; document.removeEventListener('keydown', key, true); resolve(v); };
            const key = e => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
            document.addEventListener('keydown', key, true);
            f.onsubmit = async e => {
                e.preventDefault();
                if (!onOk) return done(true);
                const btn = f.querySelector('[type=submit]'); btn.disabled = true;
                try { const r = await onOk(f); if (r) done(r); } catch (err) { const p = f.querySelector('.lk-dlg-err'); p.textContent = err.message; p.hidden = false; }
                btn.disabled = false;
            };
            w.onclick = e => { if (e.target.closest('[data-v="0"]') || e.target === w) done(null); };
            window.BuludDate?.enhance(f);
            (f.querySelector('input, select') || f.querySelector('[type=submit]')).focus();
            wireEyes(f);
        });
    }
    let popClose = null;
    function popup(anchor, items, onPick, at = null) {
        popClose?.();
        const p = $('pop');
        p.innerHTML = `<div class="qr-menu">${items.filter(Boolean).map(it => (it === '-' ? '<div class="qr-menu-sep"></div>' : `<button type="button" data-m="${it[0]}" class="${it[3] || ''}">${it[1]}<span>${esc(it[2])}</span></button>`)).join('')}</div>`;
        p.hidden = false;
        const r = at ? { left: at.x, right: at.x, top: at.y, bottom: at.y } : anchor.getBoundingClientRect();
        const pr = p.getBoundingClientRect();
        p.style.left = Math.max(8, Math.min(innerWidth - pr.width - 8, at ? r.left : r.right - pr.width)) + 'px';
        p.style.top = (r.bottom + pr.height + 8 > innerHeight ? Math.max(8, r.top - pr.height - 6) : r.bottom + 6) + 'px';
        const outside = e => { if (!p.contains(e.target) && !(anchor && anchor.contains?.(e.target))) close(); };
        const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
        const close = () => { p.hidden = true; p.innerHTML = ''; document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', key, true); popClose = null; };
        popClose = close;
        setTimeout(() => { document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', key, true); });
        p.onclick = e => { const b = e.target.closest('[data-m]'); if (b) { close(); onPick(b.dataset.m); } };
    }
    async function copyText(t, msg = 'Copied') { try { await navigator.clipboard.writeText(t); toast(msg, 'success'); } catch (e) { toast('Could not copy', 'error'); } }
    function download(blob, name) {
        const url = URL.createObjectURL(blob);
        Object.assign(document.createElement('a'), { href: url, download: name }).click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
    // A "show" button on password fields
    function wireEyes(root) {
        root.querySelectorAll('[data-eye]').forEach(b => { b.onclick = () => { const i = b.previousElementSibling; i.type = i.type === 'password' ? 'text' : 'password'; }; });
    }
    // Short link base (the text before the field): if long, it is cut from the left so the end (…/l/) stays visible
    const basePrefix = () => { const s = shortBase.replace(/^https?:\/\//, ''); return s.length > 24 ? '…' + s.slice(-22) : s; };
    const passField = (name, label, ph = 'at least 4 characters') => `<label class="qr-field is-half"><span>${label}</span><span class="qr-inwrap"><input class="qr-input" type="password" name="${name}" placeholder="${ph}" autocomplete="new-password"><button type="button" class="qr-eye" data-eye title="Show password">${I.eye}</button></span></label>`;
    // local time for datetime-local (not UTC)
    const localDT = iso => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

    /* ================= UTM ================= */
    const UTM = [['utm_source', 'Source', 'instagram, newsletter'], ['utm_medium', 'Medium', 'social, email, cpc'], ['utm_campaign', 'Campaign', 'summer_sale'], ['utm_term', 'Keyword', 'optional'], ['utm_content', 'Content', 'banner_1']];
    const utmFields = () => `<div class="lk-utm">${UTM.map(([k, l, ph]) => `<label class="qr-field is-half"><span>${l} <code>${k}</code></span><input class="qr-input" name="${k}" placeholder="${ph}"></label>`).join('')}</div>`;
    function withUtm(url, form) {
        const vals = UTM.map(([k]) => [k, (form.elements[k]?.value || '').trim()]).filter(([, v]) => v);
        if (!vals.length) return url;
        try {
            const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : 'https://' + url);
            vals.forEach(([k, v]) => u.searchParams.set(k, v));
            return u.toString();
        } catch (e) { return url; }
    }

    /* ================= State ================= */
    let links = [], shortBase = '', modules = [], loaded = false;
    async function load() {
        const r = await request(API + '?action=state');
        links = r.links; shortBase = r.short_base; modules = r.modules || [];
        loaded = true;
        renderSide();
    }
    function setUsage(u) {
        if (!u) return;
        $('storageText').textContent = fmt(u.used) + ' / ' + fmt(u.quota);
        $('storageBar').style.width = Math.min(100, u.percent) + '%';
        $('storageBox').dataset.level = u.level;
        $('storageFoot').textContent = u.level === 'full' ? 'Storage is full' : `${u.percent}% used · ${fmt(u.free)} free`;
    }
    function renderSide() {
        $('cntAll').textContent = links.length || '';
        const h = location.hash.slice(1) || 'linkler';
        document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('is-on', a.dataset.nav === h.split('/')[0]));
        $('storageBox').classList.toggle('is-on', h === 'yaddas');
    }
    $('menuBtn').onclick = () => document.body.classList.toggle('is-nav');
    document.querySelector('.qr-nav').addEventListener('click', e => { if (e.target.closest('a')) document.body.classList.remove('is-nav'); });
    // "Shorten a link": focus the form in the list view
    $('newLink').addEventListener('click', e => {
        e.preventDefault();
        if (location.hash !== '#linkler' && location.hash !== '') { location.hash = 'linkler'; setTimeout(() => $('cTarget')?.focus(), 300); }
        else { $('main').scrollTop = 0; $('cTarget')?.focus(); }
    });

    const STATE = { active: ['Aktiv', ''], paused: ['Paused', 'is-off'], expired: ['Expired', 'is-off'], limit: ['Limit dolub', 'is-off'] };
    const badges = l => [
        l.state !== 'active' ? `<span class="qr-badge ${STATE[l.state][1]}">${STATE[l.state][0]}</span>` : '',
        l.protected ? `<span class="qr-badge" title="Password protected">${I.lock}Protected</span>` : '',
        l.expires && l.state !== 'expired' ? `<span class="qr-badge" title="${esc(when(l.expires))} active until then">${I.clock}Ends: ${esc(date(l.expires))}</span>` : '',
        l.max_clicks ? `<span class="qr-badge" title="Click limit">${l.clicks}/${l.max_clicks}</span>` : '',
    ].join('');

    /* ================= Routing ================= */
    const view = () => $('view');
    let leave = null;
    async function route() {
        leave?.(); leave = null;
        popClose?.();
        if (!loaded) { try { await load(); } catch (e) { view().innerHTML = `<div class="qr-empty"><p>${esc(e.message)}</p></div>`; return; } }
        renderSide();
        $('main').scrollTop = 0;
        const [k, arg] = (decodeURIComponent(location.hash.slice(1)) || 'linkler').split('/');
        if (k === 'linkler') return listView();
        if (k === 'toplu') return bulkView();
        if (k === 'stat') return statsView(links.find(l => l.id === +arg));
        if (k === 'yaddas') return storageView();
        location.hash = 'linkler';
    }
    window.addEventListener('hashchange', route);

    /* ================= Shortening + list ================= */
    const sel = new Set();
    let query = '', filter = 'all';
    function createCard() {
        return `<section class="qr-card lk-create">
            <form id="cForm" autocomplete="off" novalidate>
                <div class="lk-url-row">
                    <label class="lk-url">${I.link}<input id="cTarget" name="target" placeholder="Paste a long link here…" inputmode="url" spellcheck="false"></label>
                    <button type="submit" class="qr-btn is-primary lk-go" id="cGo">Shorten</button>
                </div>
                <div class="qr-fields lk-opts">
                    <label class="qr-field is-half"><span>Custom name <small>(optional)</small></span>
                        <span class="lk-alias"><em title="${esc(shortBase)}">${esc(basePrefix())}</em><input name="alias" id="cAlias" placeholder="menu" maxlength="40" spellcheck="false"></span>
                        <small class="lk-alias-msg" id="cAliasMsg"></small></label>
                    <label class="qr-field is-half"><span>Title <small>(only you see it)</small></span><input class="qr-input" name="title" maxlength="200" placeholder="e.g. Summer campaign"></label>
                </div>
                <details class="lk-more" id="cMore"><summary>Password, expiry, click limit and UTM</summary>
                    <div class="qr-fields">
                        ${passField('password', 'Password <small>(optional)</small>')}
                        <label class="qr-field is-half"><span>Expires</span><input class="qr-input" type="datetime-local" name="expires" data-picker min="now" data-placeholder="Never"></label>
                        <label class="qr-field is-half"><span>Click limit</span><input class="qr-input" type="number" name="max_clicks" min="1" placeholder="unlimited"></label>
                    </div>
                    <h4 class="qr-dh">UTM: campaign tracking</h4>
                    ${utmFields()}
                    <p class="lk-utm-prev" id="cUtmPrev" hidden></p>
                </details>
            </form>
            <div id="cResult"></div>
        </section>`;
    }
    function listView() {
        sel.clear();
        view().innerHTML = `<div class="qr-head"><h1>Li.nk</h1><span class="qr-sub">Shorten long links, share them and track the clicks</span></div>
            ${createCard()}
            <div class="lk-list-head" id="lHead"></div>
            <div id="lBody"></div>`;
        wireCreate();
        const items = () => links.filter(l => (filter === 'all' || (filter === 'active' ? l.state === 'active' : filter === 'off' ? l.state !== 'active' : l.protected))
            && (!query || lower(l.code + ' ' + l.title + ' ' + l.target).includes(lower(query))));
        const head = () => {
            const list = items(), n = sel.size, visSel = list.filter(l => sel.has(l.id)).length;
            $('lHead').innerHTML = !links.length ? '' : `
                <div class="lk-tools msearch-host"><label class="qr-search" data-msearch>${svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>')}<input type="search" id="lSearch" placeholder="Search links…" value="${esc(query)}"></label>
                    <div class="qr-seg">${[['all', 'All'], ['active', 'Active'], ['off', 'Inactive'], ['lock', 'Protected']].map(([k, l]) => `<button type="button" class="${filter === k ? 'is-on' : ''}" data-filter="${k}">${l}</button>`).join('')}</div></div>
                <div class="qr-listbar${n ? ' is-sel' : ''}"><label class="qr-checkall"><input type="checkbox" id="lAll"${list.length && visSel === list.length ? ' checked' : ''}><span>${n ? `${n} links selected` : `Select all · ${list.length} link`}</span></label>
                    ${n ? `<div class="qr-selacts"><button type="button" class="qr-btn" data-b="copy">${I.copy}<span>Copy</span></button><button type="button" class="qr-btn" data-b="csv">${I.down}<span>CSV</span></button><button type="button" class="qr-btn is-danger-o" data-b="del">${I.trash}<span>Delete</span></button><button type="button" class="qr-mini" data-b="clear" title="Clear selection">${I.x}</button></div>` : ''}</div>`;
            const all = $('lAll');
            if (all) all.indeterminate = visSel > 0 && visSel < list.length;
            const s = $('lSearch');
            if (s) s.oninput = debounce(() => { query = s.value; body(); }, 150);
        };
        const body = () => {
            const list = items();
            for (const id of [...sel]) if (!list.some(l => l.id === id)) sel.delete(id);
            $('lBody').innerHTML = !links.length
                ? `<div class="qr-empty is-small">${I.link}<p>No short links yet. Shorten your first link above.</p></div>`
                : list.length ? `<div class="lk-list">${list.map(l => `
                    <article class="lk-row${sel.has(l.id) ? ' is-sel' : ''}${l.state !== 'active' ? ' is-off' : ''}" data-id="${l.id}">
                        <label class="lk-cb"><input type="checkbox" data-a="sel"${sel.has(l.id) ? ' checked' : ''} aria-label="Select"></label>
                        <div class="lk-main">
                            <div class="lk-short"><a href="${esc(l.short)}" target="_blank" rel="noopener">${esc(l.short.replace(/^https?:\/\//, ''))}</a><button type="button" class="qr-mini" data-a="copy" title="Copy the short link">${I.copy}</button></div>
                            ${l.title ? `<b class="lk-title">${esc(l.title)}</b>` : ''}
                            <small class="lk-target" title="${esc(l.target)}">${I.open}${esc(l.target.replace(/^https?:\/\/(www\.)?/, ''))}</small>
                            <div class="qr-badges">${badges(l)}<span class="lk-date">${esc(date(l.created))}</span></div>
                        </div>
                        <button type="button" class="lk-clicks" data-a="stat" title="Statistics"><b>${l.clicks}</b><span>clicks</span></button>
                        <div class="lk-acts"><button type="button" class="qr-mini" data-a="stat" title="Statistics">${I.chart}</button><button type="button" class="qr-mini" data-a="edit" title="Edit">${I.edit}</button><button type="button" class="qr-mini" data-a="more" title="More">${I.more}</button></div>
                    </article>`).join('')}</div>`
                : `<div class="qr-empty is-small"><p>Nothing found.</p></div>`;
            head();
        };
        const refresh = () => { body(); renderSide(); };
        refresh();
        async function act(m, ids) {
            const l = links.find(x => x.id === ids[0]);
            try {
                if (m === 'copy') return copyText(links.filter(x => ids.includes(x.id)).map(x => x.short).join('\n'), ids.length > 1 ? `${ids.length} links copied` : 'Short link copied');
                if (m === 'stat') { location.hash = 'stat/' + l.id; return; }
                if (m === 'open') return window.open(l.short, '_blank', 'noopener');
                if (m === 'edit') { const r = await editDialog(l); if (r) { Object.assign(l, r); refresh(); toast('Changes saved', 'success'); } return; }
                if (m === 'pause' || m === 'resume') { const r = await post({ action: 'pause', id: l.id, paused: m === 'pause' ? 1 : '' }); Object.assign(l, r.link); refresh(); toast(m === 'pause' ? 'Link paused' : 'Link active again', 'info'); return; }
                if (m === 'csv') {
                    const rows = [['Short link', 'Target', 'Title', 'Clicks', 'Created'], ...links.filter(x => ids.includes(x.id)).map(x => [x.short, x.target, x.title, x.clicks, x.created])];
                    return download(new Blob(['﻿' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv' }), 'linkler.csv');
                }
                if (m === 'del') {
                    const n = ids.length;
                    if (!(await dialog({ title: n > 1 ? `Delete ${n} links?` : 'Delete the link?', text: `${n > 1 ? 'The selected links' : `<b>${esc(l.short.replace(/^https?:\/\//, ''))}</b>`} will be deleted for good and stop working wherever you shared them. The statistics are deleted too.`, ok: 'Delete', danger: true }))) return;
                    await post({ action: 'delete', ids: JSON.stringify(ids) });
                    links = links.filter(x => !ids.includes(x.id));
                    sel.clear(); refresh(); toast(n > 1 ? `${n} links deleted` : 'Link deleted', 'info');
                }
            } catch (e) { toast(e.message, 'error'); }
        }
        const more = (l, anchor, at) => popup(anchor, [['open', I.open, 'Open the short link'], ['copy', I.copy, 'Copy'], ['stat', I.chart, 'Statistics'], ['edit', I.edit, 'Edit'],
            [l.paused ? 'resume' : 'pause', l.paused ? I.play : I.pause, l.paused ? 'Reactivate' : 'Pause'], '-', ['del', I.trash, 'Delete', 'is-danger']], m => act(m, [l.id]), at);
        $('lHead').onclick = e => {
            const f = e.target.closest('[data-filter]'), b = e.target.closest('[data-b]');
            if (f) { filter = f.dataset.filter; return body(); }
            if (b) { if (b.dataset.b === 'clear') { sel.clear(); return body(); } act(b.dataset.b, [...sel]); }
        };
        $('lHead').onchange = e => { if (e.target.id === 'lAll') { items().forEach(l => (e.target.checked ? sel.add(l.id) : sel.delete(l.id))); body(); } };
        $('lBody').onclick = e => {
            const row = e.target.closest('.lk-row');
            if (!row) return;
            const l = links.find(x => x.id === +row.dataset.id), a = e.target.closest('[data-a]');
            if (!a) return;
            if (a.dataset.a === 'sel') { a.checked ? sel.add(l.id) : sel.delete(l.id); row.classList.toggle('is-sel', a.checked); return head(); }
            if (a.dataset.a === 'more') return more(l, a);
            act(a.dataset.a, [l.id]);
        };
        $('lBody').oncontextmenu = e => {
            const row = e.target.closest('.lk-row');
            if (!row || e.target.closest('a')) return;
            e.preventDefault();
            more(links.find(x => x.id === +row.dataset.id), null, { x: e.clientX, y: e.clientY });
        };
    }

    // Shortening form: custom name check, UTM preview, result
    function wireCreate() {
        const f = $('cForm');
        window.BuludDate?.enhance(f);
        wireEyes(f);
        let aliasOk = true;
        const checkAlias = debounce(async () => {
            const a = f.alias.value.trim(), msg = $('cAliasMsg');
            if (!a) { msg.textContent = ''; msg.className = 'lk-alias-msg'; aliasOk = true; return; }
            try {
                const r = await request(`${API}?action=check&alias=${encodeURIComponent(a)}`);
                if (f.alias.value.trim() !== a) return;
                aliasOk = r.available;
                msg.className = 'lk-alias-msg ' + (r.available ? 'is-ok' : 'is-bad');
                msg.innerHTML = r.available ? `${I.check}Available` : `${I.x}${esc(r.error)}`;
            } catch (e) { /* */ }
        }, 300);
        f.alias.addEventListener('input', () => { f.alias.value = f.alias.value.replace(/[^A-Za-z0-9_-]/g, ''); checkAlias(); });
        const utmPrev = () => {
            const t = f.target.value.trim(), u = t ? withUtm(t, f) : '';
            $('cUtmPrev').hidden = !(u && u !== t && !/^https?:\/\/$/.test(u));
            $('cUtmPrev').innerHTML = `<b>Son link:</b> ${esc(u)}`;
        };
        f.addEventListener('input', e => { if (e.target.name?.startsWith('utm_') || e.target.name === 'target') utmPrev(); });
        f.onsubmit = async e => {
            e.preventDefault();
            const t = f.target.value.trim();
            if (!t) { f.target.focus(); return toast('Enter a link to shorten', 'error'); }
            if (!aliasOk) { f.alias.focus(); return toast('The custom name is not valid: change it or leave it empty', 'error'); }
            const btn = $('cGo'); btn.disabled = true; btn.innerHTML = I.spin + 'Shortening';
            try {
                const r = await post({ action: 'create', target: withUtm(t, f), alias: f.alias.value.trim(), title: f.title.value.trim(), password: f.password.value,
                    expires: f.expires.value ? new Date(f.expires.value).toISOString() : '', max_clicks: f.max_clicks.value });
                links.unshift(r.link);
                $('cResult').innerHTML = `<div class="lk-result">${I.ok}<div><small>Your short link is ready</small><a href="${esc(r.link.short)}" target="_blank" rel="noopener">${esc(r.link.short)}</a></div>
                    <button type="button" class="qr-btn is-primary" id="cCopy">${I.copy}Copy</button></div>`;
                $('cCopy').onclick = () => copyText(r.link.short, 'Short link copied');
                copyText(r.link.short, 'Short link ready and copied');
                f.reset(); $('cAliasMsg').textContent = ''; aliasOk = true; utmPrev();
                listViewRefresh();
            } catch (err) { toast(err.message, 'error'); }
            btn.disabled = false; btn.innerHTML = 'Shorten';
        };
    }
    // Keep the form, refresh only the list
    function listViewRefresh() {
        const cr = $('cResult').innerHTML, open = $('cMore').open;
        listView();
        $('cResult').innerHTML = cr;
        $('cResult').querySelector('#cCopy')?.addEventListener('click', () => copyText($('cResult').querySelector('a').href, 'Short link copied'));
        $('cMore').open = open;
    }

    // Edit dialog → the updated link (or null)
    function editDialog(l) {
        return dialog({
            title: 'Edit link', ok: 'Save',
            body: `<div class="qr-fields lk-edit">
                <label class="qr-field"><span>Target link</span><input class="qr-input" name="target" value="${esc(l.target)}" spellcheck="false"></label>
                <label class="qr-field"><span>Short name</span><span class="lk-alias"><em title="${esc(shortBase)}">${esc(basePrefix())}</em><input name="alias" value="${esc(l.code)}" maxlength="40" spellcheck="false"></span>
                    <small class="lk-alias-msg">If you change the name, the old short link stops working.</small></label>
                <label class="qr-field"><span>Title</span><input class="qr-input" name="title" value="${esc(l.title)}" maxlength="200"></label>
                <label class="qr-field is-half"><span>Password</span><select class="qr-select" name="password_mode"><option value="keep">${l.protected ? 'Keep as is' : 'No password'}</option><option value="set">${l.protected ? 'New password' : 'Set a password'}</option>${l.protected ? '<option value="remove">Remove the password</option>' : ''}</select></label>
                ${passField('password', 'New password')}
                <label class="qr-field is-half"><span>Expires</span><input class="qr-input" type="datetime-local" name="expires" value="${esc(localDT(l.expires))}" data-picker data-placeholder="Never"></label>
                <label class="qr-field is-half"><span>Click limit</span><input class="qr-input" type="number" name="max_clicks" min="1" value="${l.max_clicks ?? ''}" placeholder="unlimited"></label>
            </div>`,
            onOk: async f => {
                const r = await post({ action: 'update', id: l.id, target: f.target.value.trim(), alias: f.alias.value.trim(), title: f.title.value.trim(),
                    password_mode: f.password_mode.value, password: f.password.value, expires: f.expires.value ? new Date(f.expires.value).toISOString() : '', max_clicks: f.max_clicks.value });
                return r.link;
            },
        });
    }

    /* ================= Statistics ================= */
    async function statsView(l) {
        if (!l) { location.hash = 'linkler'; return; }
        let days = 30;
        view().innerHTML = `<div class="qr-head"><a href="#linkler" class="qr-mini" title="Back">${svg('<path d="m15 18-6-6 6-6"/>')}</a><h1>${esc(l.title || l.code)}</h1><span class="qr-gap"></span>
                <button type="button" class="qr-btn" id="sRefresh">${I.refresh}Refresh</button><button type="button" class="qr-btn" id="sEdit">${I.edit}Edit</button></div>
            <section class="qr-card lk-stat-meta" id="sMeta"></section>
            <div id="sBody"><div class="qr-empty is-small">${I.spin}Loading…</div></div>`;
        const meta = () => {
            $('sMeta').innerHTML = `<div class="qr-kv"><span>Short link</span><div class="qr-short">${I.link}<a href="${esc(l.short)}" target="_blank" rel="noopener">${esc(l.short)}</a><button type="button" class="qr-mini" data-copy title="Copy">${I.copy}</button></div></div>
                <div class="qr-kv"><span>Target</span><a class="lk-target-link" href="${esc(l.target)}" target="_blank" rel="noopener noreferrer">${esc(l.target)}</a></div>
                <div class="qr-kv"><span>Status</span><div class="qr-badges">${l.state === 'active' ? '<span class="qr-badge is-dyn">Active</span>' : ''}${badges(l)}</div></div>
                <div class="qr-kv"><span>Created</span><span>${esc(when(l.created))}</span></div>`;
            $('sMeta').querySelector('[data-copy]').onclick = () => copyText(l.short, 'Short link copied');
        };
        meta();
        $('sEdit').onclick = async () => { const r = await editDialog(l); if (r) { Object.assign(l, r); meta(); toast('Changes saved', 'success'); } };
        const loadStats = async () => {
            let s;
            try { s = await request(`${API}?action=stats&id=${l.id}&days=${days}`); } catch (e) { $('sBody').innerHTML = `<div class="qr-empty"><p>${esc(e.message)}</p></div>`; return; }
            Object.assign(l, s.link); meta();
            const series = [];
            for (let i = days - 1; i >= 0; i--) {
                const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i);
                const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, row = s.daily.find(x => x.date === k);
                series.push({ d, c: row?.count || 0, u: row?.unique || 0 });
            }
            const max = Math.max(1, ...series.map(x => x.c)), bw = 100 / series.length;
            const bars = series.map((x, i) => `<g><rect x="${(i * bw + bw * .15).toFixed(2)}" y="${(100 - x.c / max * 100).toFixed(2)}" width="${(bw * .7).toFixed(2)}" height="${(x.c / max * 100).toFixed(2)}" rx="1" class="qr-bar"/><rect x="${(i * bw).toFixed(2)}" y="0" width="${bw.toFixed(2)}" height="100" fill="transparent" data-tip="${day(x.d)}: ${x.c} clicks · ${x.u} unique"/></g>`).join('');
            const NAMES = { mobile: 'Phone', desktop: 'Computer', tablet: 'Tablet', '': 'Direct (typed link / from an app)' };
            const list = (title, rows) => { const tot = rows.reduce((a, r) => a + r.count, 0) || 1; return `<div class="qr-card qr-stat-list"><h3>${title}</h3>${rows.length ? rows.map(r => `<div class="qr-srow"><span title="${esc(NAMES[r.name] ?? r.name)}">${esc(NAMES[r.name] ?? r.name)}</span><i><b style="width:${(r.count / tot * 100).toFixed(1)}%"></b></i><em>${r.count}</em></div>`).join('') : '<p class="qr-hint">No data yet</p>'}</div>`; };
            const hours = Array.from({ length: 24 }, (_, h) => s.hours.find(x => x.hour === h)?.count || 0), hmax = Math.max(1, ...hours);
            $('sBody').innerHTML = `
                <div class="qr-kpis">${[['Total clicks', s.total], ['Unique visitors', s.unique], ['Last 7 days', s.week], ['Today', s.today]].map(([lb, v]) => `<div class="qr-card qr-kpi"><b>${v}</b><span>${lb}</span></div>`).join('')}</div>
                <div class="qr-card qr-chart"><div class="qr-chart-head"><h3>Daily clicks</h3><span class="qr-sub">${s.last ? 'Last click: ' + when(s.last) : 'No clicks yet'}</span><span class="qr-gap"></span>
                    <div class="qr-seg">${[7, 30, 90].map(d => `<button type="button" class="${d === days ? 'is-on' : ''}" data-days="${d}">${d} days</button>`).join('')}</div></div>
                    <svg class="qr-bars" viewBox="0 0 100 100" preserveAspectRatio="none">${bars}</svg>
                    <div class="qr-axis"><span>${day(series[0].d)}</span><span>max ${max}</span><span>Today</span></div></div>
                <div class="qr-stat-grid">${list('Referrers', s.referers)}${list('Devices', s.devices)}${list('Operating systems', s.os)}${list('Browsers', s.browsers)}
                    <div class="qr-card qr-stat-list"><h3>By hour</h3><div class="qr-hours">${hours.map((v, h) => `<i style="--a:${(v / hmax).toFixed(2)}" data-tip="${String(h).padStart(2, '0')}:00: ${v} clicks"></i>`).join('')}</div><div class="qr-axis"><span>00</span><span>12</span><span>23</span></div></div></div>
                <p class="qr-hint">Statistics are anonymous: no IP address is stored, and "referrer" is only the site name. "Unique" counts repeat clicks from the same device on the same day once. Bots and link previews are not counted.</p>`;
            $('sBody').querySelector('.qr-seg').onclick = e => { const b = e.target.closest('[data-days]'); if (b) { days = +b.dataset.days; loadStats(); } };
        };
        $('sRefresh').onclick = loadStats;
        loadStats();
        const timer = setInterval(() => { if (!document.hidden) loadStats(); }, 30000);
        leave = () => clearInterval(timer);
    }

    /* ================= Bulk shortening ================= */
    function bulkView() {
        view().innerHTML = `<div class="qr-head"><h1>Bulk shortening</h1><span class="qr-sub">Many short links from a list at once; the UTM applies to all</span></div>
            <div class="qr-batch">
                <section class="qr-card"><form id="bForm" class="lk-bform" novalidate>
                    <label class="qr-field"><span>One link per line. For a custom name: <code>name ; link</code></span>
                        <textarea class="qr-input qr-mono" name="list" rows="10" placeholder="https://example.com/long/link/1\nsummer-sale ; https://example.com/campaign?id=7\nhttps://example.com/long/link/3"></textarea></label>
                    <details class="lk-more"><summary>UTM: the same campaign for all</summary>${utmFields()}</details>
                    <button type="submit" class="qr-btn is-primary is-wide" id="bGo">${I.link}Shorten</button>
                    <p class="qr-hint" id="bNote">At most 500 lines at a time.</p>
                </form></section>
                <section class="qr-card"><div class="qr-chart-head"><h3>Result</h3><span class="qr-sub" id="bCount"></span><span class="qr-gap"></span>
                    <button type="button" class="qr-btn" id="bCopy" hidden>${I.copy}Copy all</button><button type="button" class="qr-btn" id="bCsv" hidden>${I.down}CSV</button></div>
                    <div id="bOut"><div class="qr-empty is-small">${I.link}<p>Enter the list and press "Shorten"</p></div></div></section>
            </div>`;
        let done = [];
        $('bForm').onsubmit = async e => {
            e.preventDefault();
            const f = e.target;
            const rows = f.list.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 500).map(line => {
                const m = line.match(/^([A-Za-z0-9_-]{3,40})\s*;\s*(\S+)$/);
                return { alias: m ? m[1] : '', target: withUtm(m ? m[2] : line, f), input: line };
            });
            if (!rows.length) return toast('The list is empty', 'error');
            const btn = $('bGo'); btn.disabled = true; btn.innerHTML = I.spin + `${rows.length} links being shortened…`;
            try {
                const r = await post({ action: 'bulk', items: JSON.stringify(rows.map(({ alias, target }) => ({ alias, target }))) });
                done = r.results.map((x, i) => ({ ...x, input: rows[i].input, target: rows[i].target }));
                const okN = done.filter(x => x.ok).length;
                done.filter(x => x.ok).forEach(x => links.unshift(x.link));
                renderSide();
                $('bCount').textContent = `${okN} ready${okN < done.length ? ` · ${done.length - okN} failed` : ''}`;
                $('bCopy').hidden = $('bCsv').hidden = !okN;
                $('bOut').innerHTML = `<div class="lk-bulk">${done.map(x => `<div class="lk-brow ${x.ok ? 'is-ok' : 'is-bad'}">${x.ok ? I.ok : I.warn}
                    <div><b>${x.ok ? `<a href="${esc(x.link.short)}" target="_blank" rel="noopener">${esc(x.link.short.replace(/^https?:\/\//, ''))}</a>` : esc(x.error)}</b><small title="${esc(x.target)}">${esc(x.target)}</small></div>
                    ${x.ok ? `<button type="button" class="qr-mini" data-copy="${esc(x.link.short)}" title="Copy">${I.copy}</button>` : ''}</div>`).join('')}</div>`;
                toast(`${okN} short links created`, okN ? 'success' : 'error');
            } catch (err) { toast(err.message, 'error'); }
            btn.disabled = false; btn.innerHTML = `${I.link}Shorten`;
        };
        $('bOut').onclick = e => { const b = e.target.closest('[data-copy]'); if (b) copyText(b.dataset.copy); };
        $('bCopy').onclick = () => copyText(done.filter(x => x.ok).map(x => x.link.short).join('\n'), 'All short links copied');
        $('bCsv').onclick = () => {
            const rows = [['Short link', 'Target'], ...done.filter(x => x.ok).map(x => [x.link.short, x.link.target])];
            download(new Blob(['﻿' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv' }), 'short-links.csv');
        };
    }

    /* ================= Storage ================= */
    async function storageView() {
        view().innerHTML = `<div class="qr-head"><h1>Storage</h1><span class="qr-sub">Space used by your links</span></div><div id="stBody"><div class="qr-empty is-small">${I.spin}Calculating…</div></div>`;
        let r;
        try { r = await request(API + '?action=state'); } catch (e) { $('stBody').innerHTML = `<div class="qr-empty"><p>${esc(e.message)}</p></div>`; return; }
        links = r.links; modules = r.modules || [];
        const u = r.usage, q = Math.max(1, u.quota), pct = s => s / q * 100;
        const pctTxt = s => { const p = pct(s); return p > 0 && p < .01 ? '<0.01%' : p.toFixed(2) + '%'; };
        const own = modules.find(m => m.slug === 'link') || { color: '#f43f5e' };
        const others = modules.filter(m => m.slug !== 'link');
        const total = links.reduce((a, l) => a + l.bytes, 0);
        const groups = [
            { label: 'Active links', color: own.color, list: links.filter(l => l.state === 'active') },
            { label: 'Inactive links', color: '#94a3b8', list: links.filter(l => l.state !== 'active'), sub: 'paused, expired or limit reached' },
        ].filter(g => g.list.length).map(g => ({ ...g, size: g.list.reduce((a, l) => a + l.bytes, 0), sub: `${g.list.length} link${g.sub ? ' · ' + g.sub : ''}` }));
        const row = (x, of, href) => `<${href ? `a href="${esc(href)}"` : 'div'} class="qr-sv-item" style="--x:${x.color}"><span class="qr-sv-dot"></span><span class="qr-sv-name"><b>${esc(x.label)}</b><small>${esc(x.sub || '')}</small></span>${of !== null ? `<span class="qr-sv-mini"><i style="width:${of ? Math.max(1.5, x.size / of * 100) : 0}%"></i></span>` : ''}<span class="qr-sv-size"><b>${fmt(x.size)}</b><small>${pctTxt(x.size)}</small></span></${href ? 'a' : 'div'}>`;
        const segs = [...groups.map(g => ({ label: 'Li.nk — ' + g.label.toLowerCase(), color: g.color, size: g.size })), ...others.map(m => ({ label: m.title, color: m.color, size: m.size }))].filter(x => x.size);
        $('stBody').innerHTML = `
            <div class="qr-card qr-sv-card"><div class="qr-sv-top"><div><div class="qr-sv-big">${fmt(u.used)}</div><div class="qr-sub">${fmt(u.quota)} storage · ${u.percent}%</div></div><div class="qr-sv-free"><b>${fmt(u.free)}</b><span>free</span></div></div>
                <div class="qr-sv-bar">${segs.map(x => `<span style="width:${Math.max(.5, pct(x.size))}%;--x:${x.color}" data-tip="${esc(x.label)}: ${fmt(x.size)} · ${pctTxt(x.size)}"></span>`).join('')}<span class="is-free" data-tip="Free: ${fmt(u.free)}"></span></div>
                <div class="qr-sv-legend"><span><i style="background:${own.color}"></i>Li.nk <b>${fmt(total)}</b></span>${others.map(m => `<span><i style="background:${m.color}"></i>${esc(m.title)} <b>${fmt(m.size)}</b></span>`).join('')}<span><i class="is-free"></i>Free <b>${fmt(u.free)}</b></span></div></div>
            <div class="qr-sv-cols">
                <div class="qr-card qr-sv-box"><div class="qr-sv-h"><span><b>Li.nk</b> · breakdown</span><span>${links.length} link · ${fmt(total)}</span></div>
                    ${groups.length ? `<div class="qr-sv-list">${groups.map(g => row(g, total)).join('')}</div>` : '<p class="qr-hint">No short links yet, so Li.nk uses no space.</p>'}
                    <p class="qr-hint">Each link takes only a few hundred bytes (target, name, title). Click statistics do not count towards the limit.</p></div>
                ${others.length ? `<div class="qr-card qr-sv-box"><div class="qr-sv-h"><span>Other modules</span><span>${fmt(others.reduce((a, m) => a + m.size, 0))}</span></div>
                    <div class="qr-sv-list">${others.map(m => row({ label: m.title, color: m.color, size: m.size }, null, m.url)).join('')}</div>
                    <p class="qr-hint">These modules show their detailed breakdown in their own storage views.</p></div>` : ''}
            </div>`;
        renderSide();
    }

    route();
})();
