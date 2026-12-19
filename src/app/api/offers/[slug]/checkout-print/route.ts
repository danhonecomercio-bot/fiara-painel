import { putCheckoutPrint } from "@/lib/api/handlers";
import { getOfferRepository } from "@/lib/data/repository-factory";
import { uploadCheckoutPrint } from "@/lib/data/prints";

export async function PUT(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  try {
    const repo = await getOfferRepository();
    return putCheckoutPrint(request, slug, repo, process.env.BOT_API_KEY, uploadCheckoutPrint);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao gravar o print.";
    return Response.json({ error: "falha_interna", message }, { status: 500 });
  }
}
