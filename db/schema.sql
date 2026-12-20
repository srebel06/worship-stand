-- Worship Stand schema (already applied to the Neon project "worship-stand").
create table members (email text primary key, name text, role text not null default 'musician' check (role in ('admin','leader','musician')), added_at timestamptz default now());
create table songs (id uuid primary key default gen_random_uuid(), title text not null, artist text, ccli_number text, copyright text, key text not null default 'G', bpm text, time_sig text,
  kind text not null default 'chart' check (kind in ('chart','pdf')), body text, pdf_key text, pdf_name text, created_by text, updated_at timestamptz default now(),
  status text not null default 'library' check (status in ('library','requested','declined')), requested_by text, request_note text, reference_url text);
create table sets (id uuid primary key default gen_random_uuid(), name text not null, service_date date, notes text, created_by text, updated_at timestamptz default now(), published boolean not null default false);
create table set_items (id uuid primary key default gen_random_uuid(), set_id uuid not null references sets(id) on delete cascade, song_id uuid not null references songs(id) on delete cascade, position int not null, key text, capo int not null default 0, notes text);
create index on set_items(set_id, position);
create table live_state (id int primary key default 1 check (id=1), set_id uuid, song_id uuid, position int, key text, capo int, leader text, updated_at timestamptz default now());
create table settings (id int primary key default 1 check (id=1), church_name text, ccli_license text, live_enabled boolean not null default false, slack_webhook text);
insert into settings (id, live_enabled) values (1, false);
