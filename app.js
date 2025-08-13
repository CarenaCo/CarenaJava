/*
  ProyectoFinal-Carena - app.js
  Simulador de convertidor de monedas/criptos con datos simulados (JSON)
*/

// ==== Utilities ====
function q(selector, parent=document){ return parent.querySelector(selector); }
function el(tag, attrs={}, children=[]){
  const node = document.createElement(tag);
  for(const [k,v] of Object.entries(attrs)){
    if(k === 'class') node.className = v;
    else if(k === 'html') node.innerHTML = v;
    else node.setAttribute(k,v);
  }
  (Array.isArray(children) ? children : [children]).forEach(c => {
    if(!c) return;
    node.append(typeof c === 'string' ? document.createTextNode(c) : c);
  });
  return node;
}

// ==== Model objects ====
class Currency{
  constructor({code, name, rateToUSD, type='fiat'}){
    this.code = code;
    this.name = name;
    this.rateToUSD = rateToUSD; // simulated rate relative to USD
    this.type = type;
  }
  // convert amount from this currency to target currency given their USD rates
  convertTo(amount, targetCurrency){
    if(!amount || isNaN(amount)) return 0;
    const usd = amount * this.rateToUSD;
    const result = usd / targetCurrency.rateToUSD;
    return Number(result.toFixed(6));
  }
}

// ==== App State ====
const state = {
  currencies: [],
  history: [], // {from, to, amount, result, date}
  chart: null
};

// ==== Load simulated JSON ====
async function loadSimulatedRates(){
  const resp = await fetch('data/rates.json');
  if(!resp.ok) throw new Error('No se pudo cargar rates.json');
  const data = await resp.json();
  state.currencies = data.map(item => new Currency(item));
}

// ==== UI Builders ====
function buildUI(){
  const app = document.getElementById('app');
  app.innerHTML = '';

  const panel = el('div',{class:'card'}, [
    el('div',{class:'form-row'}, [
      el('input',{class:'input',id:'amount',placeholder:'Monto',type:'number',min:'0',value:'1'}),
      el('select',{class:'input',id:'fromSelect'}),
      el('select',{class:'input',id:'toSelect'}),
      el('button',{class:'btn',id:'convertBtn'}, 'Convertir')
    ]),
    el('div',{class:'small'}, 'Usa los datos simulados de data/rates.json. Los valores son relativos a USD.'),
    el('div',{id:'result',class:'result'})
  ]);

  const rightCard = el('div',{class:'card'}, [
    el('h3',{}, 'Historial de conversiones'),
    el('div',{class:'hist-list',id:'histList'}),
    el('div',{style:'margin-top:8px;display:flex;gap:8px'}, [
      el('button',{class:'btn',id:'exportCSV'}, 'Exportar CSV'),
      el('button',{class:'btn',id:'clearHist'}, 'Borrar historial')
    ])
  ]);

  const chartCard = el('div',{class:'card'}, [
    el('h3',{}, 'Evolución simulada (7 días)'),
    el('canvas',{id:'chartCanvas',width:'400',height:'200'})
  ]);

  const container = el('div',{class:'grid'}, [ el('div',{}, [panel, chartCard]), rightCard ]);

  app.appendChild(container);
  populateSelects();
  attachEvents();
  renderHistory();
  renderChart();
}

function populateSelects(){
  const from = q('#fromSelect');
  const to = q('#toSelect');
  from.innerHTML = '';
  to.innerHTML = '';
  state.currencies.forEach(c => {
    const opt1 = el('option',{value:c.code}, `${c.code} — ${c.name}`);
    const opt2 = el('option',{value:c.code}, `${c.code} — ${c.name}`);
    from.appendChild(opt1);
    to.appendChild(opt2.cloneNode(true));
  });
  // preselect sensible values (prefill requirement)
  from.selectedIndex = 0;
  to.selectedIndex = 1;
}

// ==== Events and logic ====
function attachEvents(){
  q('#convertBtn').addEventListener('click', onConvert);
  q('#exportCSV').addEventListener('click', exportCSV);
  q('#clearHist').addEventListener('click', clearHistory);
}

function findCurrency(code){
  return state.currencies.find(c => c.code === code);
}

function onConvert(){
  const amount = Number(q('#amount').value || 0);
  const fromCode = q('#fromSelect').value;
  const toCode = q('#toSelect').value;
  const fromC = findCurrency(fromCode);
  const toC = findCurrency(toCode);
  if(!fromC || !toC || isNaN(amount) || amount <= 0){
    Swal.fire({icon:'warning',title:'Datos incompletos',text:'Ingresa un monto válido y selecciona monedas.'});
    return;
  }
  const result = fromC.convertTo(amount, toC);
  const date = new Date().toISOString();
  const entry = {from:fromC.code,to:toC.code,amount,result,date};
  state.history.unshift(entry);
  saveHistory();
  renderResult(entry);
  renderHistory();
  renderChart();
}

function renderResult(entry){
  q('#result').textContent = `${entry.amount} ${entry.from} = ${entry.result} ${entry.to}`;
  Swal.fire({icon:'success',title:'Conversión realizada',html:`<strong>${entry.amount} ${entry.from}</strong> = <strong>${entry.result} ${entry.to}</strong>`});
}

function saveHistory(){
  try{ localStorage.setItem('pf_carena_history', JSON.stringify(state.history)); }catch(e){}
}

function loadHistory(){
  try{
    const h = JSON.parse(localStorage.getItem('pf_carena_history')||'[]');
    state.history = Array.isArray(h)?h:[];
  }catch(e){ state.history = []; }
}

function renderHistory(){
  const list = q('#histList');
  list.innerHTML = '';
  state.history.slice(0,50).forEach(item => {
    const node = el('div',{class:'small',title:item.date}, `${item.amount} ${item.from} → ${item.result} ${item.to} · ${new Date(item.date).toLocaleString()}`);
    list.appendChild(node);
  });
  if(state.history.length === 0){
    list.innerHTML = '<div class="small">No hay conversiones aún. Haz una conversión para poblar el historial.</div>';
  }
}

function clearHistory(){
  Swal.fire({
    title: 'Borrar historial?',
    text: 'Esta acción eliminará el historial localmente.',
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Borrar',
    cancelButtonText: 'Cancelar'
  }).then(res => {
    if(res.isConfirmed){
      state.history = [];
      saveHistory();
      renderHistory();
      Swal.fire({icon:'success',title:'Historial borrado'});
      renderChart();
    }
  });
}

function exportCSV(){
  if(state.history.length === 0){
    Swal.fire({icon:'info',title:'Sin datos',text:'No hay historial para exportar.'});
    return;
  }
  const header = ['date,from,to,amount,result'];
  const rows = state.history.map(h => `${h.date},${h.from},${h.to},${h.amount},${h.result}`);
  const csv = header.concat(rows).join('\\n');
  const blob = new Blob([csv], {type:'text/csv'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'historial_conversiones.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ==== Chart rendering (simulated 7 días) ====
function renderChart(){
  const canvas = q('#chartCanvas');
  if(!canvas) return;
  const ctx = canvas.getContext('2d');
  // simulate series using the first two selected currencies
  const fromCode = q('#fromSelect')?.value || state.currencies[0].code;
  const toCode = q('#toSelect')?.value || state.currencies[1].code;
  const data = [];
  for(let i=6;i>=0;i--){
    // small random walk based on rates to create plausible numbers
    const base = Math.abs(findCurrency(fromCode).rateToUSD / findCurrency(toCode).rateToUSD);
    const variation = (Math.sin(i) * 0.02 + (Math.random()-0.5)*0.01);
    data.push( Number((base * (1 + variation)).toFixed(6)) );
  }
  const labels = Array.from({length:7}).map((_,i)=>{
    const d = new Date(); d.setDate(d.getDate()- (6-i));
    return d.toLocaleDateString();
  });
  if(state.chart) state.chart.destroy();
  state.chart = new Chart(ctx, {
    type:'line',
    data:{ labels, datasets:[{ label:`${fromCode}/${toCode}`, data }]},
    options:{ responsive:true, plugins:{legend:{display:false}}}
  });
}

// ==== Init ====
async function init(){
  try{
    await loadSimulatedRates();
    loadHistory();
    buildUI();
  } catch(e){
    Swal.fire({icon:'error',title:'Error de carga',text: String(e)});
  }
}

init();
