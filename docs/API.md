# API dos bots

Base: `https://painel.fiara.com.br`

Toda chamada manda:

```http
Authorization: Bearer $BOT_API_KEY
Content-Type: application/json
```

A chave é a variável `BOT_API_KEY` do servidor. Ela não é a chave do Supabase.

O `POST` grava com a service role e **sempre acrescenta um snapshot**. O `PATCH` não cria snapshot: é o caminho do bot de análise.

`slug` é a chave estável. O mesmo slug atualiza a oferta em vez de duplicar. Campos omitidos no `POST` não apagam o que já estava salvo. `libraries` é obrigatório e **substitui** a lista de páginas da oferta. A soma de `active_ads` vira `total_active_ads` do snapshot.

Horário das minerações: 07:00 e 22:00 em `America/Sao_Paulo`. Envie `captured_at` em ISO 8601. Se omitir, o servidor usa o horário do pedido.

## POST /api/offers

Cria ou atualiza uma oferta, várias, ou um lote em `offers` (máximo 100).

### Uma oferta

```bash
curl -sS -X POST "$APP_URL/api/offers" \
  -H "Authorization: Bearer $BOT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "slug": "protocolo-queima-21",
    "title": "Protocolo Queima 21",
    "niche": "Emagrecimento",
    "language_country": "Português / Brasil",
    "expert": true,
    "promise": "Perca até 7 kg em 21 dias sem academia.",
    "front_ticket": "R$ 47 à vista ou 12x R$ 4,91",
    "funnel_model": "Quiz+VSL",
    "running_since": "2026-06-03",
    "destination_urls": [
      "https://oferta.exemplo/quiz/inicio?utm_source=meta"
    ],
    "checkout_url": "https://pay.oferta.exemplo/checkout/queima-21",
    "order_bumps": [
      {
        "title": "Planner de jejum",
        "description": "PDF com as janelas dos 21 dias.",
        "price_cash": "R$ 17",
        "price_installments": "2x R$ 9,51"
      }
    ],
    "upsells": [
      {
        "kind": "upsell",
        "title": "Acompanhamento",
        "url": "https://oferta.exemplo/upsell/nutri",
        "price": "R$ 197"
      }
    ],
    "modeling_notes": "Quiz curto antes da VSL.",
    "raw": { "ad_library_query": "queima 21" },
    "status": "active",
    "captured_at": "2026-11-16T07:00:00-03:00",
    "libraries": [
      {
        "page_name": "Dra. Helena Queima",
        "library_url": "https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&view_all_page_id=100001&search_type=page&media_type=all",
        "active_ads": 320
      },
      {
        "page_name": "Queima 21 Oficial",
        "library_url": "https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&view_all_page_id=100002&search_type=page&media_type=all",
        "active_ads": 226
      }
    ]
  }'
```

### Várias ofertas

Os dois formatos abaixo são aceitos.

```bash
curl -sS -X POST "$APP_URL/api/offers" \
  -H "Authorization: Bearer $BOT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "offers": [
      {
        "slug": "reserva-blindada",
        "title": "Reserva Blindada",
        "niche": "Finanças",
        "language_country": "Português / Brasil",
        "funnel_model": "VSL",
        "status": "active",
        "captured_at": "2026-11-16T07:00:00-03:00",
        "libraries": [
          {
            "page_name": "Reserva Blindada",
            "library_url": "https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&view_all_page_id=100003&search_type=page&media_type=all",
            "active_ads": 160
          }
        ]
      }
    ]
  }'
```

### Resposta 200

```json
{
  "ok": true,
  "count": 1,
  "results": [
    {
      "slug": "protocolo-queima-21",
      "id": "8d2c1c3e-1b4a-4f0e-9c2a-6b7d8e9f0a1b",
      "created": true,
      "total_active_ads": 546,
      "snapshot_id": "b1e2c3d4-1111-4222-8333-abcdefabcdef"
    }
  ]
}
```

`created` é `false` quando o slug já existia. `total_active_ads` é a soma das bibliotecas enviadas.

### Campos

| Campo | Regra |
| --- | --- |
| `slug` | Obrigatório, estável, sem espaço e sem `/`. |
| `title` | Obrigatório. |
| `niche` | Texto de até 120 caracteres, ou `null`. O `PATCH` aceita. Subnicho vai com o próprio nome: `Glúteos` já aparece também nos filtros Fitness e Saúde (`src/lib/offers/niches.ts`). |
| `libraries` | Obrigatório. Pelo menos uma biblioteca da Meta. Cada `library_url` é http(s) e não pode repetir no mesmo payload. |
| `google_library_url` | Opcional. URL http(s) do Google Ads Transparency Center. |
| `opportunity` | Enum antigo, ainda aceito: `alta`, `media`, `baixa`, `nenhuma`, `nao_avaliada`. O painel não mostra mais esse valor. |
| `opportunity_score` | Número de 0 a 5, de meio em meio (`0`, `0.5`, `1` … `5`), ou `null` para “não avaliada”. Se `score_breakdown` vier no mesmo corpo, o servidor ignora este valor e grava a soma. |
| `score_breakdown` | Opcional. Lista `{ criterion, detail, points }`. `points` de meio em meio. A soma vira `opportunity_score` e precisa ficar entre 0 e 5. |
| `modeling_check` | Opcional. Objeto da verificação de modelagem, descrito abaixo. A oferta é uma Oportunidade quando existe e alguma técnica tem `available: true`. |
| `language_scan` | Opcional. Objeto `{ ran_at, results }` descrito abaixo. `null` apaga. |
| `funnel_model` | Texto livre, ou `null`. Valores canônicos: `LP`, `Quiz+LP`, `Quiz+MiniVSL`, `Quiz+VSL`, `VSL`, `Outro`. |
| `status` | `active` ou `paused`. |
| `running_since` | `YYYY-MM-DD` ou `null`. |
| `captured_at` | ISO 8601. Não é coluna da oferta; só marca o snapshot. |
| `order_bumps` | Lista de `{ title, description, price_cash, price_installments }`. |
| `upsells` | Lista de `{ kind: "upsell" \| "downsell", title, url, price }`. |
| `raw` | Objeto JSON livre. |

Campo desconhecido devolve 400. Não mande `id`.

URLs gravadas (`library_url`, `google_library_url`, `destination_urls`, `checkout_url` e `upsells[].url`) perdem parâmetros de rastreio: qualquer `utm_*`, além de `fbclid`, `gclid`, `gbraid`, `wbraid`, `dclid`, `msclkid`, `ttclid`, `twclid`, `yclid`, `igshid`, `igsh`, `mc_cid`, `mc_eid`, `src`, `sck`, `fb_source`, `fb_action_ids`, `fb_action_types`, `li_fat_id`, `sccid`, `epik`, `irclickid`, `gad_source`, `gad_campaignid`, `_ga`, `_gl` e `ref_src`. O painel também tira esses parâmetros na hora de exibir, inclusive em ofertas antigas.

## PATCH /api/offers/:slug

Atualização parcial. Não mexe em bibliotecas e não cria snapshot.

```bash
curl -sS -X PATCH "$APP_URL/api/offers/protocolo-queima-21" \
  -H "Authorization: Bearer $BOT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "niche": "Emagrecimento",
    "opportunity_score": 4,
    "opportunity_notes": "Escala consistente nas duas últimas leituras. Modelar o quiz.",
    "google_library_url": "https://adstransparency.google.com/advertiser/AR123?region=BR&utm_source=meta"
  }'
```

### Resposta 200

```json
{
  "ok": true,
  "offer": {
    "id": "8d2c1c3e-1b4a-4f0e-9c2a-6b7d8e9f0a1b",
    "slug": "protocolo-queima-21",
    "title": "Protocolo Queima 21",
    "opportunity_score": 4,
    "opportunity_notes": "Escala consistente nas duas últimas leituras. Modelar o quiz.",
    "google_library_url": "https://adstransparency.google.com/advertiser/AR123?region=BR",
    "libraries": [],
    "snapshots": []
  }
}
```

A resposta traz a oferta inteira, as bibliotecas e até 30 snapshots, do mais novo para o mais antigo. O exemplo acima está abreviado. `niche` entra nesse mesmo corpo, como texto.

## DELETE /api/offers/:slug

Apaga a oferta. As bibliotecas, os snapshots e os pedidos em `offer_actions` saem junto, por causa do `on delete cascade`.

```bash
curl -sS -X DELETE "$APP_URL/api/offers/protocolo-queima-21" \
  -H "Authorization: Bearer $BOT_API_KEY"
```

### Resposta 200

```json
{
  "ok": true,
  "slug": "protocolo-queima-21"
}
```

### Resposta 404

```json
{
  "error": "nao_encontrada",
  "message": "Não há oferta com esse slug."
}
```

### Resposta 404

```json
{
  "error": "nao_encontrada",
  "message": "Não há oferta com esse slug."
}
```

## PUT /api/offers/:slug/checkout-print

Print da tela do checkout, pra quando o Swipe não acha uma URL que leve direto pro checkout (quiz que não muda a URL, paywall no fim do funil). O corpo é a própria imagem, sem JSON:

```bash
curl -X PUT https://painel.fiara.com.br/api/offers/dr-kegel-plan/checkout-print \
  -H "Authorization: Bearer $BOT_API_KEY" \
  -H "Content-Type: image/jpeg" \
  --data-binary @checkout.jpg
```

Aceita `image/png`, `image/jpeg` e `image/webp`, até 4 MB. O painel sobe a imagem no bucket público `swipe-prints` do Supabase (`<slug>/checkout-<timestamp>.<ext>`), grava a URL em `checkout_print_url` e mostra o print no campo Checkout da oferta, junto com o link quando houver os dois. Resposta: `{ "ok": true, "checkout_print_url": "https://..." }`. `checkout_print_url` também aceita uma URL qualquer no `POST` e no `PATCH`, e `null` apaga.

## GET /api/offers

```bash
curl -sS "$APP_URL/api/offers?since=2026-11-15T00:00:00Z&limit=200&offset=0" \
  -H "Authorization: Bearer $BOT_API_KEY"
```

`since` filtra `updated_at >= since`. Cada `POST` e cada `PATCH` atualizam `updated_at`. Sem `since`, devolve a página pedida.

`limit` padrão 200, máximo 500. `offset` padrão 0.

### Resposta 200

```json
{
  "ok": true,
  "count": 1,
  "limit": 200,
  "offset": 0,
  "offers": [
    {
      "slug": "protocolo-queima-21",
      "title": "Protocolo Queima 21",
      "niche": "Emagrecimento",
      "language_country": "Português / Brasil",
      "opportunity": "alta",
      "opportunity_score": 4,
      "opportunity_notes": "Escala consistente nas duas últimas leituras. Modelar o quiz.",
      "google_library_url": "https://adstransparency.google.com/advertiser/AR123?region=BR",
      "expert": true,
      "promise": "Perca até 7 kg em 21 dias sem academia.",
      "front_ticket": "R$ 47 à vista ou 12x R$ 4,91",
      "funnel_model": "Quiz+VSL",
      "running_since": "2026-06-03",
      "destination_urls": ["https://oferta.exemplo/quiz/inicio"],
      "checkout_url": "https://pay.oferta.exemplo/checkout/queima-21",
      "order_bumps": [],
      "upsells": [],
      "modeling_notes": "Quiz curto antes da VSL.",
      "raw": { "ad_library_query": "queima 21" },
      "status": "active",
      "created_at": "2026-11-16T10:00:00.000Z",
      "updated_at": "2026-11-16T10:05:00.000Z",
      "libraries": [
        {
          "page_name": "Dra. Helena Queima",
          "library_url": "https://www.facebook.com/ads/library/?view_all_page_id=100001",
          "active_ads": 320
        }
      ],
      "snapshots": [
        {
          "captured_at": "2026-11-16T10:00:00.000Z",
          "total_active_ads": 546,
          "per_library": []
        }
      ]
    }
  ]
}
```

Snapshots vêm do mais novo para o mais antigo, no máximo 30.

`google_library_url` com `utm_source` é gravada sem o parâmetro.

## Ações da página de detalhe

### Fila do Swipe (Baixar top ads, dissecar e Varredura em idiomas)

`baixar_top_ads`, `dissecar` e `varredura_idiomas` não chamam webhook. O painel só grava o pedido em `offer_actions` com `status: "pending"` e o botão mostra “Na fila”. O projeto Swipe lê os pedidos `pending`, faz o trabalho e fecha com `PATCH /api/offer-actions/:id` (`done` com `result_url`, ou `failed` com `error`). Os dois botões ficam sempre ativos. Os disparos automáticos (dissecar no primeiro `POST` de um slug, varredura quando a nota chega a 3,5) gravam na mesma fila. As variáveis `DISSECADOR_*`, `TOPADS_*` e `MINERADOR_*` deixaram de ser usadas.

### Modelar

A tabela abaixo é o comportamento antigo dos webhooks; o fluxo atual do Modelar (Builder) está descrito mais abaixo.

| Botão ou automático | `action` | Variáveis |
| --- | --- | --- |
| Baixar top ads e dissecar (oferta nova) | `baixar_top_ads`, `dissecar` | `DISSECADOR_WEBHOOK_URL` e `DISSECADOR_WEBHOOK_KEY`. Se esse par faltar, vale `TOPADS_WEBHOOK_URL` e `TOPADS_WEBHOOK_KEY`. |
| Varredura em idiomas | `varredura_idiomas` | `MINERADOR_WEBHOOK_URL` e `MINERADOR_WEBHOOK_KEY`. Se esse par faltar, vale `DISSECADOR_WEBHOOK_URL` e `DISSECADOR_WEBHOOK_KEY`. |
| Modelar | `modelar` | Não usa webhook: aciona o Builder. Ver “Modelar aciona o Builder”. |

Sem o par de variáveis, o botão fica desabilitado: “não configurado” em top ads e na varredura. Na varredura, o par do Dissecador conta como configurado quando o do Minerador não existe. O botão **Varredura em idiomas** aparece em toda oferta, com ou sem nota. O disparo automático (dissecar na oferta nova, varredura quando a nota chega a 3,5 ou mais) só registra no log e não chama o webhook se nenhum par aplicável estiver configurado.

O painel manda:

```http
POST <WEBHOOK_URL>
Content-Type: application/json
Authorization: Bearer <WEBHOOK_KEY>
X-Automation-Key: <WEBHOOK_KEY>
```

```json
{
  "action": "baixar_top_ads",
  "action_id": "8d2c1c3e-1b4a-4f0e-9c2a-6b7d8e9f0a1b",
  "slug": "protocolo-queima-21",
  "title": "Protocolo Queima 21",
  "funnel_slug": "protocolo-queima-21",
  "meta_library_urls": [
    "https://www.facebook.com/ads/library/?view_all_page_id=100001"
  ],
  "requested_by": "membro@fiara.com.br",
  "requested_at": "2026-11-16T18:00:00.000Z"
}
```

A linha em `offer_actions` é criada antes do POST. `action` é `baixar_top_ads`, `modelar`, `dissecar` ou `varredura_idiomas`. `action_id` é o `id` dessa linha e é o mesmo valor do `PATCH /api/offer-actions/:id`. `funnel_slug` é o `slug` da oferta em minúsculas. `meta_library_urls` já vem sem rastreio. `requested_by` é o e-mail de quem clicou, ou `sistema` no disparo automático. O corpo de **dissecar** e **varredura** é o mesmo, mudando só `action`.

## Modelar aciona o Builder

O botão **Modelar** abre um formulário (idiomas/países, modelo de página, preço do front por idioma, observações). O painel grava a linha em `offer_actions` com `status: "pending"` e o formulário em `payload`:

```json
{
  "languages": ["EN", "ES"],
  "other_language": "",
  "page_model": "quiz_lp",
  "front_prices": { "EN": "$ 27", "ES": "€ 27" },
  "notes": "Manter os 2 bumps."
}
```

`languages`: `EN`, `ES`, `FR`, `DE`, `IT`, `PT`, `OUTRO` (com `other_language`). `page_model`: `quiz_lp` (quiz + LP; o A/B com VSL espera a VSL), `vsl` (VSL direta), `lp` (LP direta).

Logo depois, o **servidor** (nunca o navegador) faz uma única chamada, sem retry, porque cada chamada abre um trabalho novo do Builder ([doc da rotina](https://platform.claude.com/docs/en/api/claude-code/routines-fire)):

```http
POST $BUILDER_MODELAR_FIRE_URL
Authorization: Bearer $BUILDER_MODELAR_FIRE_TOKEN
anthropic-version: 2026-10-21
Content-Type: application/json

{ "text": "modelar <id da linha em offer_actions>" }
```

- 200: `status = "sent"`, `fired_at = now()`, `builder_session_url` = `claude_code_session_url` da resposta.
- Erro ou tempo esgotado (15 s): `status = "failed"` e `fire_error` (no 429, com o `Retry-After`).
- Sem as duas variáveis: não chama nada, a linha fica `pending` e a tela mostra “Builder não configurado”.

**Acionar de novo** (`POST /api/offer-actions/:id/acionar`, só membro logado) aciona o Builder de novo para um `modelar` que está `failed`, `pending` há mais de 30 s, ou `sent` sem `fired_at` (os pedidos antigos do Grok). Nada é reacionado sozinho.

Status do Modelar na tela: `pending` Pendente, `sent` Enviado, `in_progress` Em andamento, `waiting_ok` Esperando teu ok, `done` Pronto, `failed` Falhou. Card da oferta, lista de ofertas e a página **Pedidos** (`/pedidos`) se atualizam a cada 30 s.

### O que o Builder usa

Pela API do painel, com `Authorization: Bearer $BUILDER_API_KEY` (só vale nos dois endpoints abaixo) ou `BOT_API_KEY`:

- `GET /api/offer-actions/:id`: devolve `{ ok, action, offer }`, com o `payload` e a oferta inteira (bibliotecas e até 30 snapshots).
- `PATCH /api/offer-actions/:id`: `status` (`in_progress`, `waiting_ok`, `done`, `failed`), `builder_notes`, `result_url` (preview ou PR), `error`.

Direto no banco, pelo papel `funis_builder` (sem login; use por JWT com `role: funis_builder` ou dê login a ele no SQL Editor): lê `offers`, `offer_snapshots`, `offer_libraries` e `offer_actions`, e só atualiza `status`, `builder_notes`, `result_url`, `error` e `updated_at` em pedidos `modelar`. `updated_at` também é atualizado por trigger.

`dissecar` dispara sozinho no primeiro `POST` de um slug novo. Não dispara de novo nos snapshots seguintes. `varredura_idiomas` dispara sozinha quando um `PATCH` grava `opportunity_score >= 3.5` (nota direta ou soma do `score_breakdown`) e a oferta ainda não tem nenhum pedido `varredura_idiomas`. O botão manual não depende da nota: qualquer membro logado pode pedi-lo. Sem `MINERADOR_WEBHOOK_URL` e `MINERADOR_WEBHOOK_KEY`, a varredura usa o webhook do Dissecador, com o mesmo corpo e `action: "varredura_idiomas"`. Só fica desabilitada com “não configurado”, e o automático não chama o webhook, se nenhum dos dois pares estiver configurado.

### score_breakdown

```json
{
  "score_breakdown": [
    { "criterion": "Escala", "detail": "Mais de 200 anúncios ativos.", "points": 2 },
    { "criterion": "Criativo", "detail": "O anúncio principal segue claro.", "points": 2.5 }
  ]
}
```

A resposta grava `opportunity_score: 4.5`. Sem `score_breakdown`, o `PATCH` continua aceitando `opportunity_score` direto.

### modeling_check

```json
{
  "modeling_check": {
    "checked_at": "2026-11-17T18:00:00.000Z",
    "summary": "O quiz cabe no nosso formato.",
    "techniques": [
      {
        "rank": 1,
        "key": "quiz-curto",
        "name": "Quiz curto",
        "available": true,
        "why": "A promessa cabe em poucas perguntas.",
        "suggestion": "Modelar o quiz, não a VSL."
      }
    ]
  }
}
```

### language_scan

Chave de idioma ausente em `results`: aquele idioma não foi varrido. Lista vazia: foi varrido e não sobrou oferta. O servidor descarta itens com `active_ads` menor que 60. `page_url` e `checkout_url` são opcionais. URLs perdem o mesmo rastreio dos outros campos. Idiomas: `es`, `en`, `fr`, `de`, `it`, `pt`.

```json
{
  "language_scan": {
    "ran_at": "2026-11-17T10:00:00.000Z",
    "results": {
      "es": [
        {
          "name": "Protocolo Quema 21",
          "library_url": "https://www.facebook.com/ads/library/?view_all_page_id=200001",
          "active_ads": 86,
          "front_ticket": "€ 27",
          "page_url": "https://oferta.exemplo/es/quiz",
          "checkout_url": "https://pay.oferta.exemplo/es/checkout"
        }
      ],
      "en": [],
      "fr": [],
      "de": [],
      "it": [],
      "pt": []
    }
  }
}
```

Status do pedido: `pending`, `sent`, `failed`, `done` (o Modelar também usa `in_progress` e `waiting_ok`). O botão mostra “Na fila” enquanto o pedido do Swipe está em `pending`, “Pedido enviado” depois de um POST aceito, “Falhou” se o webhook recusar ou estourar o tempo, e o link “Pasta no Drive” quando o bot marcar `done` com `result_url`.

### PATCH /api/offer-actions/:id

O bot devolve o resultado com `BOT_API_KEY`. Não cria snapshot.

```bash
curl -sS -X PATCH "$APP_URL/api/offer-actions/8d2c1c3e-1b4a-4f0e-9c2a-6b7d8e9f0a1b" \
  -H "Authorization: Bearer $BOT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "done",
    "result_url": "https://drive.google.com/drive/folders/abc123"
  }'
```

`status` é `done` ou `failed` (`in_progress` e `waiting_ok` só em pedidos `modelar`). `builder_notes` só vale em `modelar`. `result_url` é opcional e, se omitido, mantém o que já estava e, se vier, precisa ser http(s); parâmetros de rastreio são removidos. `error` é o texto guardado quando falha.

### Resposta 200

```json
{
  "ok": true,
  "action": {
    "id": "8d2c1c3e-1b4a-4f0e-9c2a-6b7d8e9f0a1b",
    "offer_id": "11111111-1111-4111-8111-111111111111",
    "action": "baixar_top_ads",
    "status": "done",
    "requested_by": "membro@fiara.com.br",
    "result_url": "https://drive.google.com/drive/folders/abc123",
    "error": null,
    "created_at": "2026-11-16T18:00:00.000Z"
  }
}
```

### Resposta 404

```json
{
  "error": "nao_encontrada",
  "message": "Não há pedido com esse id."
}
```

## Pedidos do CopyScale

O CopyScale (remessas de anúncios) pede referência ao Swipe disparando a tarefa agendada "Swipe · pedido do CopyScale" com um texto curto. Cada pedido vira uma linha em `public.offer_actions` com `requested_by = 'copyscale'` e termina em `done` ou `failed` + `error`. O CopyScale lê o resultado direto nessa tabela.

| Texto do disparo | `action` | `offer_id` | `result_url` no fim |
|---|---|---|---|
| `minerar_nicho <nicho> \| idiomas: <EN, ES...> \| minimo: <n> \| obs: <texto>` | `minerar_nicho` | `null` (o pedido ainda não tem oferta) | `https://painel.fiara.com.br/?nicho=<Nicho>`; `payload.offers` lista os slugs publicados |
| `baixar_top_ads <slug> \| quantos: <5 ou 10>` | `baixar_top_ads` | a oferta | pasta de top ads no Drive (`<slug>-<n>.mp4`) |
| `dissecar <slug>` | `dissecar` | a oferta | link do Doc da dissecação |
| `varredura <slug>` | `varredura_idiomas` | a oferta | link da oferta no painel |

`minerar_nicho` é a única ação sem `offer_id` (constraint `offer_actions_offer_required`). O `payload` guarda o pedido como chegou (`nicho`, `idiomas`, `minimo`, `obs`, `quantos`) e, no fim, `offers` (slugs publicados). O painel não mostra essas linhas em nenhuma tela.

## Erros

| HTTP | `error` | Quando |
| --- | --- | --- |
| 400 | `payload_invalido` | JSON válido, mas os campos não passam. |
| 400 | `json_invalido` | Corpo vazio ou JSON quebrado. |
| 401 | `nao_autorizado` | Bearer ausente ou diferente de `BOT_API_KEY`. |
| 404 | `nao_encontrada` | `PATCH` de slug inexistente. |
| 413 | `payload_grande` | Corpo acima de 1,5 MB. |
| 500 | `nao_configurado` | O servidor está sem `BOT_API_KEY`. |
| 500 | `falha_parcial` | Uma oferta do lote falhou. `results` traz as que já foram gravadas e `failed_slug` aponta a que quebrou. |
| 500 | `falha_interna` | Falha de banco ou ambiente. |

Exemplo de validação:

```json
{
  "error": "payload_invalido",
  "message": "O corpo não passou na validação.",
  "issues": [
    { "path": "offers.0.opportunity", "message": "Invalid enum value. Expected 'alta' | 'media' | 'baixa' | 'nenhuma' | 'nao_avaliada', received 'altissima'" }
  ]
}
```

Sem o header:

```bash
curl -sS -o /tmp/fiara-api.json -w "%{http_code}\n" -X POST "$APP_URL/api/offers" \
  -H "Content-Type: application/json" \
  -d '{"slug":"x","title":"X","libraries":[]}'
```

```json
{
  "error": "nao_autorizado",
  "message": "Envie o header Authorization: Bearer <BOT_API_KEY>."
}
```
