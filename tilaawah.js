/* SchoolTilaawah reading time → Fruitful Deeds points (20 points an hour), after a teacher approves them.
   The pupils' reading minutes come from the SchoolTilaawah database (Firebase project "quraan-school"), read with
   the teacher's own SchoolTilaawah sign-in. What has been approved is kept on each tracker pupil (d.tl), so nothing
   is counted twice. SchoolTilaawah keeps each pupil's minutes for this week and last week, so approve at least
   once a fortnight. */
(() => {
  const TL = { apiKey: 'AIzaSyACA9-sHeoHBYZDbCh-N-KBWXtj0RQECxg', projectId: 'quraan-school', school: 'Noor Ul Islam Primary School' };
  const AUTH = 'https://identitytoolkit.googleapis.com/v1', TOK = 'https://securetoken.googleapis.com/v1', FS = 'https://firestore.googleapis.com/v1';
  const DOCS = () => `${FS}/projects/${TL.projectId}/databases/(default)/documents`;
  const PTS_HR = 20, MIN_PER_PT = 60 / PTS_HR;   // 20 points an hour = 1 point for every 3 minutes
  const KEY = 'fd.tilaawah';
  const A = () => window.APP;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const hm = (m) => { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), r = m % 60; return h ? `${h} h ${r} min` : `${r} min`; };
  const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
  const nid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

  // ---------- SchoolTilaawah sign-in (kept on this device) ----------
  let S = null; try { S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { }
  const saveS = () => { try { S ? localStorage.setItem(KEY, JSON.stringify(S)) : localStorage.removeItem(KEY); } catch (e) { } };
  const errText = (j) => {
    const m = String(j?.error?.message || 'Could not connect: check the internet.'), c = m.split(/[ :]/)[0];
    return ({ INVALID_LOGIN_CREDENTIALS: 'Wrong email or password.', EMAIL_NOT_FOUND: 'No SchoolTilaawah teacher account with that email.', INVALID_PASSWORD: 'Wrong password.',
      TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries: wait a little and try again.', INVALID_REFRESH_TOKEN: 'Please sign in again.', TOKEN_EXPIRED: 'Please sign in again.',
      USER_DISABLED: 'This account has been switched off.', PERMISSION_DENIED: 'Not allowed: use your confirmed @noorulislam.org.uk SchoolTilaawah teacher account.' })[c] || m;
  };
  async function post(url, body, form) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' }, body: form ? body : JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(errText(j)); return j;
  }
  function keep(j) {
    S = { email: j.email || S?.email, uid: j.localId || j.user_id || S?.uid, id: j.idToken || j.id_token, rt: j.refreshToken || j.refresh_token, exp: Date.now() + (+(j.expiresIn || j.expires_in || 3600) - 120) * 1000 };
    saveS();
  }
  async function token() {
    if (!S?.rt) throw new Error('signin');
    if (!S.id || Date.now() > S.exp) {
      try { keep(await post(`${TOK}/token?key=${TL.apiKey}`, 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(S.rt), 1)); }
      catch (e) { if (/sign in again|switched off/i.test(e.message)) { S = null; saveS(); throw new Error('signin'); } throw e; }
    }
    return S.id;
  }
  async function fs(method, path, body, q = '') {
    const r = await fetch(DOCS() + path + q, { method, headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(errText(j)); e.code = r.status; throw e; } return j;
  }
  const val = (v) => v == null ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? +v.doubleValue : 'booleanValue' in v ? v.booleanValue : null;
  const obj = (d) => { const o = { id: d.name.split('/').pop() }; for (const k in d.fields || {}) o[k] = val(d.fields[k]); return o; };
  async function list(path) { const out = []; let pt = ''; do { const j = await fs('GET', path, null, '?pageSize=300' + (pt ? '&pageToken=' + encodeURIComponent(pt) : '')); out.push(...(j.documents || []).map(obj)); pt = j.nextPageToken; } while (pt); return out; }

  // every SchoolTilaawah pupil in the madrasah, with their reading minutes by week
  async function readPupils() {
    const q = await fs('POST', ':runQuery', { structuredQuery: { from: [{ collectionId: 'schools' }], where: { fieldFilter: { field: { fieldPath: 'name' }, op: 'EQUAL', value: { stringValue: TL.school } } }, limit: 1 } });
    const sd = (q.find((x) => x.document) || {}).document; if (!sd) throw new Error(`${TL.school} was not found in SchoolTilaawah.`);
    const sid = sd.name.split('/').pop(), cls = await list(`/schools/${sid}/classes`), out = [];
    await Promise.all(cls.map(async (c) => {
      let kids = []; try { kids = await list(`/classes/${c.id}/students`); } catch (e) { return; }
      for (const k of kids) {
        const wk = {}; if (k.w) wk[k.w] = k.wrd || 0; if (k.pw && !(k.pw in wk)) wk[k.pw] = k.pwrd || 0;
        out.push({ src: c.id + '/' + k.id, name: k.name || '', cls: c.name || '', wk, up: k.up || 0 });
      }
    }));
    return out.sort((a, b) => a.cls.localeCompare(b.cls) || a.name.localeCompare(b.name));
  }

  // ---------- what is still to approve ----------
  const pendingOf = (st, tp) => { const ap = tp?.tl?.ap || {}; let n = 0; for (const w in st.wk) n += Math.max(0, st.wk[w] - (ap[w] || 0)); return n; };
  // the tracker pupil linked to a SchoolTilaawah pupil: a saved link first, then the same full name, then a first name only one pupil has
  function matchAll(sts, tps) {
    const bySrc = new Map(tps.filter((p) => p.tl?.src).map((p) => [p.tl.src, p]));
    const full = new Map(), first = new Map();
    for (const p of tps) { const f = norm(`${p.first} ${p.last}`), fn = norm(p.first); full.set(f, full.has(f) ? null : p); first.set(fn, first.has(fn) ? null : p); }
    const used = new Set([...bySrc.values()].map((p) => p.id));
    for (const st of sts) {
      if (bySrc.has(st.src)) { st.tp = bySrc.get(st.src); st.linked = true; continue; }
      const n = norm(st.name), t = n.split(' ');
      let c = full.get(n) || first.get(n) || null;   // "Aisha Khan" or just "Aisha"
      if (!c && t.length > 1) { const f = first.get(t[0]); if (f && norm(f.last).startsWith(t[t.length - 1])) c = f; }   // "Aisha K"
      if (c && !used.has(c.id)) { st.tp = c; used.add(c.id); }
    }
  }

  async function approve(st, give) {
    const app = A(), tp = st.tp; if (!tp) return;
    const mins = pendingOf(st, tp), pts = give ? Math.floor(mins / MIN_PER_PT) : 0, use = give ? pts * MIN_PER_PT : mins;   // leftover minutes (under 3) wait for next time
    const weeks = Object.keys(st.wk).sort();
    await app.mutate(tp.id, (d) => {
      const tl = d.tl = d.tl && d.tl.src === st.src ? d.tl : { src: st.src, ap: {} }; tl.ap = tl.ap || {};
      let left = use; for (const w of weeks) { const a = Math.min(left, Math.max(0, st.wk[w] - (tl.ap[w] || 0))); tl.ap[w] = (tl.ap[w] || 0) + a; left -= a; }
      for (const w of Object.keys(tl.ap).sort().slice(0, -6)) delete tl.ap[w];   // only the last few weeks are needed
      if (pts > 0) { d.log = d.log || []; d.log.push({ i: nid(), t: Date.now(), v: pts, r: `Reading in SchoolTilaawah (${hm(use)})`, e: '📖', k: 'ind', by: app.me?.name || 'Teacher' }); }
    });
    tp.tl = tp.tl && tp.tl.src === st.src ? tp.tl : { src: st.src, ap: {} };   // (local copy for the list)
    let left = use; tp.tl.ap = tp.tl.ap || {}; for (const w of weeks) { const a = Math.min(left, Math.max(0, st.wk[w] - (tp.tl.ap[w] || 0))); tp.tl.ap[w] = (tp.tl.ap[w] || 0) + a; left -= a; }
    return pts;
  }
  async function link(st, tps, pid) {
    const app = A(), old = tps.find((p) => p.tl?.src === st.src);
    if (old && old.id !== pid) { await app.mutate(old.id, (d) => { if (d.tl?.src === st.src) delete d.tl; }); delete old.tl; }
    const tp = tps.find((p) => p.id === pid); st.tp = tp || null; st.linked = !!tp;
    if (tp && tp.tl?.src !== st.src) {
      // a new link starts from now: reading before it was linked can still be approved
      await app.mutate(tp.id, (d) => { d.tl = { src: st.src, ap: {} }; }); tp.tl = { src: st.src, ap: {} };
    }
  }

  // ---------- the window ----------
  async function signInBox(msg) {
    const r = await A().dialog(`<h2>📖 Reading in SchoolTilaawah</h2>
      <p>Sign in with your <b>SchoolTilaawah teacher account</b> (your @noorulislam.org.uk email) to see how long each pupil has read in the app. Every hour earns ${PTS_HR} points once you approve it.</p>
      ${msg ? `<p class="neg"><b>${esc(msg)}</b></p>` : ''}
      <label>Email<br><input name="em" type="email" autocomplete="username" value="${esc(S?.email || '')}" style="width:100%"></label><br><br>
      <label>Password<br><input name="pw" type="password" autocomplete="current-password" style="width:100%"></label>
      <div class="row" style="margin-top:14px"><button class="btn p" data-v="in">Sign in</button><button class="btn" data-v="x">Cancel</button></div>`);
    if (r.v !== 'in') return false;
    try { keep(await post(`${AUTH}/accounts:signInWithPassword?key=${TL.apiKey}`, { email: r.form.em.trim(), password: r.form.pw, returnSecureToken: true })); return true; }
    catch (e) { return signInBox(e.message); }
  }
  async function open() {
    const app = A(); if (!app?.db) return;
    if (!S?.rt && !await signInBox()) return;
    app.toast('Getting the reading times…', 6000);
    let sts, tps;
    try { [sts, tps] = await Promise.all([readPupils(), app.db.collection('pupils').get().then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })))]); }
    catch (e) { if (e.message === 'signin' || e.code === 401 || e.code === 403) { S = null; saveS(); if (await signInBox(e.code === 403 ? errText({ error: { message: 'PERMISSION_DENIED' } }) : '')) return open(); return; } app.toast(e.message, 5000); return; }
    tps.sort((a, b) => `${a.first} ${a.last}`.localeCompare(`${b.first} ${b.last}`));
    matchAll(sts, tps);
    const clsName = (p) => (app.classes?.[p.cid]?.name) || '';
    const opts = (st) => `<option value="">Not linked</option>` + tps.map((p) => `<option value="${esc(p.id)}"${st.tp?.id === p.id ? ' selected' : ''}>${esc(`${p.first} ${p.last}`.trim())}${clsName(p) ? ' · ' + esc(clsName(p)) : ''}</option>`).join('');
    let showAll = false;
    const rows = () => {
      const vis = sts.filter((st) => showAll || pendingOf(st, st.tp) > 0);
      return vis.map((st) => {
        const i = sts.indexOf(st), m = pendingOf(st, st.tp), pts = Math.floor(m / MIN_PER_PT);
        return `<tr data-i="${i}"><td><b>${esc(st.name)}</b><br><span class="muted">${esc(st.cls)}</span></td>
          <td>${m ? `<b>${hm(m)}</b>` : '<span class="muted">nothing new</span>'}</td><td><b style="color:#1faa59">${pts ? '+' + pts : ''}</b></td>
          <td><select data-l="${i}" style="max-width:190px">${opts(st)}</select>${st.tp && !st.linked ? '<br><span class="muted">matched by name</span>' : ''}</td>
          <td style="white-space:nowrap">${st.tp && m ? `<button class="btn sm p" data-ok="${i}"${pts ? '' : ' disabled title="Under 3 minutes: it waits for more reading"'}>Approve</button> <button class="btn sm r" data-no="${i}">Don't approve</button>` : ''}</td></tr>`;
      }).join('') || `<tr><td colspan="5" class="muted">No reading waiting for approval.</td></tr>`;
    };
    await app.dialog(`<h2>📖 Reading in SchoolTilaawah</h2>
      <p class="muted">Time read in the SchoolTilaawah app since it was last approved. Every hour is worth ${PTS_HR} points (1 point for every 3 minutes). Approve, or don't approve, each pupil's time. SchoolTilaawah keeps the last two weeks, so approve at least once a fortnight.</p>
      <div class="row" style="gap:8px;margin-bottom:8px"><button class="btn sm p" id="tlAll">Approve everyone shown</button><label class="sw"><input type="checkbox" id="tlShow"> Show pupils with nothing new</label><span class="grow"></span><span class="muted">${esc(S?.email || '')}</span> <button class="btn sm" id="tlOut">Sign out of SchoolTilaawah</button></div>
      <div style="max-height:60vh;overflow:auto"><table class="stack"><thead><tr><th>SchoolTilaawah pupil</th><th>Time read</th><th>Points</th><th>Fruitful Deeds pupil</th><th></th></tr></thead><tbody id="tlRows">${rows()}</tbody></table></div>
      <div class="row" style="margin-top:12px"><button class="btn" data-v="x">Close</button></div>`, (d, close) => {
      const redraw = () => { d.querySelector('#tlRows').innerHTML = rows(); };
      d.addEventListener('change', async (e) => {
        if (e.target.id === 'tlShow') { showAll = e.target.checked; return redraw(); }
        const l = e.target.dataset.l; if (l == null) return;
        await link(sts[+l], tps, e.target.value); redraw();
      });
      d.addEventListener('click', async (e) => {
        const ok = e.target.closest('[data-ok]'), no = e.target.closest('[data-no]');
        if (ok || no) { e.stopPropagation(); const st = sts[+(ok || no).dataset[ok ? 'ok' : 'no']]; (ok || no).disabled = true;
          if (!st.linked) await link(st, tps, st.tp.id);
          const p = await approve(st, !!ok); app.toast(ok ? `+${p} points for ${st.tp.first}` : `${st.tp.first}'s reading time was not approved`); redraw(); return; }
        if (e.target.id === 'tlAll') { e.stopPropagation(); const todo = sts.filter((st) => st.tp && Math.floor(pendingOf(st, st.tp) / MIN_PER_PT) > 0);
          if (!todo.length) return app.toast('Nothing to approve.');
          let n = 0; for (const st of todo) { if (!st.linked) await link(st, tps, st.tp.id); n += await approve(st, true); }
          app.toast(`Approved: ${n} points for ${todo.length} pupil${todo.length > 1 ? 's' : ''}`); redraw(); return; }
        if (e.target.id === 'tlOut') { e.stopPropagation(); S = null; saveS(); close({ v: null }); app.toast('Signed out of SchoolTilaawah on this device.'); }
      });
    });
  }

  // the banner button (teachers and admins only)
  function button() {
    const app = A(), b = document.getElementById('banner'); if (!b) return;
    let btn = document.getElementById('tlBtn');
    const show = !!(app?.me && !app.parent && app.db);
    if (!show) { if (btn) btn.hidden = true; return; }
    if (!btn) { btn = document.createElement('button'); btn.id = 'tlBtn'; btn.className = 'inst tlb'; btn.type = 'button'; btn.innerHTML = '📖 <span>Tilaawah reading</span>'; btn.setAttribute('aria-label', 'Reading in SchoolTilaawah'); btn.dataset.tip = 'Approve points for reading in SchoolTilaawah'; btn.onclick = open; b.insertBefore(btn, document.getElementById('who')); }
    btn.hidden = false;
  }
  setInterval(button, 1500); addEventListener('load', () => setTimeout(button, 800));
  window.TILAAWAH_READING = { open };
})();
