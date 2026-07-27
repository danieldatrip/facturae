import { createHash, X509Certificate } from "node:crypto"

const rfcPattern =
  /^x500UniqueIdentifier=([A-Z&Ñ]{3,4}\d{6}[A-Z0-9]{3})$/im

export class CsdCertificateInspectionError extends Error {
  override name = "CsdCertificateInspectionError"
}

export type CsdCertificateIdentity = {
  certificate_expires_at: Date
  certificate_serial: string
  certificate_sha256: string
  rfc: string
}

export function inspectCsdCertificate(
  contents: Uint8Array,
): CsdCertificateIdentity {
  let certificate: X509Certificate

  try {
    certificate = new X509Certificate(Buffer.from(contents))
  } catch {
    throw new CsdCertificateInspectionError(
      "No se pudo leer el certificado CSD.",
    )
  }

  const rfcMatch = certificate.subject.match(rfcPattern)

  if (!rfcMatch?.[1]) {
    throw new CsdCertificateInspectionError(
      "No se encontro el RFC dentro del certificado CSD.",
    )
  }

  const certificateExpiresAt = new Date(certificate.validTo)

  if (Number.isNaN(certificateExpiresAt.getTime())) {
    throw new CsdCertificateInspectionError(
      "No se pudo leer la vigencia del certificado CSD.",
    )
  }

  return {
    rfc: rfcMatch[1].toUpperCase(),
    certificate_serial: certificate.serialNumber.toUpperCase(),
    certificate_expires_at: certificateExpiresAt,
    certificate_sha256: createHash("sha256")
      .update(certificate.raw)
      .digest("hex"),
  }
}