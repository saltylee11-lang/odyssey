begin;

-- A frontend preview can point to a database that has not been upgraded yet.
create function public.trial_registration_ready() returns boolean
language sql stable set search_path = '' as $$ select true $$;
revoke all on function public.trial_registration_ready() from public;
grant execute on function public.trial_registration_ready() to anon, authenticated;

-- The link is issued only when Auth actually creates a new account.
create table public.trial_registrations (
  user_id uuid primary key references auth.users on delete cascade,
  source uuid unique not null,
  completed_at timestamptz
);
alter table public.trial_registrations enable row level security;
revoke all on public.trial_registrations from public, anon, authenticated;
grant select on public.trial_registrations to authenticated;
create policy read_own_trial_registration on public.trial_registrations for select
  to authenticated using (user_id = (select auth.uid()));

create function public.register_trial_notebook() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data->>'odyssey_trial_source' is not null then
    insert into public.trial_registrations(user_id, source)
      values (new.id, (new.raw_user_meta_data->>'odyssey_trial_source')::uuid);
  end if;
  return new;
end;
$$;
revoke all on function public.register_trial_notebook() from public, anon, authenticated;
create trigger register_trial_notebook after insert on auth.users
  for each row execute function public.register_trial_notebook();

create table public.trial_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  written_on date not null,
  guided boolean not null,
  active boolean not null,
  content jsonb not null check (jsonb_typeof(content) = 'object')
);
create index trial_drafts_owner on public.trial_drafts(user_id, guided, written_on);
alter table public.trial_drafts enable row level security;
revoke all on public.trial_drafts from public, anon, authenticated;
grant select,delete on public.trial_drafts to authenticated;
create policy own_trial_drafts on public.trial_drafts to authenticated
  using (user_id = (select auth.uid()));

-- The locked receipt and all inserts commit together. A retry after a lost
-- response returns the same receipt even if the reader has since edited a diary.
create function public.finish_trial_registration(notebook uuid, book jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  receipt public.trial_registrations%rowtype;
  origin date;
  row_data jsonb;
  entry_id uuid;
  person jsonb := book->'profile';
begin
  select * into receipt from public.trial_registrations
    where user_id = owner_id and source = notebook for update;
  if not found then raise exception 'trial_account_mismatch'; end if;
  if receipt.completed_at is not null then return true; end if;
  if jsonb_typeof(book->'entries') is distinct from 'array'
     or jsonb_typeof(book->'celebrations') is distinct from 'array'
     or jsonb_typeof(book->'drafts') is distinct from 'array'
     or nullif(trim(person->>'name'),'') is null then raise exception 'invalid_trial'; end if;

  update public.profiles set name = trim(person->>'name'), birthdate = (person->>'birthdate')::date,
    birthday_calendar = person->>'birthdayCalendar' where id = owner_id
    returning coalesce(journal_origin,birthdate) into strict origin;
  update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data,'{}'::jsonb) ||
    jsonb_build_object('atlas_display',person->'atlasDisplay','odyssey_avatar',person->'avatar',
      'odyssey_last_export',person->'lastExport',
      'odyssey_trial_first_date',(select min((entry->>'date')::date) from jsonb_array_elements(book->'entries') entry)) where id = owner_id;

  for row_data in select value from jsonb_array_elements(book->'entries') loop
    insert into public.journal_entries(user_id,content,summary,tags,day_number,created_at)
      values (owner_id,row_data->>'content',coalesce(row_data->>'summary',''),
        array(select jsonb_array_elements_text(row_data->'tags')),
        (row_data->>'date')::date - origin + 1,(row_data->>'createdAt')::timestamptz)
      returning id into entry_id;
    insert into public.ai_messages(entry_id,sequence,role,content)
      select entry_id, ord::integer, item->>'role', item->>'content'
      from jsonb_array_elements(row_data->'messages') with ordinality as msg(item,ord);
  end loop;

  insert into public.celebrations(id,user_id,revision,title,start_date,calendar,yearly,hundreds)
    select gen_random_uuid(),owner_id,gen_random_uuid(),c.title,c.start_date,c.calendar,c.yearly,c.hundreds
    from jsonb_to_recordset(book->'celebrations') as c(title text,start_date date,calendar text,yearly boolean,hundreds boolean);
  insert into public.trial_drafts(user_id,written_on,guided,active,content)
    select owner_id,d.written_on,d.guided,d.active,d.content
    from jsonb_to_recordset(book->'drafts') as d(written_on date,guided boolean,active boolean,content jsonb);

  update public.trial_registrations set completed_at = now() where user_id = owner_id;
  return true;
end;
$$;
revoke all on function public.finish_trial_registration(uuid,jsonb) from public, anon;
grant execute on function public.finish_trial_registration(uuid,jsonb) to authenticated;
commit;
