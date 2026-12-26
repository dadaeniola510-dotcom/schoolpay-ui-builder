-- Platform bank-transfer option for schools paying the licence / management fee.
-- Off by default: schools then only see Paystack. Read/written by the service role only.
create table if not exists public.platform_payment_settings (
  id int primary key default 1 check (id = 1),
  transfer_enabled boolean not null default false,
  bank_name text,
  account_number text,
  account_name text,
  instructions text,
  updated_at timestamptz not null default now()
);
insert into public.platform_payment_settings (id) values (1) on conflict do nothing;
alter table public.platform_payment_settings enable row level security;
