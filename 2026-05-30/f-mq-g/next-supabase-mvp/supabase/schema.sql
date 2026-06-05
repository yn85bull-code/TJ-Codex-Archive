create extension if not exists "pgcrypto";

create type public.user_role as enum (
  'admin',
  'headquarters',
  'manager',
  'store_manager',
  'staff',
  'office'
);

create type public.delivery_request_status as enum (
  'draft',
  'submitted',
  'approved',
  'rejected',
  'completed',
  'cancelled'
);

create type public.audit_action as enum (
  'insert',
  'update',
  'delete',
  'submit',
  'approve',
  'reject',
  'complete',
  'import'
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  department_id uuid references public.departments(id),
  name text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role public.user_role not null default 'staff',
  department_id uuid references public.departments(id),
  store_id uuid references public.stores(id),
  employee_rank text,
  position text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  source_sheet text not null,
  file_name text,
  imported_by uuid references public.profiles(id),
  imported_at timestamptz not null default now(),
  row_count int not null default 0,
  status text not null default 'uploaded',
  memo text
);

create table public.raw_import_rows (
  id uuid primary key default gen_random_uuid(),
  import_batch_id uuid not null references public.import_batches(id) on delete cascade,
  source_sheet text not null,
  source_row_number int not null,
  chassis_number text,
  raw_data jsonb not null,
  created_at timestamptz not null default now()
);

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  chassis_number text not null unique,
  assessment_id text,
  purchase_contract_number text,
  purchase_date date,
  purchase_type text,
  customer_name text,
  car_name text,
  registration_number text,
  purchase_staff_name text,
  sales_staff_name text,
  approver_name text,
  store_id uuid references public.stores(id),
  department_id uuid references public.departments(id),
  contract_amount numeric(14, 0),
  transfer_amount numeric(14, 0),
  inventory_status text,
  receiving_status text,
  document_status text,
  transfer_status text,
  transaction_status text,
  storage_location text,
  memo text,
  source_sheet text,
  source_row_number int,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index inventory_items_chassis_idx on public.inventory_items using gin (to_tsvector('simple', coalesce(chassis_number, '')));
create index inventory_items_search_idx on public.inventory_items (department_id, store_id, inventory_status);

create table public.sales_stock_items (
  id uuid primary key default gen_random_uuid(),
  inventory_item_id uuid references public.inventory_items(id) on delete set null,
  chassis_number text not null unique,
  car_name text,
  customer_name text,
  purchase_staff_name text,
  sales_staff_name text,
  store_id uuid references public.stores(id),
  department_id uuid references public.departments(id),
  status text,
  progress_status text,
  sale_date date,
  sale_price numeric(14, 0),
  purchase_price numeric(14, 0),
  gross_profit_mq numeric(14, 0),
  expense_f numeric(14, 0),
  profit_g numeric(14, 0),
  payment_completed boolean not null default false,
  documents_completed boolean not null default false,
  maintenance_completed boolean not null default false,
  registration_completed boolean not null default false,
  delivery_completed boolean not null default false,
  required_fields_completed boolean not null default false,
  delivery_note text,
  source_sheet text,
  source_row_number int,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sales_stock_items_search_idx on public.sales_stock_items (department_id, store_id, status, progress_status);

create table public.department_kpis (
  id uuid primary key default gen_random_uuid(),
  target_month date not null,
  department_id uuid not null references public.departments(id),
  f_total numeric(14, 0) default 0,
  current_month_delivery_mq numeric(14, 0) default 0,
  current_month_undelivered_mq numeric(14, 0) default 0,
  next_month_delivery_mq numeric(14, 0) default 0,
  kb_mq numeric(14, 0) default 0,
  accessory_mq numeric(14, 0) default 0,
  aa_mq numeric(14, 0) default 0,
  aa_success_count int default 0,
  scrap_gross_profit numeric(14, 0) default 0,
  order_count int default 0,
  delivery_count int default 0,
  undelivered_count int default 0,
  next_month_delivery_count int default 0,
  total_reservations int default 0,
  total_contracts int default 0,
  total_close_rate numeric(8, 4) default 0,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (target_month, department_id)
);

create table public.personal_kpis (
  id uuid primary key default gen_random_uuid(),
  target_month date not null,
  profile_id uuid references public.profiles(id),
  staff_name text not null,
  department_id uuid references public.departments(id),
  store_id uuid references public.stores(id),
  position text,
  employee_rank text,
  sales_mq numeric(14, 0) default 0,
  aa_mq numeric(14, 0) default 0,
  scrap_gross_profit numeric(14, 0) default 0,
  order_count int default 0,
  contract_count int default 0,
  close_rate numeric(8, 4) default 0,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  report_date date not null,
  profile_id uuid not null references public.profiles(id),
  department_id uuid references public.departments(id),
  store_id uuid references public.stores(id),
  visit_count int not null default 0,
  assessment_count int not null default 0,
  contract_count int not null default 0,
  expected_mq numeric(14, 0) not null default 0,
  memo text,
  tomorrow_plan text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.delivery_requests (
  id uuid primary key default gen_random_uuid(),
  sales_stock_item_id uuid not null references public.sales_stock_items(id) on delete cascade,
  requested_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  status public.delivery_request_status not null default 'draft',
  requested_at timestamptz,
  approved_at timestamptz,
  completed_at timestamptz,
  reject_reason text,
  missing_requirements jsonb not null default '[]'::jsonb,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.delivery_approval_logs (
  id uuid primary key default gen_random_uuid(),
  delivery_request_id uuid not null references public.delivery_requests(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  action public.audit_action not null,
  from_status public.delivery_request_status,
  to_status public.delivery_request_status,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  actor_name text,
  actor_email text,
  action public.audit_action not null,
  target_table text not null,
  target_record_id uuid,
  before_data jsonb,
  after_data jsonb,
  user_agent text,
  ip_address inet,
  created_at timestamptz not null default now()
);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger departments_touch before update on public.departments for each row execute function public.touch_updated_at();
create trigger stores_touch before update on public.stores for each row execute function public.touch_updated_at();
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger inventory_items_touch before update on public.inventory_items for each row execute function public.touch_updated_at();
create trigger sales_stock_items_touch before update on public.sales_stock_items for each row execute function public.touch_updated_at();
create trigger department_kpis_touch before update on public.department_kpis for each row execute function public.touch_updated_at();
create trigger daily_reports_touch before update on public.daily_reports for each row execute function public.touch_updated_at();
create trigger delivery_requests_touch before update on public.delivery_requests for each row execute function public.touch_updated_at();

create or replace function public.current_profile()
returns public.profiles
language sql
security definer
set search_path = public
stable
as $$
  select *
  from public.profiles
  where id = auth.uid()
  limit 1;
$$;

create or replace function public.can_view_scope(row_department_id uuid, row_store_id uuid, row_staff_name text default null)
returns boolean
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = auth.uid();
  if p.id is null or p.is_active is false then
    return false;
  end if;

  if p.role in ('admin', 'headquarters') then
    return true;
  end if;

  if p.role in ('manager') and row_department_id = p.department_id then
    return true;
  end if;

  if p.role in ('store_manager', 'office') and row_store_id = p.store_id then
    return true;
  end if;

  if p.role = 'staff' and row_staff_name = p.full_name then
    return true;
  end if;

  return false;
end;
$$;

alter table public.departments enable row level security;
alter table public.stores enable row level security;
alter table public.profiles enable row level security;
alter table public.inventory_items enable row level security;
alter table public.sales_stock_items enable row level security;
alter table public.department_kpis enable row level security;
alter table public.personal_kpis enable row level security;
alter table public.daily_reports enable row level security;
alter table public.delivery_requests enable row level security;
alter table public.delivery_approval_logs enable row level security;
alter table public.audit_logs enable row level security;
alter table public.import_batches enable row level security;
alter table public.raw_import_rows enable row level security;

create policy "departments readable" on public.departments for select using (auth.uid() is not null);
create policy "stores readable" on public.stores for select using (auth.uid() is not null);

create policy "profiles readable by scope" on public.profiles
for select using (
  id = auth.uid()
  or (select role from public.profiles where id = auth.uid()) in ('admin', 'headquarters')
  or department_id = (select department_id from public.profiles where id = auth.uid() and role = 'manager')
  or store_id = (select store_id from public.profiles where id = auth.uid() and role in ('store_manager', 'office'))
);

create policy "inventory readable by scope" on public.inventory_items
for select using (public.can_view_scope(department_id, store_id, purchase_staff_name));

create policy "inventory editable by scope" on public.inventory_items
for update using (
  (select role from public.profiles where id = auth.uid()) in ('admin', 'headquarters')
  or (
    (select role from public.profiles where id = auth.uid()) in ('manager')
    and department_id = (select department_id from public.profiles where id = auth.uid())
  )
  or (
    (select role from public.profiles where id = auth.uid()) in ('store_manager', 'office')
    and store_id = (select store_id from public.profiles where id = auth.uid())
  )
);

create policy "sales stock readable by scope" on public.sales_stock_items
for select using (public.can_view_scope(department_id, store_id, sales_staff_name));

create policy "sales stock editable by scope" on public.sales_stock_items
for update using (
  (select role from public.profiles where id = auth.uid()) in ('admin', 'headquarters', 'office')
  or (
    (select role from public.profiles where id = auth.uid()) in ('manager', 'store_manager')
    and public.can_view_scope(department_id, store_id, sales_staff_name)
  )
);

create policy "department kpis readable by scope" on public.department_kpis
for select using (
  (select role from public.profiles where id = auth.uid()) in ('admin', 'headquarters')
  or department_id = (select department_id from public.profiles where id = auth.uid())
);

create policy "personal kpis readable by scope" on public.personal_kpis
for select using (
  profile_id = auth.uid()
  or (select role from public.profiles where id = auth.uid()) in ('admin', 'headquarters')
  or department_id = (select department_id from public.profiles where id = auth.uid() and role = 'manager')
  or store_id = (select store_id from public.profiles where id = auth.uid() and role in ('store_manager', 'office'))
);

create policy "daily reports insert own" on public.daily_reports
for insert with check (profile_id = auth.uid());

create policy "daily reports readable by scope" on public.daily_reports
for select using (
  profile_id = auth.uid()
  or (select role from public.profiles where id = auth.uid()) in ('admin', 'headquarters')
  or department_id = (select department_id from public.profiles where id = auth.uid() and role = 'manager')
  or store_id = (select store_id from public.profiles where id = auth.uid() and role in ('store_manager', 'office'))
);

create policy "delivery requests readable by joined stock" on public.delivery_requests
for select using (
  exists (
    select 1 from public.sales_stock_items s
    where s.id = sales_stock_item_id
    and public.can_view_scope(s.department_id, s.store_id, s.sales_staff_name)
  )
);

create policy "delivery requests insert by authenticated" on public.delivery_requests
for insert with check (requested_by = auth.uid());

create policy "delivery requests update by approvers" on public.delivery_requests
for update using (
  (select role from public.profiles where id = auth.uid()) in ('admin', 'headquarters', 'manager', 'store_manager', 'office')
);

create policy "approval logs readable by authenticated" on public.delivery_approval_logs
for select using (auth.uid() is not null);

create policy "approval logs insert by authenticated" on public.delivery_approval_logs
for insert with check (actor_id = auth.uid());

create policy "audit logs readable by admins" on public.audit_logs
for select using ((select role from public.profiles where id = auth.uid()) in ('admin', 'headquarters'));

create policy "audit logs insert by authenticated" on public.audit_logs
for insert with check (actor_id = auth.uid());

create policy "imports admin readable" on public.import_batches
for select using ((select role from public.profiles where id = auth.uid()) in ('admin', 'headquarters'));

create policy "imports admin insert" on public.import_batches
for insert with check ((select role from public.profiles where id = auth.uid()) in ('admin', 'headquarters'));

create policy "raw imports admin readable" on public.raw_import_rows
for select using ((select role from public.profiles where id = auth.uid()) in ('admin', 'headquarters'));

create policy "raw imports admin insert" on public.raw_import_rows
for insert with check ((select role from public.profiles where id = auth.uid()) in ('admin', 'headquarters'));

