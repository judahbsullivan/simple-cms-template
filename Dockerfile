###############################
# Builder Stage
###############################
FROM oven/bun:alpine AS builder

# Set the working directory to the project root
WORKDIR /app

# Install system dependencies
# Removed build-base/python3 to avoid glibc/musl conflicts in bun:alpine images
# Most directus extensions don't need native compilation.
# If build fails, we can switch to oven/bun:debian
RUN apk add --no-cache curl bash

# Copy root-level package files
COPY ./package.json ./bun.lockb* ./

# Install dependencies
RUN bun install

# Copy the rest of the project files (including extensions, scripts, etc.)
COPY . .

# Run the extension build script (defined in root package.json)
# Using bun directly as it supports TypeScript natively
RUN bun ./scripts/build.ts


###############################
# Final Stage
###############################
FROM directus/directus:latest

WORKDIR /directus

USER root

RUN apk add --no-cache jq curl

# Copy built extensions from builder (adjust if your build output goes elsewhere)
COPY --from=builder --chown=node:node /app/extensions /directus/extensions

# Copy templates and start scripts
COPY ./templates /directus/templates
COPY ./scripts/start.sh /directus/start.sh
COPY ./scripts/start.bat /directus/start.bat

RUN chmod +x /directus/start.sh

USER node

CMD ["sh", "/directus/start.sh"]

