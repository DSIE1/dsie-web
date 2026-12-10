begin;

create table public.dsie_crm_members (
    user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.dsie_leads (
    id uuid primary key default gen_random_uuid(),
    source text not null check (source in ('web', 'apify')),
    source_id text not null,
    name text not null check (char_length(name) between 1 and 160),
    contact text,
    service text,
    province text,
    detail text,
    website text,
    address text,
    consent_at timestamptz,
    status text not null default 'nuevo'
        check (status in ('nuevo', 'en_revision', 'contactado', 'cerrado')),
    notes text not null default '' check (char_length(notes) <= 3000),
    created_at timestamptz not null default now(),
    unique (source, source_id),
    check (source <> 'web' or consent_at is not null)
);

create index dsie_leads_queue on public.dsie_leads (created_at desc, id desc);

alter table public.dsie_crm_members enable row level security;
alter table public.dsie_leads enable row level security;
revoke all on public.dsie_crm_members, public.dsie_leads from public, anon, authenticated;
grant select on public.dsie_crm_members to service_role;
grant select, insert, update on public.dsie_leads to service_role;

commit;
