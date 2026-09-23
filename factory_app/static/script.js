/* =========================================================
   Smart Factory — frontend controller
   All engine logic lives server-side (factory_engine.py,
   served through app.py). This file only calls the API
   and renders whatever state comes back.
   ========================================================= */

const API = {
  state: () => apiCall('/api/state', 'GET'),
  addOrder: (id, name) => apiCall('/api/orders', 'POST', { id, name }),
  start: () => apiCall('/api/orders/start', 'POST'),
  advance: () => apiCall('/api/orders/advance', 'POST'),
  rework: () => apiCall('/api/orders/rework', 'POST'),
  finish: () => apiCall('/api/orders/finish', 'POST'),
  addStation: (station_id, name, description) =>
    apiCall('/api/stations', 'POST', { station_id, name, description }),
  deleteStation: (stationId) =>
    apiCall(`/api/stations/${encodeURIComponent(stationId)}`, 'DELETE'),
};

async function apiCall(url, method, body){
  const opts = { method, headers: {} };
  if(body !== undefined){
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const data = await res.json();
  return data; // { success, message, state }
}

/* Suggest available STN_<n> ids: fills gaps left by deleted stations
   first, then continues sequentially after the current highest number. */
function computeAvailableStationIds(stations, count = 12){
  const taken = new Set(stations.map(s => s.station_id));
  let maxNum = 0;
  stations.forEach(s => {
    const m = /^STN_(\d+)$/.exec(s.station_id);
    if(m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  });

  const available = [];
  for(let n = 1; available.length < count && n <= maxNum + count; n++){
    const id = `STN_${n}`;
    if(!taken.has(id)) available.push(id);
  }
  return available;
}

function escapeHtml(str){
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

function showToast(message, tone){
  const wrap = document.getElementById('toast-wrap');
  const el = document.createElement('div');
  el.className = 'toast' + (tone ? ' ' + tone : '');
  el.textContent = message;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 2700);
}

function showFormMsg(id, text, ok){
  const el = document.getElementById(id);
  el.textContent = text;
  el.className = 'form-msg show ' + (ok ? 'ok' : 'err');
  setTimeout(() => { el.classList.remove('show'); }, 3200);
}

/* ---------------------------------------------------------
   Render server state into the DOM
   --------------------------------------------------------- */
function render(state){
  // --- status strip ---
  document.getElementById('stat-queue').textContent = `${state.waiting_orders.length} units`;
  const activeEl = document.getElementById('stat-active');
  if(state.active_order){
    activeEl.textContent = `#${state.active_order.id} — ${state.active_order.name}`;
    activeEl.classList.remove('idle');
  } else {
    activeEl.textContent = 'Idle line';
    activeEl.classList.add('idle');
  }
  document.getElementById('stat-complete').textContent = `${state.completed_orders.length} units`;

  // --- assembly line ---
  const stations = state.stations;
  const track = document.getElementById('line-track');
  track.innerHTML = '';

  if(stations.length === 0){
    track.innerHTML = '<div class="line-empty">No workstations currently configured.</div>';
  } else {
    let passedActive = false;
    stations.forEach((stn, idx) => {
      const isActive = state.current_station_id === stn.station_id;

      if(idx > 0){
        const link = document.createElement('div');
        const energized = passedActive && state.history.length;
        link.className = 'track-link' + (energized ? ' energized' : '');
        link.innerHTML = '<span class="arrow">›</span>';
        track.appendChild(link);
      }
      if(isActive) passedActive = true;

      const card = document.createElement('div');
      card.className = 'station' + (isActive ? ' active' : '');
      card.innerHTML = `
        <div class="stn-id">${escapeHtml(stn.station_id)}</div>
        <div class="stn-name">${escapeHtml(stn.name)}</div>
        <div class="stn-desc">${escapeHtml(stn.description)}</div>
        ${isActive ? `<div class="stn-order">● IN PRODUCTION — #${state.active_order.id} ${escapeHtml(state.active_order.name)}</div>` : ''}
      `;
      track.appendChild(card);
    });
  }

  // --- routing audit ---
  const audit = document.getElementById('routing-audit');
  if(state.history.length){
    audit.textContent = state.history.join('  ➔  ');
    audit.classList.remove('empty');
  } else {
    audit.textContent = 'No order currently moving through the line.';
    audit.classList.add('empty');
  }

  // --- control buttons ---
  document.getElementById('btn-load').disabled = !!state.active_order || state.waiting_orders.length === 0;
  document.getElementById('btn-advance').disabled = !state.active_order || !state.can_advance;
  document.getElementById('btn-rework').disabled = !state.active_order || !state.can_rework;

  const finishBtn = document.getElementById('btn-finish');
  finishBtn.disabled = !state.active_order || !state.can_finish;
  finishBtn.title = !state.active_order
    ? 'No active order.'
    : state.can_finish
      ? 'Mark this order as complete.'
      : `Order must reach the final station (${state.final_station_name || 'end of line'}) before it can finish.`;

  const finishHint = document.getElementById('finish-hint');
  if(!state.active_order){
    finishHint.textContent = '';
  } else if(state.can_finish){
    finishHint.textContent = 'This order has passed every workstation and is ready to finish.';
  } else {
    finishHint.textContent = `Must reach ${state.final_station_name || 'the final station'} before it can be finished.`;
  }

  // --- pending / completed lists ---
  const pendingEl = document.getElementById('pending-list');
  pendingEl.innerHTML = state.waiting_orders.length
    ? state.waiting_orders.map(o => `<div class="list-row"><span><span class="id-badge">#${o.id}</span>${escapeHtml(o.name)}</span></div>`).join('')
    : '<div class="list-empty">No pending orders.</div>';

  const completedEl = document.getElementById('completed-list');
  completedEl.innerHTML = state.completed_orders.length
    ? state.completed_orders.map(o => `<div class="list-row"><span><span class="id-badge">#${o.id}</span>${escapeHtml(o.name)}</span></div>`).join('')
    : '<div class="list-empty">No completed orders yet.</div>';

  // --- logs ---
  const logEl = document.getElementById('log-stream');
  logEl.innerHTML = state.logs.length
    ? state.logs.map(l => `<div class="log-line">${escapeHtml(l)}</div>`).join('')
    : '<div class="list-empty">No system events recorded.</div>';

  // --- station id suggestions (add workstation) ---
  const idSel = document.getElementById('stn-id');
  const prevIdVal = idSel.value;
  const availableIds = computeAvailableStationIds(stations);
  idSel.innerHTML = availableIds.length
    ? availableIds.map(id => `<option value="${escapeHtml(id)}">${escapeHtml(id)}</option>`).join('')
    : '<option value="">No suggestions — enter one manually</option>';
  if(availableIds.includes(prevIdVal)) idSel.value = prevIdVal;

  // --- station delete select ---
  const sel = document.getElementById('stn-select');
  const prevVal = sel.value;
  sel.innerHTML = stations.length
    ? stations.map(s => `<option value="${escapeHtml(s.station_id)}">${escapeHtml(s.station_id)} — ${escapeHtml(s.name)}</option>`).join('')
    : '<option value="">No stations available</option>';
  if(stations.some(s => s.station_id === prevVal)) sel.value = prevVal;

  document.getElementById('btn-delete-station').disabled = stations.length === 0;
}

async function refresh(){
  const { state } = await API.state();
  render(state);
}

/* ---------------------------------------------------------
   Wire up controls
   --------------------------------------------------------- */
document.getElementById('btn-load').addEventListener('click', async () => {
  const { success, message, state } = await API.start();
  showToast((success ? '🚀 ' : '') + message, success ? undefined : 'red');
  render(state);
});
document.getElementById('btn-advance').addEventListener('click', async () => {
  const { success, message, state } = await API.advance();
  showToast((success ? '➡ ' : '') + message, success ? undefined : 'red');
  render(state);
});
document.getElementById('btn-rework').addEventListener('click', async () => {
  const { success, message, state } = await API.rework();
  showToast((success ? '⚠ ' : '') + message, success ? undefined : 'red');
  render(state);
});
document.getElementById('btn-finish').addEventListener('click', async () => {
  const { success, message, state } = await API.finish();
  showToast((success ? '✔ ' : '') + message, success ? 'green' : 'red');
  render(state);
});

document.getElementById('order-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const idField = document.getElementById('order-id');
  const nameField = document.getElementById('order-name');
  const id = parseInt(idField.value, 10);
  const name = nameField.value.trim();

  if(!name || isNaN(id)){
    showFormMsg('order-msg', 'Enter a valid order ID and product name.', false);
    return;
  }

  const { success, message, state } = await API.addOrder(id, name);
  showFormMsg('order-msg', message, success);
  if(success){
    idField.value = id + 1;
    nameField.value = '';
  }
  render(state);
});

document.querySelectorAll('.nav-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('page-' + btn.dataset.page).classList.add('active');
  });
});

document.getElementById('station-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const idField = document.getElementById('stn-id');
  const nameField = document.getElementById('stn-name');
  const descField = document.getElementById('stn-desc');

  const id = idField.value.trim();
  const name = nameField.value.trim();
  const desc = descField.value.trim();

  if(!id || !name){
    showFormMsg('station-msg', 'Station ID and name are required.', false);
    return;
  }

  const { success, message, state } = await API.addStation(id, name, desc);
  showFormMsg('station-msg', message, success);
  if(success){
    showToast('🛠 ' + message);
    idField.value = '';
    nameField.value = '';
    descField.value = '';
  }
  render(state);
});

document.getElementById('btn-delete-station').addEventListener('click', async () => {
  const sel = document.getElementById('stn-select');
  const targetId = sel.value;
  if(!targetId) return;

  const { success, message, state } = await API.deleteStation(targetId);
  if(success){
    showToast('🗑 ' + message);
  } else {
    showFormMsg('delete-msg', message, false);
  }
  render(state);
});

/* ---------------------------------------------------------
   Clock + init
   --------------------------------------------------------- */
function tickClock(){
  document.getElementById('clock').textContent = new Date().toTimeString().slice(0,8);
}
tickClock();
setInterval(tickClock, 1000);

refresh();