// upload.js — gerencia upload de arquivos para tarefas (modal de criação)
import { supabase, currentUser, showLoading, hideLoading } from './app.js';

// attachments pendentes antes de salvar a task (sem ID ainda)
let pendingFiles = [];

export function initUpload() {
  const input = document.getElementById('attach-input');
  if (!input) return;

  input.addEventListener('change', e => {
    Array.from(e.target.files).forEach(addPendingFile);
    e.target.value = '';
  });

  // drag & drop na área de anexos do modal
  const area = document.getElementById('attachments-list');
  if (area) {
    area.addEventListener('dragover', e => { e.preventDefault(); area.style.borderColor = 'var(--accent)'; });
    area.addEventListener('dragleave', () => { area.style.borderColor = ''; });
    area.addEventListener('drop', e => {
      e.preventDefault();
      area.style.borderColor = '';
      Array.from(e.dataTransfer.files).forEach(addPendingFile);
    });
  }
}

function addPendingFile(file) {
  const id  = `pf_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const obj = { id, file };
  pendingFiles.push(obj);
  renderPendingFile(obj);
}

function renderPendingFile(obj) {
  const list = document.getElementById('attachments-list');
  const div  = document.createElement('div');
  div.className  = 'attach-item';
  div.dataset.id = obj.id;
  div.innerHTML  = `
    <span>📎 ${escHtml(obj.file.name)}</span>
    <span style="color:var(--text-muted);font-size:11px">${formatBytes(obj.file.size)}</span>
    <span class="remove-attach" data-id="${obj.id}">✕</span>
  `;
  div.querySelector('.remove-attach').addEventListener('click', () => {
    pendingFiles = pendingFiles.filter(p => p.id !== obj.id);
    div.remove();
  });
  list.appendChild(div);
}

// chamado por tasks.js após obter taskId
export async function flushPendingAttachments(taskId) {
  if (!pendingFiles.length) return;
  showLoading();
  for (const obj of pendingFiles) {
    const path = `${taskId}/${Date.now()}_${obj.file.name}`;
    const { error: upErr } = await supabase.storage.from('attachments').upload(path, obj.file);
    if (upErr) { console.error('flush upload', upErr); continue; }
    const { data: { publicUrl } } = supabase.storage.from('attachments').getPublicUrl(path);
    await supabase.from('attachments').insert({ task_id: taskId, nome: obj.file.name, url: publicUrl, path, uploaded_by: currentUser.id });
  }
  pendingFiles = [];
  hideLoading();
}

export function clearPendingAttachments() {
  pendingFiles = [];
  const list = document.getElementById('attachments-list');
  if (list) list.innerHTML = '';
}

// ─── Utilitários ──────────────────────────────────────────────────────────────
function formatBytes(bytes) {
  if (bytes < 1024)        return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function escHtml(str = '') {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
