function setMsg(text){ document.getElementById('msg').textContent = text || ''; }
function fmtDate(s){ return s ? s.substring(0,10) : ''; }

async function safeFetch(url, opts){
  const res = await fetch(url, { credentials: 'same-origin', ...opts });
  if(!res.ok){
    const body = await res.text().catch(()=> '');
    throw new Error(`${url} -> ${res.status} ${res.statusText} ${body}`);
  }
  return res;
}

let role = 'Employee';

async function loadMe(){
  try {
    const r = await safeFetch('/api/me');
    const data = await r.json();
    role = data.role || 'Employee';
    document.getElementById('user').innerHTML =
      `User: <b>${data.user?.name || ''}</b> — Role: <span class="badge">${role}</span>`;
    if(role === 'Admin') document.getElementById('createBox').style.display = 'block';
  } catch (e){
    console.warn('me() failed:', e);
    setMsg('Note: Could not load user/role. If you are not signed in, please sign in again.');
  }
}

async function loadAssets(){
  try {
    const r = await safeFetch('/api/assets?t='+Date.now());
    const rows = await r.json();
    const tb = document.querySelector('#tbl tbody');
    tb.innerHTML = '';

    if(!Array.isArray(rows) || rows.length === 0){
      const tr = document.createElement('tr');
      tr.innerHTML = `<td colspan="9" style="opacity:.8;">No assets found.</td>`;
      tb.appendChild(tr);
      return;
    }

    rows.forEach(a => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${a.AssetTag||''}</td>
        <td>${a.Name||''}</td>
        <td>${a.Category||''}</td>
        <td>${a.OwnerEmail||''}</td>
        <td>${a.Department||''}</td>
        <td>${fmtDate(a.PurchaseDate)}</td>
        <td>${fmtDate(a.WarrantyExpiry)}</td>
        <td>${a.Status||''}</td>
        <td>${
          role==='Admin'
            ? `<button data-id="${a.Id}" class="edit">Edit</button>
               <button data-id="${a.Id}" class="del">Delete</button>`
            : ''
        }</td>`;
      tb.appendChild(tr);
    });
    bindRowActions();
  } catch(e){
    console.error('loadAssets error:', e);
    setMsg('Failed to load assets. Please refresh or re-login.');
  }
}

function bindRowActions(){
  document.querySelectorAll('button.del').forEach(btn=>{
    btn.onclick = async () => {
      if(!confirm('Delete asset?')) return;
      try{
        await safeFetch('/api/assets/'+btn.dataset.id, { method:'DELETE', headers:{'Content-Type':'application/json'} });
        loadAssets();
      }catch(e){ alert('Delete failed'); console.error(e); }
    };
  });

  document.querySelectorAll('button.edit').forEach(btn=>{
    btn.onclick = () => editRow(btn.dataset.id);
  });
}

function editRow(id){
  const tr = [...document.querySelectorAll('#tbl tbody tr')]
    .find(r => r.querySelector('button.edit')?.dataset.id === id);
  const tds = tr.querySelectorAll('td');
  const vals = [...tds].map(td => td.innerText);
  tr.innerHTML = `
    <td><input value="${vals[0]}"></td>
    <td><input value="${vals[1]}"></td>
    <td><input value="${vals[2]}"></td>
    <td><input value="${vals[3]}"></td>
    <td><input value="${vals[4]}"></td>
    <td><input type="date" value="${vals[5]}"></td>
    <td><input type="date" value="${vals[6]}"></td>
    <td>
      <select>
        <option${vals[7]==='In Use'?' selected':''}>In Use</option>
        <option${vals[7]==='In Stock'?' selected':''}>In Stock</option>
        <option${vals[7]==='Repair'?' selected':''}>Repair</option>
        <option${vals[7]==='Retired'?' selected':''}>Retired</option>
      </select>
    </td>
    <td><button class="save">Save</button> <button class="cancel">Cancel</button></td>
  `;
  tr.querySelector('.save').onclick = async () => {
    const [AssetTag,Name,Category,OwnerEmail,Department,PurchaseDate,WarrantyExpiry,Status] =
      [...tr.querySelectorAll('input,select')].map(x => x.value);
    try{
      await safeFetch('/api/assets/'+id, {
        method:'PUT',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({AssetTag,Name,Category,OwnerEmail,Department,PurchaseDate:PurchaseDate||null,WarrantyExpiry:WarrantyExpiry||null,Status})
      });
      loadAssets();
    }catch(e){ alert('Update failed'); console.error(e); }
  };
  tr.querySelector('.cancel').onclick = () => loadAssets();
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('createForm');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      try{
        const body = Object.fromEntries(new FormData(e.target).entries());
        await safeFetch('/api/assets', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
        e.target.reset();
        loadAssets();
      }catch(err){ alert('Create failed'); console.error(err); }
    };
  }
  // Boot
  loadMe().finally(loadAssets);
});
