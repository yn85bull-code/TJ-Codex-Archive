create extension if not exists "pgcrypto";
create extension if not exists "uuid-ossp";

create type public.tjos_role as enum (
  'admin',
  'headquarters',
  'sales_manager',
  'store_manager',
  'sales_staff',
  'office',
  'accounting',
  'hr'
);

create type public.audit_action as enum (
  'create',
  'update',
  'delete',
  'import',
  'submit',
  'approve',
  'reject',
  'return',
  'complete',
  'notify'
);

create type public.import_status as enum (
  'uploaded',
  'mapping',
  'processing',
  'completed',
  'completed_with_errors',
  'failed'
);

create type public.import_row_status as enum (
  'pending',
  'inserted',
  'updated',
  'skipped',
  'error'
);

create type public.vehicle_transaction_status as enum (
  'not_started',
  'in_progress',
  'vehicle_and_documents_waiting',
  'received_waiting_documents',
  'documents_done_waiting_vehicle',
  'inspection_waiting',
  'payment_checking',
  'payment_requested',
  'payment_completed',
  'in_stock',
  'sold',
  'completed',
  'cancelled',
  'app_field_missing',
  'assessment_difference_urgent'
);

create type public.progress_status as enum (
  'not_started',
  'waiting',
  'in_progress',
  'completed',
  'overdue',
  'cancelled'
);

create type public.alert_severity as enum (
  'info',
  'today',
  'warning',
  'critical'
);

create type public.delivery_application_status as enum (
  'draft',
  'submitted',
  'reviewing',
  'approved',
  'returned',
  'completed',
  'cancelled'
);

create type public.fleet_vehicle_type as enum (
  'loaner',
  'company_car'
);

create type public.fleet_vehicle_status as enum (
  'available',
  'reserved',
  'loaned',
  'in_use',
  'maintenance',
  'repair',
  'retired_planned',
  'retired'
);

create table public.sales_departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order int not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  sales_department_id uuid references public.sales_departments(id),
  name text not null unique,
  sort_order int not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role public.tjos_role not null default 'sales_staff',
  sales_department_id uuid references public.sales_departments(id),
  store_id uuid references public.stores(id),
  position text,
  employee_rank text,
  phone text,
  google_calendar_id text,
  google_chat_webhook_url text,
  line_works_user_id text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_department_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  sales_department_id uuid not null references public.sales_departments(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, sales_department_id)
);

create table public.user_store_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, store_id)
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users(id),
  actor_name text,
  actor_email text,
  action public.audit_action not null,
  module_name text not null,
  target_table text not null,
  target_record_id uuid,
  target_key text,
  field_name text,
  before_data jsonb,
  after_data jsonb,
  import_id uuid,
  ip_address inet,
  user_agent text,
  created_at timestamptz not null default now()
);

create table public.files (
  id uuid primary key default gen_random_uuid(),
  bucket_name text not null,
  object_path text not null,
  file_name text not null,
  content_type text,
  size_bytes bigint,
  uploaded_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  unique (bucket_name, object_path)
);

create table public.file_links (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.files(id) on delete cascade,
  module_name text not null,
  target_table text not null,
  target_record_id uuid not null,
  link_type text,
  memo text,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  module_name text not null,
  notification_type text not null,
  title text not null,
  body text not null,
  severity public.alert_severity not null default 'info',
  target_user_id uuid references public.users(id),
  target_sales_department_id uuid references public.sales_departments(id),
  target_store_id uuid references public.stores(id),
  target_table text,
  target_record_id uuid,
  scheduled_at timestamptz,
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid references public.notifications(id) on delete set null,
  channel text not null,
  recipient text not null,
  status text not null,
  response jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.notification_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  module_name text not null,
  channel text not null,
  enabled boolean not null default true,
  destination text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, module_name, channel)
);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  chassis_number text not null unique,
  normalized_chassis_number text generated always as (upper(translate(coalesce(chassis_number, ''), ' -　－ーｰ−', ''))) stored,
  vehicle_code text,
  sales_department_id uuid references public.sales_departments(id),
  store_id uuid references public.stores(id),
  purchase_staff_id uuid references public.users(id),
  purchase_staff_name text,
  approver_id uuid references public.users(id),
  approver_name text,
  customer_name text,
  purchase_type text,
  car_name text,
  grade text,
  model_year text,
  registration_number text,
  displacement numeric(10, 0),
  transmission text,
  inspection_expiry_date date,
  mileage numeric(12, 0),
  body_color text,
  exterior_score text,
  interior_score text,
  internal_sales_route_code text,
  internal_sales_route_label text,
  display_sales_store_name text,
  customer_area text,
  contract_amount numeric(14, 0),
  purchase_date date,
  purchase_contract_date date,
  source_system text,
  source_sheet text,
  source_row_number int,
  raw_data jsonb not null default '{}'::jsonb,
  last_updated_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vehicle_progress (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null unique references public.vehicles(id) on delete cascade,
  transaction_status public.vehicle_transaction_status not null default 'not_started',
  receiving_status public.progress_status not null default 'not_started',
  document_status public.progress_status not null default 'not_started',
  payment_status public.progress_status not null default 'not_started',
  name_change_status public.progress_status not null default 'not_started',
  ownership_release_status public.progress_status not null default 'not_started',
  expected_receiving_date date,
  received_date date,
  receiving_method text,
  storage_store_id uuid references public.stores(id),
  storage_location text,
  transport_request_status text,
  transport_confirm_status text,
  receiving_checked_by uuid references public.users(id),
  receiving_memo text,
  document_expected_arrival_date date,
  document_due_date date,
  document_received_date date,
  missing_documents text,
  document_defect text,
  app_field_missing boolean not null default false,
  name_change_due_date date,
  ownership_release_due_date date,
  document_checked_by uuid references public.users(id),
  document_memo text,
  payment_due_date date,
  payment_date date,
  payment_request_status text,
  expense_checked boolean not null default false,
  assessment_difference_required boolean not null default false,
  payment_checked_by uuid references public.users(id),
  payment_memo text,
  last_status_calculated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.assessments (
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

create table public.vehicle_registration_numbers (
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

create table public.vehicle_required_documents (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  document_name text not null,
  is_required boolean not null default true,
  received_at date,
  status public.progress_status not null default 'waiting',
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vehicle_id, document_name)
);

create table public.vehicle_document_logs (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  document_id uuid references public.vehicle_required_documents(id) on delete set null,
  actor_id uuid references public.users(id),
  action text not null,
  memo text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create table public.vehicle_status_logs (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  actor_id uuid references public.users(id),
  status_field text not null,
  from_status text,
  to_status text,
  reason text,
  created_at timestamptz not null default now()
);

create table public.vehicle_alerts (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  alert_type text not null,
  severity public.alert_severity not null,
  title text not null,
  body text not null,
  due_date date,
  assigned_user_id uuid references public.users(id),
  sales_department_id uuid references public.sales_departments(id),
  store_id uuid references public.stores(id),
  is_active boolean not null default true,
  resolved_at timestamptz,
  auto_resolved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vehicle_id, alert_type, due_date)
);

create table public.vehicle_csv_mappings (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  csv_header text not null,
  target_table text not null,
  target_column text not null,
  transform_rule text,
  required boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_name, csv_header, target_table, target_column)
);

create table public.vehicle_imports (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  file_name text not null,
  storage_file_id uuid references public.files(id),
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

create table public.vehicle_import_rows (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references public.vehicle_imports(id) on delete cascade,
  row_number int not null,
  chassis_number text,
  status public.import_row_status not null default 'pending',
  raw_data jsonb not null,
  mapped_data jsonb not null default '{}'::jsonb,
  before_data jsonb,
  after_data jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  unique (import_id, row_number)
);

create table public.delivery_applications (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid references public.vehicles(id) on delete set null,
  sales_vehicle_chassis_number text,
  applicant_id uuid references public.users(id),
  sales_department_id uuid references public.sales_departments(id),
  store_id uuid references public.stores(id),
  status public.delivery_application_status not null default 'draft',
  desired_delivery_date date,
  customer_name text,
  car_name text,
  sale_price numeric(14, 0),
  payment_completed boolean not null default false,
  expense_checked boolean not null default false,
  name_change_completed boolean not null default false,
  maintenance_completed boolean not null default false,
  document_completed boolean not null default false,
  ownership_release_completed boolean not null default false,
  warranty_checked boolean not null default false,
  accessory_checked boolean not null default false,
  missing_requirements jsonb not null default '[]'::jsonb,
  submitted_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references public.users(id),
  returned_at timestamptz,
  returned_reason text,
  completed_at timestamptz,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.delivery_application_checks (
  id uuid primary key default gen_random_uuid(),
  delivery_application_id uuid not null references public.delivery_applications(id) on delete cascade,
  check_key text not null,
  label text not null,
  required boolean not null default true,
  checked boolean not null default false,
  checked_by uuid references public.users(id),
  checked_at timestamptz,
  memo text,
  unique (delivery_application_id, check_key)
);

create table public.delivery_approval_logs (
  id uuid primary key default gen_random_uuid(),
  delivery_application_id uuid not null references public.delivery_applications(id) on delete cascade,
  actor_id uuid references public.users(id),
  action public.audit_action not null,
  from_status public.delivery_application_status,
  to_status public.delivery_application_status,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.delivery_application_comments (
  id uuid primary key default gen_random_uuid(),
  delivery_application_id uuid not null references public.delivery_applications(id) on delete cascade,
  actor_id uuid references public.users(id),
  comment text not null,
  created_at timestamptz not null default now()
);

create table public.delivery_required_items (
  id uuid primary key default gen_random_uuid(),
  check_key text not null unique,
  label text not null,
  module_name text not null default 'delivery',
  required boolean not null default true,
  sort_order int not null default 100,
  is_active boolean not null default true
);

create table public.fleet_vehicles (
  id uuid primary key default gen_random_uuid(),
  vehicle_type public.fleet_vehicle_type not null,
  status public.fleet_vehicle_status not null default 'available',
  chassis_number text not null unique,
  car_name text,
  grade text,
  model_year text,
  registration_number text,
  purchase_contract_date date,
  storage_store_id uuid references public.stores(id),
  sales_department_id uuid references public.sales_departments(id),
  current_user_id uuid references public.users(id),
  current_customer_name text,
  inspection_due_date date,
  insurance_due_date date,
  maintenance_due_date date,
  etc_card_number text,
  fuel_card_number text,
  memo text,
  google_calendar_event_id text,
  last_updated_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.loaner_reservations (
  id uuid primary key default gen_random_uuid(),
  fleet_vehicle_id uuid not null references public.fleet_vehicles(id) on delete cascade,
  status text not null default 'reserved',
  customer_name text,
  loan_start_at timestamptz not null,
  expected_return_at timestamptz not null,
  actual_return_at timestamptz,
  loan_staff_id uuid references public.users(id),
  return_checked_by uuid references public.users(id),
  store_id uuid references public.stores(id),
  sales_department_id uuid references public.sales_departments(id),
  google_calendar_event_id text,
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint loaner_reservation_valid_range check (expected_return_at > loan_start_at)
);

create table public.loaner_return_logs (
  id uuid primary key default gen_random_uuid(),
  loaner_reservation_id uuid not null references public.loaner_reservations(id) on delete cascade,
  actor_id uuid references public.users(id),
  returned_at timestamptz not null default now(),
  condition_memo text,
  fuel_memo text,
  damage_memo text,
  created_at timestamptz not null default now()
);

create table public.fleet_calendar_events (
  id uuid primary key default gen_random_uuid(),
  fleet_vehicle_id uuid references public.fleet_vehicles(id) on delete cascade,
  loaner_reservation_id uuid references public.loaner_reservations(id) on delete cascade,
  provider text not null default 'google_calendar',
  event_id text not null,
  status text not null default 'active',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.fleet_notifications (
  id uuid primary key default gen_random_uuid(),
  fleet_vehicle_id uuid references public.fleet_vehicles(id) on delete cascade,
  loaner_reservation_id uuid references public.loaner_reservations(id) on delete cascade,
  notification_id uuid references public.notifications(id) on delete set null,
  notification_type text not null,
  due_at timestamptz,
  sent_at timestamptz,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table public.fleet_maintenance_logs (
  id uuid primary key default gen_random_uuid(),
  fleet_vehicle_id uuid not null references public.fleet_vehicles(id) on delete cascade,
  maintenance_type text not null,
  started_at date,
  completed_at date,
  cost numeric(14, 0),
  vendor text,
  memo text,
  created_by uuid references public.users(id),
  created_at timestamptz not null default now()
);

create table public.fleet_accident_logs (
  id uuid primary key default gen_random_uuid(),
  fleet_vehicle_id uuid not null references public.fleet_vehicles(id) on delete cascade,
  occurred_at date not null,
  driver_name text,
  summary text not null,
  repair_cost numeric(14, 0),
  status text not null default 'open',
  created_by uuid references public.users(id),
  created_at timestamptz not null default now()
);

create table public.fleet_cards (
  id uuid primary key default gen_random_uuid(),
  card_type text not null,
  card_number text not null unique,
  fleet_vehicle_id uuid references public.fleet_vehicles(id) on delete set null,
  assigned_user_id uuid references public.users(id) on delete set null,
  status text not null default 'active',
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.appraisal_reservations (
  id uuid primary key default gen_random_uuid(),
  reservation_at timestamptz not null,
  customer_name text not null,
  phone text,
  address text,
  car_name text,
  chassis_number text,
  reservation_staff_id uuid references public.users(id),
  appraisal_staff_id uuid references public.users(id),
  store_id uuid references public.stores(id),
  sales_department_id uuid references public.sales_departments(id),
  notes text,
  google_maps_url text,
  calendar_event_id text,
  status text not null default 'reserved',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reservation_calendar_events (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.appraisal_reservations(id) on delete cascade,
  provider text not null default 'google_calendar',
  event_id text not null,
  status text not null default 'active',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reservation_notifications (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.appraisal_reservations(id) on delete cascade,
  notification_id uuid references public.notifications(id) on delete set null,
  notification_type text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table public.reservation_logs (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.appraisal_reservations(id) on delete cascade,
  actor_id uuid references public.users(id),
  action text not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create table public.applicants (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  email text,
  source text,
  status text not null default 'new',
  desired_store_id uuid references public.stores(id),
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  employee_number text unique,
  full_name text not null,
  sales_department_id uuid references public.sales_departments(id),
  store_id uuid references public.stores(id),
  position text,
  employee_rank text,
  joined_on date,
  left_on date,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.employee_assets (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid references public.employees(id) on delete cascade,
  asset_type text not null,
  asset_name text not null,
  serial_number text,
  issued_at date,
  returned_at date,
  status text not null default 'issued',
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index vehicles_normalized_chassis_idx on public.vehicles (normalized_chassis_number);
create index vehicles_scope_idx on public.vehicles (sales_department_id, store_id, purchase_staff_id);
create index vehicles_route_idx on public.vehicles (internal_sales_route_code, display_sales_store_name);
create index vehicles_search_idx on public.vehicles using gin (
  to_tsvector('simple',
    coalesce(chassis_number, '') || ' ' ||
    coalesce(registration_number, '') || ' ' ||
    coalesce(customer_name, '') || ' ' ||
    coalesce(car_name, '') || ' ' ||
    coalesce(purchase_staff_name, '')
  )
);
create index vehicle_progress_status_idx on public.vehicle_progress (transaction_status, receiving_status, document_status, payment_status);
create index vehicle_progress_dates_idx on public.vehicle_progress (expected_receiving_date, document_due_date, payment_due_date, name_change_due_date, ownership_release_due_date);
create index assessments_vehicle_idx on public.assessments (vehicle_id, assessment_date desc);
create index assessments_chassis_idx on public.assessments (chassis_number_normalized);
create index assessments_scope_idx on public.assessments (sales_department_id, store_id, buyer_name);
create index vehicle_registration_numbers_vehicle_idx on public.vehicle_registration_numbers (vehicle_id);
create index vehicle_registration_numbers_search_idx on public.vehicle_registration_numbers (registration_number);
create index vehicle_alerts_active_idx on public.vehicle_alerts (is_active, severity, due_date);
create index vehicle_alerts_scope_idx on public.vehicle_alerts (sales_department_id, store_id, assigned_user_id);
create index delivery_applications_status_idx on public.delivery_applications (status, sales_department_id, store_id, applicant_id);
create index fleet_vehicles_status_idx on public.fleet_vehicles (vehicle_type, status, sales_department_id, storage_store_id);
create index loaner_reservations_range_idx on public.loaner_reservations (fleet_vehicle_id, loan_start_at, expected_return_at, status);
create index notifications_target_idx on public.notifications (target_user_id, target_sales_department_id, target_store_id, read_at);
create index audit_logs_target_idx on public.audit_logs (target_table, target_record_id, created_at desc);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.current_tjos_user()
returns public.users
language sql
security definer
set search_path = public
stable
as $$
  select * from public.users where id = auth.uid() and is_active = true limit 1;
$$;

create or replace function public.can_view_tjos_scope(row_department_id uuid, row_store_id uuid, row_user_id uuid default null, row_staff_name text default null)
returns boolean
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  u public.users;
begin
  select * into u from public.users where id = auth.uid() and is_active = true;
  if u.id is null then
    return false;
  end if;

  if u.role in ('admin', 'headquarters', 'office', 'accounting') then
    return true;
  end if;

  if u.role = 'sales_manager' and (
    row_department_id = u.sales_department_id
    or exists (
      select 1 from public.user_department_assignments uda
      where uda.user_id = u.id and uda.sales_department_id = row_department_id
    )
  ) then
    return true;
  end if;

  if u.role = 'store_manager' and (
    row_store_id = u.store_id
    or exists (
      select 1 from public.user_store_assignments usa
      where usa.user_id = u.id and usa.store_id = row_store_id
    )
  ) then
    return true;
  end if;

  if u.role = 'sales_staff' and (row_user_id = u.id or row_staff_name = u.full_name) then
    return true;
  end if;

  return false;
end;
$$;

create or replace function public.can_edit_vehicle_progress(vehicle_row_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  u public.users;
  v public.vehicles;
begin
  select * into u from public.users where id = auth.uid() and is_active = true;
  select * into v from public.vehicles where id = vehicle_row_id;
  if u.id is null or v.id is null then
    return false;
  end if;

  if u.role in ('admin', 'headquarters') then
    return true;
  end if;

  if u.role in ('office') then
    return true;
  end if;

  if u.role = 'accounting' then
    return true;
  end if;

  if u.role in ('sales_manager', 'store_manager') then
    return public.can_view_tjos_scope(v.sales_department_id, v.store_id, v.purchase_staff_id, v.purchase_staff_name);
  end if;

  return false;
end;
$$;

create trigger sales_departments_touch before update on public.sales_departments for each row execute function public.touch_updated_at();
create trigger stores_touch before update on public.stores for each row execute function public.touch_updated_at();
create trigger users_touch before update on public.users for each row execute function public.touch_updated_at();
create trigger notification_settings_touch before update on public.notification_settings for each row execute function public.touch_updated_at();
create trigger vehicles_touch before update on public.vehicles for each row execute function public.touch_updated_at();
create trigger vehicle_progress_touch before update on public.vehicle_progress for each row execute function public.touch_updated_at();
create trigger assessments_touch before update on public.assessments for each row execute function public.touch_updated_at();
create trigger vehicle_registration_numbers_touch before update on public.vehicle_registration_numbers for each row execute function public.touch_updated_at();
create trigger vehicle_required_documents_touch before update on public.vehicle_required_documents for each row execute function public.touch_updated_at();
create trigger vehicle_csv_mappings_touch before update on public.vehicle_csv_mappings for each row execute function public.touch_updated_at();
create trigger vehicle_alerts_touch before update on public.vehicle_alerts for each row execute function public.touch_updated_at();
create trigger delivery_applications_touch before update on public.delivery_applications for each row execute function public.touch_updated_at();
create trigger fleet_vehicles_touch before update on public.fleet_vehicles for each row execute function public.touch_updated_at();
create trigger loaner_reservations_touch before update on public.loaner_reservations for each row execute function public.touch_updated_at();
create trigger fleet_calendar_events_touch before update on public.fleet_calendar_events for each row execute function public.touch_updated_at();
create trigger fleet_cards_touch before update on public.fleet_cards for each row execute function public.touch_updated_at();
create trigger appraisal_reservations_touch before update on public.appraisal_reservations for each row execute function public.touch_updated_at();
create trigger reservation_calendar_events_touch before update on public.reservation_calendar_events for each row execute function public.touch_updated_at();
create trigger applicants_touch before update on public.applicants for each row execute function public.touch_updated_at();
create trigger employees_touch before update on public.employees for each row execute function public.touch_updated_at();
create trigger employee_assets_touch before update on public.employee_assets for each row execute function public.touch_updated_at();

alter table public.sales_departments enable row level security;
alter table public.stores enable row level security;
alter table public.users enable row level security;
alter table public.user_department_assignments enable row level security;
alter table public.user_store_assignments enable row level security;
alter table public.audit_logs enable row level security;
alter table public.files enable row level security;
alter table public.file_links enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_logs enable row level security;
alter table public.notification_settings enable row level security;
alter table public.vehicles enable row level security;
alter table public.vehicle_progress enable row level security;
alter table public.assessments enable row level security;
alter table public.vehicle_registration_numbers enable row level security;
alter table public.vehicle_required_documents enable row level security;
alter table public.vehicle_document_logs enable row level security;
alter table public.vehicle_status_logs enable row level security;
alter table public.vehicle_alerts enable row level security;
alter table public.vehicle_csv_mappings enable row level security;
alter table public.vehicle_imports enable row level security;
alter table public.vehicle_import_rows enable row level security;
alter table public.delivery_applications enable row level security;
alter table public.delivery_application_checks enable row level security;
alter table public.delivery_approval_logs enable row level security;
alter table public.delivery_application_comments enable row level security;
alter table public.delivery_required_items enable row level security;
alter table public.fleet_vehicles enable row level security;
alter table public.loaner_reservations enable row level security;
alter table public.loaner_return_logs enable row level security;
alter table public.fleet_calendar_events enable row level security;
alter table public.fleet_notifications enable row level security;
alter table public.fleet_maintenance_logs enable row level security;
alter table public.fleet_accident_logs enable row level security;
alter table public.fleet_cards enable row level security;
alter table public.appraisal_reservations enable row level security;
alter table public.reservation_calendar_events enable row level security;
alter table public.reservation_notifications enable row level security;
alter table public.reservation_logs enable row level security;
alter table public.applicants enable row level security;
alter table public.employees enable row level security;
alter table public.employee_assets enable row level security;

create policy "master readable" on public.sales_departments for select using (auth.uid() is not null);
create policy "stores readable" on public.stores for select using (auth.uid() is not null);
create policy "users readable by scope" on public.users for select using (
  id = auth.uid()
  or (select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'hr')
  or public.can_view_tjos_scope(sales_department_id, store_id, id, full_name)
);

create policy "vehicles readable by scope" on public.vehicles
for select using (public.can_view_tjos_scope(sales_department_id, store_id, purchase_staff_id, purchase_staff_name));

create policy "vehicles insert by import/admin" on public.vehicles
for insert with check ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office'));

create policy "vehicles update by authorized" on public.vehicles
for update using ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office'));

create policy "vehicle progress readable" on public.vehicle_progress
for select using (
  exists (
    select 1 from public.vehicles v
    where v.id = vehicle_id
    and public.can_view_tjos_scope(v.sales_department_id, v.store_id, v.purchase_staff_id, v.purchase_staff_name)
  )
);

create policy "vehicle progress update by authorized" on public.vehicle_progress
for update using (public.can_edit_vehicle_progress(vehicle_id));

create policy "vehicle progress insert by authorized" on public.vehicle_progress
for insert with check (public.can_edit_vehicle_progress(vehicle_id));

create policy "assessments readable" on public.assessments
for select using (
  exists (
    select 1 from public.vehicles v
    where v.id = vehicle_id
    and public.can_view_tjos_scope(v.sales_department_id, v.store_id, v.purchase_staff_id, v.purchase_staff_name)
  )
);

create policy "assessments upsert by authorized" on public.assessments
for all using (public.can_edit_vehicle_progress(vehicle_id))
with check (public.can_edit_vehicle_progress(vehicle_id));

create policy "vehicle registration readable" on public.vehicle_registration_numbers
for select using (
  exists (
    select 1 from public.vehicles v
    where v.id = vehicle_id
    and public.can_view_tjos_scope(v.sales_department_id, v.store_id, v.purchase_staff_id, v.purchase_staff_name)
  )
);

create policy "vehicle registration upsert by authorized" on public.vehicle_registration_numbers
for all using (public.can_edit_vehicle_progress(vehicle_id))
with check (public.can_edit_vehicle_progress(vehicle_id));

create policy "vehicle children readable" on public.vehicle_required_documents
for select using (
  exists (
    select 1 from public.vehicles v
    where v.id = vehicle_id
    and public.can_view_tjos_scope(v.sales_department_id, v.store_id, v.purchase_staff_id, v.purchase_staff_name)
  )
);

create policy "vehicle document logs readable" on public.vehicle_document_logs
for select using (
  exists (
    select 1 from public.vehicles v
    where v.id = vehicle_id
    and public.can_view_tjos_scope(v.sales_department_id, v.store_id, v.purchase_staff_id, v.purchase_staff_name)
  )
);

create policy "vehicle status logs readable" on public.vehicle_status_logs
for select using (
  exists (
    select 1 from public.vehicles v
    where v.id = vehicle_id
    and public.can_view_tjos_scope(v.sales_department_id, v.store_id, v.purchase_staff_id, v.purchase_staff_name)
  )
);

create policy "vehicle child logs insert authorized" on public.vehicle_status_logs
for insert with check (public.can_edit_vehicle_progress(vehicle_id));

create policy "vehicle document logs insert authorized" on public.vehicle_document_logs
for insert with check (public.can_edit_vehicle_progress(vehicle_id));

create policy "vehicle alerts readable" on public.vehicle_alerts
for select using (public.can_view_tjos_scope(sales_department_id, store_id, assigned_user_id, null));

create policy "delivery readable by scope" on public.delivery_applications
for select using (public.can_view_tjos_scope(sales_department_id, store_id, applicant_id, null));

create policy "delivery insert own" on public.delivery_applications
for insert with check (applicant_id = auth.uid());

create policy "delivery update approvers" on public.delivery_applications
for update using (
  applicant_id = auth.uid()
  or (select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office')
  or public.can_view_tjos_scope(sales_department_id, store_id, applicant_id, null)
);

create policy "delivery logs readable" on public.delivery_approval_logs
for select using (
  exists (
    select 1 from public.delivery_applications d
    where d.id = delivery_application_id
    and public.can_view_tjos_scope(d.sales_department_id, d.store_id, d.applicant_id, null)
  )
);

create policy "delivery logs insert authenticated" on public.delivery_approval_logs
for insert with check (actor_id = auth.uid() or actor_id is null);

create policy "delivery comments readable" on public.delivery_application_comments
for select using (
  exists (
    select 1 from public.delivery_applications d
    where d.id = delivery_application_id
    and public.can_view_tjos_scope(d.sales_department_id, d.store_id, d.applicant_id, null)
  )
);

create policy "fleet readable by scope" on public.fleet_vehicles
for select using (public.can_view_tjos_scope(sales_department_id, storage_store_id, current_user_id, null));

create policy "loaner readable by scope" on public.loaner_reservations
for select using (public.can_view_tjos_scope(sales_department_id, store_id, loan_staff_id, null));

create policy "loaner insert by authenticated" on public.loaner_reservations
for insert with check (loan_staff_id = auth.uid() or (select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office'));

create policy "fleet update by authorized" on public.fleet_vehicles
for update using (
  (select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office')
  or public.can_view_tjos_scope(sales_department_id, storage_store_id, current_user_id, null)
);

create policy "audit insert authenticated" on public.audit_logs
for insert with check (actor_id = auth.uid());

create policy "audit readable admin" on public.audit_logs
for select using ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters'));

create policy "imports readable admin" on public.vehicle_imports
for select using ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office'));

create policy "imports insert admin" on public.vehicle_imports
for insert with check ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office'));

create policy "import rows readable admin" on public.vehicle_import_rows
for select using (
  exists (
    select 1 from public.vehicle_imports i
    where i.id = import_id
    and (select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office')
  )
);

create policy "csv mappings admin" on public.vehicle_csv_mappings
for all using ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office'))
with check ((select role from public.users where id = auth.uid()) in ('admin', 'headquarters', 'office'));
