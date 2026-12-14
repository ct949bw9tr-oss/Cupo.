-- Llaves para el reporte de ventas en CSV (función sales-report, usada desde Google Sheets).
-- Se guarda solo el hash SHA-256 de la llave. Sin políticas: solo el servidor (service_role) la lee.
create table if not exists public.report_keys (
  event_id uuid primary key references public.events(id) on delete cascade,
  key_hash text not null,
  created_at timestamptz default now()
);
alter table public.report_keys enable row level security;
revoke all on public.report_keys from anon, authenticated;
