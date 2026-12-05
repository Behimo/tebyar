<?php

use App\Models\UserIdentity;
use App\Models\VerificationRequest;
use App\Support\ProtectedFile;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    $spa = public_path('index.html');

    return file_exists($spa)
        ? response()->file($spa, ['Cache-Control' => 'no-cache, must-revalidate'])
        : view('welcome');
});

Route::get('/{path}', function () {
    $spa = public_path('index.html');

    return file_exists($spa)
        ? response()->file($spa, ['Cache-Control' => 'no-cache, must-revalidate'])
        : abort(404);
})->where('path', '^(?!api$|api/|admin$|admin/|staff/|sanctum/|broadcasting/|livewire|filament|storage/|up$).*$');

Route::middleware('auth')->group(function () {
    Route::get('/staff/identity/{identity}', function (UserIdentity $identity) {
        abort_unless(auth()->user()?->staff_role === 'admin', 403);
        abort_unless($identity->document_path, 404);

        return ProtectedFile::download('identity', $identity->document_path);
    })->name('staff.identity');

    Route::get('/staff/verification/{verification}/document', function (VerificationRequest $verification) {
        abort_unless(auth()->user()?->staff_role === 'admin', 403);
        $path = $verification->payload['document_path'] ?? $verification->user?->identity?->document_path ?? $verification->user?->organization?->document_path;
        abort_unless($path, 404);

        return ProtectedFile::download('identity', $path);
    })->name('staff.verification');
});
