import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** "Moonlight Sonata.pdf" -> "Moonlight Sonata" */
export function stripPdfExtension(name: string) {
  return name.replace(/\.pdf$/i, "").trim() || name;
}

/** "rock, ballad ,, Rock" -> ["rock", "ballad"] (únicas, case-insensitive) */
export function parseTags(input: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input.split(/[,;\n]/)) {
    const tag = raw.trim();
    const key = tag.toLowerCase();
    if (tag && !seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  return out;
}

/** Normaliza para busca sem acentos / case-insensitive. */
export function normalize(text: string | null | undefined) {
  return (text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
