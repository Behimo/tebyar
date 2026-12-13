<?php

namespace App\Support;

use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\HeaderUtils;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * فایل‌های خصوصی پس از بررسی دسترسی در لاراول تحویل داده می‌شوند.
 * در پروداکشن (MEDIA_X_ACCEL=true) بدنهٔ فایل با X-Accel-Redirect توسط Nginx
 * مستقیماً از دیسک خوانده می‌شود و PHP فقط هدرها را می‌سازد.
 * در محیط محلی همان رفتار قبلی (stream از طریق PHP) حفظ می‌شود.
 */
class ProtectedFile
{
    /** @var array<string, string> */
    private const ACCEL_PREFIXES = [
        'local' => '/_protected/private/',
        'identity' => '/_protected/identity/',
    ];

    public static function download(string $disk, string $path, ?string $name = null): StreamedResponse|Response
    {
        return self::send($disk, $path, $name, 'attachment');
    }

    public static function inline(string $disk, string $path, ?string $name = null): StreamedResponse|Response
    {
        return self::send($disk, $path, $name, 'inline');
    }

    private static function send(string $disk, string $path, ?string $name, string $disposition): StreamedResponse|Response
    {
        abort_unless(array_key_exists($disk, self::ACCEL_PREFIXES), 500);

        $storage = Storage::disk($disk);
        abort_unless($storage->exists($path), 404);

        if (! config('tebmoon.x_accel')) {
            return $disposition === 'attachment'
                ? $storage->download($path, $name)
                : $storage->response($path, $name);
        }

        $filename = $name ?? basename($path);

        $response = response('', 200);
        $response->headers->set('X-Accel-Redirect', self::ACCEL_PREFIXES[$disk].self::encodePath($path));
        $response->headers->set('Content-Type', self::mimeType($disk, $path));
        $response->headers->set('Content-Disposition', HeaderUtils::makeDisposition(
            $disposition,
            $filename,
            self::fallbackName($filename),
        ));
        $response->headers->set('Cache-Control', 'private, no-store');
        $response->headers->set('X-Content-Type-Options', 'nosniff');

        return $response;
    }

    private static function mimeType(string $disk, string $path): string
    {
        try {
            $mime = Storage::disk($disk)->mimeType($path);

            return is_string($mime) && $mime !== '' ? $mime : 'application/octet-stream';
        } catch (\Throwable) {
            return 'application/octet-stream';
        }
    }

    private static function encodePath(string $path): string
    {
        return implode('/', array_map('rawurlencode', explode('/', $path)));
    }

    private static function fallbackName(string $name): string
    {
        $fallback = str_replace('%', '', Str::ascii($name));

        return $fallback !== '' ? $fallback : str_repeat('_', mb_strlen($name));
    }
}
