// Copia o worker do pdf.js (mesma versão usada pelo react-pdf) para /public.
// Evita o Terser do Next 14 quebrar ao minificar o .mjs e garante versão consistente.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);

// resolve a partir do react-pdf para pegar exatamente a versão que ele usa
let pdfjsDir;
try {
  const reactPdfDir = dirname(require.resolve("react-pdf/package.json", { paths: [root] }));
  pdfjsDir = dirname(require.resolve("pdfjs-dist/package.json", { paths: [reactPdfDir, root] }));
} catch {
  console.warn("[copy-pdf-worker] pdfjs-dist não encontrado; pulando.");
  process.exit(0);
}

const src = join(pdfjsDir, "build", "pdf.worker.min.mjs");
const destDir = join(root, "public");
if (!existsSync(src)) {
  console.warn("[copy-pdf-worker] worker não encontrado em", src);
  process.exit(0);
}
mkdirSync(destDir, { recursive: true });
copyFileSync(src, join(destDir, "pdf.worker.min.mjs"));
console.log("[copy-pdf-worker] public/pdf.worker.min.mjs atualizado");
