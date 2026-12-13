#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
db="fiara_verify"

sudo -u postgres psql -v ON_ERROR_STOP=1 -c "drop database if exists ${db};"
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "create database ${db};"
sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db" -f "$root/supabase/migrations/20261116140645_create_offer_swipe_file.sql"
sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db" -f "$root/scripts/fixtures/example-offers.sql"
sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db" -f "$root/supabase/migrations/20261116183000_opportunity_score_google_library_actions.sql"
sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db" -f "$root/supabase/migrations/20261117020000_language_scan_and_actions.sql"
sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db" -f "$root/supabase/migrations/20261117023000_opportunity_score_half_steps.sql"
sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db" -f "$root/supabase/migrations/20261117163000_score_breakdown_modeling_check.sql"
sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db" -f "$root/supabase/migrations/20261212230000_modelar_aciona_builder.sql"
# Rodar duas vezes não pode quebrar.
sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db" -f "$root/supabase/migrations/20261212230000_modelar_aciona_builder.sql"

sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db" <<'SQL'
set role authenticated;

do $$
declare
  total int;
  previous int;
begin
  if (select count(*) from public.offer_cards) <> 3 then
    raise exception 'esperava 3 ofertas de exemplo';
  end if;

  select total_active_ads, prev_total_active_ads
    into total, previous
  from public.offer_cards
  where slug = 'exemplo-protocolo-queima-21';
  if total <> 546 or previous <> 466 then
    raise exception 'queima: % / %', total, previous;
  end if;

  if (select opportunity_score from public.offer_cards where slug = 'exemplo-protocolo-queima-21') <> 5 then
    raise exception 'queima sem nota 5';
  end if;
  if (select opportunity_score from public.offer_cards where slug = 'exemplo-reconquista-14-dias') is not null then
    raise exception 'reconquista deveria seguir sem nota';
  end if;

  select total_active_ads, prev_total_active_ads
    into total, previous
  from public.offer_cards
  where slug = 'exemplo-reserva-blindada';
  if total <> 248 or previous <> 138 then
    raise exception 'reserva: % / %', total, previous;
  end if;

  select total_active_ads, prev_total_active_ads
    into total, previous
  from public.offer_cards
  where slug = 'exemplo-reconquista-14-dias';
  if total <> 86 or previous <> 101 then
    raise exception 'reconquista: % / %', total, previous;
  end if;

  begin
    insert into public.offers (slug, title) values ('nao-pode', 'x');
    raise exception 'authenticated conseguiu inserir';
  exception
    when insufficient_privilege then
      null;
  end;
end
$$;
SQL

set +e
sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db" -c "set role anon; select count(*) from public.offers;" >/tmp/fiara-anon.out 2>&1
anon_status=$?
set -e
if [[ "$anon_status" -eq 0 ]]; then
  echo "anon conseguiu ler offers" >&2
  cat /tmp/fiara-anon.out >&2
  exit 1
fi

sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db" <<'SQL'
set role service_role;
insert into public.offers (slug, title) values ('escrita-service', 'ok');
delete from public.offers where slug = 'escrita-service';
SQL

sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db" <<'SQL'
do $$
declare
  offer uuid;
  row_id uuid;
  stamp timestamptz;
begin
  select id into offer from public.offers where slug = 'exemplo-protocolo-queima-21';
  insert into public.offer_actions (offer_id, action, requested_by)
    values (offer, 'baixar_top_ads', 'teste') returning id into row_id;
  if (select payload from public.offer_actions where id = row_id) <> '{}'::jsonb then
    raise exception 'payload deveria nascer {}';
  end if;
  insert into public.offer_actions (offer_id, action, requested_by, payload)
    values (offer, 'modelar', 'teste', '{"languages":["EN"]}') returning id into row_id;
  update public.offer_actions set updated_at = '2000-01-01' where id = row_id;
  update public.offer_actions set status = 'in_progress' where id = row_id;
  select updated_at into stamp from public.offer_actions where id = row_id;
  if stamp < now() - interval '1 minute' then
    raise exception 'trigger de updated_at não rodou';
  end if;
  update public.offer_actions set status = 'waiting_ok' where id = row_id;
  begin
    update public.offer_actions set status = 'xyz' where id = row_id;
    raise exception 'status inválido passou';
  exception when check_violation then null;
  end;
  begin
    insert into public.offer_actions (offer_id, action, requested_by, payload)
      values (offer, 'modelar', 'teste', '[]');
    raise exception 'payload lista passou';
  exception when check_violation then null;
  end;
end
$$;

set role funis_builder;
select count(*) from public.offers;
select count(*) from public.offer_snapshots;
select count(*) from public.offer_libraries;
update public.offer_actions
  set status = 'done', builder_notes = 'ok', result_url = 'https://x.exemplo', error = null
  where action = 'modelar';
do $$
begin
  if (select count(*) from public.offer_actions where action = 'modelar' and builder_notes = 'ok') <> 1 then
    raise exception 'funis_builder não atualizou o modelar';
  end if;
  begin
    update public.offer_actions set payload = '{}' where action = 'modelar';
    raise exception 'funis_builder mexeu no payload';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.offers set title = 'x';
    raise exception 'funis_builder mexeu em offers';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.offer_actions (offer_id, action, requested_by)
      select id, 'modelar', 'x' from public.offers limit 1;
    raise exception 'funis_builder inseriu pedido';
  exception when insufficient_privilege then null;
  end;
  update public.offer_actions set status = 'done' where action = 'baixar_top_ads';
  if exists (select 1 from public.offer_actions where action = 'baixar_top_ads' and status = 'done') then
    raise exception 'funis_builder mexeu em pedido que não é modelar';
  end if;
end
$$;
SQL

echo "SQL ok: RLS, view e seed de exemplo conferidos."
