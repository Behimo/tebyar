<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Support\MediaStore;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class MediaController extends Controller
{
    public function show(Request $request, string $path): StreamedResponse|Response
    {
        $path = str_replace('\\', '/', $path);
        abort_if($path === '' || str_contains($path, '..'), 404);
        abort_unless(Storage::disk('public')->exists($path), 404);

        $width = MediaStore::derivativeWidth((int) $request->query('width', 0));
        $servePath = MediaStore::optimizedPublicPath($path, $width) ?? $path;

        if (config('tebmoon.x_accel')) {
            return $this->accelResponse($servePath);
        }

        $response = Storage::disk('public')->response($servePath);
        $response->headers->set('Cache-Control', 'public, max-age=31536000, immutable');
        $response->headers->set('X-Content-Type-Options', 'nosniff');

        return $response;
    }

    /**
     * پاسخ سبک برای پروداکشن: PHP فقط هدرها را می‌سازد و Nginx فایل را
     * مستقیماً از دیسک می‌خواند (با پشتیبانی بومی Range برای ویدئوها).
     */
    private function accelResponse(string $servePath): Response
    {
        $mime = 'application/octet-stream';
        try {
            $detected = Storage::disk('public')->mimeType($servePath);
            if (is_string($detected) && $detected !== '') {
                $mime = $detected;
            }
        } catch (\Throwable) {
        }

        return response('', 200)->withHeaders([
            'X-Accel-Redirect' => '/_protected/media/'.implode('/', array_map('rawurlencode', explode('/', $servePath))),
            'Content-Type' => $mime,
            'Cache-Control' => 'public, max-age=31536000, immutable',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
