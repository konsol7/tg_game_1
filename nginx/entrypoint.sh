#!/bin/sh
# Подставляем переменную DOMAIN в шаблон конфигурации Nginx
envsubst '${DOMAIN}' < /etc/nginx/templates/default.conf.template > /etc/nginx/conf.d/default.conf
# Запускаем Nginx
exec nginx -g 'daemon off;'
