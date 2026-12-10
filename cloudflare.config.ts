import * as entrypoint from '@server/index' with { type: 'cf-worker' }
import { bindings, defineConfig, defineWorker, triggers } from 'cf/config'

export default defineConfig(() => {
  const worker = defineWorker({
    name: 'airbus',
    compatibilityDate: '2026-08-04',
    entrypoint,
    assets: {
      notFoundHandling: 'single-page-application',
    },
    triggers: [
      triggers.scheduled({
        schedule: '0 0 * * *',
      }),
    ],
    observability: {
      logs: {
        enabled: true,
      },
    },
    workersDev: false,
    env: {
      ASSETS_BASE_URL: bindings.text('https://assets.medowo.net'),
      DIRECT_DOMAINS: bindings.text('medowo.net'),
      DB: bindings.d1({
        id: '2a28bd4b-f320-4f81-91ab-3cca39c562fc',
        name: 'airbus',
      }),
    },
  })

  return {
    worker,
  }
})
