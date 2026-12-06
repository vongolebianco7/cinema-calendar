// Lenient Japanese-name matching: ignores separators, dakuten/handakuten,
// long-vowel marks and hiragana/katakana differences, so "ブラットピット" can
// find "ブラッド・ピット" and "ララランド" can find "ラ・ラ・ランド".
export const foldKana = (value: unknown): string =>
  String(value ?? "")
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .replace(/[\s\p{P}\p{S}]+/gu, "")
    .normalize("NFD")
    .replace(/[゙゚]/g, "")
    .normalize("NFC")
    .replace(/ー/g, "");

export const isKanaOnly = (value: string): boolean => /^[ァ-ヶー]+$/.test(foldKana(value) || "x");

// TMDB tokenises on separators that people usually omit. Try bounded split
// points near the start of the word (at most two splits, at most 10 variants).
export function splitVariants(query: string): string[] {
  const s = String(query || "").normalize("NFKC").replace(/[\s・･·]+/g, "");
  if (s.length < 3 || s.length > 14) return [];
  const cuts = [1, 2, 3, 4].filter((i) => i < s.length - 1);
  const out = new Set<string>();
  const cut = (idx: number[]) => { let prev = 0; const parts: string[] = []; for (const i of idx) { parts.push(s.slice(prev, i)); prev = i; } parts.push(s.slice(prev)); return parts.join(" "); };
  for (const a of cuts) out.add(cut([a]));
  for (const a of cuts) for (const b of cuts) if (b > a) out.add(cut([a, b]));
  return [...out].slice(0, 10);
}
