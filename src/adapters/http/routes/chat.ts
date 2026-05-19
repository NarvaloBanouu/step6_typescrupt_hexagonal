import type { FastifyInstance } from 'fastify'

const bodySchema = {
  type: 'object',
  required: ['message'],
  properties: { message: { type: 'string', minLength: 1, maxLength: 4096 } },
  additionalProperties: false
}

export async function chatRoute(app: FastifyInstance) {
  // POST /chat — réponse complète (non streaming)
  app.post('/chat', {
    schema: { body: bodySchema }
  }, async (request, reply) => {
    const { message } = request.body as { message: string }
    try {
      const response = await app.llmPort.chat([{ role: 'user', content: message }])
      return { response }
    } catch (err) {
      request.log.error(err, 'LLM error')
      return reply.status(502).send({ error: 'LLM request failed' })
    }
  })

  // POST /chat/stream — streaming SSE
  app.post('/chat/stream', { schema: { body: bodySchema } }, async (request, reply) => {
    const { message } = request.body as { message: string }
    const controller = new AbortController()

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    })

    const send = (payload: unknown) => reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`)
    request.raw.once('close', () => controller.abort())

    try {
      for await (const token of app.llmPort.chatStream(
        [{ role: 'user', content: message }],
        { signal: controller.signal }
      )) {
        send(token)
        if (token.type === 'done' || token.type === 'error') break
      }
    } finally {
      reply.raw.end()
    }
  })
}
