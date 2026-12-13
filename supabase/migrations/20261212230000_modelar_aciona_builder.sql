-- Modelar aciona o Builder (Claude Code, projeto Funis) na hora.
-- Só acrescenta: as ações baixar_top_ads, dissecar e varredura_idiomas seguem iguais.

-- 1. Colunas novas
alter table public.offer_actions
  add column if not exists payload jsonb not null default '{}'::jsonb,
  add column if not exists builder_notes text,
  add column if not exists builder_session_url text,
  add column if not exists fired_at timestamptz,
  add column if not exists fire_error text,
  add column if not exists updated_at timestamptz;

-- Linhas antigas ganham updated_at = created_at, não o horário da migração.
update public.offer_actions set updated_at = created_at where updated_at is null;

alter table public.offer_actions alter column updated_at set default pg_catalog.now();
alter table public.offer_actions alter column updated_at set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.offer_actions'::regclass and conname = 'offer_actions_payload_object'
  ) then
    alter table public.offer_actions
      add constraint offer_actions_payload_object check (jsonb_typeof(payload) = 'object');
  end if;
end $$;

-- 2. updated_at automático (mesma função das ofertas)
drop trigger if exists offer_actions_touch_updated_at on public.offer_actions;
create trigger offer_actions_touch_updated_at
before update on public.offer_actions
for each row execute function public.touch_updated_at();

-- 3. Status: os quatro de antes + in_progress e waiting_ok
alter table public.offer_actions drop constraint if exists offer_actions_status_check;
alter table public.offer_actions
  add constraint offer_actions_status_check
  check (status in ('pending', 'sent', 'in_progress', 'waiting_ok', 'done', 'failed'));

create index if not exists offer_actions_action_created_idx
  on public.offer_actions (action, created_at desc);

-- 4. Papel do projeto Funis (Builder): lê as 4 tabelas do Swipe e só atualiza
--    status, builder_notes, result_url, error e updated_at em pedidos "modelar".
--    Sem login e sem senha aqui. Para usar: um JWT com role "funis_builder"
--    (PostgREST troca de papel pelo authenticator) ou, se o dono preferir,
--    "alter role funis_builder login password '...'" direto no SQL Editor.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'funis_builder') then
    create role funis_builder nologin noinherit;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    execute 'grant funis_builder to authenticator';
  end if;
end $$;

grant usage on schema public to funis_builder;
grant select on table public.offers, public.offer_snapshots, public.offer_libraries, public.offer_actions
  to funis_builder;
revoke insert, delete, truncate on table public.offer_actions from funis_builder;
grant update (status, builder_notes, result_url, error, updated_at) on table public.offer_actions
  to funis_builder;

drop policy if exists offers_select_funis_builder on public.offers;
create policy offers_select_funis_builder on public.offers
  for select to funis_builder using (true);

drop policy if exists offer_snapshots_select_funis_builder on public.offer_snapshots;
create policy offer_snapshots_select_funis_builder on public.offer_snapshots
  for select to funis_builder using (true);

drop policy if exists offer_libraries_select_funis_builder on public.offer_libraries;
create policy offer_libraries_select_funis_builder on public.offer_libraries
  for select to funis_builder using (true);

drop policy if exists offer_actions_select_funis_builder on public.offer_actions;
create policy offer_actions_select_funis_builder on public.offer_actions
  for select to funis_builder using (true);

drop policy if exists offer_actions_update_funis_builder on public.offer_actions;
create policy offer_actions_update_funis_builder on public.offer_actions
  for update to funis_builder
  using (action = 'modelar')
  with check (action = 'modelar');
