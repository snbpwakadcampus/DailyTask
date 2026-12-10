// Notices — circulars from the Principal, admins and HODs.
import { collection, doc, addDoc, deleteDoc, updateDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, S, esc, today, fmt, lvlOf, isApprover, isHod, isManager, canNotice, av, toast, errMsg, byUid } from '../core.js';

const AUD = a => a === 'all' ? 'Everyone' : a === 'teaching' ? 'Teaching staff' : a === 'nonteaching' ? 'Non-teaching staff' : 'Department: ' + String(a).slice(5);
export function visibleNotices() {
  const me = S.me, L = lvlOf(me), T = today();
  return S.notices.filter(n => (!n.expires || n.expires >= T) && (n.audience === 'all' || isApprover(me) || n.by === S.uid
    || (n.audience === 'teaching' && ['faculty', 'hod', 'principal'].includes(L)) || (n.audience === 'nonteaching' && L === 'staff')
    || (String(n.audience).startsWith('dept:') && n.audience.slice(5) === me.dept)))
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.at || 0) - (a.at || 0));
}
export const noticeHtml = n => `<article class="card notice${n.pinned ? ' pin' : ''}"><div class="row" style="justify-content:space-between">${n.pinned ? '<span class="tag wip">📌 Pinned</span>' : '<span></span>'}<span class="sm mut">${esc(AUD(n.audience))}</span></div>
  <h3>${esc(n.title)}</h3><p class="body">${esc(n.body)}</p><div class="ph sm">${av(n.by, n.byName, 28)}<span class="mut">${esc(n.byName)} · ${new Date(n.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}${n.expires ? ' · until ' + fmt(n.expires) : ''}</span>
  ${n.by === S.uid || isManager(S.me) ? `<span style="margin-left:auto" class="row"><button class="sm" data-pin="${n.id}">${n.pinned ? 'Unpin' : 'Pin'}</button><button class="sm" data-delnote="${n.id}">Delete</button></span>` : ''}</div></article>`;

export default {
  render(el) {
    const me = S.me, list = visibleNotices(), hodOnly = isHod(me) && !isApprover(me);
    el.innerHTML = `<div class="vhead"><div><h1>Notices</h1><p class="mut">Circulars and announcements for staff.</p></div></div>
    ${canNotice(me) ? `<details class="card compose"${list.length ? '' : ' open'}><summary><b>+ Post a notice</b></summary>
      <form id="ntForm" class="fgrid" style="margin-top:12px"><div class="wide"><label for="ntTitle">Title</label><input id="ntTitle" required maxlength="120"></div>
      <div class="wide"><label for="ntBody">Message</label><textarea id="ntBody" rows="4" required maxlength="2000"></textarea></div>
      <div><label for="ntAud">Who should see it</label><select id="ntAud">${hodOnly ? `<option value="dept:${esc(me.dept || '')}">My department (${esc(me.dept || '')})</option>` : `<option value="all">Everyone</option><option value="teaching">Teaching staff</option><option value="nonteaching">Non-teaching staff</option>${[...new Set(S.staff.map(s => s.dept).filter(Boolean))].map(d => `<option value="dept:${esc(d)}">Department: ${esc(d)}</option>`).join('')}`}</select></div>
      <div><label for="ntExp">Show until (optional)</label><input id="ntExp" type="date" min="${today()}"></div>
      <div><label class="chk"><input type="checkbox" id="ntPin"> Pin to top</label></div>
      <div class="save wide"><button class="pri">Post notice</button></div></form></details>` : ''}
    ${list.length ? list.map(noticeHtml).join('') : '<p class="card mut">No notices right now.</p>'}`;
  }
};
document.addEventListener('submit', async e => {
  if (e.target.id !== 'ntForm') return; e.preventDefault();
  const g = id => document.getElementById(id);
  try {
    await addDoc(collection(db, 'notices'), { title: g('ntTitle').value.trim().slice(0, 120), body: g('ntBody').value.trim().slice(0, 2000), audience: g('ntAud').value, expires: g('ntExp').value || '', pinned: g('ntPin').checked, by: S.uid, byName: S.me.name, at: Date.now() });
    e.target.reset(); toast('Notice posted.');
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-pin],[data-delnote]'); if (!b || !e.target.closest('#view')) return;
  try {
    if (b.dataset.pin) { const n = S.notices.find(x => x.id === b.dataset.pin); await updateDoc(doc(db, 'notices', n.id), { pinned: !n.pinned }); }
    else { if (b.dataset.ok !== '1') { b.dataset.ok = '1'; b.textContent = 'Tap to confirm'; setTimeout(() => { b.dataset.ok = ''; b.textContent = 'Delete'; }, 3500); return; } await deleteDoc(doc(db, 'notices', b.dataset.delnote)); toast('Notice deleted.'); }
  } catch (x) { toast(errMsg(x), true); }
});
