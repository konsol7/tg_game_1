FROM node:20-alpine AS builder

WORKDIR /app

# Передаём переменные окружения на этапе сборки (Vite инлайнит их в бандл)
ARG VITE_BASE_URL
ARG VITE_WS_URL
ARG VITE_BOT_USERNAME

ENV VITE_BASE_URL=$VITE_BASE_URL
ENV VITE_WS_URL=$VITE_WS_URL
ENV VITE_BOT_USERNAME=$VITE_BOT_USERNAME

# Устанавливаем зависимости клиента
COPY client/package.json ./client/package.json
RUN cd client && npm install

# Копируем исходный код клиента и общий пакет shared
COPY client/ ./client/
COPY shared/ ./shared/

# Создаём .env для Vite (чтобы import.meta.env.VITE_* были доступны при сборке)
RUN echo "VITE_BASE_URL=${VITE_BASE_URL}" > client/.env && \
    echo "VITE_WS_URL=${VITE_WS_URL}" >> client/.env && \
    echo "VITE_BOT_USERNAME=${VITE_BOT_USERNAME}" >> client/.env

# Собираем React-приложение
RUN cd client && npm run build

# Отдаём статику через nginx
FROM nginx:alpine
COPY --from=builder /app/dist/client /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
