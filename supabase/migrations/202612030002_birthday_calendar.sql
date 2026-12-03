begin;
do $$
begin
  if not exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'birthday_calendar') then
    alter table public.profiles add column birthday_calendar text not null default 'solar'
      check (birthday_calendar in ('solar', 'lunar'));
    update public.profiles p set birthday_calendar = 'lunar'
      from auth.users u where u.id = p.id and u.raw_user_meta_data->>'birthday_calendar' = 'lunar';
  end if;
end;
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, birthdate, birthday_calendar)
  values (new.id, new.raw_user_meta_data->>'name', (new.raw_user_meta_data->>'birthdate')::date,
    case when new.raw_user_meta_data->>'birthday_calendar' = 'lunar' then 'lunar' else 'solar' end);
  return new;
end;
$$;
commit;
