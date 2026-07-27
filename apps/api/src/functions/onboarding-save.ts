import type {
  MultipartFile,
  MultipartFormData,
  OnboardingSaveInput,
  OnboardingSaveResponse,
  UserFiscalProfile,
} from "shared/types"

import {
  attachFiscalProfileToExtraction,
  getFiscalProfileExtraction,
} from "../lib/constanciaExtractions"

import {
  getActiveFiscalProfileByRfc,
  markOnboardingCompleted,
  saveFacturapiConfiguration,
  saveFacturapiOrganization,
  upsertDefaultFiscalProfile,
} from "../lib/fiscalProfiles"

import {
  getActiveCsdCertificateBySha256,
  recordActiveFacturapiCsdCertificate,
} from "../lib/csdCertificates"

import {
  FacturapiRequestError,
  createFacturapiOrganization,
  getFacturapiOrganizationTestApiKey,
  updateFacturapiOrganizationLegal,
  uploadFacturapiCertificate,
} from "../lib/facturapi"

import { storeOrganizationTestApiKey } from "../lib/secrets"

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
  CsdCertificateInspectionError,
  type CsdCertificateIdentity,
  inspectCsdCertificate,
} from "../lib/csdIdentity"

const expectedFieldNames = new Set([
  "extraction_id",
  "rfc",
  "legal_name",
  "tax_regime",
  "postal_code",
  "address_street",
  "address_exterior",
  "address_interior",
  "address_neighborhood",
  "address_city",
  "address_municipality",
  "address_state",
  "csd_password",
])

const expectedFileNames = new Set(["cer", "key"])

const rfcPattern = /^[A-Z&Ñ]{3,4}\d{6}[A-Z0-9]{3}$/
const taxRegimePattern = /^\d{3}$/
const postalCodePattern = /^\d{5}$/
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const postgresUniqueViolationCode = "23505"
const fiscalProfileRfcUniqueIndex =
  "user_fiscal_profiles_rfc_active_uniq"
const csdCertificateSha256UniqueIndex =
  "user_csd_certificates_sha256_active_uniq"

export class OnboardingSaveValidationError extends Error {
  override name = "OnboardingSaveValidationError"
}

export type ValidatedOnboardingSave = {
  input: OnboardingSaveInput
  cer: MultipartFile
  key: MultipartFile
  password: string
}

type PreparedOnboardingSave = ValidatedOnboardingSave & {
  csd: CsdCertificateIdentity
  profile: UserFiscalProfile
}

type OnboardingSaveEvent = ApiGatewayEvent & {
  body?: string | null
  isBase64Encoded?: boolean
}

function json(statusCode: number, body: unknown): LambdaResponse {
  return {
    statusCode,
    headers: jsonHeaders,
    body: JSON.stringify(body),
  }
}

function ownershipConflict(
  error: unknown,
): { message: string; statusCode: number } | null {
  if (!error || typeof error !== "object") {
    return null
  }

  const postgresError = error as {
    code?: unknown
    constraint?: unknown
  }

  if (
    postgresError.code !== postgresUniqueViolationCode ||
    typeof postgresError.constraint !== "string"
  ) {
    return null
  }

  if (postgresError.constraint === fiscalProfileRfcUniqueIndex) {
    return {
      message: "Este RFC ya está configurado por otro emisor.",
      statusCode: 409,
    }
  }

  if (postgresError.constraint === csdCertificateSha256UniqueIndex) {
    return {
      message: "Este Certificado de Sello Digital ya está asociado a otro emisor.",
      statusCode: 409,
    }
  }

  return null
}

function userError(error: unknown): { message: string; statusCode: number } {
  const conflict = ownershipConflict(error)

  if (conflict) {
    return conflict
  }
  
  if (
    error instanceof OnboardingSaveValidationError ||
    error instanceof CsdCertificateInspectionError
  ) {
    return {
      message: error.message,
      statusCode: 400,
    }
  }

  if (error instanceof MultipartFormError) {
    return {
      message: "No se pudo leer el formulario de onboarding.",
      statusCode: 400,
    }
  }

  if (
    error instanceof FacturapiRequestError &&
    error.statusCode >= 400 &&
    error.statusCode < 500
  ) {
    return {
      message: error.message,
      statusCode: 400,
    }
  }

  return {
    message: "No se pudo completar el onboarding fiscal. Intenta de nuevo.",
    statusCode: 502,
  }
}

function requireText(
  fields: Record<string, string>,
  fieldName: string,
): string {
  const value = fields[fieldName]?.trim()

  if (!value) {
    throw new OnboardingSaveValidationError(
      `Falta el campo obligatorio ${fieldName}.`,
    )
  }

  return value
}

function optionalText(
  fields: Record<string, string>,
  fieldName: string,
): string {
  if (fields[fieldName] === undefined) {
    throw new OnboardingSaveValidationError(
      `Falta el campo ${fieldName}.`,
    )
  }

  return fields[fieldName].trim()
}

function validateExpectedParts(form: MultipartFormData): void {
  const unexpectedField = Object.keys(form.fields).find(
    (fieldName) => !expectedFieldNames.has(fieldName),
  )
  const unexpectedFile = Object.keys(form.files).find(
    (fieldName) => !expectedFileNames.has(fieldName),
  )

  if (unexpectedField || unexpectedFile) {
    throw new OnboardingSaveValidationError(
      "El formulario de onboarding no tiene el formato esperado.",
    )
  }
}

function validateCsdFile(
  file: MultipartFile | undefined,
  fieldName: "cer" | "key",
): MultipartFile {
  if (
    !file ||
    file.contents.length === 0 ||
    !file.file_name.toLowerCase().endsWith(`.${fieldName}`)
  ) {
    throw new OnboardingSaveValidationError(
      `Selecciona un archivo .${fieldName} valido.`,
    )
  }

  return file
}

export function validateOnboardingSaveForm(
  form: MultipartFormData,
): ValidatedOnboardingSave {
  validateExpectedParts(form)

  const extractionId = requireText(form.fields, "extraction_id")

  if (!uuidPattern.test(extractionId)) {
    throw new OnboardingSaveValidationError(
      "La extraccion fiscal no es valida.",
    )
  }

  const rfc = requireText(form.fields, "rfc").toUpperCase()

  if (!rfcPattern.test(rfc)) {
    throw new OnboardingSaveValidationError("El RFC no tiene un formato valido.")
  }

  const taxRegime = requireText(form.fields, "tax_regime")

  if (!taxRegimePattern.test(taxRegime)) {
    throw new OnboardingSaveValidationError(
      "El regimen fiscal debe tener tres digitos.",
    )
  }

  const postalCode = requireText(form.fields, "postal_code")

  if (!postalCodePattern.test(postalCode)) {
    throw new OnboardingSaveValidationError(
      "El codigo postal debe tener cinco digitos.",
    )
  }

  return {
    input: {
      extraction_id: extractionId,
      rfc,
      legal_name: requireText(form.fields, "legal_name"),
      tax_regime: taxRegime,
      postal_code: postalCode,
      address: {
        street: requireText(form.fields, "address_street"),
        exterior: optionalText(form.fields, "address_exterior"),
        interior: optionalText(form.fields, "address_interior"),
        neighborhood: optionalText(form.fields, "address_neighborhood"),
        city: optionalText(form.fields, "address_city"),
        municipality: requireText(form.fields, "address_municipality"),
        state: requireText(form.fields, "address_state"),
      },
    },
    cer: validateCsdFile(form.files.cer, "cer"),
    key: validateCsdFile(form.files.key, "key"),
    password: requireText(form.fields, "csd_password"),
  }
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

function readLocalCsdFile(
  payload: Record<string, unknown>,
  fieldName: "cer" | "key",
): MultipartFile {
  const contentsBase64 = payload[`${fieldName}_base64`]
  const fileName = payload[`${fieldName}_file_name`]

  if (
    typeof contentsBase64 !== "string" ||
    typeof fileName !== "string"
  ) {
    throw new OnboardingSaveValidationError(
      `Falta el archivo .${fieldName}.`,
    )
  }

  return {
    field_name: fieldName,
    file_name: fileName,
    mime_type: "application/octet-stream",
    contents: Buffer.from(contentsBase64, "base64"),
  }
}

function parseLocalJsonOnboardingSave(
  event: OnboardingSaveEvent,
): MultipartFormData {
  if (!event.body) {
    throw new OnboardingSaveValidationError(
      "El formulario de onboarding no contiene datos.",
    )
  }

  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body

  let parsed: unknown

  try {
    parsed = JSON.parse(rawBody)
  } catch {
    throw new OnboardingSaveValidationError(
      "El formulario de onboarding no tiene el formato esperado.",
    )
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new OnboardingSaveValidationError(
      "El formulario de onboarding no tiene el formato esperado.",
    )
  }

  const payload = parsed as Record<string, unknown>
  const fields: Record<string, string> = {}

  for (const fieldName of expectedFieldNames) {
    const value = payload[fieldName]

    if (typeof value !== "string") {
      throw new OnboardingSaveValidationError(
        `Falta el campo obligatorio ${fieldName}.`,
      )
    }

    fields[fieldName] = value
  }

  return {
    fields,
    files: {
      cer: readLocalCsdFile(payload, "cer"),
      key: readLocalCsdFile(payload, "key"),
    },
  }
}

async function readOnboardingSaveForm(
  event: OnboardingSaveEvent,
): Promise<MultipartFormData> {
  const contentType = getContentType(event.headers)?.toLowerCase()
  const isLocalJsonUpload =
    process.env.LOCAL_ONBOARDING_JSON_UPLOAD === "true" &&
    contentType?.startsWith("application/json")

  if (isLocalJsonUpload) {
    return parseLocalJsonOnboardingSave(event)
  }

  return parseMultipartForm(
    event.headers,
    event.body,
    event.isBase64Encoded,
  )
}

async function prepareOnboardingSave(
  userId: string,
  form: MultipartFormData,
): Promise<PreparedOnboardingSave> {
  const validated = validateOnboardingSaveForm(form)

  const csd = inspectCsdCertificate(validated.cer.contents)

  if (csd.rfc !== validated.input.rfc) {
    throw new OnboardingSaveValidationError(
      "El RFC de la Constancia no coincide con el RFC del Certificado de Sello Digital.",
    )
  }

  const extraction = await getFiscalProfileExtraction(
    validated.input.extraction_id,
    userId,
  )

  if (!extraction || extraction.extraction_status !== "completed") {
    throw new OnboardingSaveValidationError(
      "La extraccion fiscal no esta lista para guardarse.",
    )
  }

  const existingCertificate = await getActiveCsdCertificateBySha256(
    csd.certificate_sha256,
  )

  if (
    existingCertificate &&
    existingCertificate.owner_user_id !== userId
  ) {
    throw new OnboardingSaveValidationError(
      "Este Certificado de Sello Digital ya está asociado a otro emisor.",
    )
  }

  const existingProfile = await getActiveFiscalProfileByRfc(
    validated.input.rfc,
  )

  if (existingProfile && existingProfile.user_id !== userId) {
    throw new OnboardingSaveValidationError(
      "Este RFC ya está configurado por otro emisor.",
    )
  }

  const profile = await upsertDefaultFiscalProfile(
    userId,
    validated.input,
    "test",
  )

  const attachedExtraction = await attachFiscalProfileToExtraction(
    extraction.id,
    userId,
    profile.id,
  )

  if (!attachedExtraction) {
    throw new Error("No se pudo vincular la extraccion al perfil fiscal.")
  }

  return {
    ...validated,
    csd,
    profile,
  }
}

async function configureFacturapiForOnboarding(
  userId: string,
  prepared: PreparedOnboardingSave,
): Promise<UserFiscalProfile> {
  let profile = prepared.profile
  let organizationId = profile.facturapi_organization_id

  if (!organizationId) {
    organizationId = await createFacturapiOrganization(
      prepared.input.legal_name,
    )

    const profileWithOrganization = await saveFacturapiOrganization(
      profile.id,
      userId,
      organizationId,
      "test",
    )

    if (!profileWithOrganization) {
      throw new Error("No se pudo guardar la organizacion de Facturapi.")
    }

    profile = profileWithOrganization
  }

  await updateFacturapiOrganizationLegal(
    organizationId,
    prepared.input.legal_name,
    prepared.input,
  )

  await uploadFacturapiCertificate(
    organizationId,
    prepared.cer.contents,
    prepared.key.contents,
    prepared.password,
  )

  const organizationTestApiKey =
    await getFacturapiOrganizationTestApiKey(organizationId)

  const apiKeySecretArn = await storeOrganizationTestApiKey(
    userId,
    organizationId,
    organizationTestApiKey,
  )

  const configuredProfile = await saveFacturapiConfiguration(
    profile.id,
    userId,
    organizationId,
    apiKeySecretArn,
    "test",
  )

  if (!configuredProfile) {
    throw new Error("No se pudo guardar la configuracion de Facturapi.")
  }

  await recordActiveFacturapiCsdCertificate(
    configuredProfile.id,
    userId,
    prepared.csd.certificate_serial,
    prepared.csd.certificate_sha256,
    prepared.csd.certificate_expires_at,
  )

  return configuredProfile
}

export const handler = withAuth<OnboardingSaveEvent>(async (event) => {
  try {
    const form = await readOnboardingSaveForm(event)

    const prepared = await prepareOnboardingSave(event.auth.user_id, form)
    const profile = await configureFacturapiForOnboarding(
      event.auth.user_id,
      prepared,
    )

    await markOnboardingCompleted(event.auth.user_id)

    const response: OnboardingSaveResponse = {
      user_fiscal_profile_id: profile.id,
      onboarding_completed: true,
    }

    return json(200, response)
  } catch (error) {
    console.error("Onboarding save failed.", {
      error_name: error instanceof Error ? error.name : "UnknownError",
      error_message:
        error instanceof Error ? error.message : "Unknown error",
    })
    const response = userError(error)

    return json(response.statusCode, {
      error: response.message,
    })
  }
})
