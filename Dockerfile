# Use Node.js LTS as the base image
FROM node:20-slim

WORKDIR /app
COPY package*.json ./

RUN npm install

COPY . .

RUN npx prisma generate
RUN npm run build

# Fix line endings
RUN sed -i 's/\r$//' /app/entrypoint.sh

RUN chmod +x /app/entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["/app/entrypoint.sh"]