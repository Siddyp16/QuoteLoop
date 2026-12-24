-- QuoteLoop, PostgreSQL 15+. Run as the Supabase migration owner.
-- Keep privileged routines out of PostgREST's exposed schemas.
create schema quoteloop_private;
revoke all on schema quoteloop_private from public, anon, authenticated, service_role;

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  version integer not null default 0 check (version >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- There is one owner and one workspace per account. Compute membership from the
-- owner relationship so these two representations cannot get out of sync.
create view public.workspace_memberships with (security_invoker = true) as
  select id as workspace_id, owner_id as user_id, 'owner'::text as role
  from public.workspaces;

alter table public.workspaces enable row level security;
create policy read_owned_workspace on public.workspaces
  for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.workspaces, public.workspace_memberships from public, anon, authenticated, service_role;
grant select on public.workspaces, public.workspace_memberships to authenticated, service_role;

create domain public.quote_currency as text
  check (value in ('USD', 'CAD', 'GBP', 'EUR', 'AUD', 'NZD', 'INR', 'ZAR'));

create table public.business_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  business_name text not null check (length(business_name) between 1 and 120),
  email text not null check (length(email) <= 254),
  currency public.quote_currency not null,
  timezone text not null,
  follow_ups boolean not null default true,
  auto_simulate boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.follow_up_schedules (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  step smallint not null check (step between 1 and 3),
  days smallint not null check (days between 1 and 365),
  enabled boolean not null default true,
  primary key (workspace_id, step)
);

create table public.message_templates (
  workspace_id uuid not null,
  step smallint not null,
  body text not null check (length(body) between 1 and 2000),
  primary key (workspace_id, step),
  foreign key (workspace_id, step)
    references public.follow_up_schedules(workspace_id, step) on delete cascade
);

create table public.customers (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  id uuid not null,
  name text not null check (length(name) between 1 and 120),
  email text not null check (length(email) <= 254),
  phone text not null check (length(phone) <= 40),
  preference text not null check (preference in ('email', 'phone', 'none')),
  created_at timestamptz not null,
  primary key (workspace_id, id)
);

create table public.quotes (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  id uuid not null,
  number integer not null check (number > 0),
  customer_id uuid not null,
  service text not null check (length(service) between 1 and 300),
  amount_cents bigint not null check (amount_cents between 1 and 999999999999),
  currency public.quote_currency not null,
  notes text not null check (length(notes) <= 4000),
  follow_ups boolean not null,
  status text not null check (status in ('draft', 'sent', 'awaiting', 'accepted', 'declined', 'expired')),
  archived boolean not null,
  created_at timestamptz not null,
  sent_at timestamptz,
  check ((status = 'draft') = (sent_at is null)),
  primary key (workspace_id, id),
  unique (workspace_id, number),
  foreign key (workspace_id, customer_id) references public.customers(workspace_id, id)
);
create index quotes_customer on public.quotes(workspace_id, customer_id);
create index quotes_active_status on public.quotes(workspace_id, status, created_at desc) where not archived;

create table public.follow_up_events (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  id uuid not null,
  quote_id uuid not null,
  step smallint not null,
  due_at timestamptz not null,
  status text not null check (status in ('pending', 'completed', 'canceled')),
  completed_at timestamptz,
  method text check (method in ('manual', 'simulated')),
  message text not null,
  check ((status = 'completed') = (completed_at is not null)),
  check ((status = 'completed') = (method is not null)),
  primary key (workspace_id, id),
  unique (workspace_id, quote_id, step),
  foreign key (workspace_id, quote_id) references public.quotes(workspace_id, id),
  foreign key (workspace_id, step) references public.follow_up_schedules(workspace_id, step)
);
create index pending_follow_ups on public.follow_up_events(due_at, workspace_id) where status = 'pending';

create table public.activities (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  id uuid not null,
  quote_id uuid,
  customer_id uuid,
  at timestamptz not null,
  description text not null check (length(description) between 1 and 512),
  primary key (workspace_id, id),
  foreign key (workspace_id, quote_id) references public.quotes(workspace_id, id),
  foreign key (workspace_id, customer_id) references public.customers(workspace_id, id)
);
create index recent_activities on public.activities(workspace_id, at desc);
create index activities_by_customer on public.activities(workspace_id, customer_id);
create index activities_by_quote on public.activities(workspace_id, quote_id);

-- Supabase projects may have different default API grants. Remove every table
-- write grant so even authenticated clients cannot bypass server validation.
do $$
declare
  relation_name text;
begin
  foreach relation_name in array array[
    'business_settings', 'follow_up_schedules', 'message_templates',
    'customers', 'quotes', 'follow_up_events', 'activities'
  ] loop
    execute format('alter table public.%I enable row level security', relation_name);
    execute format(
      'create policy read_owned_rows on public.%I for select to authenticated
       using (workspace_id in (select id from public.workspaces where owner_id = (select auth.uid())))',
      relation_name
    );
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', relation_name);
    execute format('grant select on public.%I to authenticated, service_role', relation_name);
  end loop;
end;
$$;

-- Every account receives its own business. Only display defaults come from
-- editable user metadata. Identity and ownership always come from auth.users.
create function quoteloop_private.provision_owner(p_owner uuid, p_email text, p_metadata jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  new_workspace uuid;
  requested_timezone text := p_metadata ->> 'timezone';
  requested_currency text := p_metadata ->> 'currency';
begin
  insert into public.workspaces(owner_id) values (p_owner)
    on conflict (owner_id) do nothing returning id into new_workspace;
  if not found then
    return;
  end if;

  insert into public.business_settings(workspace_id, business_name, email, currency, timezone)
    values (
      new_workspace,
      coalesce(nullif(left(trim(regexp_replace(p_metadata ->> 'business_name', '[[:cntrl:]]', '', 'g')), 120), ''), 'My business'),
      coalesce(left(p_email, 254), ''),
      case when requested_currency in ('USD', 'CAD', 'GBP', 'EUR', 'AUD', 'NZD', 'INR', 'ZAR')
           then requested_currency else 'USD' end,
      case when requested_timezone ~ '^(UTC|[A-Z][A-Za-z_]+/[A-Za-z0-9_+/-]+)$'
             and exists (select 1 from pg_catalog.pg_timezone_names where name = requested_timezone)
           then requested_timezone else 'UTC' end
    );
  insert into public.follow_up_schedules(workspace_id, step, days)
    values (new_workspace, 1, 1), (new_workspace, 2, 3), (new_workspace, 3, 7);
  insert into public.message_templates(workspace_id, step, body)
    values
      (new_workspace, 1, E'Hi [Customer Name],\n\nI wanted to follow up on the quote for [Service Description]. Do you have any questions about the work or pricing?\n\nThanks,\n[Business Name]'),
      (new_workspace, 2, E'Hi [Customer Name],\n\nWould you like to pick a date for [Service Description]? Let me know what works for you.\n\nThanks,\n[Business Name]'),
      (new_workspace, 3, E'Hi [Customer Name],\n\nOne last check on the quote for [Service Description]. Feel free to get in touch if you’d like to revisit it later.\n\nThanks,\n[Business Name]');
end;
$$;

create function quoteloop_private.on_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform quoteloop_private.provision_owner(new.id, new.email, new.raw_user_meta_data);
  return new;
end;
$$;

create trigger quoteloop_on_signup after insert on auth.users
  for each row execute function quoteloop_private.on_signup();

-- Also support a dedicated project where owners signed up before migration.
select quoteloop_private.provision_owner(id, email, raw_user_meta_data) from auth.users;

create function quoteloop_private.iso_time(timestamptz)
returns text language sql stable strict security invoker set search_path = '' as $$
  select to_char($1 at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

-- One stable read returns a single MVCC snapshot. Both callers (owner and
-- background job) use the same shape. Owner reads remain subject to RLS.
create function quoteloop_private.workspace_data(p_user_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', w.id,
    'version', w.version,
    'settings', jsonb_build_object(
      'businessName', s.business_name, 'email', s.email, 'currency', s.currency,
      'timezone', s.timezone, 'followUps', s.follow_ups, 'autoSimulate', s.auto_simulate,
      'schedule', (
        select jsonb_agg(jsonb_build_object(
          'days', d.days, 'enabled', d.enabled, 'template', t.body
        ) order by d.step)
        from public.follow_up_schedules d
        join public.message_templates t using (workspace_id, step)
        where d.workspace_id = w.id
      )
    ),
    'customers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'email', c.email, 'phone', c.phone,
        'preference', c.preference, 'createdAt', quoteloop_private.iso_time(c.created_at)
      ) order by c.created_at desc, c.id)
      from public.customers c where c.workspace_id = w.id
    ), '[]'::jsonb),
    'quotes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'number', q.number, 'customerId', q.customer_id, 'service', q.service,
        'amountCents', q.amount_cents, 'currency', q.currency, 'notes', q.notes,
        'followUps', q.follow_ups, 'status', q.status, 'archived', q.archived,
        'createdAt', quoteloop_private.iso_time(q.created_at),
        'sentAt', quoteloop_private.iso_time(q.sent_at)
      ) order by q.number desc)
      from public.quotes q where q.workspace_id = w.id
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'quoteId', e.quote_id, 'step', e.step,
        'dueAt', quoteloop_private.iso_time(e.due_at), 'status', e.status,
        'completedAt', quoteloop_private.iso_time(e.completed_at),
        'method', e.method, 'message', e.message
      ) order by e.due_at, e.id)
      from public.follow_up_events e where e.workspace_id = w.id
    ), '[]'::jsonb),
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'quoteId', a.quote_id, 'customerId', a.customer_id,
        'at', quoteloop_private.iso_time(a.at), 'text', a.description
      ) order by a.at desc, a.id)
      from public.activities a where a.workspace_id = w.id
    ), '[]'::jsonb)
  )
  from public.workspaces w
  join public.business_settings s on s.workspace_id = w.id
  where w.owner_id = p_user_id
$$;

create function public.load_workspace()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select quoteloop_private.workspace_data(auth.uid())
$$;

create function public.load_workspace_for_job(p_user_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select quoteloop_private.workspace_data(p_user_id)
$$;

create function public.due_workspaces(p_limit integer default 50)
returns table (user_id uuid) language sql stable security invoker set search_path = '' as $$
  select w.owner_id
  from public.follow_up_events e
  join public.workspaces w on w.id = e.workspace_id
  join public.business_settings s using (workspace_id)
  join public.follow_up_schedules d using (workspace_id, step)
  join public.quotes q on q.workspace_id = e.workspace_id and q.id = e.quote_id
  join public.customers c on c.workspace_id = q.workspace_id and c.id = q.customer_id
  where e.status = 'pending' and e.due_at <= now()
    and s.follow_ups and s.auto_simulate and d.enabled
    and q.follow_ups and not q.archived and q.status in ('sent', 'awaiting')
    and c.preference <> 'none'
  group by w.owner_id
  order by min(e.due_at), w.owner_id
  limit greatest(1, least(p_limit, 250))
$$;

-- Keep completed reminders as immutable receipts for duplicate prevention.
create function quoteloop_private.guard_completed_event()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if old.status = 'completed' then
    raise exception 'A completed follow-up cannot be changed' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger prevent_follow_up_replay before update on public.follow_up_events
  for each row execute function quoteloop_private.guard_completed_event();

-- The application sends its validated result, never a client-provided snapshot.
-- The first UPDATE locks the workspace and rejects stale versions atomically.
-- This MVP never deletes individual records. Omitted history is preserved.
create function quoteloop_private.persist_workspace(
  p_user_id uuid, p_expected_version integer, p_workspace jsonb
)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  target_id uuid := (p_workspace ->> 'id')::uuid;
  settings jsonb := p_workspace -> 'settings';
  new_version integer;
begin
  if p_expected_version is null
     or (p_workspace ->> 'version')::integer is distinct from p_expected_version + 1
     or jsonb_array_length(settings -> 'schedule') is distinct from 3
     or jsonb_typeof(p_workspace -> 'customers') is distinct from 'array'
     or jsonb_typeof(p_workspace -> 'quotes') is distinct from 'array'
     or jsonb_typeof(p_workspace -> 'events') is distinct from 'array'
     or jsonb_typeof(p_workspace -> 'activities') is distinct from 'array' then
    raise exception 'Invalid workspace document' using errcode = '22023';
  end if;
  update public.workspaces set version = version + 1, updated_at = now()
    where id = target_id and owner_id = p_user_id and version = p_expected_version
    returning version into new_version;
  if not found then
    raise exception 'Workspace unavailable or out of date' using errcode = '40001';
  end if;

  update public.business_settings set
    business_name = settings ->> 'businessName', email = settings ->> 'email',
    currency = settings ->> 'currency', timezone = settings ->> 'timezone',
    follow_ups = (settings ->> 'followUps')::boolean,
    auto_simulate = (settings ->> 'autoSimulate')::boolean,
    updated_at = now()
  where workspace_id = target_id;

  update public.follow_up_schedules d
    set days = (s.item ->> 'days')::smallint, enabled = (s.item ->> 'enabled')::boolean
    from jsonb_array_elements(settings -> 'schedule') with ordinality s(item, step)
    where d.workspace_id = target_id and d.step = s.step;
  update public.message_templates t set body = s.item ->> 'template'
    from jsonb_array_elements(settings -> 'schedule') with ordinality s(item, step)
    where t.workspace_id = target_id and t.step = s.step;

  insert into public.customers as c (workspace_id, id, name, email, phone, preference, created_at)
    select target_id, id, name, email, phone, preference, "createdAt"
    from jsonb_to_recordset(p_workspace -> 'customers') as input(
      id uuid, name text, email text, phone text, preference text, "createdAt" timestamptz
    )
  on conflict (workspace_id, id) do update
    set name = excluded.name, email = excluded.email, phone = excluded.phone, preference = excluded.preference
    where (c.name, c.email, c.phone, c.preference)
      is distinct from (excluded.name, excluded.email, excluded.phone, excluded.preference);

  insert into public.quotes as q (
    workspace_id, id, number, customer_id, service, amount_cents, currency,
    notes, follow_ups, status, archived, created_at, sent_at
  )
    select target_id, id, number, "customerId", service, "amountCents", currency,
           notes, "followUps", status, archived, "createdAt", "sentAt"
    from jsonb_to_recordset(p_workspace -> 'quotes') as input(
      id uuid, number integer, "customerId" uuid, service text, "amountCents" bigint,
      currency public.quote_currency, notes text, "followUps" boolean, status text,
      archived boolean, "createdAt" timestamptz, "sentAt" timestamptz
    )
  on conflict (workspace_id, id) do update set
    customer_id = excluded.customer_id, service = excluded.service,
    amount_cents = excluded.amount_cents, currency = excluded.currency, notes = excluded.notes,
    follow_ups = excluded.follow_ups, status = excluded.status, archived = excluded.archived,
    sent_at = excluded.sent_at
    where q is distinct from excluded;

  insert into public.follow_up_events as e (
    workspace_id, id, quote_id, step, due_at, status, completed_at, method, message
  )
    select target_id, id, "quoteId", step, "dueAt", status, "completedAt", method, message
    from jsonb_to_recordset(p_workspace -> 'events') as input(
      id uuid, "quoteId" uuid, step smallint, "dueAt" timestamptz, status text,
      "completedAt" timestamptz, method text, message text
    )
  on conflict (workspace_id, id) do update set
    due_at = excluded.due_at, status = excluded.status, completed_at = excluded.completed_at,
    method = excluded.method, message = excluded.message
    where e is distinct from excluded;

  insert into public.activities (workspace_id, id, quote_id, customer_id, at, description)
    select target_id, id, "quoteId", "customerId", at, "text"
    from jsonb_to_recordset(p_workspace -> 'activities') as input(
      id uuid, "quoteId" uuid, "customerId" uuid, at timestamptz, "text" text
    )
  on conflict (workspace_id, id) do nothing;

  return new_version;
end;
$$;

create function public.save_workspace(p_user_id uuid, p_expected_version integer, p_workspace jsonb)
returns integer language sql security invoker set search_path = '' as $$
  select quoteloop_private.persist_workspace(p_user_id, p_expected_version, p_workspace)
$$;

create function quoteloop_private.delete_owner(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.users u where u.id = p_user_id
    and exists (select 1 from public.workspaces w where w.owner_id = u.id);
  if not found then
    raise exception 'Workspace owner required' using errcode = '42501';
  end if;
  return true;
end;
$$;

create function public.delete_workspace_account(p_user_id uuid)
returns boolean language sql security invoker set search_path = '' as $$
  select quoteloop_private.delete_owner(p_user_id)
$$;

create table quoteloop_private.rate_limits (
  bucket text primary key check (length(bucket) between 1 and 256),
  attempts integer not null,
  expires_at timestamptz not null
);
alter table quoteloop_private.rate_limits enable row level security;
revoke all on quoteloop_private.rate_limits from public, anon, authenticated, service_role;
create index rate_limit_expiry on quoteloop_private.rate_limits(expires_at);

create function quoteloop_private.consume_limit(p_key text, p_max integer, p_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_max is null or p_max < 1 or p_seconds is null or p_seconds not between 1 and 86400 then
    raise exception 'Invalid limit' using errcode = '22023';
  end if;
  -- Bound cleanup cost under load. No background job is required.
  delete from quoteloop_private.rate_limits where bucket in (
    select bucket from quoteloop_private.rate_limits
    where expires_at <= now() and bucket <> p_key
    order by expires_at limit 100 for update skip locked
  );
  insert into quoteloop_private.rate_limits as r (bucket, attempts, expires_at)
    values (p_key, 1, now() + make_interval(secs => p_seconds))
  on conflict (bucket) do update set
    attempts = case when r.expires_at <= now() then 1 else r.attempts + 1 end,
    expires_at = case when r.expires_at <= now() then excluded.expires_at else r.expires_at end
  where r.attempts < p_max or r.expires_at <= now();
  return found;
end;
$$;

create function public.consume_limit(p_key text, p_max integer, p_seconds integer)
returns boolean language sql security invoker set search_path = '' as $$
  select quoteloop_private.consume_limit(p_key, p_max, p_seconds)
$$;

revoke execute on all functions in schema quoteloop_private from public, anon, authenticated, service_role;
grant execute on function quoteloop_private.iso_time(timestamptz),
  quoteloop_private.workspace_data(uuid) to authenticated, service_role;
grant execute on function quoteloop_private.persist_workspace(uuid, integer, jsonb),
  quoteloop_private.delete_owner(uuid), quoteloop_private.consume_limit(text, integer, integer)
  to service_role;

revoke execute on function public.load_workspace(), public.load_workspace_for_job(uuid),
  public.save_workspace(uuid, integer, jsonb), public.due_workspaces(integer),
  public.delete_workspace_account(uuid), public.consume_limit(text, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.load_workspace() to authenticated;
grant execute on function public.load_workspace_for_job(uuid), public.save_workspace(uuid, integer, jsonb),
  public.due_workspaces(integer), public.delete_workspace_account(uuid),
  public.consume_limit(text, integer, integer) to service_role;
grant usage on schema quoteloop_private to authenticated, service_role;
