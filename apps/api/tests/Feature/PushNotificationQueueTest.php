<?php

namespace Tests\Feature;

use App\Jobs\SendPushNotification;
use App\Models\DeviceToken;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PushNotificationQueueTest extends TestCase
{
    use RefreshDatabase;

    public function test_react_dispatches_push_job_when_recipient_has_device_token(): void
    {
        Queue::fake();

        $author = User::factory()->create();
        DeviceToken::query()->create([
            'user_id' => $author->id,
            'token' => 'fcm-token-1',
            'platform' => 'android',
        ]);
        $post = $author->posts()->create(['type' => 'text', 'body' => 'پست آزمایشی']);

        $liker = User::factory()->create();
        Sanctum::actingAs($liker);

        $this->postJson('/api/v1/posts/'.$post->id.'/reactions')->assertOk();

        Queue::assertPushed(SendPushNotification::class, fn (SendPushNotification $job): bool => $job->userId === $author->id);

        $this->assertDatabaseHas('notifications', [
            'notifiable_type' => User::class,
            'notifiable_id' => $author->id,
        ]);
    }

    public function test_react_does_not_dispatch_push_job_without_device_token(): void
    {
        Queue::fake();

        $author = User::factory()->create();
        $post = $author->posts()->create(['type' => 'text', 'body' => 'پست آزمایشی']);

        $liker = User::factory()->create();
        Sanctum::actingAs($liker);

        $this->postJson('/api/v1/posts/'.$post->id.'/reactions')->assertOk();

        Queue::assertNothingPushed();

        $this->assertDatabaseHas('notifications', [
            'notifiable_type' => User::class,
            'notifiable_id' => $author->id,
        ]);
    }

    public function test_write_endpoints_are_rate_limited(): void
    {
        $user = User::factory()->create();
        $target = User::factory()->create();
        Sanctum::actingAs($user);

        for ($i = 0; $i < 30; $i++) {
            $this->postJson('/api/v1/reports', [
                'type' => 'user',
                'id' => $target->id,
                'reason' => 'spam',
            ])->assertOk();
        }

        $this->postJson('/api/v1/reports', [
            'type' => 'user',
            'id' => $target->id,
            'reason' => 'spam',
        ])->assertStatus(429);
    }
}
