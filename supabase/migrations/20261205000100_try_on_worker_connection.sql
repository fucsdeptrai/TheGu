begin;

create table if not exists public.try_on_worker_connection (
  id integer primary key check (id = 1),
  origin text not null check (length(origin) <= 300),
  token text not null check (length(token) between 32 and 256)
);

alter table public.try_on_worker_connection enable row level security;
revoke all on public.try_on_worker_connection from public, anon, authenticated, service_role;
grant select, insert, update on public.try_on_worker_connection to service_role;

commit;
