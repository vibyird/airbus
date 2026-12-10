import router from '@server/router/index'
import { cleanUserSession } from '@server/services/user'

async function executeDailyTasks(): Promise<void> {
  await cleanUserSession()
}

export default {
  async fetch(request, env, ctx) {
    const response = await router.fetch(request, env, ctx)
    return response
  },

  async scheduled(controller) {
    switch (controller.cron) {
      case '0 0 * * *':
        await executeDailyTasks()
        break
    }
  },
} satisfies ExportedHandler<Env>
