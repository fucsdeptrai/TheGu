begin;

alter table public.try_on_cloud_settings
  add column cloudflare_account text,
  add column cloudflare_model text check (cloudflare_model in ('4b', '9b')),
  add column cloudflare_secret uuid;

create function public.try_on_save_cloudflare(p_account text, p_model text, p_token text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  config public.try_on_cloud_settings;
  secret_id uuid;
begin
  select * into config from public.try_on_cloud_settings where id = 1 for update;
  secret_id := config.cloudflare_secret;
  if p_token is null then
    if secret_id is null or config.cloudflare_account is distinct from p_account then return false; end if;
  elsif secret_id is null then
    secret_id := vault.create_secret(p_token);
  else
    perform vault.update_secret(secret_id, p_token);
  end if;
  update public.try_on_cloud_settings set cloudflare_account = p_account,
    cloudflare_model = p_model, cloudflare_secret = secret_id where id = 1;
  return true;
end;
$$;

create function public.try_on_read_cloudflare()
returns table(account text, token text) language sql security definer set search_path = '' as $$
  select config.cloudflare_account, secret.decrypted_secret
    from public.try_on_cloud_settings config
    join vault.decrypted_secrets secret on secret.id = config.cloudflare_secret where config.id = 1;
$$;

create function public.try_on_claim_cloudflare(p_id uuid, p_owner uuid, p_lease uuid)
returns table(kind text, fields jsonb, slots jsonb) language sql set search_path = '' as $$
  update public.try_on_cloud_jobs job
    set state = 'running', lease = p_lease, lease_until = now() + interval '4 minutes'
    where job.id = p_id and job.owner = p_owner and job.state <> 'done' and job.expires_at > now()
      and (job.lease_until is null or job.lease_until <= now()) and job.fields ? 'cloudflareModel'
    returning job.kind, job.fields, job.slots;
$$;

create or replace function public.try_on_cloud_claim(p_lease uuid) returns jsonb language plpgsql set search_path = '' as $$
declare
  job public.try_on_cloud_jobs;
begin
  update public.try_on_cloud_settings set worker_seen_at = now() where id = 1;
  select * into job from public.try_on_cloud_jobs
    where state <> 'done' and expires_at > now() and (lease_until is null or lease_until <= now())
      and not (fields ? 'cloudflareModel')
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

revoke all on function public.try_on_save_cloudflare(text, text, text), public.try_on_read_cloudflare(),
  public.try_on_claim_cloudflare(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.try_on_save_cloudflare(text, text, text), public.try_on_read_cloudflare(),
  public.try_on_claim_cloudflare(uuid, uuid, uuid) to service_role;

commit;
