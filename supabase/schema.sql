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
  avatar_url text,
  avatar_storage_path text,
  created_at timestamptz not null default now()
);

alter table public.app_users add column if not exists avatar_url text;
alter table public.app_users add column if not exists avatar_storage_path text;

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
  sub_genres text[] not null default '{}',
  description text not null default '',
  uploader_id uuid not null references public.app_users(id) on delete cascade,
  uploader_username text not null,
  allowed_editors text[] not null default '{}',
  allow_anyone_to_edit boolean not null default false,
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

alter table public.tracks add column if not exists allowed_editors text[] not null default '{}';
alter table public.tracks add column if not exists allow_anyone_to_edit boolean not null default false;
alter table public.tracks add column if not exists exclude_from_global_stream boolean not null default false;
alter table public.tracks add column if not exists sub_genres text[] not null default '{}';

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
  cover_url text,
  cover_storage_path text,
  allowed_editors text[] not null default '{}',
  allow_anyone_to_edit boolean not null default false,
  semi_playlists jsonb not null default '[]'::jsonb,
  track_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.playlists add column if not exists cover_url text;
alter table public.playlists add column if not exists cover_storage_path text;
alter table public.playlists add column if not exists allowed_editors text[] not null default '{}';
alter table public.playlists add column if not exists allow_anyone_to_edit boolean not null default false;
alter table public.playlists add column if not exists semi_playlists jsonb not null default '[]'::jsonb;

create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Cosmic Thought',
  body text not null,
  category text not null default 'General',
  attached_track_id uuid references public.tracks(id) on delete set null,
  author_id uuid not null references public.app_users(id) on delete cascade,
  author_username text not null,
  liked_by uuid[] not null default '{}',
  comments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.music_requests (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text not null default 'Unknown Artist',
  genre text not null default 'Cosmic',
  notes text not null default '',
  requester_id uuid not null references public.app_users(id) on delete cascade,
  requester_username text not null,
  upvoted_by uuid[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'added')),
  fulfilled_track_id uuid references public.tracks(id) on delete set null,
  fulfilled_by_username text,
  created_at timestamptz not null default now()
);

-- 2. Row Level Security
alter table public.app_users enable row level security;
alter table public.app_sessions enable row level security;
alter table public.tracks enable row level security;
alter table public.track_votes enable row level security;
alter table public.playlists enable row level security;
alter table public.community_posts enable row level security;
alter table public.music_requests enable row level security;

drop policy if exists "Public can read tracks" on public.tracks;
create policy "Public can read tracks" on public.tracks for select using (true);

drop policy if exists "Public can read votes" on public.track_votes;
create policy "Public can read votes" on public.track_votes for select using (true);

drop policy if exists "Public can read playlists" on public.playlists;
create policy "Public can read playlists" on public.playlists for select using (true);

drop policy if exists "Public can read community posts" on public.community_posts;
create policy "Public can read community posts" on public.community_posts for select using (true);

drop policy if exists "Public can read music requests" on public.music_requests;
create policy "Public can read music requests" on public.music_requests for select using (true);

-- 3. Storage bucket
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

-- 4. RPC Functions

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
  if v_clean = '' then raise exception 'Username cannot be empty'; end if;
  if p_password is null or length(p_password) = 0 then raise exception 'Password cannot be empty'; end if;
  if exists (select 1 from public.app_users where username_lower = lower(v_clean)) then
    raise exception 'Username "%" is already taken', v_clean;
  end if;

  v_hash := encode(digest('astral-user-v1:' || v_salt || ':' || p_password, 'sha256'), 'hex');

  insert into public.app_users (username, username_lower, password_salt, password_hash)
  values (v_clean, lower(v_clean), v_salt, v_hash)
  returning * into v_user;

  insert into public.app_sessions (token, user_id) values (v_token, v_user.id);

  return jsonb_build_object(
    'token', v_token,
    'user', jsonb_strip_nulls(jsonb_build_object(
      'id', v_user.id::text,
      'username', v_user.username,
      'avatarUrl', v_user.avatar_url,
      'createdAt', v_user.created_at
    ))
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
  select * into v_user from public.app_users where username_lower = lower(v_clean);
  if not found then raise exception 'Invalid username or password'; end if;

  v_hash := encode(digest('astral-user-v1:' || v_user.password_salt || ':' || coalesce(p_password, ''), 'sha256'), 'hex');
  if v_hash <> v_user.password_hash then raise exception 'Invalid username or password'; end if;

  insert into public.app_sessions (token, user_id) values (v_token, v_user.id);

  return jsonb_build_object(
    'token', v_token,
    'user', jsonb_strip_nulls(jsonb_build_object(
      'id', v_user.id::text,
      'username', v_user.username,
      'avatarUrl', v_user.avatar_url,
      'createdAt', v_user.created_at
    ))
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

  if not found then return null; end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'id', v_user.id::text,
    'username', v_user.username,
    'avatarUrl', v_user.avatar_url,
    'createdAt', v_user.created_at
  ));
end;
$$;

create or replace function public.update_user_avatar(
  p_token text default null,
  p_avatar_url text default null,
  p_avatar_storage_path text default null,
  p_remove_avatar boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.app_users;
  v_old_storage_path text;
begin
  if p_token is null or btrim(p_token) = '' then
    raise exception 'Please sign in to change your profile picture';
  end if;

  select u.* into v_user
  from public.app_sessions s
  join public.app_users u on u.id = s.user_id
  where s.token = p_token;

  if not found then
    raise exception 'Please sign in to change your profile picture';
  end if;

  v_old_storage_path := v_user.avatar_storage_path;

  if coalesce(p_remove_avatar, false) then
    update public.app_users
    set avatar_url = null,
        avatar_storage_path = null
    where id = v_user.id
    returning * into v_user;
  else
    update public.app_users
    set avatar_url = nullif(btrim(coalesce(p_avatar_url, '')), ''),
        avatar_storage_path = nullif(btrim(coalesce(p_avatar_storage_path, '')), '')
    where id = v_user.id
    returning * into v_user;
  end if;

  return jsonb_build_object(
    'user', jsonb_strip_nulls(jsonb_build_object(
      'id', v_user.id::text,
      'username', v_user.username,
      'avatarUrl', v_user.avatar_url,
      'createdAt', v_user.created_at
    )),
    'oldStoragePath', v_old_storage_path
  );
end;
$$;

create or replace function public.list_public_user_avatars()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_object_agg(u.username_lower, u.avatar_url),
    '{}'::jsonb
  )
  from public.app_users u
  where u.avatar_url is not null and btrim(u.avatar_url) <> '';
$$;

grant execute on function public.update_user_avatar(text, text, text, boolean) to anon, authenticated;
grant execute on function public.list_public_user_avatars() to anon, authenticated;

create or replace function public.logout_app_session(p_token text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.app_sessions where token = p_token;
$$;

drop function if exists public.create_track_record(
  text, text, text, text, text, text, text, text, text, text, text, bigint, double precision, text[], boolean
);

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
  p_duration double precision,
  p_allowed_editors text[] default '{}',
  p_allow_anyone_to_edit boolean default false,
  p_sub_genres text[] default '{}'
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

  if not found then raise exception 'Authentication required to upload music'; end if;

  insert into public.tracks (
    title, artist, genre, sub_genres, description,
    uploader_id, uploader_username,
    allowed_editors, allow_anyone_to_edit,
    audio_url, audio_storage_path,
    cover_url, cover_storage_path,
    file_name, mime_type, file_size, duration
  )
  values (
    btrim(p_title), btrim(coalesce(p_artist, '')), btrim(coalesce(p_genre, 'Cosmic')),
    coalesce(p_sub_genres, '{}'),
    btrim(coalesce(p_description, '')),
    v_user.id, v_user.username,
    coalesce(p_allowed_editors, '{}'), coalesce(p_allow_anyone_to_edit, false),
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
  select user_id into v_user_id from public.app_sessions where token = p_token;
  if v_user_id is null then raise exception 'Please sign in to like or dislike tracks'; end if;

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

drop function if exists public.update_track_authorized(uuid, text, text, text, text, text, text, boolean, text[], boolean, text, text);
drop function if exists public.update_track_authorized(
  uuid, text, text, text, text, text, text, boolean, text[], boolean, text, text,
  text, text, text, text, bigint, double precision
);
drop function if exists public.update_track_authorized(
  uuid, text, text, text, text, text, text, boolean, text[], boolean, text, text,
  text, text, text, text, bigint, double precision, boolean
);

create or replace function public.update_track_authorized(
  p_track_id uuid,
  p_title text,
  p_artist text,
  p_genre text,
  p_description text default null,
  p_cover_url text default null,
  p_cover_storage_path text default null,
  p_remove_cover boolean default false,
  p_allowed_editors text[] default null,
  p_allow_anyone_to_edit boolean default null,
  p_token text default null,
  p_dev_passcode text default null,
  p_audio_url text default null,
  p_audio_storage_path text default null,
  p_file_name text default null,
  p_mime_type text default null,
  p_file_size bigint default null,
  p_duration double precision default null,
  p_exclude_from_global_stream boolean default null,
  p_sub_genres text[] default null
)
returns public.tracks
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_track public.tracks;
  v_user public.app_users;
  v_is_dev boolean := false;
  v_is_owner boolean := false;
  v_is_granted boolean := false;
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
begin
  select * into v_track from public.tracks where id = p_track_id;
  if not found then raise exception 'Track not found'; end if;
  if btrim(coalesce(p_title, '')) = '' then raise exception 'Track title cannot be empty'; end if;

  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then
      v_is_dev := true;
    else
      raise exception 'Invalid Developer Mode passcode';
    end if;
  end if;

  if p_exclude_from_global_stream is not null and not v_is_dev then
    raise exception 'Developer Mode passcode required to change Global Stream visibility';
  end if;

  if p_token is not null then
    select u.* into v_user
    from public.app_sessions s
    join public.app_users u on u.id = s.user_id
    where s.token = p_token;
  end if;

  if v_user.id is not null then
    v_is_owner := (v_user.id = v_track.uploader_id);
    v_is_granted := (
      v_track.allow_anyone_to_edit
      or exists (
        select 1 from unnest(v_track.allowed_editors) ed
        where lower(ed) = lower(v_user.username)
      )
    );
  end if;

  if not v_is_dev and not v_is_owner and not v_is_granted then
    raise exception 'You do not have permission to edit this music file';
  end if;

  if p_file_size is not null and v_track.file_size > 0 and p_file_size >= v_track.file_size then
    raise exception 'Compressed audio is not smaller than the current track file';
  end if;

  update public.tracks
  set title = btrim(p_title),
      artist = coalesce(nullif(btrim(p_artist), ''), v_track.uploader_username),
      genre = coalesce(nullif(btrim(p_genre), ''), 'Cosmic'),
      sub_genres = coalesce(p_sub_genres, v_track.sub_genres),
      description = coalesce(p_description, v_track.description),
      audio_url = coalesce(p_audio_url, v_track.audio_url),
      audio_storage_path = coalesce(p_audio_storage_path, v_track.audio_storage_path),
      file_name = coalesce(p_file_name, v_track.file_name),
      mime_type = coalesce(p_mime_type, v_track.mime_type),
      file_size = coalesce(p_file_size, v_track.file_size),
      duration = case
        when p_duration is not null and p_duration > 0 then p_duration
        else v_track.duration
      end,
      cover_url = case
        when p_cover_url is not null then p_cover_url
        when coalesce(p_remove_cover, false) then null
        else v_track.cover_url
      end,
      cover_storage_path = case
        when p_cover_storage_path is not null then p_cover_storage_path
        when coalesce(p_remove_cover, false) then null
        else v_track.cover_storage_path
      end,
      allowed_editors = case
        when (v_is_owner or v_is_dev) and p_allowed_editors is not null then p_allowed_editors
        else v_track.allowed_editors
      end,
      allow_anyone_to_edit = case
        when (v_is_owner or v_is_dev) and p_allow_anyone_to_edit is not null then p_allow_anyone_to_edit
        else v_track.allow_anyone_to_edit
      end,
      exclude_from_global_stream = case
        when v_is_dev and p_exclude_from_global_stream is not null then p_exclude_from_global_stream
        else v_track.exclude_from_global_stream
      end
  where id = p_track_id
  returning * into v_track;

  return v_track;
end;
$$;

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
  if not found then raise exception 'Track not found'; end if;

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

  update public.playlists
  set track_ids = array_remove(track_ids, p_track_id), updated_at = now()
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
  p_initial_track_id uuid default null,
  p_cover_url text default null,
  p_cover_storage_path text default null,
  p_allowed_editors text[] default '{}',
  p_allow_anyone_to_edit boolean default false,
  p_semi_playlists jsonb default '[]'::jsonb,
  p_track_ids uuid[] default null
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
  if not found then raise exception 'Please sign in to create a playlist'; end if;

  if p_track_ids is not null then
    v_tracks := p_track_ids;
  elsif p_initial_track_id is not null then
    v_tracks := array[p_initial_track_id];
  end if;

  insert into public.playlists (
    name, description, owner_id, owner_username, is_public,
    cover_url, cover_storage_path, allowed_editors, allow_anyone_to_edit,
    semi_playlists, track_ids
  )
  values (
    btrim(p_name), btrim(coalesce(p_description, '')), v_user.id, v_user.username,
    coalesce(p_is_public, true),
    p_cover_url, p_cover_storage_path,
    coalesce(p_allowed_editors, '{}'), coalesce(p_allow_anyone_to_edit, false),
    coalesce(p_semi_playlists, '[]'::jsonb), v_tracks
  )
  returning * into v_playlist;

  return v_playlist;
end;
$$;

create or replace function public.update_playlist_authorized(
  p_playlist_id uuid,
  p_name text default null,
  p_description text default null,
  p_is_public boolean default null,
  p_cover_url text default null,
  p_cover_storage_path text default null,
  p_remove_cover boolean default false,
  p_allowed_editors text[] default null,
  p_allow_anyone_to_edit boolean default null,
  p_semi_playlists jsonb default null,
  p_track_ids uuid[] default null,
  p_token text default null,
  p_dev_passcode text default null
)
returns public.playlists
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_playlist public.playlists;
  v_user public.app_users;
  v_is_dev boolean := false;
  v_is_owner boolean := false;
  v_is_granted boolean := false;
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
begin
  select * into v_playlist from public.playlists where id = p_playlist_id;
  if not found then raise exception 'Playlist not found'; end if;

  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then
      v_is_dev := true;
    else
      raise exception 'Invalid Developer Mode passcode';
    end if;
  end if;

  if p_token is not null then
    select u.* into v_user
    from public.app_sessions s
    join public.app_users u on u.id = s.user_id
    where s.token = p_token;
  end if;

  if v_user.id is not null then
    v_is_owner := (v_user.id = v_playlist.owner_id);
    v_is_granted := (
      v_playlist.allow_anyone_to_edit
      or exists (
        select 1 from unnest(v_playlist.allowed_editors) ed
        where lower(ed) = lower(v_user.username)
      )
    );
  end if;

  if not v_is_dev and not v_is_owner and not v_is_granted then
    raise exception 'You do not have permission to edit this playlist';
  end if;

  update public.playlists
  set name = coalesce(nullif(btrim(p_name), ''), v_playlist.name),
      description = coalesce(p_description, v_playlist.description),
      is_public = case
        when (v_is_owner or v_is_dev) and p_is_public is not null then p_is_public
        else v_playlist.is_public
      end,
      cover_url = case
        when p_cover_url is not null then p_cover_url
        when coalesce(p_remove_cover, false) then null
        else v_playlist.cover_url
      end,
      cover_storage_path = case
        when p_cover_storage_path is not null then p_cover_storage_path
        when coalesce(p_remove_cover, false) then null
        else v_playlist.cover_storage_path
      end,
      allowed_editors = case
        when (v_is_owner or v_is_dev) and p_allowed_editors is not null then p_allowed_editors
        else v_playlist.allowed_editors
      end,
      allow_anyone_to_edit = case
        when (v_is_owner or v_is_dev) and p_allow_anyone_to_edit is not null then p_allow_anyone_to_edit
        else v_playlist.allow_anyone_to_edit
      end,
      semi_playlists = coalesce(p_semi_playlists, v_playlist.semi_playlists),
      track_ids = coalesce(p_track_ids, v_playlist.track_ids),
      updated_at = now()
  where id = p_playlist_id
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
begin
  return public.update_playlist_authorized(
    p_playlist_id := p_playlist_id,
    p_track_ids := p_track_ids,
    p_token := p_token
  );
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
  if not found then raise exception 'Playlist not found'; end if;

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

-- Community Post RPCs
create or replace function public.create_community_post(
  p_token text,
  p_title text,
  p_body text,
  p_category text,
  p_attached_track_id uuid default null
)
returns public.community_posts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.app_users;
  v_post public.community_posts;
begin
  select u.* into v_user from public.app_sessions s join public.app_users u on u.id = s.user_id where s.token = p_token;
  if not found then raise exception 'Please sign in to post'; end if;

  insert into public.community_posts (title, body, category, attached_track_id, author_id, author_username)
  values (btrim(coalesce(p_title, 'Cosmic Thought')), btrim(p_body), btrim(coalesce(p_category, 'General')), p_attached_track_id, v_user.id, v_user.username)
  returning * into v_post;

  return v_post;
end;
$$;

create or replace function public.toggle_like_community_post(p_token text, p_post_id uuid)
returns public.community_posts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_post public.community_posts;
begin
  select user_id into v_user_id from public.app_sessions where token = p_token;
  if v_user_id is null then raise exception 'Please sign in to like posts'; end if;

  select * into v_post from public.community_posts where id = p_post_id;
  if not found then raise exception 'Post not found'; end if;

  if v_user_id = any(v_post.liked_by) then
    update public.community_posts set liked_by = array_remove(liked_by, v_user_id) where id = p_post_id returning * into v_post;
  else
    update public.community_posts set liked_by = array_append(liked_by, v_user_id) where id = p_post_id returning * into v_post;
  end if;

  return v_post;
end;
$$;

create or replace function public.add_community_comment(p_token text, p_post_id uuid, p_body text)
returns public.community_posts
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user public.app_users;
  v_post public.community_posts;
  v_cmt jsonb;
begin
  select u.* into v_user from public.app_sessions s join public.app_users u on u.id = s.user_id where s.token = p_token;
  if not found then raise exception 'Please sign in to comment'; end if;

  v_cmt := jsonb_build_object(
    'id', 'cmt-' || encode(gen_random_bytes(8), 'hex'),
    'authorId', v_user.id,
    'authorUsername', v_user.username,
    'body', btrim(p_body),
    'createdAt', now()
  );

  update public.community_posts
  set comments = coalesce(comments, '[]'::jsonb) || jsonb_build_array(v_cmt)
  where id = p_post_id
  returning * into v_post;

  return v_post;
end;
$$;

create or replace function public.delete_community_post_authorized(
  p_post_id uuid,
  p_token text default null,
  p_dev_passcode text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_post public.community_posts;
  v_user_id uuid;
  v_is_dev boolean := false;
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
begin
  select * into v_post from public.community_posts where id = p_post_id;
  if not found then raise exception 'Post not found'; end if;

  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then v_is_dev := true;
    else raise exception 'Invalid Developer Mode passcode'; end if;
  end if;

  if not v_is_dev then
    select user_id into v_user_id from public.app_sessions where token = p_token;
    if v_user_id is null or v_user_id <> v_post.author_id then
      raise exception 'You can only delete your own posts';
    end if;
  end if;

  delete from public.community_posts where id = p_post_id;
end;
$$;

create or replace function public.delete_community_comment_authorized(
  p_post_id uuid,
  p_comment_id text,
  p_token text default null,
  p_dev_passcode text default null
)
returns public.community_posts
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_post public.community_posts;
  v_user_id uuid;
  v_is_dev boolean := false;
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
begin
  select * into v_post from public.community_posts where id = p_post_id;
  if not found then raise exception 'Post not found'; end if;

  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then v_is_dev := true;
    else raise exception 'Invalid Developer Mode passcode'; end if;
  end if;

  select user_id into v_user_id from public.app_sessions where token = p_token;

  update public.community_posts
  set comments = coalesce((
    select jsonb_agg(elem)
    from jsonb_array_elements(comments) elem
    where not (elem->>'id' = p_comment_id and (v_is_dev or elem->>'authorId' = v_user_id::text))
  ), '[]'::jsonb)
  where id = p_post_id
  returning * into v_post;

  return v_post;
end;
$$;

-- Music Requests RPCs
create or replace function public.create_music_request(
  p_token text,
  p_title text,
  p_artist text,
  p_genre text,
  p_notes text
)
returns public.music_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.app_users;
  v_req public.music_requests;
begin
  select u.* into v_user from public.app_sessions s join public.app_users u on u.id = s.user_id where s.token = p_token;
  if not found then raise exception 'Please sign in to request music'; end if;

  insert into public.music_requests (title, artist, genre, notes, requester_id, requester_username, upvoted_by)
  values (btrim(p_title), btrim(coalesce(p_artist, 'Unknown Artist')), btrim(coalesce(p_genre, 'Cosmic')), btrim(coalesce(p_notes, '')), v_user.id, v_user.username, array[v_user.id])
  returning * into v_req;

  return v_req;
end;
$$;

create or replace function public.toggle_upvote_music_request(p_token text, p_request_id uuid)
returns public.music_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_req public.music_requests;
begin
  select user_id into v_user_id from public.app_sessions where token = p_token;
  if v_user_id is null then raise exception 'Please sign in to upvote'; end if;

  select * into v_req from public.music_requests where id = p_request_id;
  if not found then raise exception 'Request not found'; end if;

  if v_user_id = any(v_req.upvoted_by) then
    update public.music_requests set upvoted_by = array_remove(upvoted_by, v_user_id) where id = p_request_id returning * into v_req;
  else
    update public.music_requests set upvoted_by = array_append(upvoted_by, v_user_id) where id = p_request_id returning * into v_req;
  end if;

  return v_req;
end;
$$;

create or replace function public.fulfill_music_request_authorized(
  p_request_id uuid,
  p_fulfilled_track_id uuid default null,
  p_token text default null,
  p_dev_passcode text default null
)
returns public.music_requests
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user public.app_users;
  v_req public.music_requests;
  v_is_dev boolean := false;
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
begin
  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then v_is_dev := true;
    else raise exception 'Invalid Developer Mode passcode'; end if;
  end if;

  if p_token is not null then
    select u.* into v_user from public.app_sessions s join public.app_users u on u.id = s.user_id where s.token = p_token;
  end if;

  if not v_is_dev and v_user.id is null then
    raise exception 'Please sign in to mark music as added';
  end if;

  update public.music_requests
  set status = 'added',
      fulfilled_track_id = p_fulfilled_track_id,
      fulfilled_by_username = coalesce(v_user.username, 'Developer')
  where id = p_request_id
  returning * into v_req;

  return v_req;
end;
$$;

create or replace function public.reopen_music_request_authorized(
  p_request_id uuid,
  p_token text default null,
  p_dev_passcode text default null
)
returns public.music_requests
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_req public.music_requests;
  v_user_id uuid;
  v_is_dev boolean := false;
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
begin
  select * into v_req from public.music_requests where id = p_request_id;
  if not found then raise exception 'Request not found'; end if;

  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then v_is_dev := true;
    else raise exception 'Invalid Developer Mode passcode'; end if;
  end if;

  select user_id into v_user_id from public.app_sessions where token = p_token;
  if not v_is_dev and (v_user_id is null or v_user_id <> v_req.requester_id) then
    raise exception 'Only the requester or Developer Mode can reopen';
  end if;

  update public.music_requests
  set status = 'open', fulfilled_track_id = null, fulfilled_by_username = null
  where id = p_request_id
  returning * into v_req;

  return v_req;
end;
$$;

create or replace function public.delete_music_request_authorized(
  p_request_id uuid,
  p_token text default null,
  p_dev_passcode text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_req public.music_requests;
  v_user_id uuid;
  v_is_dev boolean := false;
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
begin
  select * into v_req from public.music_requests where id = p_request_id;
  if not found then raise exception 'Request not found'; end if;

  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then v_is_dev := true;
    else raise exception 'Invalid Developer Mode passcode'; end if;
  end if;

  select user_id into v_user_id from public.app_sessions where token = p_token;
  if not v_is_dev and (v_user_id is null or v_user_id <> v_req.requester_id) then
    raise exception 'You can only delete your own music requests';
  end if;

  delete from public.music_requests where id = p_request_id;
end;
$$;

create or replace function public.list_registered_users_as_dev(
  p_dev_passcode text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
  v_result jsonb;
begin
  if p_dev_passcode is null or btrim(p_dev_passcode) = '' or
     encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') <> v_dev_hash then
    raise exception 'Invalid Developer Mode passcode';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_strip_nulls(jsonb_build_object(
        'id', u.id::text,
        'username', u.username,
        'avatarUrl', u.avatar_url,
        'createdAt', u.created_at
      ))
      order by u.created_at desc
    ),
    '[]'::jsonb
  )
  into v_result
  from public.app_users u;

  return v_result;
end;
$$;

create or replace function public.get_backend_storage_stats_as_dev(
  p_dev_passcode text
)
returns jsonb
language plpgsql
security definer
set search_path = public, storage, extensions
as $$
declare
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
  v_bucket_audio bigint := 0;
  v_bucket_covers bigint := 0;
  v_tracks_table_bytes bigint := 0;
  v_track_count bigint := 0;
  v_audio_bytes bigint := 0;
  v_total_used bigint := 0;
  v_storage_quota constant bigint := 1073741824; -- 1.00 GB Supabase Free Tier file storage
  v_db_quota constant bigint := 524288000;       -- 500 MB Supabase Free Tier Postgres DB
  v_db_bytes bigint := 0;
  v_remaining bigint := 0;
begin
  if p_dev_passcode is null or btrim(p_dev_passcode) = '' or
     encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') <> v_dev_hash then
    raise exception 'Invalid Developer Mode passcode';
  end if;

  select
    coalesce(sum(case when o.name like 'audio/%' then coalesce((o.metadata->>'size')::bigint, 0) else 0 end), 0),
    coalesce(sum(case when o.name not like 'audio/%' then coalesce((o.metadata->>'size')::bigint, 0) else 0 end), 0)
  into v_bucket_audio, v_bucket_covers
  from storage.objects o
  where o.bucket_id = 'music-files';

  select count(*), coalesce(sum(t.file_size), 0)
  into v_track_count, v_tracks_table_bytes
  from public.tracks t;

  v_audio_bytes := greatest(v_bucket_audio, v_tracks_table_bytes);
  v_total_used := v_bucket_audio + v_bucket_covers;
  if v_total_used = 0 and v_tracks_table_bytes > 0 then
    v_total_used := v_tracks_table_bytes;
  end if;

  select pg_database_size(current_database()) into v_db_bytes;

  v_remaining := greatest(0, v_storage_quota - v_total_used);

  return jsonb_build_object(
    'mode', 'supabase',
    'totalUsedBytes', v_total_used,
    'totalQuotaBytes', v_storage_quota,
    'remainingBytes', v_remaining,
    'usedPercent', round((v_total_used::numeric / v_storage_quota::numeric) * 100, 2),
    'audioBytes', v_audio_bytes,
    'coverBytes', v_bucket_covers,
    'databaseBytes', v_db_bytes,
    'databaseQuotaBytes', v_db_quota,
    'trackCount', v_track_count,
    'estimatedSongsRemaining', floor(v_remaining::numeric / 2306867.0),
    'quotaLabel', 'Supabase Free Tier · 1.00 GB File Bucket + 500 MB DB'
  );
end;
$$;

create or replace function public.delete_registered_user_as_dev(
  p_user_id uuid,
  p_dev_passcode text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
  v_user public.app_users;
  v_track_id uuid;
  v_storage_paths jsonb := '[]'::jsonb;
begin
  if p_dev_passcode is null or btrim(p_dev_passcode) = '' or
     encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') <> v_dev_hash then
    raise exception 'Invalid Developer Mode passcode';
  end if;

  select * into v_user from public.app_users where id = p_user_id;
  if not found then
    raise exception 'User account not found';
  end if;

  select coalesce(jsonb_agg(p), '[]'::jsonb)
  into v_storage_paths
  from (
    select avatar_storage_path as p from public.app_users where id = p_user_id and avatar_storage_path is not null
    union
    select audio_storage_path as p from public.tracks where uploader_id = p_user_id and audio_storage_path is not null
    union
    select cover_storage_path as p from public.tracks where uploader_id = p_user_id and cover_storage_path is not null
    union
    select cover_storage_path as p from public.playlists where owner_id = p_user_id and cover_storage_path is not null
  ) paths
  where p is not null and btrim(p) <> '';

  for v_track_id in
    select id from public.tracks where uploader_id = p_user_id
  loop
    update public.playlists
    set track_ids = array_remove(track_ids, v_track_id),
        updated_at = now()
    where owner_id <> p_user_id
      and v_track_id = any(track_ids);
  end loop;

  update public.community_posts
  set liked_by = array_remove(liked_by, p_user_id),
      comments = coalesce(
        (
          select jsonb_agg(c)
          from jsonb_array_elements(comments) as c
          where coalesce(c->>'authorId', '') <> p_user_id::text
        ),
        '[]'::jsonb
      )
  where author_id <> p_user_id;

  update public.music_requests
  set upvoted_by = array_remove(upvoted_by, p_user_id)
  where requester_id <> p_user_id
    and p_user_id = any(upvoted_by);

  update public.tracks
  set allowed_editors = array_remove(allowed_editors, v_user.username_lower)
  where uploader_id <> p_user_id
    and v_user.username_lower = any(allowed_editors);

  update public.playlists
  set allowed_editors = array_remove(allowed_editors, v_user.username_lower)
  where owner_id <> p_user_id
    and v_user.username_lower = any(allowed_editors);

  delete from public.app_users where id = p_user_id;

  return jsonb_build_object(
    'deletedUserId', v_user.id::text,
    'deletedUsername', v_user.username,
    'storagePaths', v_storage_paths
  );
end;
$$;

grant execute on function public.delete_registered_user_as_dev(uuid, text) to anon, authenticated;

-- Patch Notes Table & Developer RPCs
create table if not exists public.patch_notes (
  id uuid primary key default gen_random_uuid(),
  version text not null,
  title text not null,
  summary text not null default '',
  highlights text[] not null default '{}',
  changes jsonb not null default '[]'::jsonb,
  author_username text not null default 'Developer',
  released_at timestamptz not null default now()
);

alter table public.patch_notes enable row level security;

drop policy if exists "Public can read patch notes" on public.patch_notes;
create policy "Public can read patch notes"
  on public.patch_notes for select
  using (true);

create or replace function public.create_patch_note_as_dev(
  p_dev_passcode text,
  p_version text,
  p_title text,
  p_summary text default '',
  p_highlights text[] default '{}',
  p_changes jsonb default '[]'::jsonb,
  p_author_username text default 'Developer'
)
returns public.patch_notes
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
  v_note public.patch_notes;
begin
  if p_dev_passcode is null or btrim(p_dev_passcode) = '' or
     encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') <> v_dev_hash then
    raise exception 'Developer Mode passcode required to publish patch notes';
  end if;

  if btrim(coalesce(p_version, '')) = '' or btrim(coalesce(p_title, '')) = '' then
    raise exception 'Version and title are required';
  end if;

  insert into public.patch_notes (
    version, title, summary, highlights, changes, author_username
  )
  values (
    btrim(p_version),
    btrim(p_title),
    btrim(coalesce(p_summary, '')),
    coalesce(p_highlights, '{}'),
    coalesce(p_changes, '[]'::jsonb),
    coalesce(nullif(btrim(p_author_username), ''), 'Developer')
  )
  returning * into v_note;

  return v_note;
end;
$$;

create or replace function public.delete_patch_note_as_dev(
  p_note_id uuid,
  p_dev_passcode text
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
begin
  if p_dev_passcode is null or btrim(p_dev_passcode) = '' or
     encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') <> v_dev_hash then
    raise exception 'Developer Mode passcode required to delete patch notes';
  end if;

  delete from public.patch_notes where id = p_note_id;
end;
$$;

grant execute on function public.create_patch_note_as_dev(
  text, text, text, text, text[], jsonb, text
) to anon, authenticated;

grant execute on function public.delete_patch_note_as_dev(
  uuid, text
) to anon, authenticated;

-- Global Live Stream Forced Queue State & Developer RPC
create table if not exists public.global_stream_state (
  id text primary key default 'global' check (id = 'global'),
  queue_track_ids text[] not null default '{}',
  started_at_ms bigint not null default 0,
  updated_by text not null default 'Developer',
  updated_at timestamptz not null default now()
);

insert into public.global_stream_state (id, queue_track_ids, started_at_ms, updated_by)
values ('global', '{}', 0, 'System')
on conflict (id) do nothing;

alter table public.global_stream_state enable row level security;

drop policy if exists "Public can read global stream state" on public.global_stream_state;
create policy "Public can read global stream state"
  on public.global_stream_state for select
  using (true);

create or replace function public.set_global_stream_queue_as_dev(
  p_dev_passcode text,
  p_queue_track_ids text[] default '{}',
  p_started_at_ms bigint default 0,
  p_updated_by text default 'Developer'
)
returns public.global_stream_state
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
  v_state public.global_stream_state;
begin
  if p_dev_passcode is null or btrim(p_dev_passcode) = '' or
     encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') <> v_dev_hash then
    raise exception 'Developer Mode passcode required to control the Global Stream queue';
  end if;

  insert into public.global_stream_state (
    id, queue_track_ids, started_at_ms, updated_by, updated_at
  )
  values (
    'global',
    coalesce(p_queue_track_ids, '{}'),
    coalesce(p_started_at_ms, 0),
    coalesce(nullif(btrim(p_updated_by), ''), 'Developer'),
    now()
  )
  on conflict (id) do update
  set queue_track_ids = excluded.queue_track_ids,
      started_at_ms = excluded.started_at_ms,
      updated_by = excluded.updated_by,
      updated_at = now()
  returning * into v_state;

  return v_state;
end;
$$;

grant execute on function public.set_global_stream_queue_as_dev(
  text, text[], bigint, text
) to anon, authenticated;

-- v2.1 Social Profiles, Cloud Favourites, Track Lyrics & Global Stream Social Hub
alter table public.app_users add column if not exists bio text not null default '';
alter table public.app_users add column if not exists pinned_track_id text;
alter table public.app_users add column if not exists favourite_track_ids text[] not null default '{}';
alter table public.tracks add column if not exists lyrics text not null default '';
alter table public.global_stream_state add column if not exists chat_messages jsonb not null default '[]'::jsonb;
alter table public.global_stream_state add column if not exists recent_reactions jsonb not null default '[]'::jsonb;
alter table public.global_stream_state add column if not exists active_listeners jsonb not null default '{}'::jsonb;
alter table public.global_stream_state add column if not exists vote_round_key text not null default '';
alter table public.global_stream_state add column if not exists next_song_votes jsonb not null default '{}'::jsonb;
alter table public.global_stream_state add column if not exists locked_round_key text not null default '';

create or replace function public.serialize_app_user_json(p_user public.app_users)
returns jsonb
language sql
immutable
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p_user.id::text,
    'username', p_user.username,
    'avatarUrl', p_user.avatar_url,
    'bio', coalesce(p_user.bio, ''),
    'pinnedTrackId', p_user.pinned_track_id,
    'favouriteTrackIds', coalesce(to_jsonb(p_user.favourite_track_ids), '[]'::jsonb),
    'createdAt', p_user.created_at
  ));
$$;

create or replace function public.update_user_profile(
  p_token text,
  p_bio text default null,
  p_pinned_track_id text default null,
  p_clear_pinned boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user public.app_users;
begin
  select u.* into v_user
  from public.app_sessions s
  join public.app_users u on u.id = s.user_id
  where s.token = p_token;

  if not found then
    raise exception 'Authentication required';
  end if;

  update public.app_users
  set bio = case
        when p_bio is not null then left(btrim(p_bio), 280)
        else bio
      end,
      pinned_track_id = case
        when p_clear_pinned then null
        when p_pinned_track_id is not null then nullif(btrim(p_pinned_track_id), '')
        else pinned_track_id
      end
  where id = v_user.id
  returning * into v_user;

  return jsonb_build_object('user', public.serialize_app_user_json(v_user));
end;
$$;

grant execute on function public.update_user_profile(text, text, text, boolean) to anon, authenticated;

create or replace function public.sync_user_favourites(
  p_token text,
  p_favourite_track_ids text[]
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user public.app_users;
begin
  select u.* into v_user
  from public.app_sessions s
  join public.app_users u on u.id = s.user_id
  where s.token = p_token;

  if not found then
    raise exception 'Authentication required';
  end if;

  update public.app_users
  set favourite_track_ids = coalesce(p_favourite_track_ids, '{}')
  where id = v_user.id
  returning * into v_user;

  return jsonb_build_object(
    'favouriteTrackIds', coalesce(to_jsonb(v_user.favourite_track_ids), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.sync_user_favourites(text, text[]) to anon, authenticated;

create or replace function public.list_public_user_profiles()
returns jsonb
language sql
security definer
set search_path = public, extensions
as $$
  select coalesce(
    jsonb_agg(
      jsonb_strip_nulls(jsonb_build_object(
        'id', u.id::text,
        'username', u.username,
        'avatarUrl', u.avatar_url,
        'bio', coalesce(u.bio, ''),
        'pinnedTrackId', u.pinned_track_id,
        'createdAt', u.created_at
      ))
      order by u.created_at asc
    ),
    '[]'::jsonb
  )
  from public.app_users u;
$$;

grant execute on function public.list_public_user_profiles() to anon, authenticated;

create or replace function public.heartbeat_global_stream_listener(
  p_client_id text,
  p_token text default null,
  p_tuned_in boolean default false
)
returns public.global_stream_state
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_state public.global_stream_state;
  v_user public.app_users;
  v_now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
  v_cutoff_ms bigint := v_now_ms - 25000;
  v_rxn_cutoff_ms bigint := v_now_ms - 15000;
  v_cleaned_listeners jsonb := '{}'::jsonb;
  v_cleaned_reactions jsonb := '[]'::jsonb;
  v_listener_entry jsonb;
begin
  if p_client_id is null or btrim(p_client_id) = '' then
    select * into v_state from public.global_stream_state where id = 'global';
    return v_state;
  end if;

  if p_token is not null and btrim(p_token) <> '' then
    select u.* into v_user
    from public.app_sessions s
    join public.app_users u on u.id = s.user_id
    where s.token = p_token;
  end if;

  insert into public.global_stream_state (id) values ('global') on conflict (id) do nothing;
  select * into v_state from public.global_stream_state where id = 'global' for update;

  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb)
  into v_cleaned_listeners
  from jsonb_each(coalesce(v_state.active_listeners, '{}'::jsonb)) as e(k, v)
  where coalesce((v->>'updatedAtMs')::bigint, 0) >= v_cutoff_ms
    and k <> btrim(p_client_id);

  v_listener_entry := jsonb_strip_nulls(jsonb_build_object(
    'clientId', btrim(p_client_id),
    'userId', v_user.id::text,
    'username', v_user.username,
    'avatarUrl', v_user.avatar_url,
    'tunedIn', coalesce(p_tuned_in, false),
    'updatedAtMs', v_now_ms
  ));
  v_cleaned_listeners := v_cleaned_listeners || jsonb_build_object(btrim(p_client_id), v_listener_entry);

  select coalesce(jsonb_agg(elem), '[]'::jsonb)
  into v_cleaned_reactions
  from jsonb_array_elements(coalesce(v_state.recent_reactions, '[]'::jsonb)) as elem
  where coalesce((elem->>'createdAtMs')::bigint, 0) >= v_rxn_cutoff_ms;

  update public.global_stream_state
  set active_listeners = v_cleaned_listeners,
      recent_reactions = v_cleaned_reactions
  where id = 'global'
  returning * into v_state;

  return v_state;
end;
$$;

grant execute on function public.heartbeat_global_stream_listener(text, text, boolean) to anon, authenticated;

create or replace function public.post_global_stream_chat(
  p_token text default null,
  p_client_id text default null,
  p_guest_name text default null,
  p_body text default ''
)
returns public.global_stream_state
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_state public.global_stream_state;
  v_user public.app_users;
  v_clean_body text := left(btrim(coalesce(p_body, '')), 280);
  v_author_name text;
  v_msg jsonb;
  v_msgs jsonb;
begin
  if v_clean_body = '' then
    raise exception 'Message cannot be empty';
  end if;

  if p_token is not null and btrim(p_token) <> '' then
    select u.* into v_user
    from public.app_sessions s
    join public.app_users u on u.id = s.user_id
    where s.token = p_token;
  end if;

  if v_user.id is not null then
    v_author_name := v_user.username;
  else
    v_author_name := coalesce(nullif(left(btrim(coalesce(p_guest_name, '')), 24), ''), 'Stargazer');
  end if;

  insert into public.global_stream_state (id) values ('global') on conflict (id) do nothing;
  select * into v_state from public.global_stream_state where id = 'global' for update;

  v_msg := jsonb_strip_nulls(jsonb_build_object(
    'id', gen_random_uuid()::text,
    'authorId', v_user.id::text,
    'authorUsername', v_author_name,
    'avatarUrl', v_user.avatar_url,
    'isAuthenticated', (v_user.id is not null),
    'body', v_clean_body,
    'createdAt', now()
  ));

  select coalesce(jsonb_agg(elem), '[]'::jsonb)
  into v_msgs
  from (
    select elem
    from jsonb_array_elements(coalesce(v_state.chat_messages, '[]'::jsonb) || jsonb_build_array(v_msg)) with ordinality as t(elem, ord)
    order by ord desc
    limit 60
  ) sub;

  select coalesce(jsonb_agg(elem order by ord desc), '[]'::jsonb)
  into v_msgs
  from jsonb_array_elements(v_msgs) with ordinality as t(elem, ord);

  update public.global_stream_state
  set chat_messages = v_msgs
  where id = 'global'
  returning * into v_state;

  return v_state;
end;
$$;

grant execute on function public.post_global_stream_chat(text, text, text, text) to anon, authenticated;

create or replace function public.delete_global_stream_chat_message(
  p_message_id text,
  p_token text default null,
  p_dev_passcode text default null
)
returns public.global_stream_state
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_state public.global_stream_state;
  v_user_id uuid;
  v_is_dev boolean := false;
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
  v_msgs jsonb;
begin
  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then
      v_is_dev := true;
    else
      raise exception 'Invalid Developer Mode passcode';
    end if;
  end if;

  if p_token is not null and btrim(p_token) <> '' then
    select user_id into v_user_id from public.app_sessions where token = p_token;
  end if;

  select * into v_state from public.global_stream_state where id = 'global' for update;

  select coalesce(jsonb_agg(elem), '[]'::jsonb)
  into v_msgs
  from jsonb_array_elements(coalesce(v_state.chat_messages, '[]'::jsonb)) as elem
  where not (
    (elem->>'id') = p_message_id
    and (v_is_dev or (v_user_id is not null and (elem->>'authorId') = v_user_id::text))
  );

  update public.global_stream_state
  set chat_messages = v_msgs
  where id = 'global'
  returning * into v_state;

  return v_state;
end;
$$;

grant execute on function public.delete_global_stream_chat_message(text, text, text) to anon, authenticated;

create or replace function public.send_global_stream_reaction(
  p_client_id text,
  p_emoji text,
  p_username text default null
)
returns public.global_stream_state
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_state public.global_stream_state;
  v_now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
  v_cutoff_ms bigint := v_now_ms - 15000;
  v_rxns jsonb;
  v_new_rxn jsonb;
begin
  if p_emoji is null or not (p_emoji = any(array['✨', '🪐', '🔥', '💜', '🌙', '🎵'])) then
    raise exception 'Unsupported reaction';
  end if;

  insert into public.global_stream_state (id) values ('global') on conflict (id) do nothing;
  select * into v_state from public.global_stream_state where id = 'global' for update;

  v_new_rxn := jsonb_strip_nulls(jsonb_build_object(
    'id', gen_random_uuid()::text,
    'emoji', p_emoji,
    'username', nullif(left(btrim(coalesce(p_username, '')), 24), ''),
    'createdAtMs', v_now_ms
  ));

  select coalesce(jsonb_agg(elem), '[]'::jsonb)
  into v_rxns
  from (
    select elem
    from jsonb_array_elements(coalesce(v_state.recent_reactions, '[]'::jsonb) || jsonb_build_array(v_new_rxn)) with ordinality as t(elem, ord)
    where coalesce((elem->>'createdAtMs')::bigint, 0) >= v_cutoff_ms
    order by ord desc
    limit 40
  ) sub;

  update public.global_stream_state
  set recent_reactions = v_rxns
  where id = 'global'
  returning * into v_state;

  return v_state;
end;
$$;

grant execute on function public.send_global_stream_reaction(text, text, text) to anon, authenticated;

create or replace function public.vote_global_stream_next_song(
  p_client_id text,
  p_round_key text,
  p_track_id text
)
returns public.global_stream_state
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_state public.global_stream_state;
  v_votes jsonb;
begin
  if p_client_id is null or btrim(p_client_id) = '' or p_round_key is null or btrim(p_round_key) = '' then
    raise exception 'Invalid vote payload';
  end if;

  insert into public.global_stream_state (id) values ('global') on conflict (id) do nothing;
  select * into v_state from public.global_stream_state where id = 'global' for update;

  if v_state.vote_round_key <> p_round_key then
    v_votes := '{}'::jsonb;
  else
    v_votes := coalesce(v_state.next_song_votes, '{}'::jsonb);
  end if;

  if p_track_id is null or btrim(p_track_id) = '' then
    v_votes := v_votes - btrim(p_client_id);
  else
    v_votes := v_votes || jsonb_build_object(btrim(p_client_id), btrim(p_track_id));
  end if;

  update public.global_stream_state
  set vote_round_key = p_round_key,
      next_song_votes = v_votes
  where id = 'global'
  returning * into v_state;

  return v_state;
end;
$$;

grant execute on function public.vote_global_stream_next_song(text, text, text) to anon, authenticated;

create or replace function public.promote_global_stream_democracy_winner(
  p_round_key text,
  p_current_track_id text,
  p_current_started_at_ms bigint,
  p_candidate_ids text[]
)
returns public.global_stream_state
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_state public.global_stream_state;
  v_winner_id text;
begin
  insert into public.global_stream_state (id) values ('global') on conflict (id) do nothing;
  select * into v_state from public.global_stream_state where id = 'global' for update;

  if v_state.locked_round_key = p_round_key or v_state.vote_round_key <> p_round_key then
    return v_state;
  end if;

  select val into v_winner_id
  from jsonb_each_text(coalesce(v_state.next_song_votes, '{}'::jsonb)) as e(k, val)
  where val = any(coalesce(p_candidate_ids, '{}'))
  group by val
  order by count(*) desc, array_position(p_candidate_ids, val) asc
  limit 1;

  if v_winner_id is null then
    return v_state;
  end if;

  update public.global_stream_state
  set queue_track_ids = array[p_current_track_id, v_winner_id],
      started_at_ms = p_current_started_at_ms,
      updated_by = 'Community Vote',
      updated_at = now(),
      locked_round_key = p_round_key
  where id = 'global'
  returning * into v_state;

  return v_state;
end;
$$;

grant execute on function public.promote_global_stream_democracy_winner(text, text, bigint, text[]) to anon, authenticated;

-- v2.2 Ephemeral Zero-Storage-Bloat Constellation Listening Rooms (Auto-Prunes Idle > 2h, Max 25 Active)
create table if not exists public.constellation_rooms (
  slug text primary key,
  name text not null,
  vibe_tag text not null default 'Cosmic Chill',
  is_private boolean not null default false,
  access_code text,
  allow_guest_dj boolean not null default true,
  host_client_id text not null,
  host_user_id uuid,
  host_username text not null default 'Stargazer',
  queue_track_ids text[] not null default '{}',
  started_at_ms bigint not null default 0,
  is_paused boolean not null default false,
  paused_offset_sec double precision not null default 0,
  active_listeners jsonb not null default '{}'::jsonb,
  chat_messages jsonb not null default '[]'::jsonb,
  recent_reactions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.constellation_rooms enable row level security;

create or replace function public.prune_expired_constellation_rooms()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  delete from public.constellation_rooms
  where updated_at < now() - interval '2 hours';

  delete from public.constellation_rooms
  where slug in (
    select slug
    from public.constellation_rooms
    order by updated_at desc
    offset 25
  );
end;
$$;

create or replace function public.serialize_constellation_room_json(
  p_room public.constellation_rooms,
  p_include_hub boolean default true
)
returns jsonb
language plpgsql
stable
set search_path = public, extensions
as $$
declare
  v_now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
  v_listener_cutoff bigint := v_now_ms - 25000;
  v_rxn_cutoff bigint := v_now_ms - 15000;
  v_listeners jsonb := '[]'::jsonb;
  v_rxns jsonb := '[]'::jsonb;
  v_base jsonb;
begin
  select coalesce(
    jsonb_agg(
      jsonb_strip_nulls(jsonb_build_object(
        'clientId', coalesce(v->>'clientId', k),
        'username', v->>'username',
        'avatarUrl', v->>'avatarUrl',
        'tunedIn', coalesce((v->>'tunedIn')::boolean, true),
        'lastSeenMs', coalesce((v->>'lastSeenMs')::bigint, v_now_ms)
      ))
      order by coalesce((v->>'lastSeenMs')::bigint, 0) desc
    ),
    '[]'::jsonb
  )
  into v_listeners
  from jsonb_each(coalesce(p_room.active_listeners, '{}'::jsonb)) as e(k, v)
  where coalesce((v->>'lastSeenMs')::bigint, 0) >= v_listener_cutoff;

  v_base := jsonb_build_object(
    'slug', p_room.slug,
    'name', p_room.name,
    'vibeTag', p_room.vibe_tag,
    'isPrivate', p_room.is_private,
    'hasAccessCode', (p_room.access_code is not null and btrim(p_room.access_code) <> ''),
    'allowGuestDj', p_room.allow_guest_dj,
    'hostClientId', p_room.host_client_id,
    'hostUsername', p_room.host_username,
    'queueTrackIds', coalesce(to_jsonb(p_room.queue_track_ids), '[]'::jsonb),
    'startedAtMs', p_room.started_at_ms,
    'isPaused', p_room.is_paused,
    'pausedOffsetSec', p_room.paused_offset_sec,
    'listenerCount', jsonb_array_length(v_listeners),
    'activeListeners', v_listeners,
    'updatedAt', p_room.updated_at,
    'expiresAt', (p_room.updated_at + interval '2 hours')
  );

  if not p_include_hub then
    return v_base;
  end if;

  select coalesce(jsonb_agg(elem), '[]'::jsonb)
  into v_rxns
  from jsonb_array_elements(coalesce(p_room.recent_reactions, '[]'::jsonb)) as elem
  where coalesce((elem->>'createdAtMs')::bigint, 0) >= v_rxn_cutoff;

  return v_base || jsonb_build_object(
    'chatMessages', coalesce(p_room.chat_messages, '[]'::jsonb),
    'recentReactions', v_rxns
  );
end;
$$;

create or replace function public.list_public_constellation_rooms()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_result jsonb;
begin
  perform public.prune_expired_constellation_rooms();

  select coalesce(
    jsonb_agg(public.serialize_constellation_room_json(r, false) order by r.updated_at desc),
    '[]'::jsonb
  )
  into v_result
  from public.constellation_rooms r
  where r.is_private = false;

  return v_result;
end;
$$;

grant execute on function public.list_public_constellation_rooms() to anon, authenticated;

create or replace function public.save_constellation_room(
  p_slug text,
  p_name text,
  p_vibe_tag text default 'Cosmic Chill',
  p_is_private boolean default false,
  p_access_code text default null,
  p_allow_guest_dj boolean default true,
  p_client_id text default '',
  p_token text default null,
  p_guest_name text default null,
  p_queue_track_ids text[] default '{}',
  p_started_at_ms bigint default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_clean_slug text := lower(regexp_replace(btrim(coalesce(p_slug, '')), '[^a-zA-Z0-9-]+', '-', 'g'));
  v_clean_name text := left(btrim(coalesce(p_name, '')), 60);
  v_user public.app_users;
  v_host_name text;
  v_existing public.constellation_rooms;
  v_room public.constellation_rooms;
  v_now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
  v_listeners jsonb;
begin
  perform public.prune_expired_constellation_rooms();

  v_clean_slug := regexp_replace(v_clean_slug, '(^-+|-+$)', '', 'g');
  v_clean_slug := left(v_clean_slug, 48);
  if v_clean_slug = '' then
    v_clean_slug := 'room-' || substr(md5(random()::text), 1, 6);
  end if;
  if v_clean_name = '' then
    raise exception 'Room name is required';
  end if;
  if btrim(coalesce(p_client_id, '')) = '' then
    raise exception 'Client ID is required';
  end if;

  if p_token is not null and btrim(p_token) <> '' then
    select u.* into v_user
    from public.app_sessions s
    join public.app_users u on u.id = s.user_id
    where s.token = p_token;
  end if;

  v_host_name := coalesce(
    v_user.username,
    nullif(left(btrim(coalesce(p_guest_name, '')), 24), ''),
    'Stargazer'
  );

  select * into v_existing from public.constellation_rooms where slug = v_clean_slug;
  if found then
    if v_existing.host_client_id <> btrim(p_client_id)
       and (v_user.id is null or v_existing.host_user_id is distinct from v_user.id) then
      raise exception 'A Constellation Room with that invite slug is already active';
    end if;
  end if;

  v_listeners := jsonb_build_object(
    btrim(p_client_id),
    jsonb_strip_nulls(jsonb_build_object(
      'clientId', btrim(p_client_id),
      'username', v_host_name,
      'avatarUrl', v_user.avatar_url,
      'tunedIn', true,
      'lastSeenMs', v_now_ms
    ))
  );

  insert into public.constellation_rooms (
    slug, name, vibe_tag, is_private, access_code, allow_guest_dj,
    host_client_id, host_user_id, host_username,
    queue_track_ids, started_at_ms, is_paused, paused_offset_sec,
    active_listeners, updated_at
  )
  values (
    v_clean_slug,
    v_clean_name,
    coalesce(nullif(left(btrim(coalesce(p_vibe_tag, '')), 32), ''), 'Cosmic Chill'),
    coalesce(p_is_private, false),
    nullif(left(btrim(coalesce(p_access_code, '')), 32), ''),
    coalesce(p_allow_guest_dj, true),
    btrim(p_client_id),
    v_user.id,
    v_host_name,
    coalesce(p_queue_track_ids, '{}'),
    case when coalesce(p_started_at_ms, 0) > 0 then p_started_at_ms else v_now_ms end,
    false,
    0,
    v_listeners,
    now()
  )
  on conflict (slug) do update
  set name = excluded.name,
      vibe_tag = excluded.vibe_tag,
      is_private = excluded.is_private,
      access_code = excluded.access_code,
      allow_guest_dj = excluded.allow_guest_dj,
      updated_at = now()
  returning * into v_room;

  return public.serialize_constellation_room_json(v_room, true);
end;
$$;

grant execute on function public.save_constellation_room(text, text, text, boolean, text, boolean, text, text, text, text[], bigint) to anon, authenticated;

create or replace function public.get_or_heartbeat_constellation_room(
  p_slug text,
  p_client_id text,
  p_access_code text default null,
  p_token text default null,
  p_guest_name text default null,
  p_tuned_in boolean default true,
  p_leaving boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_room public.constellation_rooms;
  v_user public.app_users;
  v_now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
  v_cutoff_ms bigint := v_now_ms - 25000;
  v_rxn_cutoff_ms bigint := v_now_ms - 15000;
  v_cleaned_listeners jsonb := '{}'::jsonb;
  v_cleaned_rxns jsonb := '[]'::jsonb;
  v_display_name text;
begin
  perform public.prune_expired_constellation_rooms();

  select * into v_room
  from public.constellation_rooms
  where slug = lower(btrim(coalesce(p_slug, '')))
  for update;

  if not found then
    raise exception 'Constellation Room not found or has dissolved';
  end if;

  if p_token is not null and btrim(p_token) <> '' then
    select u.* into v_user
    from public.app_sessions s
    join public.app_users u on u.id = s.user_id
    where s.token = p_token;
  end if;

  if v_room.access_code is not null and btrim(v_room.access_code) <> ''
     and v_room.host_client_id <> btrim(coalesce(p_client_id, ''))
     and (v_user.id is null or v_room.host_user_id is distinct from v_user.id) then
    if btrim(coalesce(p_access_code, '')) <> btrim(v_room.access_code) then
      raise exception 'PASSCODE_REQUIRED:This Constellation Room requires an invite code';
    end if;
  end if;

  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb)
  into v_cleaned_listeners
  from jsonb_each(coalesce(v_room.active_listeners, '{}'::jsonb)) as e(k, v)
  where coalesce((v->>'lastSeenMs')::bigint, 0) >= v_cutoff_ms
    and k <> btrim(coalesce(p_client_id, ''));

  if not coalesce(p_leaving, false) and btrim(coalesce(p_client_id, '')) <> '' then
    v_display_name := coalesce(
      v_user.username,
      nullif(left(btrim(coalesce(p_guest_name, '')), 24), '')
    );
    v_cleaned_listeners := v_cleaned_listeners || jsonb_build_object(
      btrim(p_client_id),
      jsonb_strip_nulls(jsonb_build_object(
        'clientId', btrim(p_client_id),
        'username', v_display_name,
        'avatarUrl', v_user.avatar_url,
        'tunedIn', coalesce(p_tuned_in, true),
        'lastSeenMs', v_now_ms
      ))
    );
  end if;

  select coalesce(jsonb_agg(elem), '[]'::jsonb)
  into v_cleaned_rxns
  from jsonb_array_elements(coalesce(v_room.recent_reactions, '[]'::jsonb)) as elem
  where coalesce((elem->>'createdAtMs')::bigint, 0) >= v_rxn_cutoff_ms;

  update public.constellation_rooms
  set active_listeners = v_cleaned_listeners,
      recent_reactions = v_cleaned_rxns,
      updated_at = case when coalesce(p_leaving, false) then updated_at else now() end
  where slug = v_room.slug
  returning * into v_room;

  return public.serialize_constellation_room_json(v_room, true);
end;
$$;

grant execute on function public.get_or_heartbeat_constellation_room(text, text, text, text, text, boolean, boolean) to anon, authenticated;

create or replace function public.update_constellation_room_playback(
  p_slug text,
  p_client_id text,
  p_access_code text default null,
  p_token text default null,
  p_dev_passcode text default null,
  p_queue_track_ids text[] default null,
  p_started_at_ms bigint default null,
  p_is_paused boolean default null,
  p_paused_offset_sec double precision default null,
  p_allow_guest_dj boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_room public.constellation_rooms;
  v_user public.app_users;
  v_is_host boolean := false;
  v_is_dev boolean := false;
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
begin
  select * into v_room
  from public.constellation_rooms
  where slug = lower(btrim(coalesce(p_slug, '')))
  for update;

  if not found then
    raise exception 'Constellation Room not found';
  end if;

  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then
      v_is_dev := true;
    end if;
  end if;

  if p_token is not null and btrim(p_token) <> '' then
    select u.* into v_user
    from public.app_sessions s
    join public.app_users u on u.id = s.user_id
    where s.token = p_token;
  end if;

  v_is_host := (v_room.host_client_id = btrim(coalesce(p_client_id, '')))
    or (v_user.id is not null and v_room.host_user_id = v_user.id);

  if not v_is_host and not v_is_dev then
    if v_room.access_code is not null and btrim(v_room.access_code) <> ''
       and btrim(coalesce(p_access_code, '')) <> btrim(v_room.access_code) then
      raise exception 'Invalid room invite code';
    end if;
    if not v_room.allow_guest_dj then
      raise exception 'Only the Room Host can control playback right now';
    end if;
  end if;

  update public.constellation_rooms
  set queue_track_ids = coalesce(p_queue_track_ids, queue_track_ids),
      started_at_ms = coalesce(p_started_at_ms, started_at_ms),
      is_paused = coalesce(p_is_paused, is_paused),
      paused_offset_sec = coalesce(p_paused_offset_sec, paused_offset_sec),
      allow_guest_dj = case when (v_is_host or v_is_dev) and p_allow_guest_dj is not null then p_allow_guest_dj else allow_guest_dj end,
      updated_at = now()
  where slug = v_room.slug
  returning * into v_room;

  return public.serialize_constellation_room_json(v_room, true);
end;
$$;

grant execute on function public.update_constellation_room_playback(text, text, text, text, text, text[], bigint, boolean, double precision, boolean) to anon, authenticated;

create or replace function public.post_constellation_room_chat(
  p_slug text,
  p_client_id text,
  p_access_code text default null,
  p_token text default null,
  p_guest_name text default null,
  p_body text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_room public.constellation_rooms;
  v_user public.app_users;
  v_clean_body text := left(btrim(coalesce(p_body, '')), 240);
  v_author_name text;
  v_msg jsonb;
  v_msgs jsonb;
begin
  if v_clean_body = '' then
    raise exception 'Message cannot be empty';
  end if;

  select * into v_room
  from public.constellation_rooms
  where slug = lower(btrim(coalesce(p_slug, '')))
  for update;

  if not found then
    raise exception 'Constellation Room not found';
  end if;

  if p_token is not null and btrim(p_token) <> '' then
    select u.* into v_user
    from public.app_sessions s
    join public.app_users u on u.id = s.user_id
    where s.token = p_token;
  end if;

  if v_room.access_code is not null and btrim(v_room.access_code) <> ''
     and v_room.host_client_id <> btrim(coalesce(p_client_id, ''))
     and (v_user.id is null or v_room.host_user_id is distinct from v_user.id)
     and btrim(coalesce(p_access_code, '')) <> btrim(v_room.access_code) then
    raise exception 'Invalid room invite code';
  end if;

  v_author_name := coalesce(
    v_user.username,
    nullif(left(btrim(coalesce(p_guest_name, '')), 24), ''),
    'Stargazer'
  );

  v_msg := jsonb_strip_nulls(jsonb_build_object(
    'id', gen_random_uuid()::text,
    'authorId', coalesce(v_user.id::text, 'guest:' || btrim(coalesce(p_client_id, 'anon'))),
    'authorUsername', v_author_name,
    'avatarUrl', v_user.avatar_url,
    'isGuest', (v_user.id is null),
    'body', v_clean_body,
    'createdAt', now()
  ));

  select coalesce(jsonb_agg(elem), '[]'::jsonb)
  into v_msgs
  from (
    select elem, ord
    from jsonb_array_elements(coalesce(v_room.chat_messages, '[]'::jsonb) || jsonb_build_array(v_msg)) with ordinality as t(elem, ord)
    order by ord desc
    limit 30
  ) sub;

  select coalesce(jsonb_agg(elem order by ord desc), '[]'::jsonb)
  into v_msgs
  from jsonb_array_elements(v_msgs) with ordinality as t(elem, ord);

  update public.constellation_rooms
  set chat_messages = v_msgs,
      updated_at = now()
  where slug = v_room.slug
  returning * into v_room;

  return public.serialize_constellation_room_json(v_room, true);
end;
$$;

grant execute on function public.post_constellation_room_chat(text, text, text, text, text, text) to anon, authenticated;

create or replace function public.send_constellation_room_reaction(
  p_slug text,
  p_client_id text,
  p_access_code text default null,
  p_emoji text default '✨',
  p_username text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_room public.constellation_rooms;
  v_now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
  v_cutoff_ms bigint := v_now_ms - 15000;
  v_rxns jsonb;
  v_new_rxn jsonb;
begin
  if p_emoji is null or not (p_emoji = any(array['✨', '🪐', '🔥', '💜', '🌙', '🎵'])) then
    raise exception 'Unsupported reaction';
  end if;

  select * into v_room
  from public.constellation_rooms
  where slug = lower(btrim(coalesce(p_slug, '')))
  for update;

  if not found then
    raise exception 'Constellation Room not found';
  end if;

  if v_room.access_code is not null and btrim(v_room.access_code) <> ''
     and v_room.host_client_id <> btrim(coalesce(p_client_id, ''))
     and btrim(coalesce(p_access_code, '')) <> btrim(v_room.access_code) then
    raise exception 'Invalid room invite code';
  end if;

  v_new_rxn := jsonb_strip_nulls(jsonb_build_object(
    'id', gen_random_uuid()::text,
    'emoji', p_emoji,
    'username', nullif(left(btrim(coalesce(p_username, '')), 24), ''),
    'createdAtMs', v_now_ms
  ));

  select coalesce(jsonb_agg(elem), '[]'::jsonb)
  into v_rxns
  from (
    select elem
    from jsonb_array_elements(coalesce(v_room.recent_reactions, '[]'::jsonb) || jsonb_build_array(v_new_rxn)) with ordinality as t(elem, ord)
    where coalesce((elem->>'createdAtMs')::bigint, 0) >= v_cutoff_ms
    order by ord desc
    limit 30
  ) sub;

  update public.constellation_rooms
  set recent_reactions = v_rxns,
      updated_at = now()
  where slug = v_room.slug
  returning * into v_room;

  return public.serialize_constellation_room_json(v_room, true);
end;
$$;

grant execute on function public.send_constellation_room_reaction(text, text, text, text, text) to anon, authenticated;

create or replace function public.dissolve_constellation_room(
  p_slug text,
  p_client_id text,
  p_token text default null,
  p_dev_passcode text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_room public.constellation_rooms;
  v_user public.app_users;
  v_is_dev boolean := false;
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
begin
  select * into v_room
  from public.constellation_rooms
  where slug = lower(btrim(coalesce(p_slug, '')));

  if not found then
    return;
  end if;

  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then
      v_is_dev := true;
    end if;
  end if;

  if p_token is not null and btrim(p_token) <> '' then
    select u.* into v_user
    from public.app_sessions s
    join public.app_users u on u.id = s.user_id
    where s.token = p_token;
  end if;

  if not v_is_dev
     and v_room.host_client_id <> btrim(coalesce(p_client_id, ''))
     and (v_user.id is null or v_room.host_user_id is distinct from v_user.id) then
    raise exception 'Only the Room Host or a Developer can dissolve this room';
  end if;

  delete from public.constellation_rooms where slug = v_room.slug;
end;
$$;

grant execute on function public.dissolve_constellation_room(text, text, text, text) to anon, authenticated;

-- ============================================================================
-- Account-Dependent Developer Mode, Password Change & Self-Service Deletion
-- ============================================================================
alter table public.app_users
  add column if not exists is_developer boolean not null default false;

create or replace function public.serialize_app_user_json(u public.app_users)
returns jsonb
language sql
immutable
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', u.id::text,
    'username', u.username,
    'avatarUrl', u.avatar_url,
    'bio', coalesce(u.bio, ''),
    'pinnedTrackId', u.pinned_track_id,
    'favouriteTrackIds', coalesce(u.favourite_track_ids, '{}'::text[]),
    'isDeveloper', coalesce(u.is_developer, false),
    'createdAt', u.created_at
  ));
$$;

create or replace function public.is_dev_session_or_passcode(
  p_token text default null,
  p_dev_passcode text default null
)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
  v_account_is_dev boolean := false;
begin
  if p_dev_passcode is not null and btrim(p_dev_passcode) <> '' then
    if encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') = v_dev_hash then
      return true;
    else
      raise exception 'Invalid Developer Mode passcode';
    end if;
  end if;

  if p_token is not null and btrim(p_token) <> '' then
    select coalesce(u.is_developer, false)
    into v_account_is_dev
    from public.app_sessions s
    join public.app_users u on u.id = s.user_id
    where s.token = p_token;

    if coalesce(v_account_is_dev, false) then
      return true;
    end if;
  end if;

  return false;
end;
$$;

create or replace function public.set_account_developer_mode(
  p_token text,
  p_dev_passcode text default null,
  p_enable boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_dev_salt constant text := '04803f7afd880d2c9b708b9bd831e00a';
  v_dev_hash constant text := 'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';
  v_user public.app_users;
begin
  select u.* into v_user
  from public.app_sessions s
  join public.app_users u on u.id = s.user_id
  where s.token = p_token;

  if not found then
    raise exception 'Please sign in to an account before unlocking Developer Mode';
  end if;

  if coalesce(p_enable, true) then
    if p_dev_passcode is null or btrim(p_dev_passcode) = '' or
       encode(digest(v_dev_salt || ':' || btrim(p_dev_passcode), 'sha256'), 'hex') <> v_dev_hash then
      raise exception 'Invalid Developer Mode passcode';
    end if;

    update public.app_users
    set is_developer = true
    where id = v_user.id
    returning * into v_user;
  else
    update public.app_users
    set is_developer = false
    where id = v_user.id
    returning * into v_user;
  end if;

  return public.serialize_app_user_json(v_user);
end;
$$;

create or replace function public.change_app_user_password(
  p_token text,
  p_current_password text,
  p_new_password text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_user public.app_users;
  v_current_hash text;
  v_new_salt text;
  v_new_hash text;
begin
  select u.* into v_user
  from public.app_sessions s
  join public.app_users u on u.id = s.user_id
  where s.token = p_token;

  if not found then
    raise exception 'Please sign in to change your password';
  end if;

  v_current_hash := encode(
    digest('astral-user-v1:' || v_user.password_salt || ':' || coalesce(p_current_password, ''), 'sha256'),
    'hex'
  );

  if v_current_hash <> v_user.password_hash then
    raise exception 'Current password is incorrect';
  end if;

  if p_new_password is null or length(p_new_password) = 0 then
    raise exception 'New password cannot be empty';
  end if;

  v_new_salt := encode(gen_random_bytes(16), 'hex');
  v_new_hash := encode(
    digest('astral-user-v1:' || v_new_salt || ':' || p_new_password, 'sha256'),
    'hex'
  );

  update public.app_users
  set password_salt = v_new_salt,
      password_hash = v_new_hash
  where id = v_user.id;

  delete from public.app_sessions
  where user_id = v_user.id
    and token <> p_token;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.purge_app_user_cascade(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_user public.app_users;
  v_track_id uuid;
  v_storage_paths jsonb := '[]'::jsonb;
begin
  select * into v_user from public.app_users where id = p_user_id;
  if not found then
    raise exception 'User account not found';
  end if;

  select coalesce(jsonb_agg(p), '[]'::jsonb)
  into v_storage_paths
  from (
    select avatar_storage_path as p from public.app_users where id = p_user_id and avatar_storage_path is not null
    union
    select audio_storage_path as p from public.tracks where uploader_id = p_user_id and audio_storage_path is not null
    union
    select cover_storage_path as p from public.tracks where uploader_id = p_user_id and cover_storage_path is not null
    union
    select cover_storage_path as p from public.playlists where owner_id = p_user_id and cover_storage_path is not null
  ) paths
  where p is not null and btrim(p) <> '';

  for v_track_id in
    select id from public.tracks where uploader_id = p_user_id
  loop
    update public.playlists
    set track_ids = array_remove(track_ids, v_track_id),
        updated_at = now()
    where owner_id <> p_user_id
      and v_track_id = any(track_ids);
  end loop;

  update public.community_posts
  set liked_by = array_remove(liked_by, p_user_id),
      comments = coalesce(
        (
          select jsonb_agg(c)
          from jsonb_array_elements(comments) as c
          where coalesce(c->>'authorId', '') <> p_user_id::text
        ),
        '[]'::jsonb
      )
  where author_id <> p_user_id;

  update public.music_requests
  set upvoted_by = array_remove(upvoted_by, p_user_id)
  where requester_id <> p_user_id
    and p_user_id = any(upvoted_by);

  update public.tracks
  set allowed_editors = array_remove(allowed_editors, v_user.username_lower)
  where uploader_id <> p_user_id
    and v_user.username_lower = any(allowed_editors);

  update public.playlists
  set allowed_editors = array_remove(allowed_editors, v_user.username_lower)
  where owner_id <> p_user_id
    and v_user.username_lower = any(allowed_editors);

  delete from public.app_users where id = p_user_id;

  return jsonb_build_object(
    'deletedUserId', v_user.id::text,
    'deletedUsername', v_user.username,
    'storagePaths', v_storage_paths
  );
end;
$$;

create or replace function public.delete_own_account(p_token text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_user public.app_users;
begin
  select u.* into v_user
  from public.app_sessions s
  join public.app_users u on u.id = s.user_id
  where s.token = p_token;

  if not found then
    raise exception 'Please sign in to delete your account';
  end if;

  return public.purge_app_user_cascade(v_user.id);
end;
$$;

grant execute on function public.is_dev_session_or_passcode(text, text) to anon, authenticated;
grant execute on function public.set_account_developer_mode(text, text, boolean) to anon, authenticated;
grant execute on function public.change_app_user_password(text, text, text) to anon, authenticated;
grant execute on function public.delete_own_account(text) to anon, authenticated;
