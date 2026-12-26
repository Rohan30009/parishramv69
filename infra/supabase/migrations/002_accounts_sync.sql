-- Accounts, tenants and synced progress. Builds on 001_foundation.sql. Apply to a STAGING project first.
-- Needs review by a human engineer before any student data goes in.
begin;

-- 001 kept each kind of progress as one JSON payload per row. Proper tables replace them.
drop table if exists user_attempts, user_mock_attempts, user_flashcard_state, user_recall_progress, user_diagnostic_results,
  user_study_plans, user_notes, user_playlists, user_daily_quiz_history, user_mains_progress, user_study_material_progress, user_preferences;

create table tenants (id uuid primary key default gen_random_uuid(), name text not null, created_at timestamptz not null default now());
-- Students who belong to no institution share this tenant; row rules still keep them apart.
insert into tenants (id, name) values ('00000000-0000-0000-0000-000000000001', 'Individual students');
create table tenant_members (
  tenant_id uuid not null references tenants(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('student','teacher','admin')), primary key (tenant_id, user_id));
create table cohorts (id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, name text not null, unique (tenant_id, id));
create table cohort_members (
  cohort_id uuid not null, tenant_id uuid not null, user_id uuid not null, role text not null check (role in ('student','teacher')),
  primary key (cohort_id, user_id),
  foreign key (tenant_id, cohort_id) references cohorts(tenant_id, id) on delete cascade,
  foreign key (tenant_id, user_id) references tenant_members(tenant_id, user_id) on delete cascade);
-- A student's own yes to their teachers seeing their progress. No row, or a revoked one, means no.
create table sharing_consents (
  user_id uuid not null references auth.users(id) on delete cascade, tenant_id uuid not null references tenants(id) on delete cascade,
  granted_at timestamptz not null default now(), revoked_at timestamptz, primary key (user_id, tenant_id));

create sequence sync_seq;

-- The tenant a signed-in user's new rows belong to.
create function home_tenant() returns uuid language sql stable security definer set search_path = public as $$
  select coalesce((select tenant_id from tenant_members where user_id = auth.uid() order by tenant_id limit 1), '00000000-0000-0000-0000-000000000001'::uuid)
$$;
create function my_tenant(t uuid) returns boolean language sql stable security definer set search_path = public as $$
  select t = '00000000-0000-0000-0000-000000000001'::uuid or exists (select 1 from tenant_members where tenant_id = t and user_id = auth.uid())
$$;
-- True only for a teacher of the student's own cohort, in that tenant, while the student consents.
create function teaches(student uuid, t uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from cohort_members me join cohort_members s on s.cohort_id = me.cohort_id
                 where me.user_id = auth.uid() and me.role = 'teacher' and s.user_id = student and s.role = 'student' and s.tenant_id = t)
     and exists (select 1 from sharing_consents c where c.user_id = student and c.tenant_id = t and c.revoked_at is null)
$$;

create table study_events (
  user_id uuid not null references auth.users(id) on delete cascade, tenant_id uuid not null references tenants(id),
  id text not null check (length(id) <= 300), seq bigint not null default nextval('sync_seq'),
  session_id text,
  kind text,
  question_id text,
  at timestamptz,
  record jsonb not null check (pg_column_size(record) <= 1000000), received_at timestamptz not null default now(),
  primary key (user_id, id));
create index study_events_pull on study_events (user_id, seq);
create table answers (
  user_id uuid not null references auth.users(id) on delete cascade, tenant_id uuid not null references tenants(id),
  id text not null check (length(id) <= 300), seq bigint not null default nextval('sync_seq'),
  question_id text,
  picked text,
  correct boolean,
  source text,
  at timestamptz,
  record jsonb not null check (pg_column_size(record) <= 1000000), received_at timestamptz not null default now(),
  primary key (user_id, id));
create index answers_pull on answers (user_id, seq);
create table card_reviews (
  user_id uuid not null references auth.users(id) on delete cascade, tenant_id uuid not null references tenants(id),
  id text not null check (length(id) <= 300), seq bigint not null default nextval('sync_seq'),
  card_id text,
  rating text,
  at timestamptz,
  record jsonb not null check (pg_column_size(record) <= 1000000), received_at timestamptz not null default now(),
  primary key (user_id, id));
create index card_reviews_pull on card_reviews (user_id, seq);
create table notes (
  user_id uuid not null references auth.users(id) on delete cascade, tenant_id uuid not null references tenants(id),
  id text not null check (length(id) <= 300), seq bigint not null default nextval('sync_seq'),
  note_key text,
  body_text text,
  edited_at timestamptz,
  record jsonb not null check (pg_column_size(record) <= 1000000), received_at timestamptz not null default now(),
  primary key (user_id, id));
create index notes_pull on notes (user_id, seq);
create table collection_changes (
  user_id uuid not null references auth.users(id) on delete cascade, tenant_id uuid not null references tenants(id),
  id text not null check (length(id) <= 300), seq bigint not null default nextval('sync_seq'),
  question_id text,
  collection text,
  added boolean,
  at timestamptz,
  record jsonb not null check (pg_column_size(record) <= 1000000), received_at timestamptz not null default now(),
  primary key (user_id, id));
create index collection_changes_pull on collection_changes (user_id, seq);
create table exam_attempts (
  user_id uuid not null references auth.users(id) on delete cascade, tenant_id uuid not null references tenants(id),
  id text not null check (length(id) <= 300), seq bigint not null default nextval('sync_seq'),
  paper_id text,
  pack_id text,
  submitted_at_ms bigint,
  record jsonb not null check (pg_column_size(record) <= 1000000), received_at timestamptz not null default now(),
  primary key (user_id, id));
create index exam_attempts_pull on exam_attempts (user_id, seq);
create table test_results (
  user_id uuid not null references auth.users(id) on delete cascade, tenant_id uuid not null references tenants(id),
  id text not null check (length(id) <= 300), seq bigint not null default nextval('sync_seq'),
  at timestamptz,
  record jsonb not null check (pg_column_size(record) <= 1000000), received_at timestamptz not null default now(),
  primary key (user_id, id));
create index test_results_pull on test_results (user_id, seq);
create table state_versions (
  user_id uuid not null references auth.users(id) on delete cascade, tenant_id uuid not null references tenants(id),
  id text not null check (length(id) <= 300), seq bigint not null default nextval('sync_seq'),
  store text,
  item text,
  edited_at timestamptz,
  record jsonb not null check (pg_column_size(record) <= 1000000), received_at timestamptz not null default now(),
  primary key (user_id, id));
create index state_versions_pull on state_versions (user_id, seq);

-- Rows are only ever added. Students read and add their own; consented teachers read; nobody edits.
do $$
declare t text;
begin
  foreach t in array array['study_events', 'answers', 'card_reviews', 'notes', 'collection_changes', 'exam_attempts', 'test_results', 'state_versions'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_read on %I for select to authenticated using (user_id = auth.uid() or teaches(user_id, tenant_id))', t);
    execute format('create policy own_add on %I for insert to authenticated with check (user_id = auth.uid() and my_tenant(tenant_id))', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, insert on %I to authenticated', t);
  end loop;
end $$;
grant usage on sequence sync_seq to authenticated;

alter table tenants enable row level security;
alter table tenant_members enable row level security;
alter table cohorts enable row level security;
alter table cohort_members enable row level security;
alter table sharing_consents enable row level security;
revoke all on tenants, tenant_members, cohorts, cohort_members, sharing_consents from anon, authenticated;
grant select on tenants, tenant_members, cohorts, cohort_members to authenticated;
grant select, insert, update on sharing_consents to authenticated;
-- Who belongs where is decided by trusted back-office code only (the service role), never by the app.
create policy tenant_mine on tenants for select to authenticated using (my_tenant(id));
create policy membership_mine on tenant_members for select to authenticated using (user_id = auth.uid());
create policy cohort_mine on cohort_members for select to authenticated using (user_id = auth.uid());
create policy cohort_named on cohorts for select to authenticated using (exists (select 1 from cohort_members m where m.cohort_id = id and m.user_id = auth.uid()));
create policy consent_mine on sharing_consents for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and my_tenant(tenant_id));

-- Adds records. Sending the same ones again changes nothing, so a lost reply is safe to retry.
-- The per-user lock keeps sequence numbers in the order they become visible, so a pull never skips one.
create function sync_push(records jsonb) returns integer language plpgsql security invoker set search_path = public as $$
declare r jsonb; b jsonb; added integer := 0; n integer; t uuid := home_tenant();
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if jsonb_array_length(records) > 500 then raise exception 'at most 500 records at a time'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  for r in select value from jsonb_array_elements(records) loop
    b := r->'body';
    case r->>'kind'
      when 'event' then
        insert into study_events (user_id, tenant_id, id, session_id, kind, question_id, at, record) values (auth.uid(), t, r->>'id', (b->>'session_id'), (b->>'kind'), (b->>'question_id'), (b->>'at')::timestamptz, r) on conflict (user_id, id) do nothing;
      when 'answer' then
        insert into answers (user_id, tenant_id, id, question_id, picked, correct, source, at, record) values (auth.uid(), t, r->>'id', (b->>'question_id'), (b->>'picked'), (b->>'correct')::boolean, (b->>'source'), (b->>'at')::timestamptz, r) on conflict (user_id, id) do nothing;
      when 'card_review' then
        insert into card_reviews (user_id, tenant_id, id, card_id, rating, at, record) values (auth.uid(), t, r->>'id', (b->>'flashcardId'), (b->>'rating'), (b->>'updatedAt')::timestamptz, r) on conflict (user_id, id) do nothing;
      when 'note' then
        insert into notes (user_id, tenant_id, id, note_key, body_text, edited_at, record) values (auth.uid(), t, r->>'id', (b->>'note_key'), (b->>'text'), (b->>'edited_at')::timestamptz, r) on conflict (user_id, id) do nothing;
      when 'collection_change' then
        insert into collection_changes (user_id, tenant_id, id, question_id, collection, added, at, record) values (auth.uid(), t, r->>'id', (b->>'question_id'), (b->>'name'), (b->>'on')::boolean, (b->>'at')::timestamptz, r) on conflict (user_id, id) do nothing;
      when 'exam_attempt' then
        insert into exam_attempts (user_id, tenant_id, id, paper_id, pack_id, submitted_at_ms, record) values (auth.uid(), t, r->>'id', (b->>'paperId'), (b->>'packId'), (b->>'submittedAt')::bigint, r) on conflict (user_id, id) do nothing;
      when 'test_result' then
        insert into test_results (user_id, tenant_id, id, at, record) values (auth.uid(), t, r->>'id', (b->>'iso')::timestamptz, r) on conflict (user_id, id) do nothing;
      when 'state' then
        insert into state_versions (user_id, tenant_id, id, store, item, edited_at, record) values (auth.uid(), t, r->>'id', (b->>'store'), (b->>'item'), (b->>'edited_at')::timestamptz, r) on conflict (user_id, id) do nothing;
      else raise exception 'unknown record kind %', r->>'kind';
    end case;
    get diagnostics n = row_count; added := added + n;
  end loop;
  return added;
end $$;

create function sync_pull(after bigint default 0, max_rows integer default 500) returns jsonb language sql security invoker stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('seq', seq, 'record', record) order by seq), '[]'::jsonb) from (
    select seq, record from (
      select seq, record from study_events where user_id = auth.uid() and seq > after
      union all
      select seq, record from answers where user_id = auth.uid() and seq > after
      union all
      select seq, record from card_reviews where user_id = auth.uid() and seq > after
      union all
      select seq, record from notes where user_id = auth.uid() and seq > after
      union all
      select seq, record from collection_changes where user_id = auth.uid() and seq > after
      union all
      select seq, record from exam_attempts where user_id = auth.uid() and seq > after
      union all
      select seq, record from test_results where user_id = auth.uid() and seq > after
      union all
      select seq, record from state_versions where user_id = auth.uid() and seq > after
    ) a order by seq limit least(max_rows, 1000)) p
$$;

-- A student's right to have their synced progress removed.
create function delete_my_data() returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  delete from study_events where user_id = auth.uid();
  delete from answers where user_id = auth.uid();
  delete from card_reviews where user_id = auth.uid();
  delete from notes where user_id = auth.uid();
  delete from collection_changes where user_id = auth.uid();
  delete from exam_attempts where user_id = auth.uid();
  delete from test_results where user_id = auth.uid();
  delete from state_versions where user_id = auth.uid();
  delete from sharing_consents where user_id = auth.uid();
end $$;

revoke all on function home_tenant(), my_tenant(uuid), teaches(uuid, uuid), sync_push(jsonb), sync_pull(bigint, integer), delete_my_data() from public, anon;
grant execute on function home_tenant(), my_tenant(uuid), teaches(uuid, uuid), sync_push(jsonb), sync_pull(bigint, integer), delete_my_data() to authenticated;
commit;
