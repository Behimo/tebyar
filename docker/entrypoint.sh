#!/bin/sh
set -e

mkdir -p storage/app/public/.media-cache storage/app/private storage/app/identity storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
chown -R www-data:www-data storage bootstrap/cache
php artisan storage:link || true

i=1
while [ "$i" -le 5 ]; do
  if php artisan migrate --force --no-interaction; then
    break
  fi
  sleep 5
  i=$((i + 1))
done

php artisan optimize || true

if [ "${QUEUE_CONNECTION:-}" = "redis" ]; then
  (
    while true; do
      if command -v su >/dev/null 2>&1; then
        su -s /bin/sh www-data -c "php /var/www/artisan queue:work --sleep=1 --tries=3 --timeout=60 --backoff=10 --max-time=3600 --memory=192"
      elif command -v runuser >/dev/null 2>&1; then
        runuser -u www-data -- php /var/www/artisan queue:work --sleep=1 --tries=3 --timeout=60 --backoff=10 --max-time=3600 --memory=192
      elif command -v setpriv >/dev/null 2>&1; then
        setpriv --reuid www-data --regid www-data --clear-groups php /var/www/artisan queue:work --sleep=1 --tries=3 --timeout=60 --backoff=10 --max-time=3600 --memory=192
      else
        echo 'tebmoon: su/runuser/setpriv not found; queue worker not started' >&2
        break
      fi
      sleep 3
    done
  ) &
fi

php-fpm -D
exec nginx -g 'daemon off;'
