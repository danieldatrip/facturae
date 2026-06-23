type LambdaResponse = {
  statusCode: number
  headers: Record<string, string>
  body: string
}

export async function handler(): Promise<LambdaResponse> {
  return {
    statusCode: 200,
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify({
      status: "ok",
    }),
  }
}
