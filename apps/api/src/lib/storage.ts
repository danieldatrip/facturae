import { randomUUID } from "node:crypto"

import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"

const temporaryCsfPrefix = "onboarding/csf"
const temporaryCsfLifetimeMs = 24 * 60 * 60 * 1000

const s3 = new S3Client({
  region: process.env.FACTURAE_AWS_REGION || process.env.AWS_REGION,
})

function getTemporaryUploadsBucket(): string {
  const bucket = process.env.TEMP_UPLOADS_BUCKET?.trim()

  if (!bucket) {
    throw new Error("TEMP_UPLOADS_BUCKET no esta definido.")
  }

  return bucket
}

function assertTemporaryCsfKey(key: string): void {
  if (!key.startsWith(`${temporaryCsfPrefix}/`)) {
    throw new Error("La llave de S3 no pertenece a las cargas temporales de CSF.")
  }
}

export function getTemporaryCsfExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + temporaryCsfLifetimeMs)
}

export async function uploadTemporaryCsf(
  userId: string,
  contents: Uint8Array,
): Promise<string> {
  const key = `${temporaryCsfPrefix}/${userId}/${randomUUID()}.pdf`

  await s3.send(
    new PutObjectCommand({
      Bucket: getTemporaryUploadsBucket(),
      Key: key,
      Body: contents,
      ContentType: "application/pdf",
      ServerSideEncryption: "AES256",
    }),
  )

  return key
}

export async function deleteTemporaryCsf(key: string): Promise<void> {
  assertTemporaryCsfKey(key)

  await s3.send(
    new DeleteObjectCommand({
      Bucket: getTemporaryUploadsBucket(),
      Key: key,
    }),
  )
}