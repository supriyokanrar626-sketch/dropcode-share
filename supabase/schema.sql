-- DropCode — Supabase schema (Postgres)
-- Run this whole file once in Supabase Dashboard → SQL Editor → New query.
--
-- The backend only talks to Supabase with the service_role / secret key.
-- Row Level Security is enabled with no public policies, so the anon and
-- authenticated keys cannot read or write these tables at all.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.shares (
  code text primary key,
  type text not null check (type in ('text', 'file')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  expiry_minutes integer not null,
  max_views integer not null default 0 check (max_views in (0, 1, 5)),
  burn_after_read boolean not null default false,
  view_count integer not null default 0 check (view_count >= 0),
  blocked boolean not null default false,
  blocked_at timestamptz,
  uploaded boolean not null default true,
  text_content text,
  original_name text,
  stored_name text,
  mime text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  password_salt text,
  password_hash text,
  creator_token_hash text not null,
  access_tokens jsonb not null default '[]'::jsonb,
  constraint shares_payload_check check (
    (
      type = 'text'
      and text_content is not null
      and stored_name is null
      and original_name is null
      and mime is null
      and size_bytes is null
    )
    or
    (
      type = 'file'
      and text_content is null
      and original_name is not null
      and stored_name is not null
      and mime is not null
      and size_bytes is not null
    )
  )
);

create index if not exists shares_expires_at_idx on public.shares (expires_at);
create index if not exists shares_blocked_idx on public.shares (blocked_at) where blocked = true;

alter table public.shares enable row level security;

create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  count integer not null default 0
);

alter table public.rate_limits enable row level security;

-- ---------------------------------------------------------------------------
-- RPC: consume_rate_limit
-- Atomically counts one attempt for p_key inside a fixed window.
-- Returns (allowed, retry_after) where retry_after is in seconds.
-- ---------------------------------------------------------------------------
create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table (allowed boolean, retry_after integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_window_start timestamptz;
  v_count integer;
begin
  insert into public.rate_limits as rl (key, window_start, count)
  values (p_key, v_now, 1)
  on conflict (key) do update
    set count = case
          when rl.window_start <= v_now - make_interval(secs => p_window_seconds) then 1
          else rl.count + 1
        end,
        window_start = case
          when rl.window_start <= v_now - make_interval(secs => p_window_seconds) then v_now
          else rl.window_start
        end
  returning rl.window_start, rl.count into v_window_start, v_count;

  allowed := v_count <= p_limit;
  retry_after := greatest(
    1,
    ceil(extract(epoch from (v_window_start + make_interval(secs => p_window_seconds) - v_now)))
  )::integer;
  return next;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: open_share
-- Atomically opens a share: checks expiry/limits, increments the view count,
-- stores the hashed download token for file shares, and deletes text shares
-- that reached their view limit. Returns a JSON object with status
-- 'ok' | 'not_found' | 'expired' | 'blocked'.
-- ---------------------------------------------------------------------------
create or replace function public.open_share(
  p_code text,
  p_access_token_hash text default null,
  p_access_token_expires_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_share public.shares%rowtype;
  v_new_count integer;
  v_reached boolean;
  v_tokens jsonb;
begin
  select * into v_share
    from public.shares s
   where s.code = p_code
   for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_share.expires_at <= v_now then
    return jsonb_build_object('status', 'expired');
  end if;

  if v_share.type = 'file' and not v_share.uploaded then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_share.type = 'file' and (
    v_share.blocked
    or (v_share.max_views > 0 and v_share.view_count >= v_share.max_views)
  ) then
    return jsonb_build_object('status', 'blocked');
  end if;

  v_new_count := v_share.view_count + 1;
  v_reached := v_share.max_views > 0 and v_new_count >= v_share.max_views;

  if v_share.type = 'file' then
    -- Keep only unexpired tokens, then add the new one for this open.
    select coalesce(jsonb_agg(token_entry), '[]'::jsonb)
      into v_tokens
      from jsonb_array_elements(coalesce(v_share.access_tokens, '[]'::jsonb)) as token_rows(token_entry)
     where (token_entry ->> 'expiresAt')::timestamptz > v_now;

    if p_access_token_hash is not null then
      v_tokens := v_tokens || jsonb_build_array(
        jsonb_build_object(
          'tokenHash', p_access_token_hash,
          'expiresAt', coalesce(p_access_token_expires_at, v_now + interval '10 minutes')
        )
      );
    end if;
  else
    v_tokens := coalesce(v_share.access_tokens, '[]'::jsonb);
  end if;

  if v_share.type = 'text' and v_reached then
    delete from public.shares where code = v_share.code;
  else
    update public.shares
       set view_count = v_new_count,
           access_tokens = v_tokens,
           blocked = case
             when v_share.type = 'file' and v_reached then true
             else v_share.blocked
           end,
           blocked_at = case
             when v_share.type = 'file' and v_reached then v_now
             else v_share.blocked_at
           end
     where code = v_share.code;
  end if;

  return jsonb_build_object(
    'status', 'ok',
    'code', v_share.code,
    'type', v_share.type,
    'text', case when v_share.type = 'text' then v_share.text_content else null end,
    'fileName', v_share.original_name,
    'fileSize', v_share.size_bytes,
    'fileMime', v_share.mime,
    'viewCount', v_new_count,
    'maxViews', v_share.max_views,
    'burnAfterRead', v_share.burn_after_read,
    'expiresAt', v_share.expires_at,
    'deleted', (v_share.type = 'text' and v_reached)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: cleanup_candidates
-- Returns shares that are safe to delete: expired shares, blocked file shares
-- whose download tokens have expired (10 minutes after the last view), and
-- abandoned pending uploads.
-- ---------------------------------------------------------------------------
create or replace function public.cleanup_candidates(p_limit integer default 100)
returns setof public.shares
language sql
security definer
set search_path = public
as $$
  select *
    from public.shares
   where expires_at <= now()
      or (
        type = 'file'
        and blocked = true
        and blocked_at is not null
        and blocked_at <= now() - interval '10 minutes'
      )
      or (
        type = 'file'
        and uploaded = false
        and created_at <= now() - interval '2 hours'
      )
   order by expires_at asc
   limit greatest(1, least(coalesce(p_limit, 100), 500));
$$;

-- ---------------------------------------------------------------------------
-- Permissions: only the backend (service_role) may call these functions.
-- ---------------------------------------------------------------------------
revoke all on function public.consume_rate_limit(text, integer, integer) from public;
revoke all on function public.open_share(text, text, timestamptz) from public;
revoke all on function public.cleanup_candidates(integer) from public;

revoke all on table public.shares from public;
revoke all on table public.rate_limits from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.shares from anon;
    revoke all on table public.rate_limits from anon;
    revoke all on function public.consume_rate_limit(text, integer, integer) from anon;
    revoke all on function public.open_share(text, text, timestamptz) from anon;
    revoke all on function public.cleanup_candidates(integer) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on table public.shares from authenticated;
    revoke all on table public.rate_limits from authenticated;
    revoke all on function public.consume_rate_limit(text, integer, integer) from authenticated;
    revoke all on function public.open_share(text, text, timestamptz) from authenticated;
    revoke all on function public.cleanup_candidates(integer) from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on table public.shares to service_role;
    grant select, insert, update, delete on table public.rate_limits to service_role;
    grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;
    grant execute on function public.open_share(text, text, timestamptz) to service_role;
    grant execute on function public.cleanup_candidates(integer) to service_role;
  end if;
end;
$$;

-- Ask PostgREST to pick up the new tables and functions immediately.
notify pgrst, 'reload schema';
