import {
  CreateSecretCommand,
  GetSecretValueCommand,
  SecretsManagerClient,
  UpdateSecretCommand,
} from "@aws-sdk/client-secrets-manager"

const secretsManager = new SecretsManagerClient({
  region: process.env.FACTURAE_AWS_REGION || process.env.AWS_REGION,
})

function getEnvironmentValue(name: string): string | null {
  const value = process.env[name]?.trim()

  return value || null
}

async function getSecretValue(
  localEnvironmentName: string,
  secretArnEnvironmentName: string,
): Promise<string> {
  const localValue = getEnvironmentValue(localEnvironmentName)

  if (localValue) {
    return localValue
  }

  const secretArn = getEnvironmentValue(secretArnEnvironmentName)

  if (!secretArn) {
    throw new Error(
      `Falta ${localEnvironmentName} o ${secretArnEnvironmentName}.`,
    )
  }

  const response = await secretsManager.send(
    new GetSecretValueCommand({
      SecretId: secretArn,
    }),
  )

  const secretValue = response.SecretString?.trim()

  if (!secretValue) {
    throw new Error(`El secreto ${secretArnEnvironmentName} no contiene texto.`)
  }

  return secretValue
}

function organizationTestApiKeySecretName(
  userId: string,
  organizationId: string,
): string {
  return `facturae/users/${userId}/facturapi/organizations/${organizationId}/test-api-key`
}

export function getFacturapiUserKey(): Promise<string> {
  return getSecretValue(
    "FACTURAPI_USER_KEY",
    "FACTURAPI_USER_KEY_SECRET_ARN",
  )
}

export function getGeminiApiKey(): Promise<string> {
  return getSecretValue(
    "GEMINI_API_KEY",
    "GEMINI_API_KEY_SECRET_ARN",
  )
}

export async function getOrganizationApiKey(
  secretArn: string,
): Promise<string> {
  const response = await secretsManager.send(
    new GetSecretValueCommand({
      SecretId: secretArn,
    }),
  )

  const secretValue = response.SecretString?.trim()

  if (!secretValue) {
    throw new Error(
      "El secreto de la organizacion de Facturapi no contiene texto.",
    )
  }

  return secretValue
}

export async function storeOrganizationTestApiKey(
  userId: string,
  organizationId: string,
  apiKey: string,
): Promise<string> {
  const secretName = organizationTestApiKeySecretName(userId, organizationId)

  try {
    const response = await secretsManager.send(
      new CreateSecretCommand({
        Name: secretName,
        SecretString: apiKey,
      }),
    )

    if (!response.ARN) {
      throw new Error("Secrets Manager no devolvio el ARN del secreto creado.")
    }

    return response.ARN
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "ResourceExistsException") {
      throw error
    }
  }

  const response = await secretsManager.send(
    new UpdateSecretCommand({
      SecretId: secretName,
      SecretString: apiKey,
    }),
  )

  if (!response.ARN) {
    throw new Error("Secrets Manager no devolvio el ARN del secreto actualizado.")
  }

  return response.ARN
}