/**
 * @module middleware/errorHandler
 * @description Global Express error-handling middleware.
 * Catches all errors, normalises them into a consistent JSON response format,
 * and logs them appropriately. Handles operational errors from AppError,
 * Mongoose validation/cast/duplicate-key errors, JWT errors, and Zod errors.
 */

const config = require('../config');
const logger = require('../utils/logger');
const { ZodError } = require('zod');

/**
 * Determine if we are running in production mode.
 * @returns {boolean}
 */
const isProduction = () => {
  const env = config.env || config.nodeEnv || process.env.NODE_ENV || 'development';
  return env === 'production';
};

/**
 * Handle Mongoose ValidationError.
 * Extracts per-field validation messages from the error object.
 *
 * @param {Error & { errors: Object }} err - Mongoose ValidationError.
 * @returns {{ statusCode: number, message: string, code: string, errors: Array }}
 */
const handleMongooseValidationError = (err) => {
  const fieldErrors = Object.keys(err.errors).map((field) => {
    const fieldError = err.errors[field];
    return {
      field,
      message: fieldError.message,
      code: fieldError.kind || 'VALIDATION',
      value: fieldError.value,
    };
  });

  return {
    statusCode: 400,
    message: 'Validation failed.',
    code: 'MONGOOSE_VALIDATION_ERROR',
    errors: fieldErrors,
  };
};

/**
 * Handle Mongoose CastError (e.g. invalid ObjectId).
 *
 * @param {Error & { path: string, value: any }} err - Mongoose CastError.
 * @returns {{ statusCode: number, message: string, code: string, errors: Array }}
 */
const handleMongooseCastError = (err) => {
  return {
    statusCode: 400,
    message: `Invalid value for "${err.path}": ${err.value}.`,
    code: 'INVALID_ID',
    errors: [
      {
        field: err.path,
        message: `"${err.value}" is not a valid identifier.`,
        code: 'CAST_ERROR',
      },
    ],
  };
};

/**
 * Handle MongoDB duplicate key error (code 11000).
 * Extracts the duplicate field name from the error object.
 *
 * @param {Error & { keyValue?: Object, keyPattern?: Object, message: string }} err
 * @returns {{ statusCode: number, message: string, code: string, errors: Array }}
 */
const handleDuplicateKeyError = (err) => {
  let field = 'unknown';

  if (err.keyValue) {
    field = Object.keys(err.keyValue)[0];
  } else if (err.keyPattern) {
    field = Object.keys(err.keyPattern)[0];
  } else {
    // Try to extract from the error message
    const match = err.message.match(/index:\s+(?:.*\.)?(\w+)_/);
    if (match) {
      field = match[1];
    }
  }

  const value = err.keyValue ? err.keyValue[field] : undefined;

  return {
    statusCode: 409,
    message: `A record with this ${field} already exists.`,
    code: 'DUPLICATE_KEY',
    errors: [
      {
        field,
        message: `"${field}" must be unique. Value "${value}" is already in use.`,
        code: 'DUPLICATE_VALUE',
      },
    ],
  };
};

/**
 * Handle JWT-related errors (JsonWebTokenError, TokenExpiredError).
 *
 * @param {Error} err - JWT error.
 * @returns {{ statusCode: number, message: string, code: string, errors: null }}
 */
const handleJWTError = (err) => {
  if (err.name === 'TokenExpiredError') {
    return {
      statusCode: 401,
      message: 'Token has expired. Please log in again.',
      code: 'TOKEN_EXPIRED',
      errors: null,
    };
  }

  return {
    statusCode: 401,
    message: 'Invalid token. Please log in again.',
    code: 'TOKEN_INVALID',
    errors: null,
  };
};

/**
 * Handle Zod validation errors.
 *
 * @param {ZodError} err - Zod validation error.
 * @returns {{ statusCode: number, message: string, code: string, errors: Array }}
 */
const handleZodError = (err) => {
  const fieldErrors = err.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
    code: issue.code,
  }));

  return {
    statusCode: 400,
    message: 'Validation failed.',
    code: 'ZOD_VALIDATION_ERROR',
    errors: fieldErrors,
  };
};

/**
 * Global error handler middleware.
 * Must be registered AFTER all routes in the Express app.
 *
 * @param {Error} err - The error that was thrown or passed via next(err).
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next function.
 * @returns {void}
 */
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  /** @type {{ statusCode: number, message: string, code: string, errors: any }} */
  let response;

  // ── AppError (and subclasses with isOperational flag) ──
  if (err.isOperational) {
    response = {
      statusCode: err.statusCode || 500,
      message: err.message,
      code: err.code || 'APP_ERROR',
      errors: err.errors || null,
    };
  }
  // ── Mongoose ValidationError ──
  else if (err.name === 'ValidationError' && err.errors && typeof err.errors === 'object') {
    response = handleMongooseValidationError(err);
  }
  // ── Mongoose CastError ──
  else if (err.name === 'CastError') {
    response = handleMongooseCastError(err);
  }
  // ── MongoDB Duplicate Key ──
  else if (err.code === 11000 || err.code === 11001) {
    response = handleDuplicateKeyError(err);
  }
  // ── JWT Errors ──
  else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    response = handleJWTError(err);
  }
  // ── Zod Errors ──
  else if (err instanceof ZodError) {
    response = handleZodError(err);
  }
  // ── Unhandled / Unknown errors ──
  else {
    response = {
      statusCode: err.statusCode || 500,
      message: isProduction() ? 'An unexpected error occurred.' : err.message || 'Internal Server Error',
      code: 'INTERNAL_ERROR',
      errors: null,
    };
  }

  // Log the error
  const logPayload = {
    statusCode: response.statusCode,
    code: response.code,
    message: err.message,
    method: req.method,
    url: req.originalUrl,
    ip: req.ip,
    requestId: req.id || undefined,
    userId: req.user ? req.user._id : undefined,
  };

  if (response.statusCode >= 500) {
    logger.error('Unhandled server error:', { ...logPayload, stack: err.stack });
  } else {
    logger.warn('Operational error:', logPayload);
  }

  // Build the response body
  const body = {
    success: false,
    message: response.message,
    code: response.code,
    errors: response.errors,
  };

  // Include stack trace in non-production environments
  if (!isProduction()) {
    body.stack = err.stack;
  }

  // Ensure we don't send a response if headers are already sent
  if (res.headersSent) {
    return next(err);
  }

  res.status(response.statusCode).json(body);
};

module.exports = errorHandler;
