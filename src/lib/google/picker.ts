"use client";

import type { PickedFile } from "@/types";
import { getGoogleAccessToken } from "./token-client";

let pickerLoader: Promise<void> | null = null;

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${src}"]`,
    );
    if (existing) {
      if (typeof gapi !== "undefined") resolve();
      else {
        existing.addEventListener("load", () => resolve());
        existing.addEventListener("error", () => reject(new Error("Falha ao carregar o Google API")));
      }
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Falha ao carregar o Google API"));
    document.head.appendChild(script);
  });
}

function loadPickerApi() {
  if (!pickerLoader) {
    pickerLoader = loadScript("https://apis.google.com/js/api.js")
      .then(
        () =>
          new Promise<void>((resolve, reject) => {
            gapi.load("picker", {
              callback: () => resolve(),
              onerror: () => reject(new Error("Falha ao carregar o Google Picker")),
            });
          }),
      )
      .catch((err) => {
        pickerLoader = null; // permite nova tentativa
        throw err;
      });
  }
  return pickerLoader;
}

export interface PdfPickerOptions {
  /**
   * Restringe o Picker a estes arquivos (ids do Drive). Usado para o destinatário de uma
   * setlist compartilhada autorizar os PDFs: com `drive.file`, o app só lê o que passou
   * pelo Picker. Uma segunda aba ("Compartilhados comigo") serve de reserva.
   */
  fileIds?: string[];
  title?: string;
}

/**
 * Abre o Google Picker oficial filtrado para PDFs e resolve com os arquivos
 * escolhidos ([] se o usuário cancelar).
 *
 * Com o escopo `drive.file`, o app só passa a ter acesso aos arquivos que o
 * usuário seleciona aqui — por isso `setAppId` (número do projeto) é obrigatório.
 */
export async function openPdfPicker(options: PdfPickerOptions = {}): Promise<PickedFile[]> {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_API_KEY;
  const appId = process.env.NEXT_PUBLIC_GOOGLE_APP_ID;
  if (!apiKey || !appId) {
    throw new Error(
      "Configure NEXT_PUBLIC_GOOGLE_API_KEY e NEXT_PUBLIC_GOOGLE_APP_ID no .env.local.",
    );
  }

  const [token] = await Promise.all([getGoogleAccessToken(), loadPickerApi()]);
  const fileIds = options.fileIds?.length ? Array.from(new Set(options.fileIds)) : null;

  return new Promise<PickedFile[]>((resolve) => {
    const builder = new google.picker.PickerBuilder();

    if (fileIds) {
      builder.addView(
        new google.picker.DocsView(google.picker.ViewId.DOCS)
          .setMimeTypes("application/pdf")
          .setFileIds(fileIds.join(","))
          .setSelectFolderEnabled(false)
          .setMode(google.picker.DocsViewMode.LIST),
      );
      builder.addView(
        new google.picker.DocsView(google.picker.ViewId.DOCS)
          .setMimeTypes("application/pdf")
          .setOwnedByMe(false) // "Compartilhados comigo"
          .setSelectFolderEnabled(false)
          .setMode(google.picker.DocsViewMode.LIST),
      );
    } else {
      builder.addView(
        new google.picker.DocsView(google.picker.ViewId.DOCS)
          .setMimeTypes("application/pdf")
          .setIncludeFolders(true) // permite navegar entre pastas
          .setSelectFolderEnabled(false) // mas só seleciona arquivos
          .setMode(google.picker.DocsViewMode.LIST),
      );
    }

    const picker = builder
      .enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
      .setOAuthToken(token)
      .setDeveloperKey(apiKey)
      .setAppId(appId)
      .setLocale("pt-BR")
      .setTitle(options.title ?? "Importar partituras (PDF)")
      .setCallback((data: google.picker.ResponseObject) => {
        const action = data[google.picker.Response.ACTION];
        if (action === google.picker.Action.PICKED) {
          const docs = (data[google.picker.Response.DOCUMENTS] ?? []) as unknown as Array<
            Record<string, unknown>
          >;
          resolve(
            docs.map((d) => ({
              id: String(d[google.picker.Document.ID]),
              name: String(d[google.picker.Document.NAME]),
            })),
          );
        } else if (action === google.picker.Action.CANCEL) {
          resolve([]);
        }
      })
      .build();

    picker.setVisible(true);
  });
}
