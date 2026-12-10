import { getGoogleAccessToken } from "@/lib/google/access-token"

export type PickedDriveFile = {
  id: string
  name: string
  mimeType: string
}

let pickerApiPromise: Promise<void> | null = null

function loadPickerApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Picker só roda no navegador"))

  pickerApiPromise ??= new Promise<void>((resolve, reject) => {
    const onScriptReady = () => {
      window.gapi.load("picker", {
        callback: () => resolve(),
        onerror: () => reject(new Error("Falha ao carregar o Google Picker")),
      })
    }

    if (window.gapi) {
      onScriptReady()
      return
    }

    const script = document.createElement("script")
    script.src = "https://apis.google.com/js/api.js"
    script.async = true
    script.defer = true
    script.onload = onScriptReady
    script.onerror = () => {
      pickerApiPromise = null
      reject(new Error("Falha ao carregar a API do Google"))
    }
    document.head.appendChild(script)
  })

  return pickerApiPromise
}

/**
 * Abre o Google Picker filtrado para PDFs. Resolve com os arquivos escolhidos
 * (lista vazia se o usuário cancelar).
 *
 * Com o escopo drive.file, o app só ganha acesso aos arquivos escolhidos aqui,
 * e só se `setAppId` receber o número do projeto do Google Cloud.
 */
export async function openDrivePdfPicker(): Promise<PickedDriveFile[]> {
  const [accessToken] = await Promise.all([getGoogleAccessToken(), loadPickerApi()])
  const { picker } = window.google

  const pdfView = new picker.DocsView(picker.ViewId.DOCS)
    .setMimeTypes("application/pdf")
    .setIncludeFolders(true)
    .setSelectFolderEnabled(false)
    .setMode(picker.DocsViewMode.LIST)

  const sharedDrivesView = new picker.DocsView(picker.ViewId.DOCS)
    .setMimeTypes("application/pdf")
    .setEnableDrives(true)
    .setIncludeFolders(true)
    .setSelectFolderEnabled(false)

  const uploadView = new picker.DocsUploadView().setIncludeFolders(true)

  return new Promise((resolve) => {
    const builder = new picker.PickerBuilder()
      .setAppId(process.env.NEXT_PUBLIC_GOOGLE_APP_ID!)
      .setDeveloperKey(process.env.NEXT_PUBLIC_GOOGLE_API_KEY!)
      .setOAuthToken(accessToken)
      .setLocale("pt-BR")
      .setTitle("Selecione partituras em PDF")
      .setOrigin(window.location.origin)
      .enableFeature(picker.Feature.MULTISELECT_ENABLED)
      .enableFeature(picker.Feature.SUPPORT_DRIVES)
      .setSelectableMimeTypes("application/pdf")
      .addView(pdfView)
      .addView(sharedDrivesView)
      .addView(uploadView)
      .setCallback((data: google.picker.ResponseObject) => {
        const action = data[picker.Response.ACTION]
        if (action === picker.Action.PICKED) {
          const docs = data[picker.Response.DOCUMENTS] ?? []
          resolve(
            docs
              .filter((doc) => doc[picker.Document.MIME_TYPE] === "application/pdf")
              .map((doc) => ({
                id: doc[picker.Document.ID],
                name: doc[picker.Document.NAME] ?? "Partitura sem título",
                mimeType: "application/pdf",
              }))
          )
        } else if (action === picker.Action.CANCEL) {
          resolve([])
        }
      })

    const instance = builder.build()
    instance.setVisible(true)
  })
}

export function titleFromFileName(name: string) {
  return name.replace(/\.pdf$/i, "").replace(/[_]+/g, " ").trim() || name
}
