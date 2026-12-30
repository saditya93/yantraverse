// test/validationMiddleware.test.js
/**
 * Unit tests for validationMiddleware
 */
const request = require('supertest')
const express = require('express')
const { validateBody } = require('../src/validationMiddleware')

/**
 * Helper to create an app with a single POST route using the provided schema
 * @param {object} schema JSON schema for body validation
 * @returns {object} Express app instance
 */
function createApp (schema) {
  const app = express()
  app.use(express.json())
  app.post('/test', validateBody(schema), (req, res) => {
    res.status(200).json({ received: req.body })
  })
  return app
}

describe('validationMiddleware', () => {
  const validSchema = {
    type: 'object',
    required: ['name', 'age'],
    properties: {
      name: { type: 'string' },
      age: { type: 'integer', minimum: 0 }
    },
    additionalProperties: false
  }

  test('passes valid payload to handler', async () => {
    const app = createApp(validSchema)
    const payload = { name: 'Alice', age: 30 }
    const response = await request(app)
      .post('/test')
      .send(payload)
      .expect(200)
    expect(response.body).toEqual({ received: payload })
  })

  test('rejects payload missing required fields', async () => {
    const app = createApp(validSchema)
    const payload = { name: 'Bob' } // age missing
    const response = await request(app)
      .post('/test')
      .send(payload)
      .expect(400)
    expect(response.body).toHaveProperty('error', 'Invalid request body')
    expect(response.body).toHaveProperty('details')
    const messages = response.body.details.map(d => d.message)
    expect(messages).toContain("must have required property 'age'")
  })

  test('does not interfere with routes without schema', async () => {
    const app = express()
    app.use(express.json())
    app.post('/no-schema', (req, res) => {
      res.status(200).json({ ok: true })
    })
    const response = await request(app)
      .post('/no-schema')
      .send({ whatever: 'data' })
      .expect(200)
    expect(response.body).toEqual({ ok: true })
  })
})
