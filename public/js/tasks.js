// tasks.js — CRUD de tarefas, cards, subtarefas e comentários
import { supabase, currentUser, showLoading, hideLoading, alertaGlobal, formatDate, deadlineClass, avatarLetter } from './app.js';

// ─── Estado ───────────────────────────────────────────────────────────────────
let allTasks    = [];
let allUsers    = [];
let editingTask = null;   // null = novo, objeto = edição
let currentDetail = null; // tarefa aberta no modal de detalhes

// ─── Bootstrap ────────────────────────────────────────────────────────────────
export async function initTasks() {
  await loadUsers();
  await loadTasks();
  bindTaskModal();
  bindDetailModal();
  bindFilters();
  bindListView();
  document.getElementById('btn-new-task').addEventListener('click', () => openTaskModal(null));
}

// ─── Carregar usuários ────────────────────────────────────────────────────────
async function loadUsers() {
  const { data, error } = await supabase.from('users').select('id, nome').order('nome');
  if (error) { console.error('loadUsers', error); return; }
  allUsers = data || [];

  // popular selects de responsável
  const opts = '<option value="">Selecione...</option>' +
    allUsers.map(u => `<option value="${u.id}">${u.nome}</option>`).join('');
  ['task-owner', 'filter-user'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = opts;
  });
}

// ─── Carregar tarefas ─────────────────────────────────────────────────────────
async function loadTasks() {
  showLoading();
  const { data, error } = await supabase
    .from('tasks')
    .select(`
      *,
      subtasks(*),
      comments(*, author:users(nome)),
      attachments(*)
    `)
    .order('created_at', { ascending: false });

  hideLoading();
  if (error) { console.error('loadTasks', error); return; }
  allTasks = data || [];
  renderCards(allTasks);
  renderList(allTasks);
}

// ─── Calcular status / progresso ─────────────────────────────────────────────
function calcStatus(task) {
  const subs = task.subtasks || [];
  if (subs.length === 0) {
    const now = Date.now();
    const dl  = task.deadline ? new Date(task.deadline).getTime() : null;
    if (dl && dl < now) return 'vencido';
    return task.status || 'aberto';
  }
  const total    = subs.length;
  const resolved = subs.filter(s => s.status === 'resolvido').length;
  const overdue  = subs.filter(s => s.status !== 'resolvido' && s.deadline && new Date(s.deadline) < new Date()).length;
  if (overdue > 0)         return 'vencido';
  if (resolved === total)  return 'resolvido';
  if (resolved > 0)        return 'pendente';
  return 'aberto';
}

function calcPercent(task) {
  const subs = task.subtasks || [];
  if (subs.length === 0) return task.status === 'resolvido' ? 100 : 0;
  const resolved = subs.filter(s => s.status === 'resolvido').length;
  return Math.round((resolved / subs.length) * 100);
}

// ─── Render cards ─────────────────────────────────────────────────────────────
function renderCards(tasks) {
  const grid = document.getElementById('cards-grid');
  if (!tasks.length) {
    grid.innerHTML = '<p style="color:var(--text-muted);grid-column:span 3;padding:20px">Nenhuma tarefa encontrada.</p>';
    return;
  }

  grid.innerHTML = tasks.map(task => {
    const status   = calcStatus(task);
    const percent  = calcPercent(task);
    const dlClass  = deadlineClass(task.deadline);
    const owner    = allUsers.find(u => u.id === task.owner_id);
    const ownerName = owner?.nome || '—';
    const subsCount = (task.subtasks || []).length;
    const typeClass = task.tipo === 'Projeto' ? 'type-projeto' : 'type-tarefa';

    const fillClass = status === 'resolvido' ? 'done' : status === 'vencido' ? 'danger' : '';

    return `
      <div class="task-card" data-id="${task.id}">
        <div class="card-top">
          <span class="card-title">${escHtml(task.titulo)}</span>
          <span class="card-type-badge ${typeClass}">${task.tipo}</span>
        </div>
        ${task.descricao ? `<p class="card-desc">${escHtml(task.descricao)}</p>` : ''}
        <div class="progress-bar"><div class="progress-fill ${fillClass}" style="width:${percent}%"></div></div>
        <div class="card-meta">
          <div class="card-owner">
            <div class="owner-avatar">${avatarLetter(ownerName)}</div>
            <span>${escHtml(ownerName)}</span>
          </div>
          <span class="status-badge status-${status}">${status}</span>
          ${subsCount ? `<span class="card-subtasks">⊏ ${subsCount} subtarefas</span>` : ''}
          <span class="card-deadline ${dlClass}">${formatDate(task.deadline)}</span>
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.task-card').forEach(card => {
    card.addEventListener('click', () => {
      const task = allTasks.find(t => t.id === card.dataset.id);
      if (task) openDetailModal(task);
    });
  });
}

// ─── Render list ──────────────────────────────────────────────────────────────
function renderList(tasks) {
  const tbody = document.getElementById('list-tbody');
  if (!tasks.length) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:20px">Nenhuma tarefa.</td></tr>';
    return;
  }

  tbody.innerHTML = tasks.map(task => {
    const status  = calcStatus(task);
    const percent = calcPercent(task);
    const owner   = allUsers.find(u => u.id === task.owner_id);
    return `
      <tr data-id="${task.id}">
        <td>${task.id_seq || '—'}</td>
        <td><span class="card-type-badge ${task.tipo === 'Projeto' ? 'type-projeto' : 'type-tarefa'}">${task.tipo}</span></td>
        <td><span class="status-badge status-${status}">${status}</span></td>
        <td>${percent}%</td>
        <td>${escHtml(task.titulo)}</td>
        <td>${owner?.nome || '—'}</td>
        <td class="${deadlineClass(task.deadline)}">${formatDate(task.deadline)}</td>
        <td>
          <button class="btn btn-sm btn-ghost btn-edit-task" data-id="${task.id}">Editar</button>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('tr').forEach(tr => {
    tr.addEventListener('click', e => {
      if (e.target.classList.contains('btn-edit-task')) return;
      const task = allTasks.find(t => t.id === tr.dataset.id);
      if (task) openDetailModal(task);
    });
  });

  tbody.querySelectorAll('.btn-edit-task').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const task = allTasks.find(t => t.id === btn.dataset.id);
      if (task) openTaskModal(task);
    });
  });
}

function bindListView() {
  // já é atualizado via renderList chamado em loadTasks
}

// ─── Filtros ──────────────────────────────────────────────────────────────────
function bindFilters() {
  const applyFilters = () => {
    const status  = document.getElementById('filter-status').value;
    const userId  = document.getElementById('filter-user').value;
    const search  = document.getElementById('filter-search').value.toLowerCase();

    const filtered = allTasks.filter(task => {
      const s = calcStatus(task);
      if (status && s !== status) return false;
      if (userId && task.owner_id !== userId) return false;
      if (search && !task.titulo.toLowerCase().includes(search)) return false;
      return true;
    });
    renderCards(filtered);
    renderList(filtered);
  };

  ['filter-status', 'filter-user'].forEach(id => document.getElementById(id)?.addEventListener('change', applyFilters));
  document.getElementById('filter-search')?.addEventListener('input', applyFilters);
}

// ─── Modal Nova/Editar Tarefa ─────────────────────────────────────────────────
function bindTaskModal() {
  document.getElementById('btn-save-task').addEventListener('click', saveTask);
  document.getElementById('btn-cancel').addEventListener('click', closeTaskModal);
  document.getElementById('modal-close').addEventListener('click', closeTaskModal);
  document.getElementById('btn-add-subtask').addEventListener('click', addSubtaskRow);
}

function openTaskModal(task) {
  editingTask = task;
  const modal = document.getElementById('task-modal');
  document.getElementById('modal-title').textContent = task ? 'Editar Tarefa' : 'Nova Tarefa';

  // popular campos
  document.getElementById('task-type').value     = task?.tipo      || 'Tarefa';
  document.getElementById('task-title').value    = task?.titulo    || '';
  document.getElementById('task-owner').value    = task?.owner_id  || '';
  document.getElementById('task-deadline').value = task?.deadline  ? task.deadline.slice(0, 16) : '';
  document.getElementById('task-desc').value     = task?.descricao || '';

  // subtarefas
  const list = document.getElementById('subtasks-list');
  list.innerHTML = '';
  (task?.subtasks || []).forEach(st => addSubtaskRow(st));

  // anexos
  const al = document.getElementById('attachments-list');
  al.innerHTML = (task?.attachments || []).map(a =>
    `<div class="attach-item"><a href="${a.url}" target="_blank">📎 ${escHtml(a.nome)}</a></div>`
  ).join('');

  modal.classList.remove('hidden');
}

function closeTaskModal() {
  document.getElementById('task-modal').classList.add('hidden');
  editingTask = null;
}

function addSubtaskRow(st = {}) {
  const list = document.getElementById('subtasks-list');
  const div  = document.createElement('div');
  div.className = 'subtask-row';
  div.dataset.id = st.id || '';
  div.innerHTML = `
    <div class="subtask-row__header">
      <input type="text" class="st-assunto" placeholder="Assunto" value="${escAttr(st.assunto || '')}">
      <button class="btn-icon" title="Remover">✕</button>
    </div>
    <div class="subtask-row__fields">
      <input type="text" class="st-tipo" placeholder="Tipo">
      <select class="st-owner">
        <option value="">Responsável</option>
        ${allUsers.map(u => `<option value="${u.id}" ${st.owner_id === u.id ? 'selected' : ''}>${u.nome}</option>`).join('')}
      </select>
      <input type="datetime-local" class="st-prazo" value="${st.deadline ? st.deadline.slice(0,16) : ''}">
    </div>
    <textarea class="st-descricao" placeholder="Descrição">${escAttr(st.descricao || '')}</textarea>
  `;
  div.querySelector('.btn-icon').addEventListener('click', () => div.remove());
  list.appendChild(div);
}

async function saveTask() {
  const titulo  = document.getElementById('task-title').value.trim();
  if (!titulo) { await alertaGlobal('Informe o título da tarefa.', [{ texto:'OK', classe:'btn-primary' }]); return; }

  const payload = {
    tipo:        document.getElementById('task-type').value,
    titulo,
    descricao:   document.getElementById('task-desc').value.trim(),
    owner_id:    document.getElementById('task-owner').value || null,
    deadline:    document.getElementById('task-deadline').value || null,
    updated_at:  new Date().toISOString(),
  };

  showLoading();
  let taskId = editingTask?.id;

  if (editingTask) {
    const { error } = await supabase.from('tasks').update(payload).eq('id', taskId);
    if (error) { hideLoading(); console.error(error); return; }
  } else {
    payload.created_by = currentUser.id;
    payload.status     = 'aberto';
    const { data, error } = await supabase.from('tasks').insert(payload).select().single();
    if (error) { hideLoading(); console.error(error); return; }
    taskId = data.id;
  }

  // salvar subtarefas
  const rows = document.querySelectorAll('#subtasks-list .subtask-row');
  for (const row of rows) {
    const stPayload = {
      task_id:  taskId,
      assunto:   row.querySelector('.st-assunto').value.trim(),
      descricao: row.querySelector('.st-descricao').value.trim(),
      tipo:      row.querySelector('.st-tipo').value.trim(),
      owner_id:  row.querySelector('.st-owner').value || null,
      deadline:  row.querySelector('.st-prazo').value || null,
      status:   'pendente',
    };
    if (!stPayload.assunto) continue;
    const stId = row.dataset.id;
    if (stId) {
      await supabase.from('subtasks').update(stPayload).eq('id', stId);
    } else {
      await supabase.from('subtasks').insert(stPayload);
    }
  }

  hideLoading();
  closeTaskModal();
  await loadTasks();
}

// ─── Modal Detalhes ───────────────────────────────────────────────────────────
function bindDetailModal() {
  document.getElementById('detail-close').addEventListener('click', () => {
    document.getElementById('detail-modal').classList.add('hidden');
    currentDetail = null;
  });
  document.getElementById('btn-send-comment').addEventListener('click', sendComment);

  // upload de anexo no detalhe
  document.getElementById('detail-attach-input').addEventListener('change', async e => {
    if (!currentDetail) return;
    const files = Array.from(e.target.files);
    for (const file of files) await uploadAttachment(file, currentDetail.id);
    await refreshDetail(currentDetail.id);
  });
}

async function openDetailModal(task) {
  currentDetail = task;
  const modal   = document.getElementById('detail-modal');

  const status  = calcStatus(task);
  const percent = calcPercent(task);
  const owner   = allUsers.find(u => u.id === task.owner_id);

  document.getElementById('detail-type').textContent    = task.tipo;
  document.getElementById('detail-title').textContent   = task.titulo;
  document.getElementById('detail-desc').textContent    = task.descricao || 'Sem descrição.';
  document.getElementById('detail-owner').textContent   = owner?.nome || '—';
  document.getElementById('detail-deadline').textContent = formatDate(task.deadline);
  document.getElementById('detail-status').textContent  = status;
  document.getElementById('detail-status').className    = `meta-value status-badge status-${status}`;
  document.getElementById('detail-percent').textContent = `${percent}%`;

  const fill = document.getElementById('detail-progress');
  fill.style.width = `${percent}%`;
  fill.className = `progress-fill ${status === 'resolvido' ? 'done' : status === 'vencido' ? 'danger' : ''}`;

  // subtarefas
  const dSubs = document.getElementById('detail-subtasks');
  dSubs.innerHTML = (task.subtasks || []).map(st => `
    <div class="subtask-row">
      <div style="flex:2;display:flex;flex-direction:column;gap:2px">
        <span>${escHtml(st.assunto)}</span>
        ${st.descricao ? `<span style="font-size:12px;color:var(--text-muted)">${escHtml(st.descricao)}</span>` : ''}
      </div>
      <span style="flex:1;color:var(--text-muted)">${st.tipo || ''}</span>
      <span class="status-badge status-${st.status || 'pendente'}" style="flex-shrink:0">${st.status || 'pendente'}</span>
      <button class="btn btn-sm btn-ghost" onclick="window._resolveSubtask('${st.id}', '${task.id}')">${st.status === 'resolvido' ? '↩ Reabrir' : '✓ Resolver'}</button>
    </div>
  `).join('') || '<p style="color:var(--text-muted);font-size:13px">Sem subtarefas.</p>';

  // anexos
  document.getElementById('detail-attachments-list').innerHTML =
    (task.attachments || []).map(a =>
      `<div class="attach-item"><a href="${a.url}" target="_blank">📎 ${escHtml(a.nome)}</a></div>`
    ).join('') || '<p style="color:var(--text-muted);font-size:12px">Sem anexos.</p>';

  // comentários
  renderComments(task.comments || []);

  modal.classList.remove('hidden');
}

function renderComments(comments) {
  const list = document.getElementById('comments-list');
  list.innerHTML = comments
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    .map(c => {
      const isMe = c.author_id === currentUser.id;
      const isSystem = c.type === 'status';
      return `
        <div class="comment-item ${isSystem ? 'comment-system' : isMe ? 'comment-mine' : 'comment-other'}">
          ${!isMe ? `<div class="comment-author">${escHtml(c.author?.nome || 'Usuário')}</div>` : ''}
          <div>${escHtml(c.texto)}</div>
          <div class="comment-author" style="margin-top:4px">${formatDate(c.created_at)}</div>
        </div>
      `;
    }).join('');
  list.scrollTop = list.scrollHeight;
}

async function sendComment() {
  if (!currentDetail) return;
  const texto  = document.getElementById('comment-text').value.trim();
  const type   = document.getElementById('comment-status').value;
  if (!texto)  return;

  const payload = {
    task_id:   currentDetail.id,
    author_id: currentUser.id,
    texto:     type === 'comentario' ? texto : `[${type.toUpperCase()}] ${texto}`,
    type:      type === 'comentario' ? 'comentario' : 'status',
    created_at: new Date().toISOString(),
  };

  showLoading();
  await supabase.from('comments').insert(payload);

  if (type !== 'comentario') {
    await supabase.from('tasks').update({ status: type, updated_at: new Date().toISOString() }).eq('id', currentDetail.id);
  }

  document.getElementById('comment-text').value = '';
  await refreshDetail(currentDetail.id);
  hideLoading();
}

async function refreshDetail(taskId) {
  await loadTasks();
  const updated = allTasks.find(t => t.id === taskId);
  if (updated) { currentDetail = updated; openDetailModal(updated); }
}

// expor para subtask inline handler
window._resolveSubtask = async (subtaskId, taskId) => {
  const sub     = currentDetail?.subtasks?.find(s => s.id === subtaskId);
  const newStatus = sub?.status === 'resolvido' ? 'pendente' : 'resolvido';
  showLoading();
  await supabase.from('subtasks').update({ status: newStatus, updated_at: new Date().toISOString() }).eq('id', subtaskId);
  await refreshDetail(taskId);
  hideLoading();
};

// ─── Upload de anexo ──────────────────────────────────────────────────────────
async function uploadAttachment(file, taskId) {
  const path = `${taskId}/${Date.now()}_${file.name}`;
  const { error: upErr } = await supabase.storage.from('attachments').upload(path, file);
  if (upErr) { console.error('upload', upErr); return; }

  const { data: { publicUrl } } = supabase.storage.from('attachments').getPublicUrl(path);
  await supabase.from('attachments').insert({ task_id: taskId, nome: file.name, url: publicUrl, path });
}

// ─── Utilitários ──────────────────────────────────────────────────────────────
function escHtml(str = '') {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function escAttr(str = '') {
  return String(str).replace(/"/g,'&quot;');
}
