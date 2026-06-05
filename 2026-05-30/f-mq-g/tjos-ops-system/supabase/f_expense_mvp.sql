create table if not exists public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  group_name text not null default 'other',
  sort_order int not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.expense_imports (
  id uuid primary key default gen_random_uuid(),
  source_name text not null default 'expense_file',
  file_name text not null,
  imported_by uuid references public.users(id),
  imported_at timestamptz not null default now(),
  status public.import_status not null default 'uploaded',
  total_rows int not null default 0,
  inserted_count int not null default 0,
  updated_count int not null default 0,
  skipped_count int not null default 0,
  error_count int not null default 0,
  summary jsonb not null default '{}'::jsonb
);

create table if not exists public.expense_import_rows (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references public.expense_imports(id) on delete cascade,
  row_number int not null,
  status public.import_row_status not null default 'pending',
  raw_data jsonb not null,
  mapped_data jsonb not null default '{}'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  unique (import_id, row_number)
);

create table if not exists public.store_expenses (
  id uuid primary key default gen_random_uuid(),
  target_month date not null,
  sales_department_id uuid references public.sales_departments(id),
  store_id uuid not null references public.stores(id) on delete cascade,
  category_name text not null,
  amount numeric(14, 0) not null default 0,
  memo text,
  source_name text not null default 'expense_file',
  source_file text,
  source_row_number int,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.department_expenses (
  id uuid primary key default gen_random_uuid(),
  target_month date not null,
  sales_department_id uuid not null references public.sales_departments(id) on delete cascade,
  category_name text not null,
  amount numeric(14, 0) not null default 0,
  memo text,
  source_name text not null default 'expense_file',
  source_file text,
  source_row_number int,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists expense_imports_imported_at_idx on public.expense_imports (imported_at desc);
create index if not exists store_expenses_scope_idx on public.store_expenses (target_month, sales_department_id, store_id);
create index if not exists department_expenses_scope_idx on public.department_expenses (target_month, sales_department_id);

create unique index if not exists store_expenses_import_unique
  on public.store_expenses (target_month, store_id, category_name, coalesce(source_file, ''), coalesce(source_row_number, 0));

create unique index if not exists department_expenses_import_unique
  on public.department_expenses (target_month, sales_department_id, category_name, coalesce(source_file, ''), coalesce(source_row_number, 0));

drop trigger if exists expense_categories_touch on public.expense_categories;
create trigger expense_categories_touch before update on public.expense_categories for each row execute function public.touch_updated_at();

drop trigger if exists store_expenses_touch on public.store_expenses;
create trigger store_expenses_touch before update on public.store_expenses for each row execute function public.touch_updated_at();

drop trigger if exists department_expenses_touch on public.department_expenses;
create trigger department_expenses_touch before update on public.department_expenses for each row execute function public.touch_updated_at();

alter table public.expense_categories enable row level security;
alter table public.expense_imports enable row level security;
alter table public.expense_import_rows enable row level security;
alter table public.store_expenses enable row level security;
alter table public.department_expenses enable row level security;

drop policy if exists "expense categories readable" on public.expense_categories;
create policy "expense categories readable" on public.expense_categories
for select using (auth.uid() is not null);

drop policy if exists "expense categories admin" on public.expense_categories;
create policy "expense categories admin" on public.expense_categories
for all using ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office', 'accounting'))
with check ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office', 'accounting'));

drop policy if exists "expense imports readable admin" on public.expense_imports;
create policy "expense imports readable admin" on public.expense_imports
for select using ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office', 'accounting'));

drop policy if exists "expense imports insert admin" on public.expense_imports;
create policy "expense imports insert admin" on public.expense_imports
for insert with check ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office', 'accounting'));

drop policy if exists "expense rows readable admin" on public.expense_import_rows;
create policy "expense rows readable admin" on public.expense_import_rows
for select using (
  exists (
    select 1 from public.expense_imports i
    where i.id = import_id
    and (select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office', 'accounting')
  )
);

drop policy if exists "store expenses readable by scope" on public.store_expenses;
create policy "store expenses readable by scope" on public.store_expenses
for select using (public.can_view_tjos_scope(sales_department_id, store_id, null, null));

drop policy if exists "department expenses readable by scope" on public.department_expenses;
create policy "department expenses readable by scope" on public.department_expenses
for select using (public.can_view_tjos_scope(sales_department_id, null, null, null));

drop policy if exists "store expenses admin" on public.store_expenses;
create policy "store expenses admin" on public.store_expenses
for all using ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office', 'accounting'))
with check ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office', 'accounting'));

drop policy if exists "department expenses admin" on public.department_expenses;
create policy "department expenses admin" on public.department_expenses
for all using ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office', 'accounting'))
with check ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office', 'accounting'));

insert into public.expense_categories (name, group_name, sort_order) values
  ('固定費', 'fixed', 10),
  ('家賃', 'fixed', 11),
  ('光熱費', 'fixed', 12),
  ('固定電話', 'fixed', 13),
  ('共通費', 'fixed', 14),
  ('人件費', 'labor', 20),
  ('給料', 'labor', 21),
  ('個人立替', 'labor', 22),
  ('契約金', 'contract', 30),
  ('奨励金', 'contract', 31),
  ('情報料', 'info', 40),
  ('MOTA', 'info', 41),
  ('掲載料', 'ad', 50),
  ('求人広告費', 'ad', 51),
  ('広告費', 'ad', 52),
  ('その他経費', 'other', 90)
on conflict (name) do update
set group_name = excluded.group_name,
    sort_order = excluded.sort_order,
    updated_at = now();
