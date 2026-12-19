-- Print do checkout (17/12/2026).
-- Quando o Swipe não acha uma URL que leve direto pro checkout (quiz que não muda
-- a URL, paywall no fim do funil), ele grava um print da tela do checkout.
-- Só acrescenta: coluna opcional em offers e um bucket público só pra esses prints.

alter table public.offers add column if not exists checkout_print_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('swipe-prints', 'swipe-prints', true, 4000000, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;
