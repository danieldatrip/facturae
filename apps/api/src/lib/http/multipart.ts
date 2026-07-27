import Busboy from "busboy"

import type { MultipartFile, MultipartFormData } from "shared/types"

const maxFileSizeBytes = 5 * 1024 * 1024
const maxFiles = 3
const maxFields = 20

export class MultipartFormError extends Error {
  override name = "MultipartFormError"

  constructor(message: string) {
    super(message)
  }
}

function getHeader(
  headers: Record<string, string | undefined> | undefined,
  name: string,
): string | null {
  if (!headers) {
    return null
  }

  const entry = Object.entries(headers).find(
    ([headerName]) => headerName.toLowerCase() === name.toLowerCase(),
  )

  return entry?.[1] ?? null
}

export async function parseMultipartForm(
  headers: Record<string, string | undefined> | undefined,
  body: string | null | undefined,
  isBase64Encoded: boolean | undefined,
): Promise<MultipartFormData> {
  const contentType = getHeader(headers, "content-type")

  if (!contentType?.toLowerCase().startsWith("multipart/form-data")) {
    throw new MultipartFormError("Se esperaba un formulario multipart.")
  }

  if (!body) {
    throw new MultipartFormError("El formulario no contiene datos.")
  }

  const bodyBuffer = Buffer.from(body, isBase64Encoded ? "base64" : "utf8")

  return new Promise((resolve, reject) => {
    const fields: Record<string, string> = {}
    const files: Record<string, MultipartFile> = {}
    const fileFieldNames = new Set<string>()

    let closed = false
    let finished = false
    let pendingFiles = 0

    function fail(error: Error): void {
      if (finished) {
        return
      }

      finished = true
      reject(error)
    }

    function complete(): void {
      if (finished || !closed || pendingFiles !== 0) {
        return
      }

      finished = true
      resolve({ fields, files })
    }

    let parser: ReturnType<typeof Busboy>

    try {
      parser = Busboy({
        headers: {
          "content-type": contentType,
        },
        limits: {
          fileSize: maxFileSizeBytes,
          files: maxFiles,
          fields: maxFields,
        },
      })
    } catch {
      fail(new MultipartFormError("No se pudo leer el formulario multipart."))
      return
    }

    parser.on("field", (fieldName, value) => {
      if (finished) {
        return
      }

      if (fields[fieldName] !== undefined) {
        fail(new MultipartFormError(`El campo ${fieldName} esta repetido.`))
        return
      }

      fields[fieldName] = value
    })

    parser.on("file", (fieldName, file, info) => {
      if (finished) {
        file.resume()
        return
      }

      if (fileFieldNames.has(fieldName)) {
        file.resume()
        fail(new MultipartFormError(`El archivo ${fieldName} esta repetido.`))
        return
      }

      fileFieldNames.add(fieldName)
      pendingFiles += 1

      const chunks: Buffer[] = []

      file.on("data", (chunk: Buffer) => {
        if (!finished) {
          chunks.push(chunk)
        }
      })

      file.on("limit", () => {
        fail(
          new MultipartFormError(
            `El archivo ${fieldName} excede el limite permitido.`,
          ),
        )
      })

      file.on("error", () => {
        fail(new MultipartFormError(`No se pudo leer el archivo ${fieldName}.`))
      })

      file.on("end", () => {
        if (!finished) {
          files[fieldName] = {
            field_name: fieldName,
            file_name: info.filename,
            mime_type: info.mimeType,
            contents: Buffer.concat(chunks),
          }
        }

        pendingFiles -= 1
        complete()
      })
    })

    parser.on("fieldsLimit", () => {
      fail(new MultipartFormError("El formulario contiene demasiados campos."))
    })

    parser.on("filesLimit", () => {
      fail(new MultipartFormError("El formulario contiene demasiados archivos."))
    })

    parser.on("partsLimit", () => {
      fail(new MultipartFormError("El formulario contiene demasiadas partes."))
    })

    parser.on("error", () => {
      fail(new MultipartFormError("No se pudo procesar el formulario multipart."))
    })

    parser.on("close", () => {
      closed = true
      complete()
    })

    parser.end(bodyBuffer)
  })
}