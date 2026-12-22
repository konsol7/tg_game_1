FROM nginx:alpine

# Устанавливаем gettext для команды envsubst (шаблонизация конфига Nginx)
RUN apk add --no-cache gettext

# Копируем шаблон конфига и скрипт точки входа
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY nginx/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENTRYPOINT ["/entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]
