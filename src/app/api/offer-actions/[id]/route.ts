import { z } from "zod";
import { bearerMatches } from "@/lib/api/handlers";
import { getActionStore } from "@/lib/actions/store";
import { getOfferById } from "@/lib/data/read-offers";
import { stripTracking } from "@/lib/offers/format";

const patchSchema = z
  .object({
    status: z.enum(["in_progress", "waiting_ok", "done", "failed"]),
    result_url: z
      .string()
      .trim()
      .max(2000)
      .nullable()
      .optional()
      .transform((value) => {
        if (value == null || value === "") return null;
        return stripTracking(value);
      }),
    error: z.string().trim().max(4000).nullable().optional(),
    builder_notes: z.string().trim().max(20000).nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.result_url) return;
    try {
      const url = new URL(value.result_url);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["result_url"], message: "result_url precisa ser http(s)." });
      }
    } catch {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["result_url"], message: "result_url precisa ser http(s)." });
    }
  });

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

/**
 * Aceita BOT_API_KEY (bots do Swipe) ou BUILDER_API_KEY (Builder do projeto Funis,
 * que só enxerga este endpoint).
 */
function authorize(request: Request) {
  const keys = [process.env.BOT_API_KEY, process.env.BUILDER_API_KEY].filter((key): key is string => Boolean(key));
  if (keys.length === 0) {
    return json({ error: "nao_configurado", message: "BOT_API_KEY não está configurada no servidor." }, 500);
  }
  const header = request.headers.get("authorization");
  if (!keys.some((key) => bearerMatches(header, key))) {
    return json({ error: "nao_autorizado", message: "Envie o header Authorization: Bearer <BOT_API_KEY>." }, 401);
  }
  return null;
}

/** O Builder lê o pedido (com o payload do formulário) e a oferta inteira. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = authorize(request);
  if (denied) return denied;
  const { id } = await context.params;
  const action = await getActionStore().get(id);
  if (!action) return json({ error: "nao_encontrada", message: "Não há pedido com esse id." }, 404);
  const offer = action.offer_id ? await getOfferById(action.offer_id) : null;
  return json({ ok: true, action, offer });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = authorize(request);
  if (denied) return denied;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "json_invalido", message: "O corpo não é JSON válido." }, 400);
  }

  const parsed = patchSchema.safeParse(payload);
  if (!parsed.success) {
    return json(
      {
        error: "payload_invalido",
        message: "O corpo não passou na validação.",
        issues: parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
      },
      400,
    );
  }

  const { id } = await context.params;
  const store = getActionStore();
  const current = await store.get(id);
  if (!current) return json({ error: "nao_encontrada", message: "Não há pedido com esse id." }, 404);
  if (parsed.data.builder_notes !== undefined && current.action !== "modelar") {
    return json({ error: "payload_invalido", message: "builder_notes só vale para pedidos modelar." }, 400);
  }
  if ((parsed.data.status === "in_progress" || parsed.data.status === "waiting_ok") && current.action !== "modelar") {
    return json({ error: "payload_invalido", message: "in_progress e waiting_ok só valem para pedidos modelar." }, 400);
  }

  const patch: Parameters<typeof store.update>[1] = {
    status: parsed.data.status,
    error: parsed.data.status === "failed" ? (parsed.data.error ?? "Falhou.") : parsed.data.error ?? null,
  };
  // Omitido = mantém o que já estava (o Builder atualiza o status várias vezes).
  if (parsed.data.result_url !== undefined) patch.result_url = parsed.data.result_url;
  if (parsed.data.builder_notes !== undefined) patch.builder_notes = parsed.data.builder_notes;
  const updated = await store.update(id, patch);
  if (!updated) return json({ error: "nao_encontrada", message: "Não há pedido com esse id." }, 404);
  return json({ ok: true, action: updated });
}
