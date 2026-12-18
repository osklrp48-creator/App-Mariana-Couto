-- Notificações push de verdade (funcionam com o app fechado, inclusive no iPhone).
-- Rode uma vez no Supabase: SQL Editor > New query > cole tudo > Run.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "select own" on public.push_subscriptions;
create policy "select own" on public.push_subscriptions for select using (user_id = auth.uid());

drop policy if exists "insert own" on public.push_subscriptions;
create policy "insert own" on public.push_subscriptions for insert with check (user_id = auth.uid());

drop policy if exists "update own" on public.push_subscriptions;
create policy "update own" on public.push_subscriptions for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "delete own" on public.push_subscriptions;
create policy "delete own" on public.push_subscriptions for delete using (user_id = auth.uid());

-- Extensões usadas para chamar a função a cada minuto (passo 6 do PUSH.md).
create extension if not exists pg_cron;
create extension if not exists pg_net;
