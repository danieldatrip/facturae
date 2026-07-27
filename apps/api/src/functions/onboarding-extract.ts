import type {
  MultipartFile,
  MultipartFormData,
  OnboardingExtractResponse,
} from "shared/types"

import { extractDocument } from "../lib/ai/router"
import {
  completeFiscalProfileExtraction,
  createFiscalProfileExtraction,
  failFiscalProfileExtraction,
} from "../lib/constanciaExtractions"
import {
  jsonHeaders,
  type ApiGatewayEvent,
  type LambdaResponse,
  withAuth,
} from "../lib/auth/withAuth"
import {
  MultipartFormError,
  parseMultipartForm,
} from "../lib/http/multipart"
import {
  deleteTemporaryCsf,
  getTemporaryCsfExpiry,
  uploadTemporaryCsf,
} from "../lib/storage"

type OnboardingExtractEvent = ApiGatewayEvent & {
  body?: string | null
  isBase64Encoded?: boolean
}

class OnboardingExtractValidationError extends Error {
  override name = "OnboardingExtractValidationError"
}

function json(statusCode: number, body: unknown): LambdaResponse {
  return {
    statusCode,
    headers: jsonHeaders,
    body: JSON.stringify(body),
  }
}

function isPdf(contents: Uint8Array): boolean {
  if (contents.length < 5) {
    return false
  }

  return Buffer.from(contents.subarray(0, 5)).toString("ascii") === "%PDF-"
}

function validateCsf(form: MultipartFormData): MultipartFile {
  const files = Object.values(form.files)

  if (Object.keys(form.fields).length > 0 || files.length !== 1) {
    throw new OnboardingExtractValidationError(
      "El formulario de CSF no tiene el formato esperado.",
    )
  }

  const csf = form.files.csf

  if (!csf || !isPdf(csf.contents)) {
    throw new OnboardingExtractValidationError(
      "Selecciona una Constancia de Situacion Fiscal en PDF valida.",
    )
  }

  return csf
}

function getContentType(
  headers: Record<string, string | undefined> | undefined,
): string | null {
  if (!headers) {
    return null
  }

  const entry = Object.entries(headers).find(
    ([name]) => name.toLowerCase() === "content-type",
  )

  return entry?.[1] ?? null
}

function parseLocalJsonCsf(event: OnboardingExtractEvent): MultipartFile {
  if (!event.body || event.isBase64Encoded) {
    throw new OnboardingExtractValidationError(
      "No se pudo leer la Constancia de Situacion Fiscal.",
    )
  }

  let payload: unknown

  try {
    payload = JSON.parse(event.body) as unknown
  } catch {
    throw new OnboardingExtractValidationError(
      "No se pudo leer la Constancia de Situacion Fiscal.",
    )
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload) ||
    !("csf_base64" in payload) ||
    typeof payload.csf_base64 !== "string"
  ) {
    throw new OnboardingExtractValidationError(
      "No se pudo leer la Constancia de Situacion Fiscal.",
    )
  }

  return validateCsf({
    fields: {},
    files: {
      csf: {
        field_name: "csf",
        file_name: "constancia.pdf",
        mime_type: "application/pdf",
        contents: Buffer.from(payload.csf_base64, "base64"),
      },
    },
  })
}

async function readCsf(
  event: OnboardingExtractEvent,
): Promise<MultipartFile> {
  const contentType = getContentType(event.headers)?.toLowerCase()

  if (contentType?.startsWith("multipart/form-data")) {
    const form = await parseMultipartForm(
      event.headers,
      event.body,
      event.isBase64Encoded,
    )

    return validateCsf(form)
  }

  if (
    process.env.LOCAL_ONBOARDING_JSON_UPLOAD === "true" &&
    contentType?.startsWith("application/json")
  ) {
    return parseLocalJsonCsf(event)
  }

  throw new OnboardingExtractValidationError(
    "El formulario de CSF no tiene el formato esperado.",
  )
}

function userError(error: unknown): { message: string; statusCode: number } {
  if (
    error instanceof MultipartFormError ||
    error instanceof OnboardingExtractValidationError
  ) {
    return {
      message:
        error instanceof OnboardingExtractValidationError
          ? error.message
          : "No se pudo leer el archivo seleccionado.",
      statusCode: 400,
    }
  }

  return {
    message: "No se pudo extraer la informacion fiscal. Intenta de nuevo.",
    statusCode: 502,
  }
}

async function markFailedExtraction(
  extractionId: string | null,
  userId: string,
): Promise<void> {
  if (!extractionId) {
    return
  }

  try {
    await failFiscalProfileExtraction(
      extractionId,
      userId,
      "No se pudo procesar la Constancia de Situacion Fiscal.",
    )
  } catch {
    console.error("No se pudo registrar el fallo de una extraccion fiscal.")
  }
}

async function deleteTemporaryCsfSafely(key: string | null): Promise<void> {
  if (!key) {
    return
  }

  try {
    await deleteTemporaryCsf(key)
  } catch {
    console.error("No se pudo borrar una CSF temporal.")
  }
}

export const handler = withAuth<OnboardingExtractEvent>(async (event) => {
  let temporaryCsfKey: string | null = null
  let extractionId: string | null = null

  try {
    const csf = await readCsf(event)
    const expiresAt = getTemporaryCsfExpiry()

    temporaryCsfKey = await uploadTemporaryCsf(
      event.auth.user_id,
      csf.contents,
    )

    const extraction = await createFiscalProfileExtraction(
      event.auth.user_id,
      temporaryCsfKey,
      expiresAt,
    )
    extractionId = extraction.id

    const documentExtraction = await extractDocument(csf.contents)

    const completedExtraction = await completeFiscalProfileExtraction(
      extractionId,
      event.auth.user_id,
      documentExtraction.data,
      documentExtraction.provider,
      documentExtraction.model,
      documentExtraction.cost,
    )

    if (!completedExtraction) {
      throw new Error("No se pudo completar la extraccion fiscal.")
    }

    await deleteTemporaryCsfSafely(temporaryCsfKey)
    temporaryCsfKey = null

    const response: OnboardingExtractResponse = {
      extraction_id: completedExtraction.id,
      data: documentExtraction.data,
    }

    return json(200, response)
  } catch (error) {
    console.error("Onboarding extraction failed.", {
      error_name: error instanceof Error ? error.name : "UnknownError",
      error_message:
        error instanceof Error ? error.message : "Unknown error",
    })

    await markFailedExtraction(extractionId, event.auth.user_id)
    await deleteTemporaryCsfSafely(temporaryCsfKey)

    const response = userError(error)

    return json(response.statusCode, {
      error: response.message,
    })
  }
})