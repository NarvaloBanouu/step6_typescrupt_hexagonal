import type { FastifyInstance } from 'fastify'

const messageSchema = {
  $id: 'Message',
  type: 'object',
  properties: {
    id: { type: 'integer' },
    conversationId: { type: 'integer' },
    role: { type: 'string' },
    content: { type: 'string' },
    createdAt: { type: 'string' }
  }
}

const conversationSchema = {
  $id: 'Conversation',
  type: 'object',
  properties: {
    id: { type: 'integer' },
    title: { type: 'string' },
    createdAt: { type: 'string' },
    messageCount: { type: 'integer' }
  }
}

export async function conversationsRoute(app: FastifyInstance) {
  app.addSchema(messageSchema)
  app.addSchema(conversationSchema)

  app.post('/conversations', {
    schema: { response: { 201: { $ref: 'Conversation#' } } }
  }, async (_req, reply) => {
    const conv = app.conversationService.create()
    return reply.status(201).send(conv)
  })

  app.get('/conversations', {
    schema: { response: { 200: { type: 'array', items: { $ref: 'Conversation#' } } } }
  }, async () => app.conversationService.list())

  app.get('/conversations/:id', {
    schema: {
      params: { type: 'object', properties: { id: { type: 'integer' } } },
      response: {
        200: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            title: { type: 'string' },
            createdAt: { type: 'string' },
            messages: { type: 'array', items: { $ref: 'Message#' } }
          }
        }
      }
    }
  }, async (request, reply) => {
    const { id } = request.params as { id: number }
    const conv = app.conversationService.getById(id)
    if (!conv) return reply.notFound(`Conversation ${id} introuvable`)
    const messages = app.conversationService.getMessages(id)
    return { ...conv, messages }
  })

  app.delete('/conversations/:id', {
    schema: { params: { type: 'object', properties: { id: { type: 'integer' } } } }
  }, async (request, reply) => {
    const { id } = request.params as { id: number }
    const deleted = app.conversationService.delete(id)
    if (!deleted) return reply.notFound(`Conversation ${id} introuvable`)
    return reply.status(204).send()
  })

  app.post('/conversations/:id/messages', {
    schema: {
      params: { type: 'object', properties: { id: { type: 'integer' } } },
      body: {
        type: 'object',
        required: ['message'],
        properties: { message: { type: 'string', minLength: 1, maxLength: 4096 } },
        additionalProperties: false
      }
    }
  }, async (request, reply) => {
    const { id } = request.params as { id: number }
    const { message } = request.body as { message: string }

    const conv = app.conversationService.getById(id)
    if (!conv) return reply.notFound(`Conversation ${id} introuvable`)

    const controller = new AbortController()
    request.raw.once('close', () => controller.abort())

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    })

    const send = (payload: unknown) => reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`)

    try {
      for await (const token of app.conversationService.sendMessage(id, message, controller.signal)) {
        send(token)
        if (token.type === 'done' || token.type === 'error') break
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        request.log.error(err, 'Streaming error')
        send({ type: 'error', message: (err as Error).message })
      }
    } finally {
      reply.raw.end()
    }
  })
}
