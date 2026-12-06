<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\PostView;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FeedAndRepostTest extends TestCase
{
    use RefreshDatabase;

    public function test_reposting_same_post_twice_is_rejected(): void
    {
        $author = User::factory()->professional('specialist')->create();
        $reposter = User::factory()->professional('general')->create();
        $post = $author->posts()->create(['type' => 'text', 'body' => 'پست']);

        Sanctum::actingAs($reposter);
        $this->postJson('/api/v1/posts/'.$post->id.'/repost')->assertCreated();
        $this->postJson('/api/v1/posts/'.$post->id.'/repost')->assertStatus(409);

        $this->assertSame(1, Post::query()->where('user_id', $reposter->id)->where('repost_of_id', $post->id)->count());
    }

    public function test_unrepost_removes_repost_and_allows_reposting_again(): void
    {
        $author = User::factory()->professional('specialist')->create();
        $reposter = User::factory()->professional('general')->create();
        $post = $author->posts()->create(['type' => 'text', 'body' => 'پست']);

        Sanctum::actingAs($reposter);
        $this->postJson('/api/v1/posts/'.$post->id.'/repost')->assertCreated();

        $payload = $this->deleteJson('/api/v1/posts/'.$post->id.'/repost')->assertOk()->json('data');
        $this->assertSame(0, $payload['reposts_count']);
        $this->assertFalse($payload['reposted']);
        $this->assertSame(0, Post::query()->where('user_id', $reposter->id)->where('repost_of_id', $post->id)->count());

        $this->deleteJson('/api/v1/posts/'.$post->id.'/repost')->assertNotFound();

        $payload = $this->postJson('/api/v1/posts/'.$post->id.'/repost')->assertCreated()->json('data');
        $this->assertTrue($payload['reposted']);
    }

    public function test_reposting_a_repost_targets_original_and_counts_once(): void
    {
        $author = User::factory()->professional('specialist')->create();
        $first = User::factory()->professional('general')->create();
        $second = User::factory()->professional('resident')->create();
        $post = $author->posts()->create(['type' => 'text', 'body' => 'پست']);

        Sanctum::actingAs($first);
        $repost = $this->postJson('/api/v1/posts/'.$post->id.'/repost')->assertCreated()->json('data');

        Sanctum::actingAs($second);
        $payload = $this->postJson('/api/v1/posts/'.$repost['id'].'/repost')->assertCreated()->json('data');
        $this->assertSame($post->id, $payload['repost_of']['id']);

        $this->assertSame(2, Post::query()->where('repost_of_id', $post->id)->count());
    }

    public function test_deleting_repost_hard_deletes_so_it_can_be_reposted(): void
    {
        $author = User::factory()->professional('specialist')->create();
        $reposter = User::factory()->professional('general')->create();
        $post = $author->posts()->create(['type' => 'text', 'body' => 'پست']);

        Sanctum::actingAs($reposter);
        $repost = $this->postJson('/api/v1/posts/'.$post->id.'/repost')->assertCreated()->json('data');

        $this->deleteJson('/api/v1/posts/'.$repost['id'])->assertOk();
        $this->assertSame(0, Post::query()->where('repost_of_id', $post->id)->count());

        $this->postJson('/api/v1/posts/'.$post->id.'/repost')->assertCreated();
    }

    public function test_feed_payload_exposes_reposted_state(): void
    {
        $author = User::factory()->professional('specialist')->create();
        $viewer = User::factory()->professional('general')->create();
        $post = $author->posts()->create(['type' => 'text', 'body' => 'پست']);

        Sanctum::actingAs($viewer);
        $feed = $this->getJson('/api/v1/feed')->assertOk()->json('data');
        $this->assertFalse(collect($feed)->firstWhere('id', $post->id)['reposted']);

        $this->postJson('/api/v1/posts/'.$post->id.'/repost')->assertCreated();

        $feed = $this->getJson('/api/v1/feed')->assertOk()->json('data');
        $this->assertTrue(collect($feed)->firstWhere('id', $post->id)['reposted']);
    }

    public function test_stories_only_include_followed_authors_and_self(): void
    {
        $viewer = User::factory()->professional('general')->create();
        $followed = User::factory()->professional('specialist')->create();
        $stranger = User::factory()->professional('resident')->create();

        $viewer->following()->attach($followed->id);

        foreach ([$viewer, $followed, $stranger] as $author) {
            $author->stories()->create(['path' => 'stories/x.jpg', 'expires_at' => now()->addHours(4)]);
        }

        Sanctum::actingAs($viewer);
        $stories = $this->getJson('/api/v1/stories')->assertOk()->json('data');
        $authorIds = collect($stories)->pluck('author.id')->unique()->values();

        $this->assertTrue($authorIds->contains($viewer->id));
        $this->assertTrue($authorIds->contains($followed->id));
        $this->assertFalse($authorIds->contains($stranger->id));
    }

    public function test_viewing_story_of_unfollowed_author_is_not_found(): void
    {
        $viewer = User::factory()->professional('general')->create();
        $followed = User::factory()->professional('specialist')->create();
        $stranger = User::factory()->professional('resident')->create();

        $viewer->following()->attach($followed->id);

        $followedStory = $followed->stories()->create(['path' => 'stories/x.jpg', 'expires_at' => now()->addHours(4)]);
        $strangerStory = $stranger->stories()->create(['path' => 'stories/y.jpg', 'expires_at' => now()->addHours(4)]);

        Sanctum::actingAs($viewer);
        $this->postJson('/api/v1/stories/'.$followedStory->id.'/view')->assertOk();
        $this->postJson('/api/v1/stories/'.$strangerStory->id.'/view')->assertNotFound();
    }

    public function test_feed_latest_sort_orders_by_newest_first(): void
    {
        $author = User::factory()->professional('specialist')->create();
        $viewer = User::factory()->professional('general')->create();

        $old = $author->posts()->create(['type' => 'text', 'body' => 'قدیمی', 'created_at' => now()->subDays(2)]);
        $new = $author->posts()->create(['type' => 'text', 'body' => 'جدید']);

        Sanctum::actingAs($viewer);
        $ids = collect($this->getJson('/api/v1/feed?sort=latest')->assertOk()->json('data'))->pluck('id');

        $this->assertLessThan($ids->search($old->id), $ids->search($new->id));
    }

    public function test_feed_views_sort_orders_by_view_count(): void
    {
        $author = User::factory()->professional('specialist')->create();
        $viewer = User::factory()->professional('general')->create();

        $popular = $author->posts()->create(['type' => 'text', 'body' => 'پربازدید']);
        $quiet = $author->posts()->create(['type' => 'text', 'body' => 'کم‌بازدید']);

        PostView::query()->create(['post_id' => $popular->id, 'user_id' => $viewer->id, 'viewed_on' => now()->toDateString(), 'views' => 9]);
        PostView::query()->create(['post_id' => $quiet->id, 'user_id' => $viewer->id, 'viewed_on' => now()->toDateString(), 'views' => 1]);

        Sanctum::actingAs($viewer);
        $ids = collect($this->getJson('/api/v1/feed?sort=views')->assertOk()->json('data'))->pluck('id');

        $this->assertLessThan($ids->search($quiet->id), $ids->search($popular->id));
    }

    public function test_feed_hot_sort_orders_by_engagement(): void
    {
        $author = User::factory()->professional('specialist')->create();
        $viewer = User::factory()->professional('general')->create();
        $fan = User::factory()->professional('resident')->create();

        $hot = $author->posts()->create(['type' => 'text', 'body' => 'داغ']);
        $cold = $author->posts()->create(['type' => 'text', 'body' => 'سرد']);

        foreach ([$viewer, $fan, $author] as $user) {
            $hot->reactions()->create(['user_id' => $user->id, 'type' => 'like']);
        }

        Sanctum::actingAs($viewer);
        $ids = collect($this->getJson('/api/v1/feed?sort=hot')->assertOk()->json('data'))->pluck('id');

        $this->assertLessThan($ids->search($cold->id), $ids->search($hot->id));
    }

    public function test_feed_paginates_with_next_page_number(): void
    {
        $author = User::factory()->professional('specialist')->create();
        $viewer = User::factory()->professional('general')->create();

        for ($i = 0; $i < 14; $i++) {
            $author->posts()->create(['type' => 'text', 'body' => "پست {$i}"]);
        }

        Sanctum::actingAs($viewer);
        $first = $this->getJson('/api/v1/feed?sort=latest')->assertOk()->json();
        $this->assertCount(12, $first['data']);
        $this->assertSame(2, $first['next_page']);

        $second = $this->getJson('/api/v1/feed?sort=latest&page=2')->assertOk()->json();
        $this->assertCount(2, $second['data']);
        $this->assertNull($second['next_page']);

        $firstIds = collect($first['data'])->pluck('id');
        $secondIds = collect($second['data'])->pluck('id');
        $this->assertEmpty($firstIds->intersect($secondIds));
    }
}
