import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filterAndSort, isModelingOpportunity, nextOrdem, parseFilters, sortDirection } from "./query";
import { orderNiches } from "./niches";
import type { OfferCard } from "./types";

function card(partial: Partial<OfferCard> & Pick<OfferCard, "slug" | "title">): OfferCard {
  return {
    id: partial.slug,
    niche: null,
    language_country: null,
    opportunity: "nao_avaliada",
    opportunity_score: null,
    modeling_opportunity: false,
    expert: false,
    promise: null,
    front_ticket: null,
    funnel_model: null,
    status: "active",
    running_since: null,
    updated_at: "2026-11-16T10:00:00.000Z",
    created_at: "2026-11-01T00:00:00.000Z",
    is_example: false,
    total_active_ads: 0,
    last_captured_at: "2026-11-16T10:00:00.000Z",
    prev_total_active_ads: 0,
    prev_captured_at: "2026-11-16T01:00:00.000Z",
    library_names: [],
    ...partial,
  };
}

const cards = [
  card({
    slug: "a",
    title: "Queima",
    niche: "Emagrecimento",
    language_country: "Português / Brasil",
    opportunity: "alta",
    opportunity_score: 5,
    modeling_opportunity: true,
    total_active_ads: 546,
    prev_total_active_ads: 466,
    promise: "Perca peso",
    library_names: ["Dra. Helena"],
  }),
  card({
    slug: "b",
    title: "Reserva",
    niche: "Finanças",
    language_country: "Português / Brasil",
    opportunity: "media",
    opportunity_score: 3,
    total_active_ads: 248,
    prev_total_active_ads: 138,
  }),
  card({
    slug: "c",
    title: "Reconquista",
    niche: "Relacionamento",
    language_country: "Espanhol / México",
    opportunity: "nao_avaliada",
    total_active_ads: 86,
    prev_total_active_ads: 101,
    last_captured_at: "2026-11-16T01:00:00.000Z",
  }),
];

describe("filtros", () => {
  it("aceita oportunidade em multi-seleção e busca sem acento", () => {
    const filters = parseFilters({
      oportunidade: ["5", "3"],
      q: "perca",
    });
    const result = filterAndSort(cards, filters);
    assert.deepEqual(
      result.map((item) => item.slug),
      ["a"],
    );
  });

  it("ordena por anúncios, crescimento e data", () => {
    assert.deepEqual(
      filterAndSort(cards, parseFilters({})).map((item) => item.slug),
      ["a", "b", "c"],
    );
    assert.deepEqual(
      filterAndSort(cards, parseFilters({ ordem: "crescimento" })).map((item) => item.slug),
      ["b", "a", "c"],
    );
    assert.deepEqual(
      filterAndSort(cards, parseFilters({ ordem: "recentes" })).map((item) => item.slug),
      ["a", "b", "c"],
    );
  });

  describe("clique na coluna", () => {
    const list = [
      card({ slug: "vazia", title: "Vazia", total_active_ads: 900 }),
      card({ slug: "pet", title: "Pet", niche: "Pets", funnel_model: "VSL", front_ticket: "AR$ 16.990", opportunity_score: 5, total_active_ads: 70 }),
      card({ slug: "esp1", title: "Esp 1", niche: "Espiritualidade", funnel_model: "LP", front_ticket: "R$ 67,00", opportunity_score: 2, total_active_ads: 80 }),
      card({ slug: "bel", title: "Bel", niche: "Beleza", funnel_model: "Quiz+LP", front_ticket: "US$ 27,00", opportunity_score: 4, modeling_opportunity: true, total_active_ads: 60 }),
      card({ slug: "esp2", title: "Esp 2", niche: "Espiritualidade", funnel_model: "LP", front_ticket: "R$ 9,99", opportunity_score: 3, total_active_ads: 300 }),
    ];
    const order = (ordem?: string) =>
      filterAndSort(list, parseFilters({ ordem })).map((item) => item.slug);

    it("sem ordem, ou com ordem desconhecida, fica por anúncios", () => {
      const padrao = ["vazia", "esp2", "esp1", "pet", "bel"];
      assert.deepEqual(order(), padrao);
      assert.deepEqual(order("toString"), padrao);
      assert.deepEqual(order("anuncios_asc"), [...padrao].reverse());
    });

    it("junta nicho e funil, com mais anúncios primeiro no grupo e vazio no fim", () => {
      assert.deepEqual(order("nicho"), ["bel", "esp2", "esp1", "pet", "vazia"]);
      assert.deepEqual(order("nicho_desc"), ["pet", "esp2", "esp1", "bel", "vazia"]);
      assert.deepEqual(order("funil"), ["esp2", "esp1", "bel", "pet", "vazia"]);
      assert.deepEqual(order("funil_desc"), ["pet", "bel", "esp2", "esp1", "vazia"]);
    });

    it("compara ticket de moedas diferentes e deixa sem preço no fim", () => {
      assert.deepEqual(order("ticket"), ["bel", "esp1", "pet", "esp2", "vazia"]);
      assert.deepEqual(order("ticket_asc"), ["esp2", "pet", "esp1", "bel", "vazia"]);
    });

    it("põe o selo Oportunidade antes e depois segue a nota", () => {
      assert.deepEqual(order("oportunidade"), ["bel", "pet", "esp2", "esp1", "vazia"]);
      assert.deepEqual(order("oportunidade_asc"), ["esp1", "esp2", "pet", "vazia", "bel"]);
    });

    it("alterna ordem, inversa e padrão", () => {
      assert.equal(nextOrdem("nicho", "anuncios"), "nicho");
      assert.equal(nextOrdem("nicho", "nicho"), "nicho_desc");
      assert.equal(nextOrdem("nicho", "nicho_desc"), "anuncios");
      assert.equal(nextOrdem("anuncios", "anuncios"), "anuncios_asc");
      assert.equal(nextOrdem("anuncios", "anuncios_asc"), "anuncios");
      assert.equal(sortDirection("nicho", "nicho"), "ascending");
      assert.equal(sortDirection("ticket", "ticket"), "descending");
      assert.equal(sortDirection("anuncios", "crescimento"), null);
    });
  });

  it("aceita nota 4,5 no filtro e na oportunidade", () => {
    const filters = parseFilters({ oportunidade: "4,5" });
    assert.deepEqual(filters.oportunidade, ["4.5"]);
    const result = filterAndSort(
      [card({ slug: "meio", title: "Meio", opportunity_score: 4.5 })],
      filters,
    );
    assert.deepEqual(
      result.map((item) => item.slug),
      ["meio"],
    );
    assert.equal(
      isModelingOpportunity({
        checked_at: "2026-11-17T18:00:00.000Z",
        summary: "Dá para modelar.",
        techniques: [{ rank: 1, key: "quiz", name: "Quiz", available: true, why: "Curto.", suggestion: "Copiar a ordem." }],
      }),
      true,
    );
    assert.equal(
      isModelingOpportunity({
        checked_at: "2026-11-17T18:00:00.000Z",
        summary: "Não.",
        techniques: [{ rank: 1, key: "vsl", name: "VSL", available: false, why: "Longa.", suggestion: "" }],
      }),
      false,
    );
  });

  it("mostra só ofertas com técnica de modelagem disponível", () => {
    const result = filterAndSort(cards, parseFilters({ so_oportunidades: "1" }));
    assert.deepEqual(
      result.map((item) => item.slug),
      ["a"],
    );
  });

  it("filtra nicho e idioma juntos", () => {
    const result = filterAndSort(
      cards,
      parseFilters({ nicho: ["Relacionamento"], idioma: "Espanhol / México" }),
    );
    assert.deepEqual(
      result.map((item) => item.slug),
      ["c"],
    );
  });

  it("Glúteos aparece em Fitness, em Saúde e sozinho", () => {
    const fit = [
      card({ slug: "glu", title: "Glu", niche: "Glúteos" }),
      card({ slug: "fit", title: "Fit", niche: "Fitness" }),
      card({ slug: "sau", title: "Sau", niche: "Saúde" }),
      card({ slug: "pil", title: "Pil", niche: "Pilates" }),
    ];
    const slugs = (nicho: string) =>
      filterAndSort(fit, parseFilters({ nicho }))
        .map((item) => item.slug)
        .sort();
    assert.deepEqual(slugs("Fitness"), ["fit", "glu"]);
    assert.deepEqual(slugs("Saúde"), ["glu", "sau"]);
    assert.deepEqual(slugs("Glúteos"), ["glu"]);
    assert.deepEqual(slugs("Pilates"), ["pil"]);
  });

  it("lista o subnicho logo abaixo do nicho pai", () => {
    assert.deepEqual(orderNiches(["Saúde", "Glúteos", "Fitness", "Beleza"]), ["Beleza", "Fitness", "Glúteos", "Saúde"]);
    assert.deepEqual(orderNiches(["Saúde", "Glúteos"]), ["Glúteos", "Saúde"]);
  });
});
