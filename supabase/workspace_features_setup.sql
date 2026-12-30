-- Vexlor Workspace: financeiro, metas, histórico e central de arquivos
-- Execute no Supabase > SQL Editor > New query.
-- Não apaga nem altera as tabelas atuais do quadro ou do chat.

create table if not exists public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('income', 'expense')),
  description text not null check (char_length(trim(description)) between 1 and 240),
  amount numeric(14,2) not null check (amount > 0),
  category text not null default 'Geral',
  occurred_on date not null default (now() at time zone 'America/Sao_Paulo')::date,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.financial_goals (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  period_type text not null check (period_type in ('daily', 'weekly', 'monthly', 'yearly')),
  target_value numeric(14,2) not null check (target_value > 0),
  starts_on date not null,
  ends_on date not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint financial_goals_valid_dates check (ends_on >= starts_on)
);

create table if not exists public.activity_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_files (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  storage_path text not null unique,
  department text not null default 'Geral',
  content_type text,
  size_bytes bigint,
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

alter table public.financial_transactions enable row level security;
alter table public.financial_goals enable row level security;
alter table public.activity_logs enable row level security;
alter table public.workspace_files enable row level security;

grant select, insert on public.financial_transactions to authenticated;
grant select, insert on public.financial_goals to authenticated;
grant select on public.activity_logs to authenticated;
grant select, insert, delete on public.workspace_files to authenticated;

drop policy if exists "Equipe pode visualizar movimentacoes" on public.financial_transactions;
create policy "Equipe pode visualizar movimentacoes"
on public.financial_transactions for select to authenticated using (true);

drop policy if exists "Equipe pode registrar movimentacoes" on public.financial_transactions;
create policy "Equipe pode registrar movimentacoes"
on public.financial_transactions for insert to authenticated
with check (auth.uid() = created_by);

drop policy if exists "Equipe pode visualizar metas" on public.financial_goals;
create policy "Equipe pode visualizar metas"
on public.financial_goals for select to authenticated using (true);

drop policy if exists "Equipe pode criar metas" on public.financial_goals;
create policy "Equipe pode criar metas"
on public.financial_goals for insert to authenticated
with check (auth.uid() = created_by);

drop policy if exists "Equipe pode visualizar historico" on public.activity_logs;
create policy "Equipe pode visualizar historico"
on public.activity_logs for select to authenticated using (true);

drop policy if exists "Equipe pode visualizar arquivos" on public.workspace_files;
create policy "Equipe pode visualizar arquivos"
on public.workspace_files for select to authenticated using (true);

drop policy if exists "Equipe pode enviar arquivos" on public.workspace_files;
create policy "Equipe pode enviar arquivos"
on public.workspace_files for insert to authenticated
with check (auth.uid() = uploaded_by);

drop policy if exists "Equipe pode excluir arquivos" on public.workspace_files;
create policy "Equipe pode excluir arquivos"
on public.workspace_files for delete to authenticated using (true);

-- Registro automático de alterações em tarefas e clientes.
create or replace function public.log_workspace_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_id text;
  v_details jsonb;
begin
  if tg_op = 'DELETE' then
    v_id := old.id::text;
    v_details := jsonb_build_object('before', to_jsonb(old));
  elsif tg_op = 'UPDATE' then
    v_id := new.id::text;
    v_details := jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new));
  else
    v_id := new.id::text;
    v_details := jsonb_build_object('after', to_jsonb(new));
  end if;

  insert into public.activity_logs(actor_id, action, entity_type, entity_id, details)
  values (v_actor, lower(tg_op), tg_table_name, v_id, v_details);

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists workspace_tasks_activity_log on public.tasks;
create trigger workspace_tasks_activity_log
after insert or update or delete on public.tasks
for each row execute function public.log_workspace_change();

drop trigger if exists workspace_clients_activity_log on public.clients;
create trigger workspace_clients_activity_log
after insert or update or delete on public.clients
for each row execute function public.log_workspace_change();

-- Bucket privado para os documentos da equipe.
insert into storage.buckets (id, name, public, file_size_limit)
values ('workspace-files', 'workspace-files', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = 20971520;

drop policy if exists "Equipe pode visualizar arquivos do workspace" on storage.objects;
create policy "Equipe pode visualizar arquivos do workspace"
on storage.objects for select to authenticated
using (bucket_id = 'workspace-files');

drop policy if exists "Equipe pode enviar arquivos ao workspace" on storage.objects;
create policy "Equipe pode enviar arquivos ao workspace"
on storage.objects for insert to authenticated
with check (bucket_id = 'workspace-files');

drop policy if exists "Equipe pode excluir arquivos do workspace" on storage.objects;
create policy "Equipe pode excluir arquivos do workspace"
on storage.objects for delete to authenticated
using (bucket_id = 'workspace-files');
