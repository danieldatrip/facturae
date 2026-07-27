import type { DocumentExtraction } from "shared/types"

import {
  extractFiscalProfileFromPdf,
  geminiFiscalExtractionModel,
} from "./providers/gemini"

export async function extractDocument(
  pdf: Uint8Array,
): Promise<DocumentExtraction> {
  const data = await extractFiscalProfileFromPdf(pdf)

  return {
    data,
    provider: "gemini",
    model: geminiFiscalExtractionModel,
    cost: null,
  }
}