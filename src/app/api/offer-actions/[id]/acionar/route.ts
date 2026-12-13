import { builderConfig, canRefire } from "@/lib/actions/builder";
import { fireModelar } from "@/lib/actions/request";
import { getActionStore } from "@/lib/actions/store";
import { readCurrentUser } from "@/lib/auth/session";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

/** Botão "Acionar de novo": aciona o Builder para um pedido modelar que falhou ou nunca foi acionado. */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await readCurrentUser();
  if (!user?.email) return json({ error: "nao_autorizado", message: "Entre no painel para acionar o Builder." }, 401);

  const { id } = await context.params;
  const store = getActionStore();
  const row = await store.get(id);
  if (!row) return json({ error: "nao_encontrada", message: "Não há pedido com esse id." }, 404);
  if (!canRefire(row)) {
    return json(
      { error: "nao_permitido", message: "Só dá para acionar de novo um Modelar que falhou ou ainda não foi acionado." },
      409,
    );
  }

  const config = builderConfig();
  if (!config) {
    return json({ error: "nao_configurado", message: "Builder não configurado.", action: row }, 503);
  }

  const fired = await fireModelar({ row, store, config });
  return json({ ok: fired.status === "sent", action: fired });
}
