// chat.js — mensagens em tempo real via Supabase Realtime
import { supabase, currentUser, showLoading, hideLoading, formatDate } from './app.js';

let activeContactId = null;
let realtimeChannel = null;
let allContacts     = [];

// ─── Bootstrap ────────────────────────────────────────────────────────────────
export async function initChat() {
  await loadContacts();
  subscribeIncoming();
}

// ─── Carregar contatos (lista de usuários disponíveis para conversa) ──────────
async function loadContacts() {
  console.log('[chat] Carregando contatos...');
  const { data: users } = await supabase
    .from('users')
    .select('id, nome')
    .neq('id', currentUser.id)
    .order('nome');

  allContacts = users || [];
  renderContacts(allContacts);

  // contar mensagens não lidas
  const { data: unread } = await supabase
    .from('messages')
    .select('sender_id')
    .eq('receiver_id', currentUser.id)
    .is('read_at', null);

  if (unread?.length) {
    const counts = {};
    unread.forEach(m => { counts[m.sender_id] = (counts[m.sender_id] || 0) + 1; });
    Object.entries(counts).forEach(([uid, count]) => updateContactBadge(uid, count));
    updateGlobalBadge(unread.length);
  }
}

function renderContacts(contacts) {
  const container = document.getElementById('chat-contacts');
  const header    = container.querySelector('.chat-contacts-header');
  const fragment  = document.createDocumentFragment();

  contacts.forEach(u => {
    const div = document.createElement('div');
    div.className  = 'contact-item';
    div.dataset.id = u.id;
    div.innerHTML  = `
      <div class="contact-avatar">${(u.nome || '?').charAt(0).toUpperCase()}</div>
      <div class="contact-info">
        <div class="contact-name">${escHtml(u.nome)}</div>
        <div class="contact-preview" id="preview_${u.id}">—</div>
      </div>
      <span class="contact-badge" id="badge_${u.id}" style="display:none">0</span>
    `;
    div.addEventListener('click', () => openConversation(u));
    fragment.appendChild(div);
  });

  // remover itens antigos (exceto header)
  Array.from(container.children).forEach(el => { if (el !== header) el.remove(); });
  container.appendChild(fragment);
}

function updateContactBadge(uid, count) {
  const el = document.getElementById(`badge_${uid}`);
  if (!el) return;
  if (count > 0) { el.textContent = count; el.style.display = 'flex'; }
  else           { el.style.display = 'none'; }
}

function updateGlobalBadge(count) {
  const badge = document.getElementById('chat-badge');
  if (!badge) return;
  if (count > 0) { badge.textContent = count; badge.style.display = 'flex'; }
  else           { badge.style.display = 'none'; }
}

// ─── Abrir conversa ───────────────────────────────────────────────────────────
async function openConversation(contact) {
  activeContactId = contact.id;

  // marcar ativo
  document.querySelectorAll('.contact-item').forEach(el => el.classList.toggle('active', el.dataset.id === contact.id));

  // resetar badge
  updateContactBadge(contact.id, 0);

  // marcar como lidas
  await supabase
    .from('messages')
    .update({ read_at: new Date().toISOString() })
    .eq('sender_id', contact.id)
    .eq('receiver_id', currentUser.id)
    .is('read_at', null);

  // recalcular badge global
  const { data: rem } = await supabase
    .from('messages')
    .select('id', { count: 'exact' })
    .eq('receiver_id', currentUser.id)
    .is('read_at', null);
  updateGlobalBadge(rem?.length || 0);

  // carregar histórico
  showLoading();
  const { data: msgs } = await supabase
    .from('messages')
    .select('*')
    .or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${contact.id}),and(sender_id.eq.${contact.id},receiver_id.eq.${currentUser.id})`)
    .order('created_at', { ascending: true });
  hideLoading();

  // montar janela
  renderChatWindow(contact, msgs || []);

  // resubscribe ao canal desta conversa
  if (realtimeChannel) { supabase.removeChannel(realtimeChannel); realtimeChannel = null; }
  subscribeConversation(contact.id);
}

// ─── Render janela de chat ────────────────────────────────────────────────────
function renderChatWindow(contact, messages) {
  const win = document.getElementById('chat-window');
  win.innerHTML = `
    <div class="chat-header">
      <div class="contact-avatar">${(contact.nome || '?').charAt(0).toUpperCase()}</div>
      <div>
        <div style="font-weight:600;font-size:14px">${escHtml(contact.nome)}</div>
        <div id="typing-indicator" style="font-size:11px;color:var(--text-muted);min-height:14px"></div>
      </div>
    </div>
    <div class="chat-messages" id="chat-messages-area"></div>
    <div class="chat-input-area">
      <textarea id="chat-textarea" placeholder="Digite uma mensagem... (Enter para enviar, Shift+Enter para nova linha)" rows="1"></textarea>
      <button class="btn btn-primary btn-sm" id="btn-send-msg">Enviar</button>
      <label class="btn btn-ghost btn-sm" for="chat-file-input" title="Anexar arquivo">📎</label>
      <input type="file" id="chat-file-input" multiple style="display:none">
    </div>
  `;

  const area = document.getElementById('chat-messages-area');
  messages.forEach(m => appendMessage(area, m));
  area.scrollTop = area.scrollHeight;

  // send
  document.getElementById('btn-send-msg').addEventListener('click', sendMessage);
  document.getElementById('chat-textarea').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });

  // arquivo
  document.getElementById('chat-file-input').addEventListener('change', async e => {
    const files = Array.from(e.target.files);
    for (const f of files) await sendFileMessage(f);
    e.target.value = '';
  });
}

function appendMessage(container, msg) {
  const isMe = msg.sender_id === currentUser.id;
  const div  = document.createElement('div');
  div.className = `msg-wrapper ${isMe ? 'me' : 'other'}`;
  div.dataset.id = msg.id;

  let content = '';
  if (msg.file_url) {
    const isImage = /\.(png|jpg|jpeg|gif|webp)$/i.test(msg.file_name || '');
    content = isImage
      ? `<a href="${msg.file_url}" target="_blank"><img src="${msg.file_url}" style="max-width:200px;border-radius:6px;display:block"></a>`
      : `<a href="${msg.file_url}" target="_blank" style="color:${isMe ? '#fff' : 'var(--accent)'}">📎 ${escHtml(msg.file_name || 'arquivo')}</a>`;
  } else {
    content = escHtml(msg.texto || '').replace(/\n/g, '<br>');
  }

  div.innerHTML = `
    <div class="msg-bubble">${content}</div>
    <div class="msg-time">${formatDate(msg.created_at)}</div>
  `;
  container.appendChild(div);
}

// ─── Enviar mensagem ──────────────────────────────────────────────────────────
async function sendMessage() {
  if (!activeContactId) return;
  const ta    = document.getElementById('chat-textarea');
  const texto = ta.value.trim();
  if (!texto) return;
  ta.value = '';

  const payload = {
    sender_id:   currentUser.id,
    receiver_id: activeContactId,
    texto,
    created_at:  new Date().toISOString(),
  };

  const { data, error } = await supabase.from('messages').insert(payload).select().single();
  if (error) { console.error('sendMessage', error); return; }

  const area = document.getElementById('chat-messages-area');
  if (area) { appendMessage(area, data); area.scrollTop = area.scrollHeight; }

  // atualizar preview
  document.getElementById(`preview_${activeContactId}`).textContent = texto.slice(0, 30);
}

// ─── Enviar arquivo ───────────────────────────────────────────────────────────
async function sendFileMessage(file) {
  if (!activeContactId) return;
  showLoading();

  const path = `chat/${currentUser.id}/${Date.now()}_${file.name}`;
  const { error: upErr } = await supabase.storage.from('chat-files').upload(path, file);
  if (upErr) { hideLoading(); console.error('uploadChat', upErr); return; }

  const { data: { publicUrl } } = supabase.storage.from('chat-files').getPublicUrl(path);

  const payload = {
    sender_id:   currentUser.id,
    receiver_id: activeContactId,
    texto:       '',
    file_url:    publicUrl,
    file_name:   file.name,
    created_at:  new Date().toISOString(),
  };

  const { data, error } = await supabase.from('messages').insert(payload).select().single();
  hideLoading();
  if (error) { console.error('sendFileMessage', error); return; }

  const area = document.getElementById('chat-messages-area');
  if (area) { appendMessage(area, data); area.scrollTop = area.scrollHeight; }
}

// ─── Realtime — mensagens novas em qualquer conversa ─────────────────────────
function subscribeIncoming() {
  supabase
    .channel('incoming-messages')
    .on('postgres_changes', {
      event:  'INSERT',
      schema: 'public',
      table:  'messages',
      filter: `receiver_id=eq.${currentUser.id}`,
    }, payload => {
      const msg = payload.new;
      if (msg.sender_id === activeContactId) {
        const area = document.getElementById('chat-messages-area');
        if (area) { appendMessage(area, msg); area.scrollTop = area.scrollHeight; }
        // marcar como lida imediatamente
        supabase.from('messages').update({ read_at: new Date().toISOString() }).eq('id', msg.id);
      } else {
        // badge de não lida
        const el = document.getElementById(`badge_${msg.sender_id}`);
        const curr = el ? parseInt(el.textContent || '0', 10) : 0;
        updateContactBadge(msg.sender_id, curr + 1);
        updateGlobalBadge(curr + 1);
        document.getElementById(`preview_${msg.sender_id}`).textContent = (msg.texto || '').slice(0, 30);
      }
    })
    .subscribe();
}

function subscribeConversation(contactId) {
  realtimeChannel = supabase
    .channel(`conv-${currentUser.id}-${contactId}`)
    .on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'messages',
    }, () => { /* status de entregue/lido — pode expandir aqui */ })
    .subscribe();
}

// ─── Utilitários ──────────────────────────────────────────────────────────────
function escHtml(str = '') {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
