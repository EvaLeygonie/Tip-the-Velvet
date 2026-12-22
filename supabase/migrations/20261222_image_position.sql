-- Where the archive card crops the event image: 0 = show the top, 50 = middle (the old
-- behaviour), 100 = show the bottom. Set by dragging the image on the event page (admin).
alter table public.events
  add column if not exists image_position_y smallint not null default 50
  check (image_position_y between 0 and 100);

alter table public.old_events
  add column if not exists image_position_y smallint not null default 50
  check (image_position_y between 0 and 100);
