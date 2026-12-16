-- The casting call emails sent from the website (opens / one week left / closed): the board's
-- edited text, and who has already got each one so nobody gets it twice.
create table if not exists public.casting_news_mails (
  event_id uuid not null references public.events (id) on delete cascade,
  kind text not null check (kind in ('open', 'reminder', 'closed')),
  subject_sv text,
  subject_eng text,
  body_sv text,
  body_eng text,
  sent_at timestamptz,
  -- SHA-256 of each recipient's address, so the list itself isn't stored here
  sent_hashes text[] not null default '{}',
  primary key (event_id, kind)
);

alter table public.casting_news_mails enable row level security;
revoke all on public.casting_news_mails from anon;

drop policy if exists "Authenticated manage casting news" on public.casting_news_mails;
create policy "Authenticated manage casting news" on public.casting_news_mails for all to authenticated
  using (true) with check (true);

drop policy if exists "Only listed admins" on public.casting_news_mails;
create policy "Only listed admins" on public.casting_news_mails as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
