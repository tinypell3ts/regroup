import { linkIn } from "@regroup/core";

// A comment's words in pieces, so web addresses in them can be links:
// plain text, and each address on its own, the full stop or bracket
// after one left as text.

export type Piece = { text: string } | { url: string; text: string };

export function piecesOf(words: string): Piece[] {
  const pieces: Piece[] = [];
  let rest = 0;
  for (const match of words.matchAll(/https?:\/\/[^\s<>"]+/gi)) {
    const raw = match[0].replace(/[.,;:!?)\]}'"]+$/, "");
    const url = linkIn(raw);
    if (url === undefined || match.index === undefined) continue;
    if (match.index > rest) pieces.push({ text: words.slice(rest, match.index) });
    pieces.push({ url, text: raw });
    rest = match.index + raw.length;
  }
  if (rest < words.length) pieces.push({ text: words.slice(rest) });
  return pieces;
}
