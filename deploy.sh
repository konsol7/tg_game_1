#!/bin/bash
set -e

echo "🚀 Развёртывание tg_game на VPS..."

# 1. Проверяем и создаём .env при необходимости
if [ ! -f .env ]; then
  echo "📋 Файл .env не найден. Копируем из .env.example..."
  cp .env.example .env
  echo ""
  echo "⚠️  ВАЖНО: Отредактируйте файл .env перед продолжением:"
  echo "   - DOMAIN (ваш домен, например tggame.ru)"
  echo "   - BOT_TOKEN (токен от @BotFather)"
  echo "   - BOT_USERNAME (имя вашего бота)"
  echo "   - DATABASE_URL (пароль и имя базы)"
  echo "   - CERTBOT_EMAIL (email для Let's Encrypt)"
  echo ""
  read -p "После редактирования .env нажмите Enter для продолжения..."
fi

# 2. Загружаем переменные окружения
set -a
source .env
set +a

# 3. Проверяем Docker
if ! command -v docker &> /dev/null; then
  echo "❌ Docker не установлен."
  echo "   Установите: curl -fsSL https://get.docker.com | sh"
  exit 1
fi

# 4. Настраиваем автозапуск Docker после перезагрузки VPS
echo "🔧 Настраиваем автозапуск Docker..."
systemctl enable docker 2>/dev/null || true

# 5. Создаём папки для Certbot
mkdir -p certbot/conf certbot/www

# 6. Получаем SSL-сертификат Let's Encrypt (если ещё не получен)
CERT_PATH="certbot/conf/live/${DOMAIN}/fullchain.pem"
if [ ! -f "$CERT_PATH" ]; then
  echo "🔐 SSL-сертификат не найден. Получаем через Let's Encrypt (standalone mode)..."
  
  # Certbot standalone запускает временный веб-сервер на порту 80
  # Нужно, чтобы порт 80 был свободен
  docker run --rm \
    -v "$(pwd)/certbot/conf:/etc/letsencrypt" \
    -v "$(pwd)/certbot/www:/var/www/certbot" \
    --network host \
    certbot/certbot certonly \
    --standalone \
    -d "${DOMAIN}" -d "www.${DOMAIN}" \
    --email "${CERTBOT_EMAIL:-admin@${DOMAIN}}" \
    --agree-tos --no-eff-email \
    --non-interactive
  
  echo "✅ SSL-сертификат получен"
else
  echo "✅ SSL-сертификат уже существует, пропускаем получение"
fi

# 7. Собираем и запускаем сервисы ПОСЛЕДОВАТЕЛЬНО
# (чтобы избежать OOM на VPS с 1 ГБ RAM)

echo "🐳 Собираем и запускаем PostgreSQL..."
docker compose -f docker-compose.prod.yml up -d postgres

echo "⏳ Ожидаем готовности PostgreSQL (10 секунд)..."
sleep 10

echo "🐳 Собираем и запускаем сервер..."
docker compose -f docker-compose.prod.yml build server
docker compose -f docker-compose.prod.yml up -d server

echo "⏳ Ожидаем готовности сервера..."
sleep 5

echo "🐳 Собираем и запускаем клиент..."
docker compose -f docker-compose.prod.yml build client
docker compose -f docker-compose.prod.yml up -d client

echo "🐳 Запускаем Nginx..."
docker compose -f docker-compose.prod.yml up -d nginx

echo ""
echo "✅ Развёртывание завершено!"
echo ""
echo "📋 Проверка:"
echo "   - API:      curl https://${DOMAIN}/api/health"
echo "   - Mini App: https://${DOMAIN}"
echo "   - Бот:      @${BOT_USERNAME} в Telegram"
echo ""
echo "📋 Настройка BotFather (Web App URL):"
echo "   1. Откройте @BotFather в Telegram"
echo "   2. /mybots → @${BOT_USERNAME} → Bot Settings → Web App URL"
echo "   3. Укажите: https://${DOMAIN}"
echo ""
echo "📋 Логи:"
echo "   docker compose -f docker-compose.prod.yml logs -f"
