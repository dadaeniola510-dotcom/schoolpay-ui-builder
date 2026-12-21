-- Saved chats for the Principal / Teacher AI assistant (history + survives reload).
create table if not exists public.staff_ai_chats (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  user_id uuid not null,
  title text not null default 'New chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists staff_ai_chats_user_idx on public.staff_ai_chats (user_id, updated_at desc);

create table if not exists public.staff_ai_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.staff_ai_chats (id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null default '',
  status text not null default 'done' check (status in ('pending','done','error')),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists staff_ai_messages_chat_idx on public.staff_ai_messages (chat_id, created_at);

-- Server-only tables: no policies, accessed with the service role.
alter table public.staff_ai_chats enable row level security;
alter table public.staff_ai_messages enable row level security;
