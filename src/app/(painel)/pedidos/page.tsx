import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { ModelarList } from "@/components/modelar-list";
import { builderConfig } from "@/lib/actions/builder";
import { listModelar } from "@/lib/actions/modelar-list";
import { listOfferCards } from "@/lib/data/read-offers";

export const metadata = { title: "Pedidos Modelar" };

export default async function PedidosPage() {
  const [rows, cards] = await Promise.all([listModelar(300), listOfferCards()]);
  const offers = Object.fromEntries(cards.map((card) => [card.id, { slug: card.slug, title: card.title }]));
  const configured = builderConfig() != null;

  return (
    <div className="grid gap-5">
      <AutoRefresh seconds={30} />
      <header className="grid gap-2">
        <h1 className="font-display text-3xl text-gold sm:text-4xl">Pedidos Modelar</h1>
        <p className="max-w-3xl text-sm leading-6 text-muted">
          Cada Modelar aciona o Builder do projeto Funis na hora. Esta lista se atualiza a cada 30 segundos.
        </p>
        {!configured ? (
          <p className="text-sm text-amber-300">
            Builder não configurado: grave BUILDER_MODELAR_FIRE_URL e BUILDER_MODELAR_FIRE_TOKEN na Vercel. Os
            pedidos ficam pendentes até lá.
          </p>
        ) : null}
      </header>
      {rows.length === 0 ? (
        <div className="rounded-md border border-line bg-panel px-4 py-8">
          <h2 className="font-subtitle text-2xl text-gold">Nenhum pedido Modelar ainda.</h2>
          <p className="mt-2 text-sm text-muted">
            Abra uma <Link href="/" className="text-gold underline">oferta</Link> e aperte Modelar.
          </p>
        </div>
      ) : (
        <ModelarList rows={rows} offers={offers} builderConfigured={configured} />
      )}
    </div>
  );
}
