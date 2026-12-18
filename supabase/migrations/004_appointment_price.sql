-- Migração: valor a cobrar definido no agendamento.
-- Rode uma vez no SQL Editor do Supabase (Projeto > SQL Editor > New query).
-- Não é destrutivo; consultas antigas ficam com o valor vazio (null).
alter table public.appointments
  add column if not exists price numeric;
