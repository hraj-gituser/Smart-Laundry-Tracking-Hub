FROM node:20-alpine

WORKDIR /app

# Copy root and workspace package files for dependency resolution
COPY package*.json ./
COPY apps/api/package.json ./apps/api/
COPY packages/shared/package.json ./packages/shared/

# Install dependencies for the api workspace
RUN npm install -w apps/api

# Copy the full monorepo source
COPY . .

# Set working directory to the api app
WORKDIR /app/apps/api

EXPOSE 5000

CMD ["node", "src/server.js"]
