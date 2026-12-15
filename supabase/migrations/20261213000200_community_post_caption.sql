begin;

alter table public.community_posts
  add column caption text check (char_length(caption) between 1 and 300);

create or replace function public.community_feed() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'posts', coalesce(jsonb_agg(jsonb_build_object('id', id, 'shoeId', shoe_id, 'authorName', author_name,
      'createdAt', created_at, 'imageColor', image_color, 'caption', caption) order by created_at desc, id desc)
      filter (where job_id is not null and not removed), '[]'),
    'hiddenSampleIds', coalesce(jsonb_agg(id) filter (where job_id is null and removed), '[]')
  ) from public.community_posts;
$$;

commit;
