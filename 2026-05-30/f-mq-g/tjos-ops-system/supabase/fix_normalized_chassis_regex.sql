drop index if exists public.vehicles_normalized_chassis_idx;

alter table public.vehicles
drop column if exists normalized_chassis_number;

alter table public.vehicles
add column normalized_chassis_number text
generated always as (
  upper(translate(coalesce(chassis_number, ''), ' -　－ーｰ−', ''))
) stored;

create index vehicles_normalized_chassis_idx
on public.vehicles (normalized_chassis_number);
