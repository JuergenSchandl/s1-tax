-- S1 Tax · Reisekosten (eingespielt am 02.12.2026 als Migration „reisen_tabelle“)
-- Je Reisetag eine Zeile: Tagesgeld und Nächtigungsgeld wie in der Reisegebühren-Liste für die CNC.
-- Gelöscht wird nie, nur storniert (mit Grund). Jede Änderung landet im Protokoll.
create table public.reisen (
  id uuid primary key default gen_random_uuid(),
  jahr integer not null,
  monat integer not null check (monat between 1 and 12),
  datum date not null,
  ort text not null check (length(trim(ort)) > 0),
  zweck text not null default '',
  stunden numeric(4,1) check (stunden is null or (stunden > 0 and stunden <= 24)),
  tagesgeld numeric(10,2) not null default 0 check (tagesgeld >= 0),
  naechtigung numeric(10,2) not null default 0 check (naechtigung >= 0),
  ausland numeric(10,2) not null default 0 check (ausland >= 0),
  quelle text not null default 'app' check (quelle in ('app', 'liste')),
  datei text,
  notiz text,
  storniert boolean not null default false,
  storno_grund text,
  created_at timestamptz not null default now(),
  created_by text,
  updated_at timestamptz not null default now(),
  updated_by text,
  constraint reisen_jahr_monat check (jahr = extract(year from datum)::int and monat = extract(month from datum)::int),
  constraint reisen_storno_grund check (not storniert or length(trim(coalesce(storno_grund, ''))) > 0)
);
create index reisen_jahr on public.reisen (jahr, datum);

alter table public.reisen enable row level security;
create policy mitglieder on public.reisen for all to authenticated using (public.is_member()) with check (public.is_member());

revoke all on public.reisen from anon, authenticated;
grant select, insert, update on public.reisen to authenticated;

create trigger reisen_stempel before insert or update on public.reisen for each row execute function public.stempel();
create trigger reisen_protokoll after insert or delete or update on public.reisen for each row execute function public.protokollieren();

-- Die Liste selbst liegt im Bucket „belege“ unter reisen/<Jahr>/…; dafür darf der Bucket auch Excel-Dateien annehmen
-- (Migration „belege_bucket_excel“, 02.12.2026)
update storage.buckets
   set allowed_mime_types = array(select distinct unnest(allowed_mime_types || array['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']))
 where id = 'belege';
