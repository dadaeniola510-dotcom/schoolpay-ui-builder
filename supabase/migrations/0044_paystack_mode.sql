-- Remember whether a school's payout account was created with a test or live Paystack key.
-- A test subaccount does not exist on the live key, so it must be reconnected after going live.
alter table public.schools add column if not exists paystack_mode text;
update public.schools set paystack_mode = 'test' where paystack_subaccount_code is not null and paystack_mode is null;
