// app.js — entry point
import { initTasks }    from './tasks.js';
import { initChat }     from './chat.js';
import { initUpload }   from './upload.js';

// ─── Config (lido de window.__ENV injected pelo servidor, ou .env via Vite) ───
// Para dev local: crie public/env.js com as constantes abaixo
// Para produção:  Vercel env vars → vite define → bundle
export const SUPABASE_URL  = window.__SUPABASE_URL  || '';
export const SUPABASE_KEY  = window.__SUPABASE_KEY  || '';

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.warn('[app] Supabase URL/KEY não configurados. Adicione public/env.js ou .env');
}

export const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ─── Usuário simulado (substituir por auth real conforme necessário) ──────────
export const currentUser = {
  id:   localStorage.getItem('tm_user_id')   || 'ec7b208a-0939-4bb3-8cbc-7ef56cb7f995',
  nome: localStorage.getItem('tm_user_nome') || 'Usuário',
};

// ─── Helpers globais ──────────────────────────────────────────────────────────
export function showLoading()  { document.getElementById('loading-overlay').classList.remove('hidden'); }
export function hideLoading()  { document.getElementById('loading-overlay').classList.add('hidden'); }

export function alertaGlobal(mensagem, opcoes = []) {
  return new Promise(resolve => {
    const overlay = document.getElementById('alert-overlay');
    document.getElementById('alert-msg').innerHTML = mensagem;
    const btns = document.getElementById('alert-btns');
    btns.innerHTML = '';
    opcoes.forEach(op => {
      const btn = document.createElement('button');
      btn.className = `btn ${op.classe || 'btn-ghost'}`;
      btn.textContent = op.texto;
      btn.onclick = () => { overlay.classList.add('hidden'); resolve(op.valor ?? op.texto); };
      btns.appendChild(btn);
    });
    overlay.classList.remove('hidden');
  });
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function deadlineClass(iso) {
  if (!iso) return '';
  const now  = Date.now();
  const diff = new Date(iso).getTime() - now;
  if (diff < 0)           return 'overdue';
  if (diff < 86400000 * 2) return 'soon';
  return '';
}

export function avatarLetter(nome = '') {
  return (nome || '?').charAt(0).toUpperCase();
}

// ─── Navegação entre views ────────────────────────────────────────────────────
const VIEWS = { board: 'view-board', list: 'view-list', chat: 'view-chat' };
const TITLES = { board: 'Quadro de Tarefas', list: 'Lista de Tarefas', chat: 'Chat' };

function switchView(name) {
  Object.values(VIEWS).forEach(id => document.getElementById(id)?.classList.add('hidden'));
  document.getElementById(VIEWS[name])?.classList.remove('hidden');
  document.getElementById('page-title').textContent = TITLES[name];
  document.querySelectorAll('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.view === name));
}

// ─── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // sidebar toggle (mobile)
  document.getElementById('sidebar-toggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  // nav links
  document.querySelectorAll('.nav-item[data-view]').forEach(el => {
    el.addEventListener('click', e => { e.preventDefault(); switchView(el.dataset.view); });
  });

  // user avatar
  document.getElementById('user-avatar').textContent      = avatarLetter(currentUser.nome);
  document.getElementById('user-name-sidebar').textContent = currentUser.nome;

  // módulos
  initTasks();
  initChat();
  initUpload();
});
