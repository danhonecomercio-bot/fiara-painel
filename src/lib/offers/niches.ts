/** Subnicho -> nichos em que ele também aparece. O primeiro é onde ele fica na lista do filtro. */
const SUBNICHES: Record<string, readonly string[]> = {
  Glúteos: ["Fitness", "Saúde"],
};

export function nicheParents(niche: string | null): readonly string[] {
  return niche && Object.hasOwn(SUBNICHES, niche) ? SUBNICHES[niche] : [];
}

/** Filtrar pelo nicho pai traz também os subnichos dele. */
export function matchesNiche(niche: string | null, selected: string[]) {
  return selected.includes(niche ?? "") || nicheParents(niche).some((parent) => selected.includes(parent));
}

/** Ordem alfabética, com cada subnicho logo abaixo do nicho pai. */
export function orderNiches(niches: string[]) {
  const sorted = [...niches].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const nested = (niche: string) => sorted.includes(nicheParents(niche)[0]);
  return sorted
    .filter((niche) => !nested(niche))
    .flatMap((niche) => [niche, ...sorted.filter((sub) => nicheParents(sub)[0] === niche)]);
}
