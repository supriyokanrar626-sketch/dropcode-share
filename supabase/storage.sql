-- DropCode — Supabase Storage bucket
-- Run this once after schema.sql (or create the bucket manually:
-- Storage → New bucket → name "dropcode-uploads", Public: off, file size limit: 50 MB).
-- The bucket is private; browsers only receive short-lived signed upload URLs,
-- and downloads always go through the backend's access-token check.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dropcode-uploads', 'dropcode-uploads', false, 52428800, null)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit;
