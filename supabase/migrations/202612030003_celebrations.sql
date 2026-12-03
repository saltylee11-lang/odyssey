begin;
create table public.celebrations (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  revision uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 80),
  start_date date not null check (start_date between date '0001-01-01' and date '9999-12-31'),
  calendar text not null check (calendar in ('solar', 'lunar')),
  yearly boolean not null,
  hundreds boolean not null
);
create index celebrations_owner_id on public.celebrations (user_id, id);
alter table public.celebrations enable row level security;
revoke all on table public.celebrations from public, anon, authenticated;
grant select, insert, update, delete on public.celebrations to authenticated;
create policy own_celebrations on public.celebrations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
commit;
