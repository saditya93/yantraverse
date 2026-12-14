// src/timeoutMiddleware.js
/**
 * Create an Express middleware that aborts requests exceeding a given timeout.
 *
 * @param {number} timeoutMs - Timeout in milliseconds. Must be a positive integer.
 * @returns {function} Express middleware function (req, res, next).
 * @throws {Error} If timeoutMs is not a valid positive number.
 */
function createTimeoutMiddleware (timeoutMs) {
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error('timeoutMs must be a positive number')
  }

  return function timeoutMiddleware (req, res, next) {
    // Flag to ensure we only send a timeout response once.
    let timedOut = false

    const timer = setTimeout(() => {
      timedOut = true
      // If response has not been sent yet, send the timeout payload.
      if (!res.headersSent) {
        // Express will automatically end the response after json().
        res.status(504).json({ error: 'Request Timeout' })
      }
    }, timeoutMs)

    // Clean up the timer when the response finishes or the connection closes.
    const cleanup = () => {
      clearTimeout(timer)
    }
    res.on('finish', cleanup)
    res.on('close', cleanup)

    // Wrap next() to prevent further processing after timeout.
    // If the request has already timed out, we stop the chain.
    const wrappedNext = () => {
      if (timedOut) {
        // Do not call next() – the response is already handled.
        return
      }
      next()
    }

    wrappedNext()
  }
}

module.exports = { createTimeoutMiddleware }

// test/timeoutMiddleware.test.js
/**
 * @fileoverview Unit tests for the timeout middleware.
 */

const httpMocks = require('node-mocks-http')
const { createTimeoutMiddleware } = require('../src/timeoutMiddleware')

/**
 * Helper to run a middleware chain with a single middleware.
 *
 * @param {function} middleware - Express middleware to test.
 * @param {object} req - Mock request object.
 * @param {object} res - Mock response object.
 * @returns {Promise<void>} Resolves when the chain completes.
 */
function runMiddleware (middleware, req, res) {
  return new Promise((resolve, reject) => {
    try {
      middleware(req, res, (err) => {
        if (err) return reject(err)
        resolve()
      })
    } catch (e) {
      reject(e)
    }
  })
}

describe('timeout middleware', () => {
  test('aborts a request that exceeds the configured timeout', async () => {
    const timeoutMs = 50
    const middleware = createTimeoutMiddleware(timeoutMs)

    const req = httpMocks.createRequest({ method: 'GET', url: '/' })
    const res = httpMocks.createResponse({ eventEmitter: require('events').EventEmitter })

    // Simulate a long‑running handler by delaying next() call.
    const longRunningHandler = (req, res, next) => {
      setTimeout(() => {
        if (!res.headersSent) {
          res.status(200).json({ success: true })
        }
        next()
      }, 100) // exceeds timeoutMs
    }

    // Run middleware then the long‑running handler.
    await runMiddleware(middleware, req, res)
    await runMiddleware(longRunningHandler, req, res)

    expect(res._getStatusCode()).toBe(504)
    const data = JSON.parse(res._getData())
    expect(data).toEqual({ error: 'Request Timeout' })
  })

  test('allows a request that finishes before the timeout to proceed normally', async () => {
    const timeoutMs = 100
    const middleware = createTimeoutMiddleware(timeoutMs)

    const req = httpMocks.createRequest({ method: 'GET', url: '/' })
    const res = httpMocks.createResponse({ eventEmitter: require('events').EventEmitter })

    const quickHandler = (req, res, next) => {
      setTimeout(() => {
        if (!res.headersSent) {
          res.status(200).json({ success: true })
        }
        next()
      }, 20) // finishes before timeoutMs
    }

    await runMiddleware(middleware, req, res)
    await runMiddleware(quickHandler, req, res)

    expect(res._getStatusCode()).toBe(200)
    const data = JSON.parse(res._getData())
    expect(data).toEqual({ success: true })
  })

  test('throws an error for invalid timeout values', () => {
    expect(() => createTimeoutMiddleware(-10)).toThrow('timeoutMs must be a positive number')
    expect(() => createTimeoutMiddleware('abc')).toThrow('timeoutMs must be a positive number')
    expect(() => createTimeoutMiddleware(0)).toThrow('timeoutMs must be a positive number')
  })
})
