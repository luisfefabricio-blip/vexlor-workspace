-- Vexlor Workspace: estrutura do chat interno

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('geral', 'vexlor-ai', 'vexlor-growth', 'vexlor-digital', 'vexlor-analista')),
  content text not null check (char_length(trim(content)) between 1 and 4000),
  user_id uuid not null references auth.users(id) on delete cascade,
  sender_name text not null,
  created_at timestamptz not null default now()
);

-- Atualiza a lista de canais permitidos, inclusive em instalações existentes.
alter table public.chat_messages drop constraint if exists chat_messages_channel_check;
alter table public.chat_messages add constraint chat_messages_channel_check
  check (channel in ('geral', 'vexlor-ai', 'vexlor-growth', 'vexlor-digital', 'vexlor-analista'));

alter table public.chat_messages add column if not exists sender_department text;

alter table public.chat_messages enable row level security;

grant select, insert on table public.chat_messages to authenticated;

drop policy if exists "Acesso por responsabilidade" on public.chat_messages;
drop policy if exists "Integrantes podem ler mensagens do chat" on public.chat_messages;
create policy "Integrantes podem ler mensagens do chat"
on public.chat_messages for select to authenticated
using (true);

drop policy if exists "Envio por responsavel" on public.chat_messages;
drop policy if exists "Integrantes podem enviar mensagens no chat" on public.chat_messages;
create policy "Integrantes podem enviar mensagens no chat"
on public.chat_messages for insert to authenticated
with check (auth.uid() = user_id);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'chat_messages'
  ) then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end $$;

 
-- Cadastro do integrante Huerick no setor Vexlor.Growth.
insert into public.profiles (id, full_name, department)
values ('175f8626-15cf-4b28-a7d9-d822b953bb2f', 'Huerick', 'Vexlor.Growth')
on conflict (id) do update
set full_name = excluded.full_name,
    department = excluded.department;
