-- Central de Propostas em Análise - Vexlor Workspace
-- Execute no Supabase > SQL Editor. Não apaga dados existentes.
create table if not exists public.project_proposals (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  objective text,
  description text,
  department text not null default 'Vexlor.IA',
  topics text,
  meeting_notes text,
  meeting_date date,
  meeting_minutes integer not null default 0 check (meeting_minutes >= 0),
  deadline date,
  priority text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  participants jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  task_id uuid references public.tasks(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.project_proposals enable row level security;
drop policy if exists "Equipe pode visualizar propostas" on public.project_proposals;
drop policy if exists "Equipe pode criar propostas" on public.project_proposals;
drop policy if exists "Equipe pode decidir propostas" on public.project_proposals;
create policy "Equipe pode visualizar propostas" on public.project_proposals
for select to authenticated using (true);
create policy "Equipe pode criar propostas" on public.project_proposals
for insert to authenticated with check (auth.uid() = created_by);
create policy "Equipe pode decidir propostas" on public.project_proposals
for update to authenticated using (true) with check (true);
