# Task Manager

Gerenciador de tarefas com cards, subtarefas hierárquicas, chat em tempo real e upload de anexos. Stack: HTML/CSS/JS Vanilla + Supabase + Vercel.

## Estrutura

```
task-manager/
├── public/
│   ├── index.html          ← SPA única
│   ├── env.example.js      ← template de configuração local
│   ├── css/
│   │   └── styles.css
│   └── js/
│       ├── app.js          ← bootstrap, supabase client, helpers
│       ├── tasks.js        ← CRUD tarefas, cards, subtarefas, comentários
│       ├── chat.js         ← chat realtime (Supabase Realtime)
│       └── upload.js       ← upload de arquivos (Supabase Storage)
├── supabase_schema.sql     ← schema completo + seed
├── package.json
└── vercel.json
```

## Setup local

### 1. Supabase

1. Crie um projeto em [supabase.com](https://supabase.com)
2. Abra **SQL Editor** e execute todo o conteúdo de `supabase_schema.sql`
3. Em **Storage**, crie dois buckets públicos:
   - `attachments`
   - `chat-files`
4. Em **Database → Replication**, adicione a tabela `messages` ao Realtime
5. Copie a **URL** e a **anon key** em **Project Settings → API**

### 2. Configuração local

```bash
cp public/env.example.js public/env.js
# edite public/env.js com sua URL e anon key
```

Adicione ao `public/index.html`, antes do `<script src="js/app.js">`:
```html
<script src="env.js"></script>
```

### 3. Rodar

```bash
npm install
npm run dev
# abre http://localhost:3000
```

## Deploy na Vercel

1. Suba o projeto no GitHub
2. Importe no [vercel.com](https://vercel.com)
3. Em **Environment Variables**, adicione:
   - `SUPABASE_URL` = sua URL
   - `SUPABASE_KEY` = sua anon key
4. Ajuste o `index.html` para ler as variáveis injetadas pelo build (ou use um script de pré-build)

> **Alternativa simples**: como o projeto é todo estático, você pode simplesmente substituir os valores diretamente em `env.js` e fazer deploy estático — nunca commite as chaves no repositório público.

## Funcionalidades

| Feature | Status |
|---|---|
| Cards de tarefas (grid responsivo) | ✅ |
| Filtro por status, responsável e busca | ✅ |
| Vista em lista (tabela) | ✅ |
| Modal de criação/edição | ✅ |
| Subtarefas hierárquicas | ✅ |
| Resolver/reabrir subtarefas | ✅ |
| Cálculo automático de status e progresso | ✅ |
| Comentários e histórico de status | ✅ |
| Upload de anexos (Storage) | ✅ |
| Chat em tempo real (Realtime) | ✅ |
| Envio de arquivos no chat | ✅ |
| Badges de mensagens não lidas | ✅ |
| Layout responsivo (mobile) | ✅ |

## Próximos passos sugeridos

- [ ] Autenticação real (Supabase Auth)
- [ ] Notificações push (Supabase Edge Functions)
- [ ] Kanban drag-and-drop (colunas por status)
- [ ] Relatórios e dashboard com gráficos
- [ ] Multi-projeto / workspaces
