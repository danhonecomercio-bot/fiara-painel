import { z } from "zod";

/** Acionamento do Builder (rotina do Claude Code no projeto Funis). */
export type BuilderConfig = { url: string; token: string };

export const BUILDER_ANTHROPIC_VERSION = "2026-10-21";

export function builderConfig(): BuilderConfig | null {
  const url = process.env.BUILDER_MODELAR_FIRE_URL?.trim();
  const token = process.env.BUILDER_MODELAR_FIRE_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

export const MODELAR_LANGUAGES = ["EN", "ES", "FR", "DE", "IT", "PT", "OUTRO"] as const;
export const MODELAR_PAGE_MODELS = ["quiz_lp", "vsl", "lp"] as const;

export const PAGE_MODEL_LABELS: Record<(typeof MODELAR_PAGE_MODELS)[number], string> = {
  quiz_lp: "Quiz + LP (A/B com VSL quando a VSL ficar pronta)",
  vsl: "VSL direta",
  lp: "LP direta",
};

export const LANGUAGE_LABELS: Record<(typeof MODELAR_LANGUAGES)[number], string> = {
  EN: "EN",
  ES: "ES",
  FR: "FR",
  DE: "DE",
  IT: "IT",
  PT: "PT",
  OUTRO: "Outro",
};

const shortText = (max: number) => z.string().trim().max(max);

export const modelarPayloadSchema = z
  .object({
    languages: z.array(z.enum(MODELAR_LANGUAGES)).min(1, "Escolha pelo menos um idioma.").max(7),
    other_language: shortText(80).optional().default(""),
    page_model: z.enum(MODELAR_PAGE_MODELS),
    front_prices: z.record(z.enum(MODELAR_LANGUAGES), shortText(60)).optional().default({}),
    notes: shortText(4000).optional().default(""),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.languages.includes("OUTRO") && !value.other_language) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["other_language"], message: "Diga qual é o outro idioma/país." });
    }
  })
  .transform((value) => {
    const languages = [...new Set(value.languages)];
    const front_prices: Record<string, string> = {};
    for (const language of languages) {
      const price = value.front_prices[language];
      if (price) front_prices[language] = price;
    }
    return {
      languages,
      other_language: languages.includes("OUTRO") ? value.other_language : "",
      page_model: value.page_model,
      front_prices,
      notes: value.notes,
    };
  });

export type ModelarPayload = z.output<typeof modelarPayloadSchema>;

export type FireResult = { sessionUrl: string | null; sessionId: string | null };

export class BuilderFireError extends Error {}

/**
 * Um único POST, sem retry: cada chamada aceita abre um trabalho novo do Builder.
 */
export async function fireBuilder(config: BuilderConfig, actionId: string): Promise<FireResult> {
  let response: Response;
  try {
    response = await fetch(config.url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.token}`,
        "anthropic-version": BUILDER_ANTHROPIC_VERSION,
        "content-type": "application/json",
      },
      body: JSON.stringify({ text: `modelar ${actionId}` }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    const reason = error instanceof Error && error.name === "TimeoutError" ? "tempo esgotado (15 s)" : "sem resposta";
    throw new BuilderFireError(`Builder ${reason}. O pedido pode ou não ter sido aberto: confira antes de acionar de novo.`);
  }

  const raw = await response.text().catch(() => "");
  if (!response.ok) {
    let detail = raw.replace(/\s+/g, " ").trim();
    try {
      const parsed = JSON.parse(raw) as { error?: { type?: string; message?: string } };
      if (parsed.error) detail = [parsed.error.type, parsed.error.message].filter(Boolean).join(": ");
    } catch {
      // corpo não é JSON
    }
    let message = `Builder respondeu ${response.status}`;
    if (detail) message += `: ${detail.slice(0, 300)}`;
    if (response.status === 429) {
      const retryAfter = response.headers.get("retry-after");
      message += retryAfter ? ` (Retry-After: ${retryAfter})` : " (sem Retry-After)";
    }
    throw new BuilderFireError(message);
  }

  let body: { claude_code_session_url?: unknown; claude_code_session_id?: unknown } = {};
  try {
    body = JSON.parse(raw);
  } catch {
    // 200 sem corpo legível: o trabalho foi aberto mesmo assim
  }
  return {
    sessionUrl: typeof body.claude_code_session_url === "string" ? body.claude_code_session_url : null,
    sessionId: typeof body.claude_code_session_id === "string" ? body.claude_code_session_id : null,
  };
}

/** Pedido que pode ser acionado de novo pela tela. */
export function canRefire(
  row: { action: string; status: string; fired_at: string | null; created_at: string; updated_at?: string },
  now: Date = new Date(),
) {
  if (row.action !== "modelar") return false;
  if (row.status === "failed") return true;
  if (row.status === "pending") {
    // Evita dois acionamentos enquanto o primeiro ainda está em curso.
    const since = Date.parse(row.updated_at ?? row.created_at);
    return Number.isNaN(since) || now.getTime() - since > 30_000;
  }
  // Pedidos antigos do Grok: ficaram em "sent" sem nunca terem acionado o Builder.
  return row.status === "sent" && !row.fired_at;
}
