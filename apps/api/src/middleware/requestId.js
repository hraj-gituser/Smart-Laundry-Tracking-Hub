/**
 * @module middleware/requestId
 * @description Middleware that generates a unique UUID v4 request identifier
 * for every incoming request, attaches it to `req.id`, and sets the
 * `X-Request-ID` response header for end-to-end request tracing.
 */

const { v4: uuidv4 } = require('uuid');

/**
 * Request ID middleware.
 * Generates a UUID v4 for each incoming request and makes it available
 * via `req.id` and the `X-Request-ID` response header.
 *
 * If the incoming request already carries an `X-Request-ID` header
 * (e.g. from a reverse proxy), that value is re-used instead.
 *
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next function.
 * @returns {void}
 *
 * @example
 * const requestId = require('./middleware/requestId');
 * app.use(requestId);
 */
const requestId = (req, res, next) => {
  const id = req.headers['x-request-id'] || uuidv4();

  req.id = id;

  res.setHeader('X-Request-ID', id);

  next();
};

module.exports = requestId;
module.exports.requestId = requestId;
