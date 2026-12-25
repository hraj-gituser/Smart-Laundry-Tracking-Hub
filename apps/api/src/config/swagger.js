'use strict';

const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');
const config = require('./index');

/**
 * Swagger / OpenAPI 3.0 specification definition.
 * @type {import('swagger-jsdoc').Options}
 */
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Smart Society Laundry & Machine Tracking Hub API',
      version: '1.0.0',
      description:
        'REST API for managing society laundry machines, bookings, maintenance, and user accounts.',
      contact: {
        name: 'API Support',
        email: 'support@smartlaundry.dev',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: `http://localhost:${config.port}/api/v1`,
        description: 'Development server',
      },
      {
        url: '/api/v1',
        description: 'Relative path (works behind reverse proxy)',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description:
            'Enter your access token obtained from the /auth/login endpoint.',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string', example: 'Error message' },
            code: { type: 'string', example: 'VALIDATION_ERROR' },
          },
        },
        PaginationMeta: {
          type: 'object',
          properties: {
            total: { type: 'integer', example: 100 },
            page: { type: 'integer', example: 1 },
            limit: { type: 'integer', example: 20 },
            totalPages: { type: 'integer', example: 5 },
            hasNextPage: { type: 'boolean', example: true },
            hasPrevPage: { type: 'boolean', example: false },
          },
        },
      },
      responses: {
        UnauthorizedError: {
          description: 'Access token is missing or invalid',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
            },
          },
        },
        ForbiddenError: {
          description: 'Insufficient permissions',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
            },
          },
        },
        NotFoundError: {
          description: 'Resource not found',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
            },
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
    tags: [
      { name: 'Auth', description: 'Authentication endpoints' },
      { name: 'Users', description: 'User management' },
      { name: 'Machines', description: 'Machine management' },
      { name: 'Bookings', description: 'Booking operations' },
      { name: 'Maintenance', description: 'Maintenance requests' },
      { name: 'Notifications', description: 'User notifications' },
    ],
  },
  apis: [
    './src/routes/*.js',
    './src/models/*.js',
  ],
};

/**
 * Generated Swagger specification object.
 * @type {object}
 */
const swaggerSpec = swaggerJsdoc(swaggerOptions);

/**
 * Mount Swagger UI on an Express app.
 *
 * @param {import('express').Application} app - Express application instance
 * @param {string} [path='/api-docs'] - URL path to serve the Swagger UI
 */
function setupSwagger(app, path = '/api-docs') {
  // Serve the raw JSON spec
  app.get(`${path}.json`, (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
  });

  // Serve the Swagger UI
  app.use(
    path,
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
      explorer: true,
      customCss: '.swagger-ui .topbar { display: none }',
      customSiteTitle: 'Smart Laundry API Docs',
      swaggerOptions: {
        persistAuthorization: true,
        docExpansion: 'none',
        filter: true,
        tagsSorter: 'alpha',
        operationsSorter: 'alpha',
      },
    }),
  );
}

module.exports = { swaggerSpec, setupSwagger };
