begin;

alter table public.dsie_leads
    add column if not exists project_context jsonb not null default '{}'::jsonb;

create table public.dsie_commercial_records (
    id uuid primary key default gen_random_uuid(),
    kind text not null check (kind in ('prospectos', 'sicop', 'empresas', 'contactos', 'oportunidades', 'actividades')),
    dedupe_key text not null check (length(dedupe_key) = 64),
    data jsonb not null check (jsonb_typeof(data) = 'object'),
    parent_id uuid,
    parent_kind text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (kind, dedupe_key),
    unique (id, kind),
    foreign key (parent_id, parent_kind) references public.dsie_commercial_records (id, kind) match full,
    check (
        (kind in ('contactos', 'oportunidades') and parent_id is not null and parent_kind = 'empresas')
        or (kind = 'actividades' and parent_id is not null and parent_kind = 'oportunidades')
        or (kind in ('prospectos', 'sicop', 'empresas') and parent_id is null and parent_kind is null)
    )
);

create index dsie_commercial_queue on public.dsie_commercial_records (kind, created_at desc, id desc);
create index dsie_commercial_parent on public.dsie_commercial_records (parent_id, parent_kind);

create table public.dsie_commercial_history (
    id bigint generated always as identity primary key,
    record_id uuid not null references public.dsie_commercial_records (id),
    previous_state text,
    current_state text not null,
    changed_at timestamptz not null default now()
);

create index dsie_commercial_history_record on public.dsie_commercial_history (record_id, changed_at desc, id desc);

create function public.dsie_commercial_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

create trigger dsie_commercial_touch before update on public.dsie_commercial_records
for each row execute function public.dsie_commercial_touch();

create function public.dsie_track_commercial_state() returns trigger
language plpgsql set search_path = '' as $$
declare prior text;
begin
    if tg_op = 'UPDATE' then
        prior := old.data->>'estado';
    end if;
    if new.kind in ('prospectos', 'oportunidades') and prior is distinct from new.data->>'estado' then
        insert into public.dsie_commercial_history (record_id, previous_state, current_state)
        values (new.id, prior, new.data->>'estado');
    end if;
    return new;
end;
$$;

create trigger dsie_track_commercial_state after insert or update on public.dsie_commercial_records
for each row execute function public.dsie_track_commercial_state();

alter table public.dsie_commercial_history enable row level security;
revoke all on public.dsie_commercial_history from public, anon, authenticated;
grant select, insert on public.dsie_commercial_history to service_role;
grant usage on sequence public.dsie_commercial_history_id_seq to service_role;

alter table public.dsie_commercial_records enable row level security;
revoke all on public.dsie_commercial_records from public, anon, authenticated;
grant select, insert, update on public.dsie_commercial_records to service_role;

notify pgrst, 'reload schema';
commit;
