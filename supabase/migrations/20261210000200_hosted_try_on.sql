begin;

create table public.try_on_cloud_settings (
  id integer primary key check (id = 1),
  settings jsonb,
  worker_seen_at timestamptz
);
insert into public.try_on_cloud_settings (id) values (1);

create table public.try_on_cloud_jobs (
  id uuid primary key,
  owner uuid not null,
  request_id uuid not null,
  kind text not null check (kind in ('shoe', 'outfit')),
  fields jsonb not null,
  state text not null default 'queued' check (state in ('queued', 'running', 'done')),
  source_id uuid,
  slots jsonb not null default '[]',
  error text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 minutes',
  lease uuid,
  lease_until timestamptz,
  unique (owner, request_id)
);

create index try_on_cloud_queue on public.try_on_cloud_jobs (created_at, id) where state <> 'done';
create index try_on_cloud_owner_active on public.try_on_cloud_jobs (owner) where state <> 'done';
create index try_on_cloud_expiry on public.try_on_cloud_jobs (expires_at);

create table public.try_on_cloud_images (
  job_id uuid not null references public.try_on_cloud_jobs (id) on delete cascade,
  name text not null,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  bytes bytea not null check (octet_length(bytes) between 1 and 4000000),
  primary key (job_id, name)
);

alter table public.try_on_cloud_settings enable row level security;
alter table public.try_on_cloud_jobs enable row level security;
alter table public.try_on_cloud_images enable row level security;
revoke all on public.try_on_cloud_settings, public.try_on_cloud_jobs, public.try_on_cloud_images
  from public, anon, authenticated, service_role;
grant select, update on public.try_on_cloud_settings to service_role;
grant select, insert, update on public.try_on_cloud_jobs, public.try_on_cloud_images to service_role;
grant delete on public.try_on_cloud_images to service_role;

create function public.try_on_cloud_enqueue(
  p_id uuid, p_owner uuid, p_request uuid, p_kind text, p_fields jsonb, p_inputs jsonb
) returns jsonb language plpgsql set search_path = '' as $$
declare
  job public.try_on_cloud_jobs;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 0));
  select * into job from public.try_on_cloud_jobs where owner = p_owner and request_id = p_request;
  if found then
    if job.expires_at <= now() then return '{"status":410,"error":"job_expired"}'; end if;
    return jsonb_build_object('status', 202, 'id', job.id);
  end if;
  if exists (select 1 from public.try_on_cloud_settings where id = 1 and settings->>'enabled' = 'false') then
    return '{"status":503,"error":"unavailable"}';
  end if;
  select * into job from public.try_on_cloud_jobs
    where owner = p_owner and state <> 'done' and expires_at > now() order by created_at limit 1;
  if found then return jsonb_build_object('status', 409, 'id', job.id, 'error', 'active_job'); end if;

  insert into public.try_on_cloud_jobs (id, owner, request_id, kind, fields) values (p_id, p_owner, p_request, p_kind, p_fields);
  insert into public.try_on_cloud_images (job_id, name, mime, bytes)
    select p_id, input.name, input.mime, decode(input.data, 'base64')
    from jsonb_to_recordset(p_inputs) input(name text, mime text, data text);
  return jsonb_build_object('status', 202, 'id', p_id);
end;
$$;

create function public.try_on_cloud_claim(p_lease uuid) returns jsonb language plpgsql set search_path = '' as $$
declare
  job public.try_on_cloud_jobs;
begin
  update public.try_on_cloud_settings set worker_seen_at = now() where id = 1;
  select * into job from public.try_on_cloud_jobs
    where state <> 'done' and expires_at > now() and (lease_until is null or lease_until <= now())
    order by created_at, id limit 1 for update skip locked;
  if not found then return null; end if;

  update public.try_on_cloud_jobs
    set state = 'running', lease = p_lease, lease_until = now() + interval '90 seconds',
      expires_at = least(created_at + interval '1 hour', greatest(expires_at, now() + interval '15 minutes'))
    where id = job.id;
  return jsonb_build_object('id', job.id, 'owner', job.owner, 'requestId', job.request_id,
    'kind', job.kind, 'fields', job.fields, 'lease', p_lease,
    'inputs', (select jsonb_agg(name) from public.try_on_cloud_images where job_id = job.id and name like 'input-%'));
end;
$$;

create function public.try_on_cloud_update(p_id uuid, p_lease uuid, p_source uuid, p_slots jsonb, p_done boolean, p_expires_at timestamptz, p_error text)
returns boolean language plpgsql set search_path = '' as $$
begin
  update public.try_on_cloud_settings set worker_seen_at = now() where id = 1;
  update public.try_on_cloud_jobs
    set slots = p_slots, state = case when p_done then 'done' else 'running' end, error = p_error, source_id = coalesce(source_id, p_source),
      lease_until = case when p_done then null else now() + interval '90 seconds' end,
      lease = case when p_done then null else p_lease end,
      expires_at = case when p_done then least(now() + interval '1 hour', coalesce(p_expires_at, now() + interval '1 hour'))
        else expires_at end
    where id = p_id and lease = p_lease and state = 'running' and expires_at > now()
      and (source_id is null or p_source is null or source_id = p_source);
  if not found then return false; end if;
  if p_done then delete from public.try_on_cloud_images where job_id = p_id and name like 'input-%'; end if;
  return true;
end;
$$;

create function public.try_on_cloud_save_image(p_id uuid, p_lease uuid, p_name text, p_bytes text)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform from public.try_on_cloud_jobs where id = p_id and lease = p_lease and state = 'running' and expires_at > now() for update;
  if not found then return false; end if;
  insert into public.try_on_cloud_images (job_id, name, mime, bytes)
    values (p_id, p_name, 'image/webp', decode(p_bytes, 'base64'))
    on conflict (job_id, name) do update set bytes = excluded.bytes;
  return true;
end;
$$;

revoke all on function public.try_on_cloud_enqueue(uuid, uuid, uuid, text, jsonb, jsonb), public.try_on_cloud_claim(uuid),
  public.try_on_cloud_update(uuid, uuid, uuid, jsonb, boolean, timestamptz, text),
  public.try_on_cloud_save_image(uuid, uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.try_on_cloud_enqueue(uuid, uuid, uuid, text, jsonb, jsonb), public.try_on_cloud_claim(uuid),
  public.try_on_cloud_update(uuid, uuid, uuid, jsonb, boolean, timestamptz, text),
  public.try_on_cloud_save_image(uuid, uuid, text, text) to service_role;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('thegu-purge-expired-try-on', '* * * * *', $cleanup$
  delete from public.try_on_cloud_images i using (
    select id from public.try_on_cloud_jobs where expires_at <= now() for update skip locked
  ) expired where i.job_id = expired.id;
  delete from public.try_on_cloud_jobs where expires_at < now() - interval '1 day';
$cleanup$);

commit;
