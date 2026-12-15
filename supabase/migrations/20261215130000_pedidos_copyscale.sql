-- Canal de pedidos do CopyScale (15/12/2026).
-- O CopyScale pede ao Swipe "ache ofertas escaladas deste nicho" (minerar_nicho),
-- um pedido que ainda não tem oferta cadastrada. Só acrescenta: os pedidos de
-- sempre (botões do painel) seguem iguais e continuam com offer_id.

-- 1. offer_id passa a ser opcional (só minerar_nicho fica sem oferta)
alter table public.offer_actions alter column offer_id drop not null;

-- 2. Ação nova
alter table public.offer_actions drop constraint if exists offer_actions_action_check;
alter table public.offer_actions
  add constraint offer_actions_action_check
  check (action in ('baixar_top_ads', 'modelar', 'dissecar', 'varredura_idiomas', 'minerar_nicho'));

-- 3. Toda ação que não é minerar_nicho continua exigindo a oferta
alter table public.offer_actions drop constraint if exists offer_actions_offer_required;
alter table public.offer_actions
  add constraint offer_actions_offer_required
  check (offer_id is not null or action = 'minerar_nicho');

create index if not exists offer_actions_requested_by_idx
  on public.offer_actions (requested_by, created_at desc);
