// src/validationMiddleware.js
/**
 * Request body validation middleware using AJV.
 * @module validationMiddleware
 */
const Ajv = require('ajv')
const addFormats = require('ajv-formats')

const ajv = new Ajv({ allErrors: true, coerceTypes: true })
addFormats(ajv)

/**
 * Generate a middleware that validates req.body against a JSON schema.
 * If validation fails, responds with 400 and error details.
 * In production mode, validation failures are logged.
 * @param {object} schema JSON schema to validate against
 * @returns {function} Express middleware
 */
function validateBody (schema) {
  if (!schema || typeof schema !== 'object') {
    throw new Error('A valid JSON schema object must be provided to validateBody')
  }
  const validate = ajv.compile(schema)
  return function (req, res, next) {
    // If no schema was attached, just continue
    if (!validate) {
      return next()
    }
    const valid = validate(req.body)
    if (valid) {
      return next()
    }
    const errorDetails = (validate.errors || []).map(err => {
      return {
        message: err.message,
        path: err.instancePath || err.schemaPath,
        keyword: err.keyword
      }
    })
    const errorResponse = {
      error: 'Invalid request body',
      details: errorDetails
    }
    if (process.env.NODE_ENV === 'production') {
      // eslint-disable-next-line no-console
      console.error('Body validation failed:', errorResponse)
    }
    res.status(400).json(errorResponse)
  }
}

module.exports = {
  validateBody
}
