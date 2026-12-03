begin;

alter table public.profiles
  add column if not exists journal_origin date,
  add column if not exists earliest_birthdate date,
  add column if not exists birthdate_change_year integer,
  add column if not exists birthdate_change_count smallint not null default 0;

-- Journal day numbers and old drafts keep the calendar origin they were written with.
create or replace function public.track_birthdate_changes()
returns trigger language plpgsql set search_path = '' as $$
declare
  today date := (statement_timestamp() at time zone 'Asia/Shanghai')::date;
  current_year integer := extract(year from today);
begin
  if tg_op = 'INSERT' then
    new.journal_origin := new.birthdate;
    new.earliest_birthdate := new.birthdate;
    new.birthdate_change_year := null;
    new.birthdate_change_count := 0;
    return new;
  end if;

  new.journal_origin := coalesce(old.journal_origin, old.birthdate);
  new.earliest_birthdate := least(old.earliest_birthdate, old.birthdate, new.birthdate);
  new.birthdate_change_year := old.birthdate_change_year;
  new.birthdate_change_count := old.birthdate_change_count;
  if new.birthdate is distinct from old.birthdate then
    if new.birthdate is null or new.birthdate > today then
      raise exception 'invalid_birthdate';
    end if;
    if old.birthdate_change_year is distinct from current_year then
      new.birthdate_change_count := 0;
    end if;
    if new.birthdate_change_count >= 2 then
      raise exception 'birthdate_limit_reached';
    end if;
    new.birthdate_change_year := current_year;
    new.birthdate_change_count := new.birthdate_change_count + 1;
    new.updated_at := statement_timestamp();
  end if;
  return new;
end;
$$;

drop trigger if exists track_birthdate_changes on public.profiles;
create trigger track_birthdate_changes before insert or update on public.profiles
  for each row execute function public.track_birthdate_changes();

commit;
