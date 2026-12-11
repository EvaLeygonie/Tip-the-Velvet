-- Security fixes, part 2: artist files.
-- RUN ONLY AFTER the new website code is pushed and live, otherwise artists can't upload.

begin;

-- Outsiders can no longer delete files, or browse the list of them.
-- Direct links to a file keep working, and artists can still upload.
drop policy if exists "Public Delete artist-files" on storage.objects;
drop policy if exists "Public Read artist-files" on storage.objects;
drop policy if exists "Allow public read from artist-files" on storage.objects;
drop policy if exists "Public Upload artist-files" on storage.objects; -- duplicate of the one kept

drop policy if exists "Admins read artist-files" on storage.objects;
create policy "Admins read artist-files" on storage.objects for select to authenticated
  using (bucket_id = 'artist-files');
drop policy if exists "Admins delete artist-files" on storage.objects;
create policy "Admins delete artist-files" on storage.objects for delete to authenticated
  using (bucket_id = 'artist-files');

-- The "images" storage isn't used by the website, so nobody needs to upload to it.
drop policy if exists "Allow public uploads to images" on storage.objects;

commit;
