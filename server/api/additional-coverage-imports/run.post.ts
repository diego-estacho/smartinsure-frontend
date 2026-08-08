import { proxyBackend } from "~~/server/utils/proxyBackend"
import type { components } from '~/types/gen/api'

type AdditionalCoverageImportSummaryResponse = components['schemas']['AdditionalCoverageImportSummaryResponse']

export default defineEventHandler(async (event): Promise<AdditionalCoverageImportSummaryResponse> => {
  return await proxyBackend<AdditionalCoverageImportSummaryResponse>(event, '/api/v1/additional-coverage-imports/run', {
    method: 'POST',
  })
})
