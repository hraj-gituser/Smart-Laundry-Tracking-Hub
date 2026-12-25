/**
 * @module middleware/validate
 * @description Zod-based request validation middleware factory.
 * Validates req.body, req.query, and req.params against provided Zod schemas
 * and replaces them with the parsed (and potentially transformed) values.
 */

const { ZodError } = require('zod');
const logger = require('../utils/logger');

/**
 * Formats a ZodError into a structured array of field-level issues.
 *
 * @param {ZodError} zodError - The Zod validation error instance.
 * @returns {Array<{ field: string, message: string, code: string }>} Formatted issues.
 */
const formatZodErrors = (zodError) => {
  return zodError.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
    code: issue.code,
  }));
};

/**
 * Request validation middleware factory.
 * Accepts a schema object with optional `body`, `query`, and `params` keys,
 * each of which should be a Zod schema. Validates the corresponding parts of
 * the request and replaces them with the parsed values on success.
 *
 * @param {Object} schema - The validation schema object.
 * @param {import('zod').ZodSchema} [schema.body] - Zod schema for req.body.
 * @param {import('zod').ZodSchema} [schema.query] - Zod schema for req.query.
 * @param {import('zod').ZodSchema} [schema.params] - Zod schema for req.params.
 * @returns {import('express').RequestHandler} Express middleware function.
 *
 * @example
 * const { z } = require('zod');
 * const { validate } = require('../middleware/validate');
 *
 * const createUserSchema = {
 *   body: z.object({
 *     name: z.string().min(2),
 *     email: z.string().email(),
 *   }),
 * };
 *
 * router.post('/users', validate(createUserSchema), createUserHandler);
 */
const validate = (schema) => {
  return (req, res, next) => {
    /** @type {Array<{ field: string, message: string, code: string }>} */
    const allErrors = [];
    const target = schema && schema.shape ? schema.shape : schema;

    if (target.params) {
      const result = target.params.safeParse(req.params);
      if (!result.success) {
        const issues = formatZodErrors(result.error);
        issues.forEach((issue) => {
          issue.field = `params.${issue.field}`;
        });
        allErrors.push(...issues);
      } else {
        req.params = result.data;
      }
    }

    if (target.query) {
      const result = target.query.safeParse(req.query);
      if (!result.success) {
        const issues = formatZodErrors(result.error);
        issues.forEach((issue) => {
          issue.field = `query.${issue.field}`;
        });
        allErrors.push(...issues);
      } else {
        req.query = result.data;
      }
    }

    if (target.body) {
      const result = target.body.safeParse(req.body);
      if (!result.success) {
        const issues = formatZodErrors(result.error);
        issues.forEach((issue) => {
          issue.field = `body.${issue.field}`;
        });
        allErrors.push(...issues);
      } else {
        req.body = result.data;
      }
    }

    if (allErrors.length > 0) {
      logger.warn('Validation failed:', {
        path: req.originalUrl,
        method: req.method,
        errorCount: allErrors.length,
      });

      return res.status(400).json({
        success: false,
        message: 'Validation failed.',
        code: 'VALIDATION_ERROR',
        errors: allErrors,
      });
    }

    next();
  };
};

module.exports = validate;
module.exports.validate = validate;
