// My profile — every basic detail an institute keeps about a staff member.
import { doc, setDoc, updateDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { updatePassword, reauthenticateWithCredential, EmailAuthProvider } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { db, auth, S, esc, PROFILE, ALL_FIELDS, filled, profilePct, missingRequired, lvlName, showId, av, toast, errMsg, realEmail } from '../core.js';

export function fieldsHtml(fields, p) {
  return `<div class="fgrid">${fields.map(([k, label, type, req]) => {
    const v = p && p[k] != null ? p[k] : '', id = 'pf_' + k, star = req ? ' <span class="req" title="Required">*</span>' : '';
    let input;
    if (Array.isArray(type)) input = `<select id="${id}" data-k="${k}"><option value="">Choose…</option>${type.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (type === 'textarea') input = `<textarea id="${id}" data-k="${k}" rows="2" maxlength="300">${esc(v)}</textarea>`;
    else input = `<input id="${id}" data-k="${k}" type="${type}" value="${esc(v)}" maxlength="120"${type === 'tel' ? ' inputmode="tel"' : ''}${type === 'number' ? ' min="0" step="1"' : ''}>`;
    return `<div class="${type === 'textarea' ? 'wide' : ''}"><label for="${id}">${esc(label)}${star}</label>${input}</div>`;
  }).join('')}</div>`;
}
export function readFields(root, fields) {
  const o = {}; for (const [k] of fields) { const el = root.querySelector(`[data-k="${k}"]`); if (el) o[k] = el.value.trim().slice(0, 300); } return o;
}

let editing = false;
export default {
  keep: () => editing,
  render(el) {
    const me = S.me, p = S.profile || {}, pct = profilePct(p), miss = ALL_FIELDS.filter(f => !filled(p, f[0]));
    el.innerHTML = `<div class="phead">
      <div class="who">${av(me.emp, me.name, 64)}<div><h1>${esc(me.name)}</h1><p class="mut">${esc(me.role || '')}${me.dept ? ' · ' + esc(me.dept) : ''}</p>
        <p class="sm"><span class="pill">${esc(lvlName(me))}</span> <span class="pill">ID ${esc(showId(me))}</span>${realEmail(me) ? ` <span class="pill">${esc(me.email)}</span>` : ''}</p></div></div>
      <div class="meterbox"><div class="ringS" style="--p:${pct}"><b>${pct}%</b></div><div><b>Profile complete</b><p class="sm mut">${miss.length ? miss.length + ' details still empty' : 'Everything is filled in. Thank you!'}</p></div></div>
    </div>
    <form id="profForm" class="card">
      ${PROFILE.map(s => `<fieldset><legend>${esc(s.sec)}</legend>${fieldsHtml(s.f, p)}</fieldset>`).join('')}
      <div class="save sticky"><button class="pri">Save profile</button><span class="sm mut">Fields marked * are required. Your personal and bank details are visible only to you, your HOD, the Principal and admins.</span></div>
    </form>
    <form id="pwForm" class="card" style="max-width:520px">
      <h2>Change password</h2>
      <div class="fgrid one"><div><label for="pwOld">Current password</label><input id="pwOld" type="password" required autocomplete="current-password"></div>
      <div><label for="pwNew">New password (8+ characters)</label><input id="pwNew" type="password" required minlength="8" autocomplete="new-password"></div></div>
      <div class="save"><button class="pri">Change password</button><span id="pwMsg" class="sm"></span></div>
    </form>`;
    const f = el.querySelector('#profForm');
    f.addEventListener('input', () => { editing = true; });
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const data = { ...p, ...readFields(f, ALL_FIELDS) }, miss = missingRequired(data);
      if (miss.length) { toast('Please fill: ' + miss.map(x => x[1]).join(', '), true); return; }
      try {
        await setDoc(doc(db, 'profiles', S.uid), { ...data, updatedAt: Date.now() }, { merge: true });
        await updateDoc(doc(db, 'staff', S.uid), { profilePct: profilePct(data), phone: data.phone || '', profileAt: Date.now() });
        editing = false; toast('Profile saved.');
      } catch (x) { toast(errMsg(x), true); }
    });
    el.querySelector('#pwForm').addEventListener('submit', async e => {
      e.preventDefault(); const m = el.querySelector('#pwMsg'); m.textContent = 'Changing…';
      try { const u = auth.currentUser; await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, el.querySelector('#pwOld').value)); await updatePassword(u, el.querySelector('#pwNew').value); e.target.reset(); m.textContent = 'Password changed.'; }
      catch (x) { m.textContent = x?.code === 'auth/invalid-credential' ? 'Current password is wrong.' : errMsg(x); }
    });
  }
};
