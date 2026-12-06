<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $duplicates = DB::table('posts')
            ->selectRaw('user_id, repost_of_id')
            ->whereNotNull('repost_of_id')
            ->groupBy('user_id', 'repost_of_id')
            ->havingRaw('COUNT(*) > 1')
            ->get();

        foreach ($duplicates as $pair) {
            $rows = DB::table('posts')
                ->where('user_id', $pair->user_id)
                ->where('repost_of_id', $pair->repost_of_id)
                ->orderByRaw('CASE WHEN removed_at IS NULL AND hidden_at IS NULL THEN 0 ELSE 1 END')
                ->orderBy('id')
                ->pluck('id');

            $keep = $rows->shift();
            if ($rows->isNotEmpty()) {
                DB::table('posts')->whereIn('id', $rows->all())->delete();
            }
        }

        Schema::table('posts', function (Blueprint $table) {
            $table->unique(['user_id', 'repost_of_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            $table->dropUnique(['user_id', 'repost_of_id']);
        });
    }
};
