-- ============================================================================
-- Astral Radiance Music · Complete Supabase Cloud Schema & Storage Setup
-- Paste this entire script into the Supabase SQL Editor and click "Run".
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Tables
create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  username_lower text not null unique,
  password_salt text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.app_sessions (
  token text primary key,
  user_id uuid not null references public.app_users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text not null default '',
  genre text not null default 'Cosmic',
  description text not null default '',
  uploader_id uuid not null references public.app_users(id) on delete cascade,
  uploader_username text not null,
  audio_url text not null,
  audio_storage_path text,
  cover_url text,
  cover_storage_path text,
  file_name text not null,
  mime_type text not null default 'audio/mpeg',
  file_size bigint not null default 0,
  duration double precision not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.track_votes (
  track_id uuid not null references public.tracks(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  vote text not null check (vote in ('like', 'dislike')),
  created_at timestamptz not null default now(),
  primary key (track_id, user_id)
);

create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  owner_id uuid not null references public.app_users(id) on delete cascade,
  owner_username text not null,
  is_public boolean not null default true,
  track_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Row Level Security (public read for tracks/votes/playlists; mutations via RPC)
alter table public.app_users enable row level security;
alter table public.app_sessions enable row level security;
alter table public.tracks enable row level security;
alter table public.track_votes enable row level security;
alter table public.playlists enable row level security;

drop policy if exists "Public can read tracks" on public.tracks;
create policy "Public can read tracks" on public.tracks for select using (true);

drop policy if exists "Public can read votes" on public.track_votes;
create policy "Public can read votes" on public.track_votes for select using (true);

drop policy if exists "Public can read playlists" on public.playlists;
create policy "Public can read playlists" on public.playlists for select using (true);

-- 3. Storage bucket for uploaded music files & cover images
insert into storage.buckets (id, name, public)
values ('music-files', 'music-files', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read music-files" on storage.objects;
create policy "Public read music-files"
  on storage.objects for select
  using (bucket_id = 'music-files');

drop policy if exists "Anyone can upload to music-files" on storage.objects;
create policy "Anyone can upload to music-files"
  on storage.objects for insert
  with check (bucket_id = 'music-files');

drop policy if exists "Anyone can delete from music-files" on storage.objects;
create policy "Anyone can delete from music-files"
  on storage.objects for delete
  using (bucket_id = 'music-files');

-- 4. Secure RPC Functions (freedom to choose any username & password + owner/dev delete)

create or replace function public.register_app_user(p_username text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_clean text := btrim(p_username);
  v_salt text := encode(gen_random_bytes(16), 'hex');
  v_hash text;
  v_user public.app_users;
  v_token text := encode(gen_random_bytes(32), 'hex');
begin
  if v_clean = '' then
    raise exception 'Username cannot be empty';
  end if;
  if p_password is null or length(p_password) = 0 then
    raise exception 'Password cannot be empty';
  end if;

  if exists (select 1 from public.app_users where username_lower = lower(v_clean)) then
    raise exception 'Username "%" is already taken', v_clean;
  end if;

  v_hash := encode(digest('astral-user-v1:' || v_salt || ':' || p_password, 'sha256'), 'hex');

  insert into public.app_users (username, username_lower, password_salt, password_hash)
  values (v_clean, lower(v_clean), v_salt, v_hash)
  returning * into v_user;

  insert into public.app_sessions (token, user_id)
  values (v_token, v_user.id);

  return jsonb_build_object(
    'token', v_token,
    'user', jsonb_build_object(
      'id', v_user.id,
      'username', v_user.username,
      'createdAt', v_user.created_at
    )
  );
end;
$$;

create or replace function public.login_app_user(p_username text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_clean text := btrim(p_username);
  v_user public.app_users;
  v_hash text;
  v_token text := encode(gen_random_bytes(32), 'hex');
begin
  select * into v_user
  from public.app_users
  where username_lower = lower(v_clean);

  if not found then
    raise exception 'Invalid username or password';
  end if;

  v_hash := encode(digest('astral-user-v1:' || v_user.password_salt || ':' || coalesce(p_password, ''), 'sha256'), 'hex');
  if v_hash <> v_user.password_hash then
    raise exception 'Invalid username or password';
  end if;

  insert into public.app_sessions (token, user_id)
  values (v_token, v_user.id);

  return jsonb_build_object(
    'token', v_token,
    'user', jsonb_build_object(
      'id', v_user.id,
      'username', v_user.username,
      'createdAt', v_user.created_at
    )
  );
end;
$$;

create or replace function public.get_session_user(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.app_users;
begin
  select u.* into v_user
  from public.app_sessions s
  join public.app_users u on u.id = s.user_id
  where s.token = p_token;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_user.id,
    'username', v_user.username,
    'createdAt', v_user.created_at
  );
end;
$$;

create or replace function public.logout_app_session(p_token text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.app_sessions where token = p_token;
$$;

create or replace function public.create_track_record(
  p_token text,
  p_title text,
  p_artist text,
  p_genre text,
  p_description text,
  p_audio_url text,
  p_audio_storage_path text,
  p_cover_url text,
  p_cover_storage_path text,
  p_file_name text,
  p_mime_type text,
  p_file_size bigint,
  p_duration double precision
)
returns public.tracks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.app_users;
  v_track public.tracks;
begin
  select u.* into v_user
  from public.app_sessions s
  join public.app_users u on u.id = s.user_id
  where s.token = p_token;

  if not found then
    raise exception 'Authentication required to upload music';
  end if;

  insert into public.tracks (
    title, artist, genre, description,
    uploader_id, uploader_username,
    audio_url, audio_storage_path,
    cover_url, cover_storage_path,
    file_name, mime_type, file_size, duration
  )
  values (
    btrim(p_title), btrim(coalesce(p_artist, '')), btrim(coalesce(p_genre, 'Cosmic')),
    btrim(coalesce(p_description, '')),
    v_user.id, v_user.username,
    p_audio_url, p_audio_storage_path,
    p_cover_url, p_cover_storage_path,
    p_file_name, p_mime_type, p_file_size, p_duration
  )
  returning * into v_track;

  return v_track;
end;
$$;

create or replace function public.vote_on_track(
  p_token text,
  p_track_id uuid,
  p_vote text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  select user_id into v_user_id
  from public.app_sessions
  where token = p_token;

  if v_user_id is null then
    raise exception 'Please sign in to like or dislike tracks';
  end if;

  if p_vote is null or p_vote = '' then
    delete from public.track_votes where track_id = p_track_id and user_id = v_user_id;
  elsif p_vote in ('like', 'dislike') then
    insert into public.track_votes (track_id, user_id, vote)
    values (p_track_id, v_user_id, p_vote)
    on conflict (track_id, user_id) do update set vote = excluded.vote;
  else
    raise exception 'Invalid vote value';
  end if;
end;
$$;

-- Enforces: Uploader can edit ONLY their own upload; Developer Mode passcode can freely edit ANY upload.
create or replace function public.update_track_authorized(
  p_track_id uuid,
  p_title text,
  p_artist text,
  p_genre text,
  p_description text default null,
  p_token text default null,
  p_dev_passcode text default null
)
returns public.tracks
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_track public.tracks;
  v_user_id uuid;
  v_is_dev boolean := false;
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
begin
  select * into v_track from public.tracks where id = p_track_id;
  if not found then
    raise exception 'Track not found';
  end if;

  if btrim(coalesce(p_title, '')) = '' then
    raise exception 'Track title cannot be empty';
  end if;

  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then
      v_is_dev := true;
    else
      raise exception 'Invalid Developer Mode passcode';
    end if;
  end if;

  if not v_is_dev then
    select user_id into v_user_id from public.app_sessions where token = p_token;
    if v_user_id is null or v_user_id <> v_track.uploader_id then
      raise exception 'You can only edit music files that you uploaded';
    end if;
  end if;

  update public.tracks
  set title = btrim(p_title),
      artist = coalesce(nullif(btrim(p_artist), ''), v_track.uploader_username),
      genre = coalesce(nullif(btrim(p_genre), ''), 'Cosmic'),
      description = coalesce(p_description, v_track.description)
  where id = p_track_id
  returning * into v_track;

  return v_track;
end;
$$;

-- Enforces: Uploader can delete ONLY their own upload; Developer Mode passcode can delete ANY upload.
create or replace function public.delete_track_authorized(
  p_track_id uuid,
  p_token text default null,
  p_dev_passcode text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_track public.tracks;
  v_user_id uuid;
  v_is_dev boolean := false;
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
begin
  select * into v_track from public.tracks where id = p_track_id;
  if not found then
    raise exception 'Track not found';
  end if;

  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then
      v_is_dev := true;
    else
      raise exception 'Invalid Developer Mode passcode';
    end if;
  end if;

  if not v_is_dev then
    select user_id into v_user_id from public.app_sessions where token = p_token;
    if v_user_id is null or v_user_id <> v_track.uploader_id then
      raise exception 'You can only delete music files that you uploaded';
    end if;
  end if;

  -- Remove track from any playlists
  update public.playlists
  set track_ids = array_remove(track_ids, p_track_id),
      updated_at = now()
  where p_track_id = any(track_ids);

  delete from public.tracks where id = p_track_id;

  return jsonb_build_object(
    'audio_storage_path', v_track.audio_storage_path,
    'cover_storage_path', v_track.cover_storage_path
  );
end;
$$;

create or replace function public.create_user_playlist(
  p_token text,
  p_name text,
  p_description text,
  p_is_public boolean,
  p_initial_track_id uuid default null
)
returns public.playlists
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.app_users;
  v_playlist public.playlists;
  v_tracks uuid[] := '{}';
begin
  select u.* into v_user
  from public.app_sessions s
  join public.app_users u on u.id = s.user_id
  where s.token = p_token;

  if not found then
    raise exception 'Please sign in to create a playlist';
  end if;

  if p_initial_track_id is not null then
    v_tracks := array[p_initial_track_id];
  end if;

  insert into public.playlists (name, description, owner_id, owner_username, is_public, track_ids)
  values (btrim(p_name), btrim(coalesce(p_description, '')), v_user.id, v_user.username, coalesce(p_is_public, true), v_tracks)
  returning * into v_playlist;

  return v_playlist;
end;
$$;

create or replace function public.update_playlist_tracks_authorized(
  p_token text,
  p_playlist_id uuid,
  p_track_ids uuid[]
)
returns public.playlists
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_playlist public.playlists;
begin
  select user_id into v_user_id from public.app_sessions where token = p_token;
  select * into v_playlist from public.playlists where id = p_playlist_id;

  if not found then
    raise exception 'Playlist not found';
  end if;

  if v_user_id is null or v_user_id <> v_playlist.owner_id then
    raise exception 'Only the playlist creator can edit this playlist';
  end if;

  update public.playlists
  set track_ids = coalesce(p_track_ids, '{}'),
      updated_at = now()
  where id = p_playlist_id
  returning * into v_playlist;

  return v_playlist;
end;
$$;

create or replace function public.delete_playlist_authorized(
  p_playlist_id uuid,
  p_token text default null,
  p_dev_passcode text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_playlist public.playlists;
  v_user_id uuid;
  v_is_dev boolean := false;
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
begin
  select * into v_playlist from public.playlists where id = p_playlist_id;
  if not found then
    raise exception 'Playlist not found';
  end if;

  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then
      v_is_dev := true;
    else
      raise exception 'Invalid Developer Mode passcode';
    end if;
  end if;

  if not v_is_dev then
    select user_id into v_user_id from public.app_sessions where token = p_token;
    if v_user_id is null or v_user_id <> v_playlist.owner_id then
      raise exception 'Only the playlist creator can delete this playlist';
    end if;
  end if;

  delete from public.playlists where id = p_playlist_id;
end;
$$;
