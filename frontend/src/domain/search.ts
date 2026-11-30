/**
 * Búsqueda tolerante a cómo escribe la gente: sin tildes, sin mayúsculas
 * y sin importar el orden de las palabras. "calculo diferencial" encuentra
 * "Cálculo diferencial"; "diferencial calculo" también.
 */
export function normalizeForSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // quita tildes y diéresis (á→a, ü→u, ñ→n)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** true si cada palabra de la búsqueda aparece en alguno de los textos. */
export function matchesSearch(query: string | undefined, ...fields: (string | undefined)[]): boolean {
  const words = normalizeForSearch(query ?? '').split(' ').filter(Boolean);
  if (words.length === 0) return true;
  const haystack = normalizeForSearch(fields.filter(Boolean).join(' '));
  return words.every((w) => haystack.includes(w));
}
