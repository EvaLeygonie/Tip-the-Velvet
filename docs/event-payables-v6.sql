-- Run in the Supabase SQL editor after docs/event-payables-v5.sql. Safe to run again.
--
-- The website keeps no bank details. The account column becomes the name of the person paid,
-- which is what's needed to track the 999 kr limit for personal payments. Anything typed in
-- the old field is cleared, so an account number can't live on as a "name".
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'event_payables' and column_name = 'payment_account'
  ) then
    update public.event_payables set payment_account = null where payment_account is not null;
    alter table public.event_payables rename column payment_account to paid_to;
  end if;
end $$;
