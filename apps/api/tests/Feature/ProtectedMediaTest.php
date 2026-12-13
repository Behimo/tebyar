<?php

namespace Tests\Feature;

use App\Models\Conversation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProtectedMediaTest extends TestCase
{
    use RefreshDatabase;

    private function conversationWithAttachment(User $sender, User $peer): array
    {
        Storage::disk('local')->put('chat/abcdef.pdf', 'pdf-contents');

        $conversation = Conversation::query()->create([
            'type' => 'direct',
            'created_by' => $sender->id,
            'user_one_id' => $sender->id,
            'user_two_id' => $peer->id,
        ]);
        $message = $conversation->messages()->create([
            'sender_id' => $sender->id,
            'body' => null,
            'attachment_path' => 'chat/abcdef.pdf',
            'attachment_name' => 'فایل پیوست.pdf',
        ]);

        return [$conversation, $message];
    }

    public function test_chat_attachment_uses_x_accel_when_enabled(): void
    {
        config(['tebmoon.x_accel' => true]);
        Storage::fake('local');

        [$sender, $peer] = User::factory()->count(2)->create();
        [, $message] = $this->conversationWithAttachment($sender, $peer);

        Sanctum::actingAs($peer);
        $response = $this->get('/api/v1/messages/'.$message->id.'/attachment');

        $response->assertOk();
        $this->assertSame('/_protected/private/chat/abcdef.pdf', $response->headers->get('X-Accel-Redirect'));
        $this->assertSame('', $response->getContent());
        $disposition = (string) $response->headers->get('Content-Disposition');
        $this->assertStringContainsString('attachment', $disposition);
        $this->assertStringContainsString('private', (string) $response->headers->get('Cache-Control'));
    }

    public function test_chat_attachment_streams_file_when_x_accel_disabled(): void
    {
        Storage::fake('local');

        [$sender, $peer] = User::factory()->count(2)->create();
        [, $message] = $this->conversationWithAttachment($sender, $peer);

        Sanctum::actingAs($peer);
        $response = $this->get('/api/v1/messages/'.$message->id.'/attachment');

        $response->assertOk();
        $this->assertNull($response->headers->get('X-Accel-Redirect'));
        $this->assertSame('pdf-contents', $response->streamedContent());
    }

    public function test_chat_attachment_is_forbidden_for_outsiders(): void
    {
        config(['tebmoon.x_accel' => true]);
        Storage::fake('local');

        [$sender, $peer] = User::factory()->count(2)->create();
        $outsider = User::factory()->create();
        [, $message] = $this->conversationWithAttachment($sender, $peer);

        Sanctum::actingAs($outsider);
        $this->get('/api/v1/messages/'.$message->id.'/attachment')->assertForbidden();
    }

    public function test_chat_attachment_requires_authentication(): void
    {
        config(['tebmoon.x_accel' => true]);
        Storage::fake('local');

        [$sender, $peer] = User::factory()->count(2)->create();
        [, $message] = $this->conversationWithAttachment($sender, $peer);

        $this->get('/api/v1/messages/'.$message->id.'/attachment', ['Accept' => 'application/json'])
            ->assertUnauthorized();
    }

    public function test_resume_download_uses_x_accel_for_employer(): void
    {
        config(['tebmoon.x_accel' => true]);
        Storage::fake('local');
        Storage::disk('local')->put('resumes/abc123.pdf', 'resume-contents');

        $owner = User::factory()->create(['role' => 'employer']);
        $organization = $owner->organization()->create([
            'name' => 'مرکز درمانی آزمایشی',
            'type' => 'clinic',
            'city' => 'تهران',
            'status' => 'verified',
        ]);
        $vacancy = $organization->vacancies()->create([
            'title' => 'استخدام متخصص داخلی',
            'specialty' => 'داخلی',
            'city' => 'تهران',
            'employment_type' => 'full_time',
            'description' => 'شرح آگهی آزمایشی',
            'status' => 'published',
        ]);
        $applicant = User::factory()->create();
        $application = $vacancy->applications()->create([
            'user_id' => $applicant->id,
            'status' => 'submitted',
            'resume_path' => 'resumes/abc123.pdf',
        ]);

        Sanctum::actingAs($owner);
        $response = $this->get('/api/v1/employer/applications/'.$application->id.'/resume');

        $response->assertOk();
        $this->assertSame('/_protected/private/resumes/abc123.pdf', $response->headers->get('X-Accel-Redirect'));

        $other = User::factory()->create();
        Sanctum::actingAs($other);
        $this->get('/api/v1/employer/applications/'.$application->id.'/resume')->assertForbidden();
    }

    public function test_identity_document_uses_x_accel_for_admin(): void
    {
        config(['tebmoon.x_accel' => true]);
        Storage::fake('identity');
        Storage::disk('identity')->put('members/doc1.jpg', 'identity-scan');

        $member = User::factory()->create();
        $identity = $member->identity()->create([
            'medical_council_number' => '123456',
            'document_path' => 'members/doc1.jpg',
        ]);
        $admin = User::factory()->create(['staff_role' => 'admin']);

        $response = $this->actingAs($admin)->get('/staff/identity/'.$identity->id);

        $response->assertOk();
        $this->assertSame('/_protected/identity/members/doc1.jpg', $response->headers->get('X-Accel-Redirect'));

        $regular = User::factory()->create();
        $this->actingAs($regular)->get('/staff/identity/'.$identity->id)->assertForbidden();
    }

    public function test_private_disk_serve_route_is_not_registered(): void
    {
        $this->get('/storage/chat/abcdef.pdf')->assertNotFound();
    }

    public function test_public_media_uses_x_accel_when_enabled(): void
    {
        config(['tebmoon.x_accel' => true]);
        Storage::fake('public');
        Storage::disk('public')->put('posts/1/video.mp4', 'video-bytes');

        $response = $this->get('/api/v1/media/posts/1/video.mp4');

        $response->assertOk();
        $this->assertSame('/_protected/media/posts/1/video.mp4', $response->headers->get('X-Accel-Redirect'));
        $this->assertStringContainsString('immutable', (string) $response->headers->get('Cache-Control'));
    }
}
