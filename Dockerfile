FROM registry-pishgaman.runflare.com/public/laravel-nginx-php84:2026-10-21

WORKDIR /var/www

COPY --chown=www:www-data apps/api/composer.json apps/api/composer.lock ./
RUN composer install --no-dev --no-interaction --prefer-dist --no-scripts --no-autoloader

COPY --chown=www:www-data apps/api/ ./

RUN cp .env.example .env \
    && sed -i 's/^APP_ENV=.*/APP_ENV=production/; s/^APP_DEBUG=.*/APP_DEBUG=false/; s|^APP_URL=.*|APP_URL=https://tebmoon.ir|; s|^ASSET_URL=.*|ASSET_URL=https://tebmoon.ir|; s|^FRONTEND_URL=.*|FRONTEND_URL=https://tebmoon.ir|' .env \
    && composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader \
    && php artisan key:generate --force --ansi

RUN if command -v npm >/dev/null 2>&1; then \
        npm install --ignore-scripts && npm run build && rm -rf node_modules; \
    fi

RUN echo "clear_env = no" >> /usr/local/etc/php-fpm.d/www.conf \
    && printf '[www]\nlisten = 127.0.0.1:9000\n' > /usr/local/etc/php-fpm.d/zz-tebmoon.conf \
    && printf 'upload_max_filesize=16M\npost_max_size=20M\nmemory_limit=256M\n' > /usr/local/etc/php/conf.d/tebmoon-uploads.ini \
    && chown -R www-data:www-data /var/www/storage /var/www/bootstrap/cache

COPY docker/nginx/nginx.conf /etc/nginx/nginx.conf
RUN nginx -t

ENV MEDIA_X_ACCEL=true

COPY docker/entrypoint.sh /usr/local/bin/tebmoon-entrypoint.sh
RUN chmod +x /usr/local/bin/tebmoon-entrypoint.sh

EXPOSE 80

CMD ["/usr/local/bin/tebmoon-entrypoint.sh"]
