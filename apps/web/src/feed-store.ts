import type { Post } from './types'

export type FeedTab = 'suggested' | 'following'
export type FeedSort = 'smart' | 'latest' | 'views' | 'hot'
export type FeedEntry = { posts: Post[]; nextPage: number | null; scrollTop: number; fetchedAt: number }

export const FEED_FRESH_MS = 3 * 60 * 1000

const feedMemory: Record<string, FeedEntry | undefined> = {}

export const validTab = (value: string | null): FeedTab => (value === 'following' ? 'following' : 'suggested')
export const validSort = (value: string | null): FeedSort => (
  value === 'latest' || value === 'views' || value === 'hot' ? value : 'smart'
)

export const homePrefs = {
  tab: validTab(typeof localStorage !== 'undefined' ? localStorage.getItem('tebmoon-feed-tab') : null),
  sort: validSort(typeof localStorage !== 'undefined' ? localStorage.getItem('tebmoon-feed-sort') : null),
}

export function feedKey(tab: FeedTab, sort: FeedSort): string {
  return `${tab}:${sort}`
}

export function feedUrl(tab: FeedTab, sort: FeedSort, page: number): string {
  const params = new URLSearchParams({ tab, page: String(page) })
  if (sort !== 'smart') params.set('sort', sort)
  return `/feed?${params.toString()}`
}

export function hasMemoryFeed(key: string): boolean {
  return feedMemory[key] != null
}

export function readFeed(key: string): FeedEntry | null {
  if (feedMemory[key]) return feedMemory[key] ?? null
  try {
    const raw = sessionStorage.getItem(`tebmoon-feed-${key}`)
    if (!raw) return null
    const entry = JSON.parse(raw) as Partial<FeedEntry>
    feedMemory[key] = { posts: [], scrollTop: 0, nextPage: null, fetchedAt: 0, ...entry }
    return feedMemory[key] ?? null
  } catch {
    return null
  }
}

export function writeFeed(key: string, patch: Partial<FeedEntry> & { posts: Post[] }) {
  const prev = feedMemory[key]
  const entry: FeedEntry = { scrollTop: 0, nextPage: null, fetchedAt: Date.now(), ...prev, ...patch }
  feedMemory[key] = entry
  try {
    sessionStorage.setItem(`tebmoon-feed-${key}`, JSON.stringify({ ...entry, posts: entry.posts.slice(0, 60) }))
  } catch {
    // sessionStorage quota — memory copy is enough
  }
}

function flushFeeds() {
  for (const [key, entry] of Object.entries(feedMemory)) {
    if (!entry) continue
    try {
      sessionStorage.setItem(`tebmoon-feed-${key}`, JSON.stringify({ ...entry, posts: entry.posts.slice(0, 60) }))
    } catch {
      // ignore storage failures
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushFeeds)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushFeeds()
  })
}

export function removePostFromFeeds(postId: number) {
  const strip = (posts: Post[]) => posts.filter((post) => post.id !== postId && post.repost_of?.id !== postId)
  for (const key of Object.keys(feedMemory)) {
    const entry = feedMemory[key]
    if (entry) entry.posts = strip(entry.posts)
  }
  try {
    const names: string[] = []
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const name = sessionStorage.key(index)
      if (name?.startsWith('tebmoon-feed-')) names.push(name)
    }
    for (const name of names) {
      const entry = JSON.parse(sessionStorage.getItem(name) ?? 'null') as FeedEntry | null
      if (entry?.posts) {
        entry.posts = strip(entry.posts)
        sessionStorage.setItem(name, JSON.stringify(entry))
      }
    }
  } catch {
    // ignore storage failures
  }
}

export function invalidateFeeds() {
  for (const key of Object.keys(feedMemory)) {
    delete feedMemory[key]
  }
  try {
    const stale: string[] = []
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const name = sessionStorage.key(index)
      if (name?.startsWith('tebmoon-feed-')) stale.push(name)
    }
    stale.forEach((name) => sessionStorage.removeItem(name))
  } catch {
    // ignore storage failures
  }
}
