-- Run in the Supabase SQL editor. Safe to run again.
-- Automatic casting call emails: a switch per event, and where a failed send is noted.
alter table public.events
  add column if not exists casting_mails_auto boolean not null default false;

alter table public.casting_news_mails
  add column if not exists send_error text;

-- "Test the send": the next run sends the opening email to the board address only, then clears this.
alter table public.events
  add column if not exists casting_mails_test boolean not null default false;
