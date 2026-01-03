function fmtDate(s){ return s ? s.replace('T',' ').substring(0,19) : ''; }

async function safeFetch(url){
  const r = await fetch(url, { credentials: 'same-origin' });
  if(!r.ok) throw new Error(`${url} -> ${r.status}`);
  return r.json();
}

// Live clock
function startClock(){
  const el = document.getElementById('clock');
  const tick = () => {
    const now = new Date();
    el.textContent = now.toLocaleString();
  };
  tick(); setInterval(tick, 1000);
}

async function loadMe(){
  try{
    const me = await safeFetch('/api/me');
    // If you want to show name/role in hero, you can append here from `me`
  }catch(_){}
}

async function loadStats(){
  try{
    const s = await safeFetch('/api/stats');
    document.getElementById('cAssets').textContent = s.assets;
    document.getElementById('cDue').textContent    = s.maintenanceDueSoon;
    document.getElementById('cUsers').textContent  = s.users;
  }catch(e){ console.error('stats', e); }
}

async function loadRecent(){
  try{
    const r = await safeFetch('/api/recent');
    const ta = document.querySelector('#tblAssets tbody');
    const tu = document.querySelector('#tblUsers tbody');
    ta.innerHTML = (r.assets||[]).map(a=>`
      <tr>
        <td>${a.AssetTag||''}</td>
        <td>${a.Name||''}</td>
        <td>${a.Category||''}</td>
        <td>${a.Status||''}</td>
        <td>${fmtDate(a.CreatedAt||'')}</td>
      </tr>
    `).join('') || `<tr><td colspan="5" style="opacity:.8;">No recent assets.</td></tr>`;

    tu.innerHTML = (r.users||[]).map(u=>`
      <tr>
        <td>${u.Oid||''}</td>
        <td>${u.FullName||''}</td>
        <td>${u.Email||''}</td>
        <td>${u.Role||''}</td>
        <td>${fmtDate(u.CreatedAt||'')}</td>
      </tr>
    `).join('') || `<tr><td colspan="5" style="opacity:.8;">No recent users.</td></tr>`;
  }catch(e){ console.error('recent', e); }
}

// boot
document.addEventListener('DOMContentLoaded', async () => {
  startClock();
  await loadMe();      // ensures session/role is refreshed
  loadStats();
  loadRecent();
});
