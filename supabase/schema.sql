-- TaskLog Postgres Schema + Row Level Security (RLS)

create table if not exists public.projects (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('PROJECT', 'SUBJECT')),
  color text not null,
  description text,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_projects_user_id on public.projects(user_id);

alter table public.projects enable row level security;

create policy "projects_select_own" on public.projects
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "projects_insert_own" on public.projects
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "projects_update_own" on public.projects
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "projects_delete_own" on public.projects
  for delete to authenticated
  using ((select auth.uid()) = user_id);


create table if not exists public.tasks (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id text not null references public.projects(id) on delete cascade,
  title text not null,
  priority text not null check (priority in ('URGENT', 'HIGH', 'MEDIUM', 'LOW')),
  status text not null check (status in ('TODO', 'DOING', 'DONE')),
  start_date text,
  due_date text,
  due_time text,
  estimate_hours double precision,
  note text,
  recurrence jsonb,
  recurrence_group_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tasks_user_id on public.tasks(user_id);
create index if not exists idx_tasks_project_id on public.tasks(project_id);

alter table public.tasks enable row level security;

create policy "tasks_select_own" on public.tasks
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "tasks_insert_own" on public.tasks
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "tasks_update_own" on public.tasks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "tasks_delete_own" on public.tasks
  for delete to authenticated
  using ((select auth.uid()) = user_id);


create table if not exists public.time_plans (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_id text not null references public.tasks(id) on delete cascade,
  plan_date text not null,
  hours double precision not null,
  series_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_time_plans_user_id on public.time_plans(user_id);
create index if not exists idx_time_plans_task_id on public.time_plans(task_id);

alter table public.time_plans enable row level security;

create policy "time_plans_select_own" on public.time_plans
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "time_plans_insert_own" on public.time_plans
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "time_plans_update_own" on public.time_plans
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "time_plans_delete_own" on public.time_plans
  for delete to authenticated
  using ((select auth.uid()) = user_id);


create table if not exists public.time_logs (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_id text not null references public.tasks(id) on delete cascade,
  work_date text not null,
  hours double precision not null,
  note text,
  plan_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_time_logs_user_id on public.time_logs(user_id);
create index if not exists idx_time_logs_task_id on public.time_logs(task_id);

alter table public.time_logs enable row level security;

create policy "time_logs_select_own" on public.time_logs
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "time_logs_insert_own" on public.time_logs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "time_logs_update_own" on public.time_logs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "time_logs_delete_own" on public.time_logs
  for delete to authenticated
  using ((select auth.uid()) = user_id);


create table if not exists public.links (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  owner_type text not null check (owner_type in ('PROJECT', 'TASK')),
  owner_id text not null,
  title text not null,
  url text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_links_user_id on public.links(user_id);
create index if not exists idx_links_owner on public.links(owner_type, owner_id);

alter table public.links enable row level security;

create policy "links_select_own" on public.links
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "links_insert_own" on public.links
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "links_update_own" on public.links
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "links_delete_own" on public.links
  for delete to authenticated
  using ((select auth.uid()) = user_id);
