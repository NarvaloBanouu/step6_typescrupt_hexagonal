import Fastify, { type FastifyServerOptions } from 'fastify'
import sensible from '@fastify/sensible'
import servicesPlugin from './adapters/http/plugins/services.plugin.js'
import { healthRoute } from './adapters/http/routes/health.js'
import { chatRoute } from './adapters/http/routes/chat.js'
import { conversationsRoute } from './adapters/http/routes/conversations.js'
import { agentRoute } from './adapters/http/routes/agent.js'
import { ragRoute } from './adapters/http/routes/rag.js'

export async function buildApp(opts: FastifyServerOptions = {}) {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
      transport: process.env.NODE_ENV !== 'production'
        ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } }
        : undefined
    },
    ...opts
  })

  await app.register(sensible)
  await app.register(servicesPlugin)

  await app.register(healthRoute)
  await app.register(chatRoute)
  await app.register(conversationsRoute)
  await app.register(agentRoute)
  await app.register(ragRoute)

  return app
}
