"use client";

import { getGoogleAccessToken } from "./token-client";

export class DriveFileError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "DriveFileError";
  }
}

/**
 * Baixa o PDF direto da Google Drive API v3 usando o Bearer token do usuário.
 * Nada passa pelo nosso servidor.
 */
export async function fetchDrivePdf(
  fileId: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;

  const request = async (token: string) =>
    fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal });

  let res = await request(await getGoogleAccessToken());
  if (res.status === 401) {
    // token expirou no meio do caminho: força renovação e tenta uma vez mais
    res = await request(await getGoogleAccessToken(true));
  }

  if (!res.ok) {
    if (res.status === 404 || res.status === 403) {
      throw new DriveFileError(
        res.status,
        "O ScoreFlow não tem acesso a este arquivo (ele pode ter sido movido, apagado ou ainda não autorizado por você). Autorize-o novamente para continuar.",
      );
    }
    throw new DriveFileError(res.status, `Erro ao baixar o PDF (${res.status}).`);
  }

  const blob = await res.blob();
  // força o MIME correto para o pdf.js
  return blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
}
