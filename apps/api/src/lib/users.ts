import type { MeResponse } from "shared/types"
import { query } from "./db"

export type UserForMe = MeResponse["user"]

export type UpsertUserFromAuthInput = {
  clerkUserId: string
  email: string | null
  fullName: string | null
  phoneNumber: string | null
}

const userForMeColumns = `
  id,
  clerk_user_id,
  stripe_customer_id,
  phone_number,
  email,
  full_name,
  status,
  onboarding_completed,
  preferred_language,
  created_at,
  updated_at
`

export async function upsertUserFromAuth(
  input: UpsertUserFromAuthInput,
): Promise<UserForMe> {
  const result = await query<UserForMe>(
    `
      INSERT INTO users (
        clerk_user_id,
        stripe_customer_id,
        phone_number,
        email,
        full_name
      )
      VALUES ($1, NULL, $2, $3, $4)
      ON CONFLICT (clerk_user_id) WHERE deleted_at IS NULL
      DO UPDATE SET
        phone_number = COALESCE(EXCLUDED.phone_number, users.phone_number),
        email = COALESCE(EXCLUDED.email, users.email),
        full_name = COALESCE(EXCLUDED.full_name, users.full_name)
      RETURNING ${userForMeColumns}
    `,
    [input.clerkUserId, input.phoneNumber, input.email, input.fullName],
  )

  const user = result.rows[0]

  if (!user) {
    throw new Error("No se pudo crear o cargar el usuario autenticado.")
  }

  return user
}