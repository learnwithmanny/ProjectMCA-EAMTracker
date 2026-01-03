
function setBanner(msg){ document.getElementById('banner').textContent = msg || ''; }

async function safeFetch(url, opts){
  const res = await fetch(url, { credentials: 'same-origin', ...opts });
  if (!res.ok) {
    const body = await res.text().catch(()=> '');
    throw new Error(`${url} -> ${res.status} ${res.statusText} ${body}`);
  }
  return res;
}

async function ensureAdmin(){
  try{
    const r = await safeFetch('/api/me');
    const me = await r.json();
    if (me.role !== 'Admin') {
      setBanner('Requires Admin. You do not have permission to manage users.');
      // Don’t hard-redirect; let them see the banner.
      return false;
    }
    return true;
  }catch(e){
    setBanner('Could not load your session. Please sign in again.');
    return false;
  }
}

async function loadUsers(){
  const tb = document.querySelector('#tbl tbody');
  tb.innerHTML = '';
  try{
    const r = await safeFetch('/api/users');
    const rows = await r.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      tb.innerHTML = `<tr><td colspan="5" style="opacity:.8;">No users found.</td></tr>`;
      return;
    }
    rows.forEach(u=>{
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${u.Oid || ''}</td>
        <td>${u.FullName || ''}</td>
        <td>${u.Email || ''}</td>
        <td>
          <select data-oid="${u.Oid || ''}" data-email="${u.Email}">
            <option${u.Role==='Employee'?' selected':''}>Employee</option>
            <option${u.Role==='Manager'?' selected':''}>Manager</option>
            <option${u.Role==='Admin'?' selected':''}>Admin</option>
          </select>
        </td>
        <td>
          ${u.Oid ? `<button class="save" data-oid="${u.Oid}">Save Role</button>` : ''}
          <button class="del" data-oid="${u.Oid||''}" data-email="${u.Email}">Delete</button>
        </td>`;
      tb.appendChild(tr);
    });
    bindRowActions();
  }catch(e){
    console.error('loadUsers error:', e);
    setBanner('Failed to load users. Are you signed in as Admin?');
  }
}

function bindRowActions(){
  document.querySelectorAll('button.save').forEach(btn=>{
    btn.onclick = async () => {
      try{
        const oid = btn.dataset.oid;
        const sel = document.querySelector(`select[data-oid="${oid}"]`);
        await safeFetch('/api/users/'+oid+'/role', {
          method:'PUT',
          headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ role: sel.value })
        });
        alert('Role updated');
      }catch(e){ alert('Update failed'); console.error(e); }
    };
  });

  document.querySelectorAll('button.del').forEach(btn=>{
    btn.onclick = async () => {
      if(!confirm('Delete user?')) return;
      const payload = {};
      if (btn.dataset.oid) payload.Oid = btn.dataset.oid;
      else payload.Email = btn.dataset.email;
      try{
        await safeFetch('/api/users', {
          method:'DELETE', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)
        });
        loadUsers();
      }catch(e){ alert('Delete failed'); console.error(e); }
    };
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  // Bind Add/Update form
  const form = document.getElementById('addUser');
  form.onsubmit = async (e) => {
    e.preventDefault();
    try{
      const body = Object.fromEntries(new FormData(form).entries());
      await safeFetch('/api/users', {
        method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)
      });
      form.reset();
      loadUsers();
    }catch(e){ alert('Save failed'); console.error(e); }
  };

  // Only Admins can load the list
  const isAdmin = await ensureAdmin();
  if (isAdmin) loadUsers();
});
