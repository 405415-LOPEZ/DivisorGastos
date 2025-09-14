// -------------------- Estado --------------------
const STORAGE_KEY = 'split-simple-v1';
let state = { currency: 'ARS', people: [], expenses: [] };

// -------------------- Utilidades --------------------
const uid = () => Math.random().toString(36).slice(2, 10);
const byId = (id) => document.getElementById(id);
const fmt = (v) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: state.currency, maximumFractionDigits: 2 }).format(v);
const toNum = (x) => { const n = typeof x === 'number' ? x : parseFloat(String(x).replace(',', '.')); return isNaN(n) ? 0 : n; };
const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

function save(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function load(){ const s = localStorage.getItem(STORAGE_KEY); if(s){ try{ state = JSON.parse(s);}catch{} } }

// -------------------- Render --------------------
function renderPeople(){
  const sel = byId('expPayer'); sel.innerHTML='';
  state.people.forEach(p=>{ const opt=document.createElement('option'); opt.value=p.id; opt.textContent=p.name; sel.appendChild(opt); });

  const box = byId('participantsBox'); box.innerHTML='';
  state.people.forEach(p=>{
    const wrap=document.createElement('label');
    wrap.className='flex items-center gap-2 border rounded-lg px-2 py-2';
    wrap.innerHTML=`<input type="checkbox" data-id="${p.id}" class="chkPart"><span class="flex-1">${p.name}</span><input type="number" min="0" step="0.01" value="1" data-id="${p.id}" class="inpWeight border rounded px-2 py-1 w-24" hidden />`;
    box.appendChild(wrap);
  });

  const list = byId('peopleList'); list.innerHTML='';
  state.people.forEach(p=>{
    const div=document.createElement('div');
    div.className='flex items-center justify-between border rounded-lg px-3 py-2';
    div.innerHTML=`<span>${p.name}</span><button class="text-red-600 text-xs underline" data-del="${p.id}">Quitar</button>`;
    list.appendChild(div);
  });
}

function renderExpenses(){
  const tbody = byId('expensesTable'); tbody.innerHTML='';
  state.expenses.forEach(exp=>{
    const payer = state.people.find(p=>p.id===exp.payerId)?.name || '—';
    const parts = Object.entries(exp.shares).filter(([pid,sh])=>sh.enabled).map(([pid,sh])=>{
      const n=state.people.find(p=>p.id===pid)?.name||'—'; return exp.type==='equal'?n:`${n} (${sh.weight})`; }).join(', ');
    const tr=document.createElement('tr');
    tr.innerHTML=`<td class="border px-2 py-1">${exp.desc}</td><td class="border px-2 py-1 text-right">${fmt(exp.amount)}</td><td class="border px-2 py-1 text-center">${payer}</td><td class="border px-2 py-1">${parts}</td><td class="border px-2 py-1 text-center">${exp.type==='equal'?'Igual':'Pesos'}</td><td class="border px-2 py-1 text-center"><button class="text-red-600 underline text-xs" data-del-exp="${exp.id}">Eliminar</button></td>`;
    tbody.appendChild(tr);
  });
}

// -------------------- Cálculos --------------------
function computeBalances(){
  const balances={}; state.people.forEach(p=>balances[p.id]={paid:0,should:0});
  for(const exp of state.expenses){
    const enabled=Object.entries(exp.shares).filter(([pid,sh])=>sh.enabled);
    if(enabled.length===0) continue;
    if(exp.type==='equal'){
      const q=exp.amount/enabled.length; for(const [pid] of enabled){ balances[pid].should+=q; }
    }else{
      const tw=enabled.reduce((a,[,sh])=>a+toNum(sh.weight),0)||enabled.length;
      for(const [pid,sh] of enabled){ balances[pid].should+=exp.amount*((toNum(sh.weight)||1)/tw); }
    }
    if(balances[exp.payerId]) balances[exp.payerId].paid+=exp.amount;
  }
  return Object.fromEntries(Object.entries(balances).map(([pid,v])=>[pid,{...v,paid:round2(v.paid),should:round2(v.should),balance:round2(v.paid-v.should)}]));
}

function generateSettlements(){
  const bal=computeBalances(); const debtors=[],creditors=[];
  for(const [pid,v] of Object.entries(bal)){
    if(v.balance<-0.004) debtors.push({pid,amount:Math.abs(v.balance)});
    else if(v.balance>0.004) creditors.push({pid,amount:v.balance});
  }
  debtors.sort((a,b)=>b.amount-a.amount); creditors.sort((a,b)=>b.amount-a.amount);
  const transfers=[]; let i=0,j=0;
  while(i<debtors.length&&j<creditors.length){
    const d=debtors[i], c=creditors[j]; const x=Math.min(d.amount,c.amount);
    transfers.push({from:d.pid,to:c.pid,amount:round2(x)});
    d.amount=round2(d.amount-x); c.amount=round2(c.amount-x);
    if(d.amount<=0.004) i++; if(c.amount<=0.004) j++;
  }
  return transfers;
}

// -------------------- Pintado --------------------
function renderBalances(){
  const data=computeBalances(); const tbody=byId('balancesTable'); tbody.innerHTML='';
  Object.entries(data).forEach(([pid,v])=>{
    const name=state.people.find(p=>p.id===pid)?.name||'—';
    const balCls=v.balance>0?'text-emerald-700':(v.balance<0?'text-red-700':'');
    const tr=document.createElement('tr');
    tr.innerHTML=`<td class="border px-2 py-1">${name}</td><td class="border px-2 py-1 text-right">${fmt(v.paid)}</td><td class="border px-2 py-1 text-right">${fmt(v.should)}</td><td class="border px-2 py-1 text-right ${balCls}">${fmt(v.balance)}</td>`;
    tbody.appendChild(tr);
  });
}

function renderSettlements(){
  const ul=byId('settlementsList'); ul.innerHTML='';
  const trs=generateSettlements(); if(trs.length===0){ ul.innerHTML='<li>No hay pagos pendientes. Todo equilibrado ✅</li>'; return; }
  trs.forEach(t=>{
    const from=state.people.find(p=>p.id===t.from)?.name||'—';
    const to=state.people.find(p=>p.id===t.to)?.name||'—';
    const li=document.createElement('li');
    li.textContent=`${from} paga a ${to}: ${fmt(t.amount)}`;
    ul.appendChild(li);
  });
}

// -------------------- Modal Reset --------------------
function mostrarModalReset(){
  const modal=document.createElement('div'); modal.className='fixed inset-0 bg-black/40 flex items-center justify-center z-50';
  modal.innerHTML=`<div class="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full text-center"><h2 class="text-lg font-semibold mb-4">¿Reiniciar datos?</h2><p class="text-sm text-slate-600 mb-6">Esto borrará todos los participantes y gastos actuales.</p><div class="flex justify-center gap-3"><button id="cancelReset" class="px-4 py-2 rounded-lg border hover:bg-slate-100">Cancelar</button><button id="confirmReset" class="px-4 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700">Aceptar</button></div></div>`;
  document.body.appendChild(modal);
  modal.querySelector('#cancelReset').addEventListener('click',()=>modal.remove());
  modal.querySelector('#confirmReset').addEventListener('click',()=>{ modal.remove(); state={currency:'ARS',people:[],expenses:[]}; localStorage.removeItem(STORAGE_KEY); refreshAll(); });
}

// -------------------- Eventos --------------------
function refreshAll(){ save(); renderPeople(); renderExpenses(); renderBalances(); renderSettlements(); updateWeightsVisibility(); }
function updateWeightsVisibility(){ const type=byId('splitType')?.value; const hint=byId('weightsHint'); if(!type||!hint)return; hint.hidden=type!=='weights'; document.querySelectorAll('.inpWeight').forEach(inp=>{ inp.hidden=type!=='weights'; }); }

byId('splitType')?.addEventListener('change',updateWeightsVisibility);
byId('formPerson')?.addEventListener('submit',e=>{ e.preventDefault(); const name=byId('personName').value.trim(); if(!name)return; state.people.push({id:uid(),name}); byId('personName').value=''; refreshAll(); });

document.addEventListener('click',e=>{
  const id=e.target.getAttribute('data-del'); if(id){ state.people=state.people.filter(p=>p.id!==id); state.expenses=state.expenses.map(exp=>{ const shares={...exp.shares}; delete shares[id]; return {...exp,shares,payerId:exp.payerId===id?(state.people[0]?.id||''):exp.payerId}; }); refreshAll(); }
});

byId('formExpense')?.addEventListener('submit',e=>{
  e.preventDefault(); const desc=byId('expDesc').value.trim(); const amount=toNum(byId('expAmount').value); const payerId=byId('expPayer').value; const type=byId('splitType').value;
  if(!desc||amount<=0||!payerId)return;
  const shares={}; let any=false;
  document.querySelectorAll('.chkPart').forEach(chk=>{ const pid=chk.getAttribute('data-id'); const enabled=chk.checked; const w=toNum(document.querySelector(`.inpWeight[data-id='${pid}']`)?.value||1); shares[pid]={enabled,weight:w>0?w:1}; if(enabled) any=true; });
  if(!any){ alert('Seleccioná al menos un participante.'); return; }
  state.expenses.push({id:uid(),desc,amount:round2(amount),payerId,type,shares});
  byId('expDesc').value=''; byId('expAmount').value=''; document.querySelectorAll('.chkPart').forEach(c=>c.checked=false); refreshAll();
});

document.addEventListener('click',e=>{ const id=e.target.getAttribute('data-del-exp'); if(id){ state.expenses=state.expenses.filter(x=>x.id!==id); refreshAll(); } });
byId('currency')?.addEventListener('change',e=>{ state.currency=e.target.value; refreshAll(); });

// ------------ Exportar como PDF ------------
byId('btnExport')?.addEventListener('click', () => {
  const trs = generateSettlements();
  if (trs.length === 0) {
    alert('No hay pagos pendientes para exportar.');
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  // --- Título centrado ---
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("Resumen de Pagos", 105, 15, { align: "center" });

  // --- Filas para la tabla ---
  const rows = trs.map(t => {
    const from = state.people.find(p => p.id === t.from)?.name || '—';
    const to = state.people.find(p => p.id === t.to)?.name || '—';
    return [from, to, fmt(t.amount)];
  });

  // --- Tabla estilo Excel ---
  doc.autoTable({
    startY: 25,
    head: [['Deudor', 'Le debe a', 'Monto']],
    body: rows,
    theme: 'grid', // bordes como hoja de cálculo
    styles: { fontSize: 12, halign: 'center', lineWidth: 0.2 },
     headStyles: { textColor: 0, fontStyle: 'bold', fillColor: [210, 235, 255] }, // estilos base
    columnStyles: {
      0: { halign: 'center', fillColor: [255, 200, 200] },  
      1: { halign: 'center',  fillColor: [255, 255, 200] },  
      2: { halign: 'center', fillColor: [200, 255, 200] }  
    },
    alternateRowStyles: { fillColor: [250, 250, 250] } 
  });

  doc.save('pagos_sugeridos.pdf');
});

byId('btnReset')?.addEventListener('click',mostrarModalReset);

load(); if(byId('currency')) byId('currency').value=state.currency||'ARS'; refreshAll();
