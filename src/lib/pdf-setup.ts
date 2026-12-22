"use client";

// A ordem importa: o polyfill precisa rodar antes do pdf.js.
import "./polyfills";
import { Document, Page, pdfjs } from "react-pdf";

// O worker é copiado para /public por `scripts/copy-pdf-worker.mjs`
// (postinstall / predev / prebuild), na mesma versão do pdfjs-dist usado pelo react-pdf.
pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

export { Document, Page };
