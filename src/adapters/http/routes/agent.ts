import type { FastifyInstance } from 'fastify'

const bodySchema = {
  type: 'object',
  required: ['message'],
  properties: { message: { type: 'string', minLength: 1, maxLength: 4096 } },
  additionalProperties: false
}

export async function agentRoute(app: FastifyInstance) {
  app.post('/chat/agent', { schema: { body: bodySchema } }, async (request, reply) => {
    const { message } = request.body as { message: string }

    const controller = new AbortController()
    request.socket.once('close', () => controller.abort())

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    })

    const send = (payload: unknown) => reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`)

    try {
      for await (const token of app.agentService.run(message, controller.signal)) {
        send(token)
        if (token.type === 'done' || token.type === 'error') break
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        request.log.error(err, 'Agent error')
        send({ type: 'error', message: (err as Error).message })
      }
    } finally {
      request.socket.removeAllListeners('close')
      reply.raw.end()
    }
  })
}
