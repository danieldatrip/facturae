import type {
  FiscalAddressDraft,
  FiscalExtractionResult,
} from "shared/types"

import { getGeminiApiKey } from "../../secrets"

export const geminiFiscalExtractionModel = "gemini-3.5-flash"

const geminiInteractionsUrl =
  "https://generativelanguage.googleapis.com/v1beta/interactions"

let geminiApiKeyPromise: Promise<string> | undefined

const fiscalExtractionPrompt = `
Extract fiscal information from this Mexican Constancia de Situacion Fiscal.

Return only the requested JSON object. Do not invent values. Use an empty string
when a value is absent or unreadable. missing_fields must contain the field paths
that need manual review.

The RFC must be the taxpayer RFC. tax_regime must be the three-digit SAT fiscal
regime code. postal_code must contain exactly five digits. Keep address values as
they appear in the document.
`.trim()

const fiscalExtractionSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    rfc: { type: "string" },
    legal_name: { type: "string" },
    tax_regime: { type: "string" },
    postal_code: { type: "string" },
    address: {
      type: "object",
      additionalProperties: false,
      properties: {
        street: { type: "string" },
        exterior: { type: "string" },
        interior: { type: "string" },
        neighborhood: { type: "string" },
        city: { type: "string" },
        municipality: { type: "string" },
        state: { type: "string" },
      },
      required: [
        "street",
        "exterior",
        "interior",
        "neighborhood",
        "city",
        "municipality",
        "state",
      ],
    },
    confidence_score: {
      type: "number",
      minimum: 0,
      maximum: 1,
    },
    missing_fields: {
      type: "array",
      items: { type: "string" },
    },
  },
  required: [
    "rfc",
    "legal_name",
    "tax_regime",
    "postal_code",
    "address",
    "confidence_score",
    "missing_fields",
  ],
}

export class GeminiExtractionError extends Error {
  override name = "GeminiExtractionError"

  constructor(message: string) {
    super(message)
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null
  }

  return value as Record<string, unknown>
}

function readString(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) {
    return null
  }

  return value.trim()
}

function readText(value: unknown): string {
  return readString(value) ?? ""
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .map(readString)
    .filter((item): item is string => item !== null)
}

function readConfidenceScore(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0
  }

  if (value < 0 || value > 1) {
    return 0
  }

  return value
}

function unique(values: string[]): string[] {
  return [...new Set(values)]
}

function getInteractionOutputText(response: unknown): string | null {
  const payload = asRecord(response)

  if (!payload) {
    return null
  }

  const directOutput = readString(payload.output_text)

  if (directOutput) {
    return directOutput
  }

  if (!Array.isArray(payload.steps)) {
    return null
  }

  for (const step of [...payload.steps].reverse()) {
    const stepPayload = asRecord(step)

    if (!stepPayload || !Array.isArray(stepPayload.content)) {
      continue
    }

    for (const content of stepPayload.content) {
      const contentPayload = asRecord(content)
      const text = contentPayload ? readString(contentPayload.text) : null

      if (text) {
        return text
      }
    }
  }

  return null
}

function normalizeFiscalExtraction(value: unknown): FiscalExtractionResult {
  const payload = asRecord(value)

  if (!payload) {
    throw new GeminiExtractionError(
      "Gemini no devolvio una extraccion fiscal valida.",
    )
  }

  const addressPayload = asRecord(payload.address) ?? {}

  const rfc = readText(payload.rfc).replace(/\s/g, "").toUpperCase()
  const legalName = readText(payload.legal_name)
  const taxRegime = readText(payload.tax_regime).replace(/\s/g, "")
  const postalCode = readText(payload.postal_code).replace(/\s/g, "")

  const address: FiscalAddressDraft = {
    street: readText(addressPayload.street),
    exterior: readText(addressPayload.exterior),
    interior: readText(addressPayload.interior),
    neighborhood: readText(addressPayload.neighborhood),
    city: readText(addressPayload.city),
    municipality: readText(addressPayload.municipality),
    state: readText(addressPayload.state),
  }

  const automaticMissingFields: string[] = []
  const rfcPattern = /^[A-Z&Ñ]{3,4}\d{6}[A-Z0-9]{3}$/

  if (!rfcPattern.test(rfc)) automaticMissingFields.push("rfc")
  if (!legalName) automaticMissingFields.push("legal_name")
  if (!/^\d{3}$/.test(taxRegime)) automaticMissingFields.push("tax_regime")
  if (!/^\d{5}$/.test(postalCode)) automaticMissingFields.push("postal_code")
  if (!address.street) automaticMissingFields.push("address.street")
  if (!address.neighborhood) automaticMissingFields.push("address.neighborhood")
  if (!address.city) automaticMissingFields.push("address.city")
  if (!address.municipality) automaticMissingFields.push("address.municipality")
  if (!address.state) automaticMissingFields.push("address.state")

  return {
    rfc,
    legal_name: legalName,
    tax_regime: taxRegime,
    postal_code: postalCode,
    address,
    confidence_score: readConfidenceScore(payload.confidence_score),
    missing_fields: unique([
      ...readStringArray(payload.missing_fields),
      ...automaticMissingFields,
    ]),
  }
}

async function getCachedGeminiApiKey(): Promise<string> {
  if (!geminiApiKeyPromise) {
    geminiApiKeyPromise = getGeminiApiKey()
  }

  try {
    return await geminiApiKeyPromise
  } catch (error) {
    geminiApiKeyPromise = undefined
    throw error
  }
}

export async function extractFiscalProfileFromPdf(
  pdf: Uint8Array,
): Promise<FiscalExtractionResult> {
  const response = await fetch(geminiInteractionsUrl, {
    body: JSON.stringify({
      model: geminiFiscalExtractionModel,
      input: [
        {
          type: "document",
          data: Buffer.from(pdf).toString("base64"),
          mime_type: "application/pdf",
        },
        {
          type: "text",
          text: fiscalExtractionPrompt,
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: fiscalExtractionSchema,
      },
    }),
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": await getCachedGeminiApiKey(),
    },
    method: "POST",
  })

  if (!response.ok) {
    throw new GeminiExtractionError(
      "Gemini no pudo procesar la Constancia de Situacion Fiscal.",
    )
  }

  const responseBody = (await response.json()) as unknown
  const outputText = getInteractionOutputText(responseBody)

  if (!outputText) {
    throw new GeminiExtractionError(
      "Gemini no devolvio datos para la Constancia de Situacion Fiscal.",
    )
  }

  try {
    return normalizeFiscalExtraction(JSON.parse(outputText) as unknown)
  } catch (error) {
    if (error instanceof GeminiExtractionError) {
      throw error
    }

    throw new GeminiExtractionError(
      "Gemini no devolvio JSON fiscal valido.",
    )
  }
}