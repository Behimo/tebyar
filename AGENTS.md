# طبیار — راهنمای ایجنت

Monorepo: بک‌اند لاراول در `apps/api` (قواعد بیشتر در `apps/api/AGENTS.md`) و فرانت ری‌اکت/ویت در `apps/web`.

## دستورهای تأیید

- تست بک‌اند: `cd apps/api && php artisan test --compact` (تک‌فایل: مسیر فایل را بده). SQLite در phpunit استفاده می‌شود ولی دیتابیس دِو MySQL است.
- فرمت PHP بعد از هر تغییر: `vendor/bin/pint --dirty --format agent`
- بیلد فرانت (tsc + vite): `cd apps/web && npm run build`
- لینت فرانت: `npx oxlint` (warningهای react(set-state-in-effect) در کد فعلی رایج و پذیرفته‌شده است)

## بیلد پروداکشن

خروجی `apps/web/dist` باید داخل `apps/api/public` کپی شود (دارایی‌ها در git کامیت می‌شوند). اسکریپت `scripts/build-production.ps1` این کار + APK را انجام می‌دهد؛ برای کپی دستی، پوشه `assets` و فایل‌های هش‌شده قدیمی را پاک و محتوای dist را کپی کن.

## نکات معماری

- اسکرول صفحات روی `.screen-body` است نه window — هر کد اسکرول/observer باید همان المان را هدف بگیرد.
- کش فید خانه در `apps/web/src/feed-store.ts` است: کلید `${tab}:${sort}`، حافظه + sessionStorage. برای حذف پست `removePostFromFeeds` و برای انتشار پست جدید `invalidateFeeds` را صدا بزن.
- ریپست: هر کاربر فقط یک بار هر پست را می‌تواند بازنشر کند (unique index روی `posts(user_id, repost_of_id)`). POST و DELETE روی `posts/{id}/repost` تاگل می‌کنند؛ حذف پستِ ریپست hard-delete است.
- استوری‌ها فقط برای دنبال‌شونده‌ها + خود کاربر نمایش داده می‌شوند (در `SocialController::stories` و `viewStory`).
- `Present::hiddenIds` عمداً کش استاتیک ندارد — کش کردنش تست‌ها را می‌شکند و تحت Octane ناامن است.
