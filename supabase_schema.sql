-- ================================================================
-- TASK MANAGER — Schema Supabase
-- Execute no SQL Editor do painel Supabase
-- ================================================================

-- ─── USERS ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.users (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome       TEXT NOT NULL,
  email      TEXT UNIQUE,
  perfil_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── TASKS ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.tasks (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_seq      SERIAL,
  tipo        TEXT NOT NULL DEFAULT 'Tarefa',   -- Tarefa | Projeto
  titulo      TEXT NOT NULL,
  descricao   TEXT,
  status      TEXT DEFAULT 'aberto',            -- aberto | pendente | vencido | resolvido
  owner_id    UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_by  UUID REFERENCES public.users(id) ON DELETE SET NULL,
  deadline    TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ─── SUBTASKS ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.subtasks (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id    UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  assunto    TEXT NOT NULL,
  tipo       TEXT,
  descricao  TEXT,
  owner_id   UUID REFERENCES public.users(id) ON DELETE SET NULL,
  status     TEXT DEFAULT 'pendente',           -- pendente | resolvido
  deadline   TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── COMMENTS ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.comments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id    UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  author_id  UUID REFERENCES public.users(id) ON DELETE SET NULL,
  texto      TEXT NOT NULL,
  type       TEXT DEFAULT 'comentario',         -- comentario | status
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── ATTACHMENTS ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.attachments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id     UUID REFERENCES public.tasks(id) ON DELETE CASCADE,
  nome        TEXT NOT NULL,
  url         TEXT NOT NULL,
  path        TEXT,                             -- caminho no Supabase Storage
  uploaded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ─── MESSAGES (chat) ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id   UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  texto       TEXT,
  file_url    TEXT,
  file_name   TEXT,
  read_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ─── ROW LEVEL SECURITY ─────────────────────────────────────────
-- Habilite RLS em todas as tabelas e ajuste as policies conforme
-- seu modelo de autenticação. Exemplo permissivo para dev:

ALTER TABLE public.users       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subtasks    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages    ENABLE ROW LEVEL SECURITY;

-- Policy permissiva para testes (ajuste para produção com auth.uid())
CREATE POLICY "allow_all_users"      ON public.users       FOR ALL USING (true);
CREATE POLICY "allow_all_tasks"      ON public.tasks       FOR ALL USING (true);
CREATE POLICY "allow_all_subtasks"   ON public.subtasks    FOR ALL USING (true);
CREATE POLICY "allow_all_comments"   ON public.comments    FOR ALL USING (true);
CREATE POLICY "allow_all_attachments"ON public.attachments FOR ALL USING (true);
CREATE POLICY "allow_all_messages"   ON public.messages    FOR ALL USING (true);

-- ─── REALTIME ───────────────────────────────────────────────────
-- Habilite Realtime para a tabela messages no painel:
-- Database → Replication → supabase_realtime → Add table → messages

-- ─── STORAGE BUCKETS ────────────────────────────────────────────
-- Crie dois buckets públicos no painel (Storage):
--   1. attachments   — arquivos de tarefas
--   2. chat-files    — arquivos do chat

-- ─── ÍNDICES para performance ───────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_tasks_owner    ON public.tasks(owner_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status   ON public.tasks(status);
CREATE INDEX IF NOT EXISTS idx_subtasks_task  ON public.subtasks(task_id);
CREATE INDEX IF NOT EXISTS idx_comments_task  ON public.comments(task_id);
CREATE INDEX IF NOT EXISTS idx_attachments_task ON public.attachments(task_id);
CREATE INDEX IF NOT EXISTS idx_messages_receiver ON public.messages(receiver_id, read_at);
CREATE INDEX IF NOT EXISTS idx_messages_conv     ON public.messages(sender_id, receiver_id, created_at);

-- ─── SEED de exemplo ────────────────────────────────────────────
INSERT INTO public.users (nome, email) VALUES
  ('Caio Magni',    'caio@example.com'),
  ('Caio Jr',       'caio.jr@example.com'),
  ('Maria Silva',   'maria@example.com')
ON CONFLICT DO NOTHING;
