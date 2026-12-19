FROM node:20-alpine

WORKDIR /app

COPY package.json ./
RUN npm install --only=production

COPY dist ./dist
COPY prisma ./prisma

ENV NODE_ENV=production

CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
