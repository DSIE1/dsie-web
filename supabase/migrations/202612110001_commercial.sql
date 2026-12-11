begin;
create table public.dsie_commercial (
 id uuid primary key default gen_random_uuid(),
 tipo text not null check (tipo in ('prospecto','sicop')),
 clave text not null,
 datos jsonb not null check (jsonb_typeof(datos)='object'),
 revision int not null default 1,
 created_at timestamptz not null default now(),
 unique(tipo,clave)
);
create table public.dsie_commercial_history (
 record_id uuid not null references public.dsie_commercial(id),
 revision int not null, datos jsonb not null,
 created_at timestamptz not null default now(),
 primary key(record_id,revision)
);
create function public.dsie_log_commercial() returns trigger language plpgsql
set search_path='' as $$
begin
 insert into public.dsie_commercial_history(record_id, revision, datos) values(new.id,new.revision,new.datos);
 return new;
end $$;
create trigger dsie_commercial_log after insert or update on public.dsie_commercial
for each row execute function public.dsie_log_commercial();
alter table public.dsie_commercial enable row level security;
alter table public.dsie_commercial_history enable row level security;
revoke all on public.dsie_commercial,public.dsie_commercial_history from public,anon,authenticated;
grant select,insert,update on public.dsie_commercial to service_role;
grant select,insert on public.dsie_commercial_history to service_role;
commit;
