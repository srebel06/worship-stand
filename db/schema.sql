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
-- Personal libraries
alter table songs add column scope text not null default 'shared' check (scope in ('shared','personal'));
alter table songs add column owner_email text;
alter table songs add column linked_song_id uuid references songs(id) on delete set null;
create index on songs(owner_email) where scope = 'personal';
create index on songs(linked_song_id);

-- Listen links
alter table songs add column spotify_url text;
alter table songs add column apple_url text;
alter table songs add column youtube_url text;

-- Tags and default capo
alter table songs add column tags text[] not null default '{}';
alter table songs add column capo int not null default 0;
create index songs_tags_idx on songs using gin (tags);

-- Each person's own capo per song (key stays the setlist's)
create table if not exists capo_prefs (email text not null, song_id uuid not null references songs(id) on delete cascade, capo int not null check (capo between 0 and 11), updated_at timestamptz not null default now(), primary key (email, song_id));
