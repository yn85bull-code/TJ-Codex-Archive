-- TJOS 査定CSV 正式取り込み用DB拡張
-- 既存 vehicles / vehicle_progress は残したまま、査定ID・登録番号・販路区分を構造化します。

drop index if exists public.vehicles_normalized_chassis_idx;

alter table public.vehicles
drop column if exists normalized_chassis_number;

alter table public.vehicles
add column normalized_chassis_number text
generated always as (
  upper(translate(coalesce(chassis_number, ''), ' -　－ーｰ−', ''))
) stored;

alter table public.vehicles
add column if not exists displacement numeric(10, 0),
add column if not exists transmission text,
add column if not exists inspection_expiry_date date,
add column if not exists mileage numeric(12, 0),
add column if not exists body_color text,
add column if not exists exterior_score text,
add column if not exists interior_score text,
add column if not exists internal_sales_route_code text,
add column if not exists internal_sales_route_label text,
add column if not exists display_sales_store_name text,
add column if not exists customer_area text;

create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  assessment_id text not null unique,
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  chassis_number_display text not null,
  chassis_number_normalized text not null,
  assessment_date date,
  result text,
  purchase_amount numeric(14, 0),
  profit_amount numeric(14, 0),
  buyer_id uuid references public.users(id),
  buyer_name text,
  buyer_store_name text,
  decision_maker_id uuid references public.users(id),
  decision_maker_name text,
  internal_sales_route_code text,
  internal_sales_route_label text,
  display_sales_store_name text,
  assessment_destination text,
  customer_name text,
  customer_area text,
  exterior_score text,
  interior_score text,
  assessment_comment text,
  sales_department_id uuid references public.sales_departments(id),
  store_id uuid references public.stores(id),
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.vehicle_registration_numbers (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null unique references public.vehicles(id) on delete cascade,
  chassis_number_display text not null,
  registration_area text,
  registration_class text,
  registration_kana text,
  registration_serial text,
  registration_number text,
  source_name text,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vehicles_normalized_chassis_idx on public.vehicles (normalized_chassis_number);
create index if not exists vehicles_route_idx on public.vehicles (internal_sales_route_code, display_sales_store_name);
create index if not exists assessments_vehicle_idx on public.assessments (vehicle_id, assessment_date desc);
create index if not exists assessments_chassis_idx on public.assessments (chassis_number_normalized);
create index if not exists assessments_scope_idx on public.assessments (sales_department_id, store_id, buyer_name);
create index if not exists vehicle_registration_numbers_vehicle_idx on public.vehicle_registration_numbers (vehicle_id);
create index if not exists vehicle_registration_numbers_search_idx on public.vehicle_registration_numbers (registration_number);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists assessments_touch on public.assessments;
create trigger assessments_touch before update on public.assessments
for each row execute function public.touch_updated_at();

drop trigger if exists vehicle_registration_numbers_touch on public.vehicle_registration_numbers;
create trigger vehicle_registration_numbers_touch before update on public.vehicle_registration_numbers
for each row execute function public.touch_updated_at();

alter table public.assessments enable row level security;
alter table public.vehicle_registration_numbers enable row level security;

drop policy if exists "assessments readable" on public.assessments;
create policy "assessments readable" on public.assessments
for select using (
  exists (
    select 1 from public.vehicles v
    where v.id = vehicle_id
    and public.can_view_tjos_scope(v.sales_department_id, v.store_id, v.purchase_staff_id, v.purchase_staff_name)
  )
);

drop policy if exists "assessments upsert by authorized" on public.assessments;
create policy "assessments upsert by authorized" on public.assessments
for all using (public.can_edit_vehicle_progress(vehicle_id))
with check (public.can_edit_vehicle_progress(vehicle_id));

drop policy if exists "vehicle registration readable" on public.vehicle_registration_numbers;
create policy "vehicle registration readable" on public.vehicle_registration_numbers
for select using (
  exists (
    select 1 from public.vehicles v
    where v.id = vehicle_id
    and public.can_view_tjos_scope(v.sales_department_id, v.store_id, v.purchase_staff_id, v.purchase_staff_name)
  )
);

drop policy if exists "vehicle registration upsert by authorized" on public.vehicle_registration_numbers;
create policy "vehicle registration upsert by authorized" on public.vehicle_registration_numbers
for all using (public.can_edit_vehicle_progress(vehicle_id))
with check (public.can_edit_vehicle_progress(vehicle_id));
