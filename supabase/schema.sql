-- =====================================================================
--  DE BONDGENOTEN – KERSTEDITIE  ·  Supabase schema
--  Plak dit volledige bestand in Supabase > SQL Editor en klik "Run".
--  Het script is herhaalbaar: het verwijdert eerst eventuele oude versies.
-- =====================================================================

create extension if not exists pgcrypto;

drop table if exists bg_events cascade;
drop table if exists bg_cards cascade;
drop table if exists bg_gift_rights cascade;
drop table if exists bg_gift_targets cascade;
drop table if exists bg_score_log cascade;
drop table if exists bg_answers cascade;
drop table if exists bg_questions cascade;
drop table if exists bg_player_secrets cascade;
drop table if exists bg_players cascade;
drop table if exists bg_game_secrets cascade;
drop table if exists bg_games cascade;

-- ---------------------------------------------------------------------
--  TABELLEN
-- ---------------------------------------------------------------------
create table bg_games (
  id          uuid primary key default gen_random_uuid(),
  code        text unique not null,
  title       text not null default 'DE BONDGENOTEN – KERSTEDITIE 2026',
  status      text not null default 'lobby' check (status in ('lobby','live','paused','finished')),
  state       jsonb not null default '{}'::jsonb,   -- publiek: wat tv en telefoons tonen
  settings    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

-- Geheim van de quizmaster (nooit leesbaar voor deelnemers)
create table bg_game_secrets (
  game_id     uuid primary key references bg_games on delete cascade,
  host_secret text not null
);

create table bg_players (
  id            uuid primary key default gen_random_uuid(),
  game_id       uuid not null references bg_games on delete cascade,
  bond          text not null check (bond in ('vossen','gieren','slangen','haaien')),
  name          text not null,
  score         int  not null default 0,
  tiebreak      int  not null default 0,
  claimed       boolean not null default false,
  last_seen     timestamptz,
  answered_seq  int,
  answered_at   timestamptz,
  buzz_seq      int,
  buzz_at       timestamptz,
  mods          jsonb not null default '{}'::jsonb,
  unique (game_id, bond)
);

create table bg_player_secrets (
  player_id  uuid primary key references bg_players on delete cascade,
  token      text,
  mission    jsonb
);

create table bg_questions (
  id          uuid primary key default gen_random_uuid(),
  game_id     uuid not null references bg_games on delete cascade,
  round_no    int  not null check (round_no between 1 and 8),
  sort        int  not null default 0,
  kind        text not null check (kind in ('mc','open','music','buzzer','hints','wager','board','mission')),
  category    text,
  difficulty  int  not null default 2,
  points      int  not null default 1,
  body        jsonb not null default '{}'::jsonb,  -- vraagtekst, opties, hints, media
  answer      jsonb not null default '{}'::jsonb   -- juiste antwoord (alleen quizmaster)
);
create index on bg_questions (game_id, round_no, sort);

create table bg_answers (
  id          bigserial primary key,
  game_id     uuid not null references bg_games on delete cascade,
  player_id   uuid not null references bg_players on delete cascade,
  seq         int  not null,
  slot        text not null default 'answer',
  payload     jsonb not null default '{}'::jsonb,
  ctx         jsonb,
  created_at  timestamptz not null default clock_timestamp(),
  unique (player_id, seq, slot)          -- nooit dubbel antwoorden
);

create table bg_score_log (
  id         bigserial primary key,
  game_id    uuid not null references bg_games on delete cascade,
  player_id  uuid not null references bg_players on delete cascade,
  delta      int  not null,
  reason     text,
  round_no   int,
  created_at timestamptz not null default now()
);

-- Aantal cadeautjes dat iedere deelnemer onder de boom heeft liggen
create table bg_gift_targets (
  game_id    uuid not null references bg_games on delete cascade,
  player_id  uuid primary key references bg_players on delete cascade,
  total      int  not null default 0 check (total >= 0)
);

-- Cadeautjesrechten: open -> chosen (ontvanger gekozen) -> used (uitgepakt)
create table bg_gift_rights (
  id            uuid primary key default gen_random_uuid(),
  game_id       uuid not null references bg_games on delete cascade,
  earner_id     uuid not null references bg_players on delete cascade,
  status        text not null default 'open' check (status in ('open','chosen','used','void')),
  recipient_id  uuid references bg_players on delete set null,
  reason        text,
  round_no      int,
  created_at    timestamptz not null default now(),
  chosen_at     timestamptz,
  used_at       timestamptz,
  check (recipient_id is null or recipient_id <> earner_id)
);

create table bg_cards (
  id         uuid primary key default gen_random_uuid(),
  game_id    uuid not null references bg_games on delete cascade,
  player_id  uuid not null references bg_players on delete cascade,
  type       text not null check (type in ('JOKER','SABOTAGE','DUBBELSPEL','BONDGENOOT','ALLES_OF_NIETS','WISSEL')),
  status     text not null default 'available' check (status in ('available','used')),
  target_id  uuid references bg_players on delete set null,
  created_at timestamptz not null default now(),
  used_at    timestamptz
);

-- Gebeurtenissen voor animaties op tv (kaarten, cadeaumomenten)
create table bg_events (
  id         bigserial primary key,
  game_id    uuid not null references bg_games on delete cascade,
  type       text not null,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
--  BEVEILIGING (Row Level Security)
--  Publiek leesbaar: spel, spelers, scores, cadeaus, kaarten, events.
--  Niet leesbaar:   vragen + antwoorden, ingestuurde antwoorden, geheimen.
--  Schrijven gebeurt ALLEEN via de functies hieronder.
-- ---------------------------------------------------------------------
alter table bg_games          enable row level security;
alter table bg_game_secrets   enable row level security;
alter table bg_players        enable row level security;
alter table bg_player_secrets enable row level security;
alter table bg_questions      enable row level security;
alter table bg_answers        enable row level security;
alter table bg_score_log      enable row level security;
alter table bg_gift_targets   enable row level security;
alter table bg_gift_rights    enable row level security;
alter table bg_cards          enable row level security;
alter table bg_events         enable row level security;

create policy read_games  on bg_games        for select using (true);
create policy read_play   on bg_players      for select using (true);
create policy read_log    on bg_score_log    for select using (true);
create policy read_gt     on bg_gift_targets for select using (true);
create policy read_gr     on bg_gift_rights  for select using (true);
create policy read_cards  on bg_cards        for select using (true);
create policy read_events on bg_events       for select using (true);

revoke all on bg_games, bg_game_secrets, bg_players, bg_player_secrets, bg_questions, bg_answers,
              bg_score_log, bg_gift_targets, bg_gift_rights, bg_cards, bg_events from anon, authenticated;
grant select on bg_games, bg_players, bg_score_log, bg_gift_targets, bg_gift_rights, bg_cards, bg_events
  to anon, authenticated;

-- ---------------------------------------------------------------------
--  HULPFUNCTIES
-- ---------------------------------------------------------------------
create or replace function _bg_host(p_game uuid, p_secret text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from bg_game_secrets where game_id = p_game and host_secret = p_secret) then
    raise exception 'NOT_HOST';
  end if;
end $$;

create or replace function _bg_player(p_token text) returns bg_players
language plpgsql security definer set search_path = public, extensions as $$
declare r bg_players;
begin
  select p.* into r from bg_players p join bg_player_secrets s on s.player_id = p.id
   where s.token = p_token and p_token is not null and length(p_token) > 10;
  if r.id is null then raise exception 'BAD_TOKEN'; end if;
  return r;
end $$;

create or replace function _bg_event(p_game uuid, p_type text, p_data jsonb) returns void
language sql security definer set search_path = public, extensions as $$
  insert into bg_events (game_id, type, data) values (p_game, p_type, coalesce(p_data,'{}'::jsonb));
$$;

-- Kunnen alle openstaande cadeaurechten nog eerlijk verdeeld worden?
--  1) nooit meer gereserveerde cadeaus dan iemand heeft liggen
--  2) totaal open rechten <= totaal vrije cadeaus
--  3) per verdiener: open rechten <= vrije cadeaus van de ANDEREN (niet voor jezelf!)
create or replace function _bg_gift_ok(p_game uuid) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_neg int; v_open int; v_free int; v_bad int;
begin
  with rem as (
    select p.id,
           coalesce(t.total,0) - (select count(*) from bg_gift_rights r
                                   where r.recipient_id = p.id and r.status in ('chosen','used')) as free
      from bg_players p left join bg_gift_targets t on t.player_id = p.id
     where p.game_id = p_game)
  select count(*) filter (where free < 0), coalesce(sum(greatest(free,0)),0)
    into v_neg, v_free from rem;
  if v_neg > 0 then return false; end if;

  select count(*) into v_open from bg_gift_rights where game_id = p_game and status = 'open';
  if v_open > v_free then return false; end if;

  with rem as (
    select p.id,
           coalesce(t.total,0) - (select count(*) from bg_gift_rights r
                                   where r.recipient_id = p.id and r.status in ('chosen','used')) as free
      from bg_players p left join bg_gift_targets t on t.player_id = p.id
     where p.game_id = p_game),
  op as (select earner_id, count(*) n from bg_gift_rights where game_id = p_game and status='open' group by earner_id)
  select count(*) into v_bad from op join rem on rem.id = op.earner_id
   where op.n > v_free - greatest(rem.free,0);
  return v_bad = 0;
end $$;

create or replace function _bg_code() returns text
language plpgsql as $$
declare chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text := ''; i int;
begin
  for i in 1..6 loop c := c || substr(chars, 1 + floor(random()*length(chars))::int, 1); end loop;
  return c;
end $$;

-- ---------------------------------------------------------------------
--  ALGEMEEN
-- ---------------------------------------------------------------------
create or replace function bg_now() returns timestamptz
language sql stable as $$ select now() $$;

create or replace function bg_create_game(p_title text default null, p_settings jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_code text; v_secret text; b record;
begin
  loop
    v_code := _bg_code();
    exit when not exists (select 1 from bg_games where code = v_code);
  end loop;
  v_secret := encode(gen_random_bytes(24), 'hex');
  insert into bg_games (code, title, settings, state)
  values (v_code, coalesce(p_title,'DE BONDGENOTEN – KERSTEDITIE 2026'), coalesce(p_settings,'{}'::jsonb),
          jsonb_build_object('screen','lobby','seq',0))
  returning id into v_id;
  insert into bg_game_secrets values (v_id, v_secret);
  for b in select * from (values ('vossen','John',1),('gieren','Diana',2),('slangen','Dieuwertje',3),('haaien','Mitchell',4)) t(bond,name,o) loop
    insert into bg_players (game_id, bond, name, tiebreak) values (v_id, b.bond, b.name, b.o);
  end loop;
  insert into bg_player_secrets (player_id) select id from bg_players where game_id = v_id;
  insert into bg_gift_targets (game_id, player_id, total) select v_id, id, 0 from bg_players where game_id = v_id;
  return jsonb_build_object('id', v_id, 'code', v_code, 'secret', v_secret);
end $$;

create or replace function bg_host_login(p_code text, p_secret text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v uuid;
begin
  select g.id into v from bg_games g join bg_game_secrets s on s.game_id = g.id
   where g.code = upper(trim(p_code)) and s.host_secret = trim(p_secret);
  if v is null then raise exception 'NOT_HOST'; end if;
  return v;
end $$;

-- ---------------------------------------------------------------------
--  QUIZMASTER
-- ---------------------------------------------------------------------
create or replace function bg_host_set_state(p_game uuid, p_secret text, p_state jsonb, p_status text default null, p_settings jsonb default null, p_title text default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _bg_host(p_game, p_secret);
  update bg_games set state = coalesce(p_state, state),
                      status = coalesce(p_status, status),
                      settings = coalesce(p_settings, settings),
                      title = coalesce(p_title, title)
   where id = p_game;
end $$;

-- Punten toekennen. p_apply_mods = true past DUBBELSPEL / SABOTAGE / BONDGENOOT toe.
create or replace function bg_host_score(p_game uuid, p_secret text, p_player uuid, p_delta int, p_reason text, p_round int default null, p_apply_mods boolean default true)
returns int language plpgsql security definer set search_path = public, extensions as $$
declare pl bg_players; d int := p_delta; m jsonb; ally uuid;
begin
  perform _bg_host(p_game, p_secret);
  select * into pl from bg_players where id = p_player and game_id = p_game for update;
  if pl.id is null then raise exception 'NO_PLAYER'; end if;
  m := pl.mods;
  if p_apply_mods and d > 0 then
    if (m->>'double')::boolean is true then d := d * 2; m := m - 'double'; end if;
    if (m->>'sabotaged')::boolean is true then d := d / 2; m := m - 'sabotaged'; end if;
    if m ? 'ally' then
      ally := (m->>'ally')::uuid; m := m - 'ally';
      update bg_players set score = score + d where id = ally and game_id = p_game;
      insert into bg_score_log (game_id, player_id, delta, reason, round_no) values (p_game, ally, d, 'BONDGENOOT: ' || coalesce(p_reason,''), p_round);
    end if;
  end if;
  update bg_players set score = score + d, mods = m where id = p_player;
  insert into bg_score_log (game_id, player_id, delta, reason, round_no) values (p_game, p_player, d, p_reason, p_round);
  return d;
end $$;

create or replace function bg_host_player(p_game uuid, p_secret text, p_player uuid, p_name text default null, p_tiebreak int default null, p_release boolean default false, p_mods jsonb default null, p_score int default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare old int;
begin
  perform _bg_host(p_game, p_secret);
  select score into old from bg_players where id = p_player and game_id = p_game;
  if old is null then raise exception 'NO_PLAYER'; end if;
  update bg_players set name = coalesce(p_name, name), tiebreak = coalesce(p_tiebreak, tiebreak),
         mods = coalesce(p_mods, mods), score = coalesce(p_score, score),
         claimed = case when p_release then false else claimed end,
         last_seen = case when p_release then null else last_seen end
   where id = p_player;
  if p_score is not null and p_score <> old then
    insert into bg_score_log (game_id, player_id, delta, reason) values (p_game, p_player, p_score - old, 'Correctie quizmaster');
  end if;
  if p_release then update bg_player_secrets set token = null where player_id = p_player; end if;
end $$;

create or replace function bg_host_questions(p_game uuid, p_secret text) returns setof bg_questions
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _bg_host(p_game, p_secret);
  return query select * from bg_questions where game_id = p_game order by round_no, sort, id;
end $$;

create or replace function bg_host_upsert_question(p_game uuid, p_secret text, p_q jsonb) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v uuid := nullif(p_q->>'id','')::uuid;
begin
  perform _bg_host(p_game, p_secret);
  if v is null then
    insert into bg_questions (game_id, round_no, sort, kind, category, difficulty, points, body, answer)
    values (p_game, (p_q->>'round_no')::int, coalesce((p_q->>'sort')::int, 999), p_q->>'kind', p_q->>'category',
            coalesce((p_q->>'difficulty')::int,2), coalesce((p_q->>'points')::int,1),
            coalesce(p_q->'body','{}'::jsonb), coalesce(p_q->'answer','{}'::jsonb))
    returning id into v;
  else
    update bg_questions set round_no = (p_q->>'round_no')::int, sort = coalesce((p_q->>'sort')::int, sort),
           kind = p_q->>'kind', category = p_q->>'category', difficulty = coalesce((p_q->>'difficulty')::int,2),
           points = coalesce((p_q->>'points')::int,1), body = coalesce(p_q->'body','{}'::jsonb),
           answer = coalesce(p_q->'answer','{}'::jsonb)
     where id = v and game_id = p_game;
  end if;
  return v;
end $$;

create or replace function bg_host_delete_question(p_game uuid, p_secret text, p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _bg_host(p_game, p_secret);
  delete from bg_questions where id = p_id and game_id = p_game;
end $$;

create or replace function bg_host_import_questions(p_game uuid, p_secret text, p_items jsonb, p_replace boolean default false)
returns int language plpgsql security definer set search_path = public, extensions as $$
declare q jsonb; n int := 0;
begin
  perform _bg_host(p_game, p_secret);
  if p_replace then delete from bg_questions where game_id = p_game; end if;
  for q in select * from jsonb_array_elements(p_items) loop
    insert into bg_questions (game_id, round_no, sort, kind, category, difficulty, points, body, answer)
    values (p_game, (q->>'round_no')::int, coalesce((q->>'sort')::int, n), q->>'kind', q->>'category',
            coalesce((q->>'difficulty')::int,2), coalesce((q->>'points')::int,1),
            coalesce(q->'body','{}'::jsonb), coalesce(q->'answer','{}'::jsonb));
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function bg_host_answers(p_game uuid, p_secret text, p_seq int)
returns table (player_id uuid, slot text, payload jsonb, ctx jsonb, created_at timestamptz)
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _bg_host(p_game, p_secret);
  return query select a.player_id, a.slot, a.payload, a.ctx, a.created_at
                 from bg_answers a where a.game_id = p_game and a.seq = p_seq order by a.created_at;
end $$;

-- Geheime opdrachten: iedere speler een andere, willekeurig
create or replace function bg_host_assign_missions(p_game uuid, p_secret text, p_seq int) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare p record; q record; used uuid[] := '{}'; n int := 0;
begin
  perform _bg_host(p_game, p_secret);
  for p in select id from bg_players where game_id = p_game order by random() loop
    select * into q from bg_questions where game_id = p_game and kind = 'mission' and not (id = any(used))
     order by random() limit 1;
    if q.id is null then exit; end if;
    used := used || q.id;
    update bg_player_secrets set mission = jsonb_build_object('seq', p_seq, 'id', q.id, 'text', q.body->>'text', 'points', q.points)
     where player_id = p.id;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function bg_host_missions(p_game uuid, p_secret text)
returns table (player_id uuid, mission jsonb)
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _bg_host(p_game, p_secret);
  return query select s.player_id, s.mission from bg_player_secrets s join bg_players p on p.id = s.player_id where p.game_id = p_game;
end $$;

-- ---------- Cadeautjes (quizmaster) ----------
create or replace function bg_host_set_gift_total(p_game uuid, p_secret text, p_player uuid, p_total int)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _bg_host(p_game, p_secret);
  update bg_gift_targets set total = p_total where player_id = p_player and game_id = p_game;
  if not _bg_gift_ok(p_game) then raise exception 'GIFTS_INFEASIBLE'; end if;
end $$;

create or replace function bg_host_grant_rights(p_game uuid, p_secret text, p_player uuid, p_count int, p_reason text default null, p_round int default null)
returns int language plpgsql security definer set search_path = public, extensions as $$
declare i int; n int := 0; v uuid;
begin
  perform _bg_host(p_game, p_secret);
  for i in 1..greatest(p_count,0) loop
    insert into bg_gift_rights (game_id, earner_id, reason, round_no) values (p_game, p_player, p_reason, p_round) returning id into v;
    if not _bg_gift_ok(p_game) then
      delete from bg_gift_rights where id = v;
      exit;
    end if;
    n := n + 1;
  end loop;
  if n > 0 then perform _bg_event(p_game, 'rights', jsonb_build_object('player', p_player, 'count', n, 'reason', p_reason)); end if;
  return n;
end $$;

-- Correcties: status of ontvanger van een recht aanpassen (open/chosen/used/void)
create or replace function bg_host_right(p_game uuid, p_secret text, p_right uuid, p_status text, p_recipient uuid default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare r bg_gift_rights;
begin
  perform _bg_host(p_game, p_secret);
  select * into r from bg_gift_rights where id = p_right and game_id = p_game for update;
  if r.id is null then raise exception 'NO_RIGHT'; end if;
  if p_status in ('chosen','used') and coalesce(p_recipient, r.recipient_id) is null then raise exception 'NEED_RECIPIENT'; end if;
  if coalesce(p_recipient, r.recipient_id) = r.earner_id and p_status in ('chosen','used') then raise exception 'SELF_GIFT'; end if;
  update bg_gift_rights set status = p_status,
         recipient_id = case when p_status in ('open','void') then null else coalesce(p_recipient, recipient_id) end,
         chosen_at = case when p_status = 'chosen' then now() else chosen_at end,
         used_at = case when p_status = 'used' then now() when p_status <> 'used' then null else used_at end
   where id = p_right;
  if not _bg_gift_ok(p_game) then raise exception 'GIFTS_INFEASIBLE'; end if;
  if p_status = 'chosen' then
    perform _bg_event(p_game, 'gift_chosen', jsonb_build_object('right', p_right, 'earner', r.earner_id, 'recipient', coalesce(p_recipient, r.recipient_id)));
  elsif p_status = 'used' then
    perform _bg_event(p_game, 'gift_used', jsonb_build_object('right', p_right, 'earner', r.earner_id, 'recipient', coalesce(p_recipient, r.recipient_id)));
  end if;
end $$;

-- ---------- Spelkaarten (quizmaster) ----------
create or replace function bg_host_card(p_game uuid, p_secret text, p_player uuid, p_type text, p_delete uuid default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _bg_host(p_game, p_secret);
  if p_delete is not null then
    delete from bg_cards where id = p_delete and game_id = p_game;
  else
    insert into bg_cards (game_id, player_id, type) values (p_game, p_player, p_type);
    perform _bg_event(p_game, 'card_granted', jsonb_build_object('player', p_player, 'type', p_type));
  end if;
end $$;

create or replace function bg_host_event(p_game uuid, p_secret text, p_type text, p_data jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _bg_host(p_game, p_secret);
  perform _bg_event(p_game, p_type, p_data);
end $$;

-- Volledige reset van scores/antwoorden/cadeaus (vragenbank blijft staan)
create or replace function bg_host_reset(p_game uuid, p_secret text, p_keep_gift_totals boolean default true)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _bg_host(p_game, p_secret);
  delete from bg_answers where game_id = p_game;
  delete from bg_score_log where game_id = p_game;
  delete from bg_gift_rights where game_id = p_game;
  delete from bg_cards where game_id = p_game;
  delete from bg_events where game_id = p_game;
  update bg_players set score = 0, mods = '{}'::jsonb, answered_seq = null, buzz_seq = null where game_id = p_game;
  update bg_player_secrets set mission = null where player_id in (select id from bg_players where game_id = p_game);
  if not p_keep_gift_totals then update bg_gift_targets set total = 0 where game_id = p_game; end if;
  update bg_games set status = 'lobby', state = jsonb_build_object('screen','lobby','seq', coalesce((state->>'seq')::int,0)) where id = p_game;
end $$;

-- ---------------------------------------------------------------------
--  DEELNEMERS (telefoon)
-- ---------------------------------------------------------------------
create or replace function bg_lookup(p_code text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('id', id, 'code', code, 'title', title) from bg_games where code = upper(trim(p_code));
$$;

create or replace function bg_join(p_code text, p_bond text, p_token text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare g bg_games; pl bg_players; s bg_player_secrets; v_token text;
begin
  select * into g from bg_games where code = upper(trim(p_code));
  if g.id is null then raise exception 'NO_GAME'; end if;
  select * into pl from bg_players where game_id = g.id and bond = p_bond for update;
  if pl.id is null then raise exception 'NO_BOND'; end if;
  select * into s from bg_player_secrets where player_id = pl.id;
  if pl.claimed then
    if s.token is not null and s.token = p_token then
      v_token := p_token;                     -- opnieuw verbinden met hetzelfde toestel
    else
      raise exception 'BOND_TAKEN';
    end if;
  else
    v_token := encode(gen_random_bytes(24), 'hex');
    update bg_player_secrets set token = v_token where player_id = pl.id;
    update bg_players set claimed = true where id = pl.id;
  end if;
  update bg_players set last_seen = now() where id = pl.id;
  return jsonb_build_object('game_id', g.id, 'player_id', pl.id, 'token', v_token, 'bond', pl.bond, 'name', pl.name);
end $$;

create or replace function bg_ping(p_token text) returns timestamptz
language plpgsql security definer set search_path = public, extensions as $$
declare pl bg_players;
begin
  pl := _bg_player(p_token);
  update bg_players set last_seen = now() where id = pl.id;
  return now();
end $$;

-- Persoonlijke gegevens: geheime opdracht + eigen antwoorden op de huidige vraag
create or replace function bg_me(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare pl bg_players; g bg_games; v_seq int; v_m jsonb; v_ans jsonb;
begin
  pl := _bg_player(p_token);
  select * into g from bg_games where id = pl.game_id;
  v_seq := nullif(g.state->'item'->>'seq','')::int;
  select mission into v_m from bg_player_secrets where player_id = pl.id;
  select coalesce(jsonb_object_agg(slot, payload), '{}'::jsonb) into v_ans from bg_answers where player_id = pl.id and seq = v_seq;
  return jsonb_build_object('player_id', pl.id, 'mission', v_m, 'answers', v_ans, 'seq', v_seq);
end $$;

create or replace function bg_submit(p_token text, p_seq int, p_slot text, p_payload jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare pl bg_players; g bg_games; it jsonb; v_amount int; v_opts jsonb;
begin
  pl := _bg_player(p_token);
  select * into g from bg_games where id = pl.game_id;
  it := g.state->'item';
  if g.status = 'paused' or (g.state->>'paused')::boolean is true then raise exception 'PAUSED'; end if;
  if it is null or (it->>'seq')::int <> p_seq then raise exception 'NOT_ACTIVE'; end if;
  if p_slot not in ('answer','wager','buzz','claim') then raise exception 'BAD_SLOT'; end if;
  if coalesce(it->>'phase','') <> p_slot then
    raise exception 'CLOSED';
  end if;
  if (it->>'ends_at') is not null and now() > (it->>'ends_at')::timestamptz + interval '2 seconds' then
    raise exception 'TIME_UP';
  end if;
  -- buzzer: uitgeschakeld na fout antwoord
  if p_slot = 'buzz' and (it->'out') ? pl.id::text then raise exception 'LOCKED_OUT'; end if;
  if p_slot = 'wager' then
    v_amount := (p_payload->>'amount')::int;
    v_opts := coalesce(it->'wagers', '[1,2,3,5]'::jsonb);
    if not (v_opts @> to_jsonb(v_amount)) and not ((pl.mods->>'allin')::boolean is true and v_amount = 10) then
      raise exception 'BAD_WAGER';
    end if;
  end if;
  begin
    insert into bg_answers (game_id, player_id, seq, slot, payload, ctx)
    values (pl.game_id, pl.id, p_seq, p_slot, coalesce(p_payload,'{}'::jsonb),
            jsonb_build_object('hints_shown', coalesce((it->>'hints_shown')::int, 0)));
  exception when unique_violation then
    raise exception 'ALREADY';
  end;
  if p_slot = 'buzz' then
    update bg_players set buzz_seq = p_seq, buzz_at = clock_timestamp(), last_seen = now() where id = pl.id;
  else
    update bg_players set answered_seq = p_seq, answered_at = clock_timestamp(), last_seen = now() where id = pl.id;
  end if;
end $$;

create or replace function bg_choose_gift(p_token text, p_right uuid, p_recipient uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare pl bg_players; r bg_gift_rights;
begin
  pl := _bg_player(p_token);
  select * into r from bg_gift_rights where id = p_right and game_id = pl.game_id for update;
  if r.id is null or r.earner_id <> pl.id then raise exception 'NOT_YOURS'; end if;
  if r.status <> 'open' then raise exception 'NOT_OPEN'; end if;
  if p_recipient = pl.id then raise exception 'SELF_GIFT'; end if;
  if not exists (select 1 from bg_players where id = p_recipient and game_id = pl.game_id) then raise exception 'NO_PLAYER'; end if;
  update bg_gift_rights set status = 'chosen', recipient_id = p_recipient, chosen_at = now() where id = p_right;
  if not _bg_gift_ok(pl.game_id) then raise exception 'RECIPIENT_FULL'; end if;
  perform _bg_event(pl.game_id, 'gift_chosen', jsonb_build_object('right', p_right, 'earner', pl.id, 'recipient', p_recipient));
end $$;

create or replace function bg_play_card(p_token text, p_card uuid, p_target uuid default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare pl bg_players; c bg_cards; v uuid;
begin
  pl := _bg_player(p_token);
  select * into c from bg_cards where id = p_card and player_id = pl.id for update;
  if c.id is null then raise exception 'NOT_YOURS'; end if;
  if c.status <> 'available' then raise exception 'USED'; end if;
  if c.type in ('SABOTAGE','BONDGENOOT','WISSEL') then
    if p_target is null or p_target = pl.id then raise exception 'NEED_TARGET'; end if;
    if not exists (select 1 from bg_players where id = p_target and game_id = pl.game_id) then raise exception 'NO_PLAYER'; end if;
  end if;

  if c.type = 'JOKER' then
    insert into bg_gift_rights (game_id, earner_id, reason) values (pl.game_id, pl.id, 'JOKER') returning id into v;
    if not _bg_gift_ok(pl.game_id) then raise exception 'NO_GIFTS_LEFT'; end if;
  elsif c.type = 'SABOTAGE' then
    update bg_players set mods = mods || '{"sabotaged":true}' where id = p_target;
  elsif c.type = 'DUBBELSPEL' then
    update bg_players set mods = mods || '{"double":true}' where id = pl.id;
  elsif c.type = 'BONDGENOOT' then
    update bg_players set mods = mods || jsonb_build_object('ally', p_target) where id = pl.id;
  elsif c.type = 'ALLES_OF_NIETS' then
    update bg_players set mods = mods || '{"allin":true}' where id = pl.id;
  elsif c.type = 'WISSEL' then
    select id into v from bg_gift_rights where game_id = pl.game_id and earner_id = p_target and status = 'open'
     order by created_at desc limit 1;
    if v is null then raise exception 'TARGET_NO_RIGHTS'; end if;
    update bg_gift_rights set earner_id = pl.id, reason = 'WISSEL' where id = v;
    if not _bg_gift_ok(pl.game_id) then raise exception 'NO_GIFTS_LEFT'; end if;
  end if;

  update bg_cards set status = 'used', target_id = p_target, used_at = now() where id = c.id;
  perform _bg_event(pl.game_id, 'card_played', jsonb_build_object('player', pl.id, 'type', c.type, 'target', p_target));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
--  RECHTEN OP FUNCTIES
-- ---------------------------------------------------------------------
-- Interne hulpfuncties zijn niet direct aanroepbaar
revoke execute on function _bg_host(uuid,text), _bg_player(text), _bg_event(uuid,text,jsonb),
  _bg_gift_ok(uuid), _bg_code() from public, anon, authenticated;
grant execute on function
  bg_now(), bg_create_game(text,jsonb), bg_host_login(text,text),
  bg_host_set_state(uuid,text,jsonb,text,jsonb,text),
  bg_host_score(uuid,text,uuid,int,text,int,boolean),
  bg_host_player(uuid,text,uuid,text,int,boolean,jsonb,int),
  bg_host_questions(uuid,text), bg_host_upsert_question(uuid,text,jsonb), bg_host_delete_question(uuid,text,uuid),
  bg_host_import_questions(uuid,text,jsonb,boolean), bg_host_answers(uuid,text,int),
  bg_host_assign_missions(uuid,text,int), bg_host_missions(uuid,text),
  bg_host_set_gift_total(uuid,text,uuid,int), bg_host_grant_rights(uuid,text,uuid,int,text,int),
  bg_host_right(uuid,text,uuid,text,uuid), bg_host_card(uuid,text,uuid,text,uuid),
  bg_host_event(uuid,text,text,jsonb), bg_host_reset(uuid,text,boolean),
  bg_lookup(text), bg_join(text,text,text), bg_ping(text), bg_me(text),
  bg_submit(text,int,text,jsonb), bg_choose_gift(text,uuid,uuid), bg_play_card(text,uuid,uuid)
to anon, authenticated;

-- ---------------------------------------------------------------------
--  REALTIME
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table bg_games;        exception when others then null; end;
    begin alter publication supabase_realtime add table bg_players;      exception when others then null; end;
    begin alter publication supabase_realtime add table bg_gift_targets; exception when others then null; end;
    begin alter publication supabase_realtime add table bg_gift_rights;  exception when others then null; end;
    begin alter publication supabase_realtime add table bg_cards;        exception when others then null; end;
    begin alter publication supabase_realtime add table bg_events;       exception when others then null; end;
  end if;
end $$;
