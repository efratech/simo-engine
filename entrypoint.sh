#!/bin/sh
set -e

# Run Prisma migrations
echo "Running Prisma migrations..."
yarn prisma generate
yarn prisma migrate deploy
yarn run seed

# Start the Next.js application
echo "Starting Nest.js application..."
exec npm run start:prod