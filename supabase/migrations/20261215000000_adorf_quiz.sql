-- Das Adorf-Quiz: Räume, Spieler, Antworten. Schreiben nur über Funktionen (security definer).
create table if not exists public.rooms (
  code text primary key,
  phase text not null default 'lobby',          -- lobby, question, reveal, board, stech, final
  round int not null default 0,
  qi int not null default 0,
  sec int not null default 30,
  q_started_at timestamptz,
  answered int not null default 0,
  king uuid,
  host_player uuid,
  created_at timestamptz not null default now()
);
create table if not exists public.room_secrets (
  code text primary key references public.rooms(code) on delete cascade,
  host_token uuid not null default gen_random_uuid()
);
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references public.rooms(code) on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  points int not null default 0,
  created_at timestamptz not null default now(),
  unique (room_code, name)
);
create table if not exists public.player_secrets (
  player_id uuid primary key references public.players(id) on delete cascade,
  token uuid not null default gen_random_uuid()
);
create table if not exists public.answers (
  room_code text not null references public.rooms(code) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  qkey text not null,
  answer text not null default '',
  answered_at timestamptz not null default now(),
  points int not null default 0,
  correct boolean not null default false,
  primary key (room_code, player_id, qkey)
);

alter table public.rooms enable row level security;
alter table public.room_secrets enable row level security;
alter table public.players enable row level security;
alter table public.player_secrets enable row level security;
alter table public.answers enable row level security;

drop policy if exists rooms_read on public.rooms;
create policy rooms_read on public.rooms for select using (true);
drop policy if exists players_read on public.players;
create policy players_read on public.players for select using (true);
-- Antworten der laufenden Frage bleiben bis zur Auflösung verborgen.
drop policy if exists answers_read on public.answers;
create policy answers_read on public.answers for select using (
  not exists (
    select 1 from public.rooms r
    where r.code = answers.room_code
      and ((r.phase = 'question' and answers.qkey = 'r' || r.round || 'q' || r.qi)
        or (r.phase = 'stech' and answers.qkey = 'stech'))
  )
);

create or replace function public.server_now() returns timestamptz
language sql stable as $$ select now() $$;

create or replace function public.create_room(p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_code text; v_player uuid; v_host uuid; v_ptoken uuid;
begin
  delete from rooms where created_at < now() - interval '24 hours';
  loop
    v_code := lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from rooms where code = v_code);
  end loop;
  insert into rooms (code) values (v_code);
  insert into room_secrets (code) values (v_code) returning host_token into v_host;
  insert into players (room_code, name) values (v_code, left(trim(p_name), 20)) returning id into v_player;
  insert into player_secrets (player_id) values (v_player) returning token into v_ptoken;
  update rooms set host_player = v_player where code = v_code;
  return jsonb_build_object('code', v_code, 'player_id', v_player, 'token', v_ptoken, 'host_token', v_host);
end $$;

create or replace function public.join_room(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_phase text; v_player uuid; v_token uuid;
begin
  select phase into v_phase from rooms where code = p_code;
  if v_phase is null then raise exception 'Diesen Code gibt es nicht.'; end if;
  if v_phase <> 'lobby' then raise exception 'Das Spiel läuft schon.'; end if;
  begin
    insert into players (room_code, name) values (p_code, left(trim(p_name), 20)) returning id into v_player;
  exception when unique_violation then
    raise exception 'Der Name ist schon vergeben.';
  end;
  insert into player_secrets (player_id) values (v_player) returning token into v_token;
  return jsonb_build_object('code', p_code, 'player_id', v_player, 'token', v_token);
end $$;

create or replace function public.host_set(
  p_code text, p_host_token uuid, p_phase text, p_round int default null,
  p_qi int default null, p_sec int default null, p_king uuid default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from room_secrets where code = p_code and host_token = p_host_token) then
    raise exception 'Nur der Spielleiter darf das.';
  end if;
  update rooms set
    phase = p_phase,
    round = coalesce(p_round, round),
    qi = coalesce(p_qi, qi),
    sec = coalesce(p_sec, sec),
    king = coalesce(p_king, king),
    q_started_at = case when p_phase in ('question', 'stech') then now() else q_started_at end,
    answered = case when p_phase in ('question', 'stech') then 0 else answered end
  where code = p_code;
end $$;

create or replace function public.submit_answer(
  p_code text, p_player uuid, p_token uuid, p_qkey text, p_answer text
) returns boolean language plpgsql security definer set search_path = public as $$
declare r rooms; n int;
begin
  if not exists (select 1 from player_secrets s join players p on p.id = s.player_id
                 where s.player_id = p_player and s.token = p_token and p.room_code = p_code) then
    raise exception 'Unbekannter Spieler.';
  end if;
  select * into r from rooms where code = p_code;
  if r.phase not in ('question', 'stech') then return false; end if;
  if p_qkey <> case when r.phase = 'stech' then 'stech' else 'r' || r.round || 'q' || r.qi end then return false; end if;
  if now() > r.q_started_at + make_interval(secs => r.sec + 3) then return false; end if;
  insert into answers (room_code, player_id, qkey, answer) values (p_code, p_player, p_qkey, left(p_answer, 40))
    on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then update rooms set answered = answered + 1 where code = p_code; end if;
  return n > 0;
end $$;

create or replace function public.apply_scores(p_code text, p_host_token uuid, p_scores jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e jsonb;
begin
  if not exists (select 1 from room_secrets where code = p_code and host_token = p_host_token) then
    raise exception 'Nur der Spielleiter darf das.';
  end if;
  for e in select * from jsonb_array_elements(p_scores) loop
    insert into answers (room_code, player_id, qkey, answer, points, correct)
    values (p_code, (e->>'player_id')::uuid, e->>'qkey', '', (e->>'points')::int, (e->>'correct')::boolean)
    on conflict (room_code, player_id, qkey) do update set points = excluded.points, correct = excluded.correct;
  end loop;
  update players set points = coalesce((select sum(a.points) from answers a where a.room_code = players.room_code and a.player_id = players.id), 0)
  where room_code = p_code;
end $$;

grant execute on function public.server_now(), public.create_room(text), public.join_room(text, text),
  public.host_set(text, uuid, text, int, int, int, uuid), public.submit_answer(text, uuid, uuid, text, text),
  public.apply_scores(text, uuid, jsonb) to anon, authenticated;

do $$ begin
  alter publication supabase_realtime add table public.rooms, public.players, public.answers;
exception when others then null; end $$;
