-- Review media is uploaded only by the server (/api/reviews/media, service_role) after
-- MIME/size/rate-limit checks. The old dashboard policies let anyone with the public key
-- upload arbitrary files directly and list every object. Public object URLs keep working
-- because the bucket itself stays public.
set local lock_timeout = '5s';
drop policy if exists "Allow public uploads 1qk4ih9_0" on storage.objects;
drop policy if exists "Allow public uploads 1qk4ih9_1" on storage.objects;
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/ogg']
 where id = 'review-images';
