begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('account-avatars', 'account-avatars', false, 524288, array['image/webp']);

create policy "Read own account avatar"
on storage.objects for select to authenticated
using (bucket_id = 'account-avatars' and name = ((select auth.uid())::text || '/avatar.webp'));

create policy "Create own account avatar"
on storage.objects for insert to authenticated
with check (bucket_id = 'account-avatars' and name = ((select auth.uid())::text || '/avatar.webp'));

create policy "Replace own account avatar"
on storage.objects for update to authenticated
using (bucket_id = 'account-avatars' and name = ((select auth.uid())::text || '/avatar.webp'))
with check (bucket_id = 'account-avatars' and name = ((select auth.uid())::text || '/avatar.webp'));

commit;
