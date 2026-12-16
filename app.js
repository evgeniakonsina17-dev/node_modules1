let equipment = [];
let departments = [];
let sortField = 'КодОборудования';
let sortAsc = true;
let editingId = null;
let currentUser = null;

const $ = id => document.getElementById(id);

// ===== ЛОГИКА ВХОДА =====
$('loginBtn').addEventListener('click', async () => {
  const login = $('loginInput').value.trim();
  const password = $('passwordInput').value;
  
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login, password })
  });
  
  if (res.ok) {
    $('loginScreen').classList.add('hidden');
    $('appScreen').classList.remove('hidden');
    
    // Сохраняем системное имя (guest, admin, rabotnik)
    currentUser = login;
    
    // В шапке пишем русское имя для гостя
    $('userLabel').textContent = (login === 'guest') ? 'Гость' : login;
    
    setRole(login);
    initApp();
  } else {
    $('loginError').textContent = 'Неверный логин или пароль';
  }
});

$('cancelLoginBtn').addEventListener('click', () => {
  $('loginInput').value = '';
  $('passwordInput').value = '';
  $('loginError').textContent = '';
});

$('logoutBtn').addEventListener('click', () => {
  $('appScreen').classList.add('hidden');
  $('loginScreen').classList.remove('hidden');
  $('loginInput').value = '';
  $('passwordInput').value = '';
  $('loginError').textContent = '';
  currentUser = null;
});

// ===== УПРАВЛЕНИЕ РОЛЯМИ И ВКЛАДКАМИ =====
function setRole(role) {
  const tabsGuest = document.querySelectorAll('.tab-guest');
  const tabsSystem = document.querySelectorAll('.tab-system');
  
  if (role === "guest") {
    tabsGuest.forEach(t => t.classList.remove('hidden'));
    tabsSystem.forEach(t => t.classList.add('hidden'));
    $('addBtn').classList.add('hidden');
    $('addTOBtn').classList.add('hidden');
    document.querySelector('[data-tab="about"]').click(); // Открываем "О компании"
  } else {
    tabsGuest.forEach(t => t.classList.add('hidden'));
    tabsSystem.forEach(t => t.classList.remove('hidden'));
    
    // Кнопки добавления только для админа
    const isAdmin = (role === 'admin');
    $('addBtn').classList.toggle('hidden', !isAdmin);
    $('addTOBtn').classList.toggle('hidden', !isAdmin);
    
    document.querySelector('[data-tab="equipment"]').click(); // Открываем "Оборудование"
  }
}

// ===== ВКЛАДКИ =====
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
    tab.classList.add('active');
    $('tab-' + tab.dataset.tab).classList.remove('hidden');
    
    if (tab.dataset.tab === 'stats') loadStats();
    if (tab.dataset.tab === 'to') loadTO();
  });
});

// ===== ЗАГРУЗКА ДАННЫХ =====
async function initApp() {
  await loadDepartments();
  await loadEquipment();
}

async function loadDepartments() {
  const res = await fetch('/api/podrazdeleniya');
  departments = await res.json();
  $('f_dept').innerHTML = departments.map(d => `<option value="${d.КодПодразделения}">${d.Наименование}</option>`).join('');
}

async function loadEquipment() {
  const res = await fetch('/api/oborudovanie');
  equipment = await res.json();
  renderEquipment();
}

// ===== ТАБЛИЦА ОБОРУДОВАНИЯ =====
function renderEquipment() {
  const q = $('searchInput').value.toLowerCase();
  const type = $('filterType').value;
  const status = $('filterStatus').value;

  let rows = equipment.filter(r => {
    const matchName = (r.Наименование || '').toLowerCase().includes(q);
    const matchType = !type || r.Тип === type;
    const matchStatus = !status || r.Статус === status;
    return matchName && matchType && matchStatus;
  });

  rows.sort((a, b) => {
    let va = a[sortField], vb = b[sortField];
    if (typeof va === 'string') { va = va.toLowerCase(); vb = (vb || '').toLowerCase(); }
    if (va < vb) return sortAsc ? -1 : 1;
    if (va > vb) return sortAsc ? 1 : -1;
    return 0;
  });

  const tbody = $('equipmentTable').querySelector('tbody');
  const today = new Date();

  tbody.innerHTML = rows.map(r => {
    const overdue = r.ДатаСледующегоТО && new Date(r.ДатаСледующегоТО) < today && r.Статус !== 'Списано';
    return `
      <tr class="${overdue ? 'overdue' : ''}">
        <td>${r.КодОборудования}</td>
        <td>${r.Наименование}</td>
        <td>${r.Тип || ''}</td>
        <td>${r.ДатаУстановки || ''}</td>
        <td>${r.Подразделение || ''}</td>
        <td>${r.Ответственный || ''}</td>
        <td>${statusBadge(r.Статус)}</td>
        <td>${r.ДатаСледующегоТО || ''} ${overdue ? '<span class="badge badge-overdue">Просрочено</span>' : ''}</td>
        <td>
          ${currentUser === 'admin' ? `
            <button class="btn btn-small btn-edit" onclick="editItem(${r.КодОборудования})">✎</button>
            <button class="btn btn-small btn-danger" onclick="deleteItem(${r.КодОборудования})">✕</button>
          ` : currentUser === 'rabotnik' ? `
            <button class="btn btn-small btn-primary" onclick="openStatusModal(${r.КодОборудования}, '${r.Наименование}', '${r.Статус}')">Сменить статус</button>
          ` : ``}
        </td>
      </tr>
    `;
  }).join('');

  $('countLabel').textContent = `Всего записей: ${rows.length}`;
}

function statusBadge(status) {
  if (status === 'В работе') return '<span class="badge badge-work">В работе</span>';
  if (status === 'На ТО') return '<span class="badge badge-to">На ТО</span>';
  return '<span class="badge badge-off">Списано</span>';
}

// Сортировка и фильтры
document.querySelectorAll('#equipmentTable th[data-sort]').forEach(th => {
  th.addEventListener('click', () => {
    const field = th.dataset.sort;
    if (sortField === field) sortAsc = !sortAsc;
    else { sortField = field; sortAsc = true; }
    renderEquipment();
  });
});

$('searchInput').addEventListener('input', renderEquipment);
$('filterType').addEventListener('change', renderEquipment);
$('filterStatus').addEventListener('change', renderEquipment);
$('resetFilters').addEventListener('click', () => {
  $('searchInput').value = ''; $('filterType').value = ''; $('filterStatus').value = '';
  renderEquipment();
});

// ===== АДМИН: ДОБАВЛЕНИЕ/РЕДАКТИРОВАНИЕ ОБОРУДОВАНИЯ =====
$('addBtn').addEventListener('click', () => openModal(null));
$('cancelBtn').addEventListener('click', closeModal);
$('saveBtn').addEventListener('click', saveItem);

function openModal(item) {
  editingId = item ? item.КодОборудования : null;
  $('modalTitle').textContent = item ? 'Редактировать' : 'Добавить оборудование';
  $('f_name').value = item ? item.Наименование : '';
  $('f_type').value = item ? item.Тип : 'Трансформатор';
  $('f_date').value = item ? item.ДатаУстановки : '';
  $('f_dept').value = item ? item.КодПодразделения : (departments[0]?.КодПодразделения || '');
  $('f_resp').value = item ? item.Ответственный : '';
  $('f_status').value = item ? item.Статус : 'В работе';
  $('f_nextto').value = item ? item.ДатаСледующегоТО : '';
  $('formError').textContent = '';
  $('modal').classList.remove('hidden');
}

function closeModal() { $('modal').classList.add('hidden'); editingId = null; }

async function saveItem() {
  const body = {
    Наименование: $('f_name').value.trim(), Тип: $('f_type').value,
    ДатаУстановки: $('f_date').value, КодПодразделения: $('f_dept').value,
    Ответственный: $('f_resp').value.trim(), Статус: $('f_status').value,
    ДатаСледующегоТО: $('f_nextto').value
  };
  if (!body.Наименование) { $('formError').textContent = 'Введите наименование'; return; }
  
  const url = editingId ? `/api/oborudovanie/${editingId}` : '/api/oborudovanie';
  const method = editingId ? 'PUT' : 'POST';
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  
  if (res.ok) { closeModal(); loadEquipment(); }
  else { $('formError').textContent = 'Ошибка сохранения'; }
}

window.editItem = function(id) { const item = equipment.find(e => e.КодОборудования === id); if (item) openModal(item); };
window.deleteItem = async function(id) {
  if (!confirm('Удалить запись?')) return;
  const res = await fetch('/api/oborudovanie/' + id, { method: 'DELETE' });
  if (res.ok) loadEquipment();
};

// ===== РАБОТНИК: СМЕНА СТАТУСА =====
window.openStatusModal = function(id, name, currentStatus) {
  $('statusEqId').value = id;
  $('statusEqName').textContent = "Оборудование: " + name;
  $('newStatusSelect').value = currentStatus;
  $('statusModal').classList.remove('hidden');
};
$('cancelStatusBtn').addEventListener('click', () => $('statusModal').classList.add('hidden'));
$('saveStatusBtn').addEventListener('click', async () => {
  const id = $('statusEqId').value;
  const newStatus = $('newStatusSelect').value;
  const item = equipment.find(e => e.КодОборудования == id);
  if (!item) return;
  
  const res = await fetch('/api/oborudovanie/' + id, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...item, Статус: newStatus })
  });
  if (res.ok) { $('statusModal').classList.add('hidden'); loadEquipment(); }
});

// ===== ТЕХНИЧЕСКОЕ ОБСЛУЖИВАНИЕ (ТО) =====
async function loadTO() {
  const res = await fetch('/api/to');
  const rows = await res.json();
  const tbody = $('toTable').querySelector('tbody');
  
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${r.КодТО}</td>
      <td>${r.Оборудование}</td>
      <td>${r.ДатаТО}</td>
      <td>${r.ВидРабот}</td>
      <td>${r.Исполнитель}</td>
      <td>${r.Стоимость || 0}</td>
      ${currentUser === 'admin' ? `<td><button class="btn btn-small btn-danger" onclick="deleteTO(${r.КодТО})">✕</button></td>` : '<td></td>'}
    </tr>
  `).join('');

  // Заполняем выпадающий список оборудования для модалки добавления ТО
  const select = $('to_equip');
  select.innerHTML = equipment.map(e => `<option value="${e.КодОборудования}">${e.Наименование}</option>`).join('');
}

window.deleteTO = async function(id) {
  if (!confirm('Удалить запись из журнала ТО?')) return;
  const res = await fetch('/api/to/' + id, { method: 'DELETE' });
  if (res.ok) loadTO();
};

$('addTOBtn').addEventListener('click', () => $('toModal').classList.remove('hidden'));
$('cancelTOBtn').addEventListener('click', () => $('toModal').classList.add('hidden'));
$('saveTOBtn').addEventListener('click', async () => {
  const body = {
    КодОборудования: $('to_equip').value,
    ДатаТО: $('to_date').value,
    ВидРабот: $('to_work').value,
    Исполнитель: $('to_exec').value,
    Стоимость: $('to_cost').value
  };
  const res = await fetch('/api/to', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (res.ok) { $('toModal').classList.add('hidden'); loadTO(); }
});

// ===== ОТЧЁТЫ =====
async function loadStats() {
  const res = await fetch('/api/to');
  const tos = await res.json();
  const totalCost = tos.reduce((sum, t) => sum + (Number(t.Стоимость) || 0), 0);

  const resEq = await fetch('/api/oborudovanie');
  const rows = await resEq.json();
  const total = rows.length;
  const work = rows.filter(r => r.Статус === 'В работе').length;
  const to = rows.filter(r => r.Статус === 'На ТО').length;
  const off = rows.filter(r => r.Статус === 'Списано').length;
  
  $('statsGrid').innerHTML = `
    <div class="stat-card"><div class="value">${total}</div><div class="label">Всего оборудования</div></div>
    <div class="stat-card"><div class="value">${work}</div><div class="label">В работе</div></div>
    <div class="stat-card"><div class="value">${to}</div><div class="label">На ТО</div></div>
    <div class="stat-card"><div class="value">${off}</div><div class="label">Списано</div></div>
    <div class="stat-card" style="grid-column: 1 / -1; background: #fdf4ff; border: 1px solid #d946ef;">
      <div class="value" style="color: #d946ef;">${totalCost} ₽</div>
      <div class="label">Общая стоимость всех ремонтов</div>
    </div>
  `;
}