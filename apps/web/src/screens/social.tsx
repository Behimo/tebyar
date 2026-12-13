import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useNavigationType, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { api, assetUrl } from '../api'
import { useAuth } from '../auth'
import { recordDetailView } from '../impressions'
import { IOS_GENTLE_SPRING, IOS_SPRING } from '../motion'
import { QuotaHint } from '../pro'
import type { Conversation, Notice, Post, Story, Topic, Reply, CommunityCard } from '../types'
import {
  AudienceBadge,
  AudiencePicker,
  Avatar,
  Badges,
  Button,
  Empty,
  Field,
  GlassSelect,
  ListSkel,
  MentionBox,
  Person,
  PostCard,
  Segmented,
  Sheet,
  Skel,
  Top,
  VerifiedSeal,
  errText,
  useToast,
} from '../ui'
import { ComposeMediaField as ComposeMediaPicker, CommentSheet, InstagramPostDetail } from '../post-ui'
import { Brand, Icon } from '../icons'
import { readCache, writeCache } from '../cache'
import { buildStoryTiles, mergeStoryLists, myStories } from '../stories'
import { StoryStudio } from '../story-studio'
import {
  FEED_FRESH_MS,
  feedKey,
  feedUrl,
  hasMemoryFeed,
  homePrefs,
  invalidateFeeds,
  readFeed,
  writeFeed,
} from '../feed-store'

const communitiesKey = 'tebmoon-communities'
const storiesKey = 'tebmoon-stories'
const storyMemory: { rows?: Story[] } = {}

type FeedTab = import('../feed-store').FeedTab
type FeedSort = import('../feed-store').FeedSort

function activeStories(rows: Story[]): Story[] {
  const now = Date.now()
  return rows.filter((row) => {
    if (!row.expires_at) return true
    const expires = Date.parse(row.expires_at)
    return Number.isNaN(expires) || expires > now
  })
}

function readStories(): Story[] {
  if (storyMemory.rows) return activeStories(storyMemory.rows)
  try {
    const raw = sessionStorage.getItem(storiesKey)
    if (!raw) return []
    const rows = activeStories(JSON.parse(raw) as Story[])
    storyMemory.rows = rows
    return rows
  } catch {
    return []
  }
}

function writeStories(rows: Story[]) {
  const active = activeStories(rows)
  storyMemory.rows = active
  sessionStorage.setItem(storiesKey, JSON.stringify(active))
}

function useInboxBadges() {
  const { user } = useAuth()
  const [messages, setMessages] = useState(0)
  const [notices, setNotices] = useState(0)
  const canMessage = user?.permissions?.message ?? true
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (canMessage) {
        const cachedConvs = readCache<Conversation[]>('tebmoon-conversations')
        if (cachedConvs) {
          setMessages(cachedConvs.filter((item) => item.unread).length)
        } else {
          void api<{ data: Conversation[] }>('/conversations')
            .then((payload) => {
              writeCache('tebmoon-conversations', payload.data)
              setMessages(payload.data.filter((item) => item.unread).length)
            })
            .catch(() => undefined)
        }
      }
      void api<{ data: Notice[] }>('/notifications')
        .then((payload) => setNotices(payload.data.filter((item) => !item.read_at).length))
        .catch(() => undefined)
    }, 600)
    return () => window.clearTimeout(timer)
  }, [canMessage])
  return { messages, notices }
}

function StoryReel({
  groups,
  startGroup,
  start,
  onClose,
  onSeen,
  onDelete,
}: {
  groups: Story[][]
  startGroup: number
  start: number
  onClose: () => void
  onSeen: (id: number) => void
  onDelete: (id: number) => void
}) {
  const [group, setGroup] = useState(startGroup)
  const [index, setIndex] = useState(start)
  useEffect(() => {
    setGroup(startGroup)
    setIndex(start)
  }, [startGroup, start, groups])
  const [note, setNote] = useState('')
  const [menu, setMenu] = useState(false)
  const [paused, setPaused] = useState(false)
  const [mediaState, setMediaState] = useState<{ id: number; loading: boolean }>({ id: 0, loading: true })
  const items = groups[group] ?? []
  const story = items[index]
  const mediaLoading = mediaState.id !== story?.id || mediaState.loading

  const go = (dir: 1 | -1) => {
    setNote('')
    setMenu(false)
    const next = index + dir
    if (next >= 0 && next < items.length) {
      setIndex(next)
      return
    }
    const nextGroup = group + dir
    if (nextGroup < 0 || nextGroup >= groups.length || (groups[nextGroup]?.length ?? 0) === 0) {
      onClose()
      return
    }
    setGroup(nextGroup)
    setIndex(dir > 0 ? 0 : groups[nextGroup].length - 1)
  }

  useEffect(() => {
    if (!story?.id) return
    onSeen(story.id)
    void api(`/stories/${story.id}/view`, { method: 'POST' }).catch(() => undefined)
  }, [story?.id])

  useEffect(() => {
    setNote('')
  }, [story?.id])

  useEffect(() => {
    const preload = [items[index + 1], items[index - 1], groups[group + 1]?.[0], groups[group - 1]?.[0]]
    for (const item of preload) {
      if (!item?.media_url) continue
      const image = new Image()
      image.src = assetUrl(item.media_url, 1080) ?? item.media_url
    }
  }, [group, groups, index, items])

  useEffect(() => {
    if (menu || paused || mediaLoading) return
    const timer = window.setTimeout(() => go(1), 5000)
    return () => window.clearTimeout(timer)
  }, [index, group, menu, paused, mediaLoading])

  useEffect(() => {
    document.body.dataset.cover = 'story'
    return () => { delete document.body.dataset.cover }
  }, [])

  if (!story) return null
  const authorHref = !story.author.anonymous && story.author.slug
    ? (story.author.is_self ? '/profile' : `/doctors/${story.author.slug}`)
    : null
  return createPortal(
    <div
      className={`story-viewer is-open${paused ? ' is-paused' : ''}${mediaLoading ? ' is-loading' : ''}`}
      onPointerDown={() => setPaused(true)}
      onPointerUp={() => setPaused(false)}
      onPointerCancel={() => setPaused(false)}
    >
      <div className="progress">
        {items.map((item, i) => (
          <span key={item.id || i} className={i === index ? 'active' : i < index ? 'done' : ''}>
            <i />
          </span>
        ))}
      </div>
      <div className="who" onPointerDown={(e) => e.stopPropagation()}>
        {authorHref ? (
          <Link className="story-who-user" to={authorHref} onClick={onClose}>
            <Avatar user={story.author} small />
            <span>{story.author.name}</span>
            <VerifiedSeal user={story.author} />
          </Link>
        ) : (
          <div className="story-who-user">
            <Avatar user={story.author} small />
            <span>{story.author.name}</span>
          </div>
        )}
        <span className="story-who-actions">
          {story.mine && story.id > 0 && (
            <button className="icon-btn" type="button" aria-label="گزینه‌های استوری" onClick={(event) => { event.stopPropagation(); setMenu(true) }}>
              <Icon name="more" />
            </button>
          )}
          <button className="icon-btn" type="button" onClick={onClose} aria-label="بستن"><Icon name="close" /></button>
        </span>
      </div>
      {note && <p className="story-note">{note}</p>}
      <div className="media">
        <img
          key={story.id}
          src={assetUrl(story.media_url, 1080) || story.media_url}
          alt=""
          onLoad={() => setMediaState({ id: story.id, loading: false })}
          onError={() => {
            setMediaState({ id: story.id, loading: false })
            setNote('این تصویر روی گوشی باز نشد.')
          }}
        />
        {mediaLoading && <div className="story-media-loading" aria-hidden="true"><span className="btn-spinner" /></div>}
      </div>
      <button className="story-hit story-hit-next" type="button" aria-label="بعدی" onClick={() => go(1)} />
      <button className="story-hit story-hit-prev" type="button" aria-label="قبلی" onClick={() => go(-1)} />
      <Sheet front open={menu} onClose={() => setMenu(false)}>
        <button
          className="sheet-item danger"
          type="button"
          onClick={() => {
            const id = story.id
            setMenu(false)
            onDelete(id)
          }}
        >
          <Icon name="trash" /> حذف استوری
        </button>
      </Sheet>
    </div>,
    document.body,
  )
}

export function Home() {
  const bootKey = feedKey(homePrefs.tab, homePrefs.sort)
  const [tab, setTab] = useState<FeedTab>(homePrefs.tab)
  const [sort, setSort] = useState<FeedSort>(homePrefs.sort)
  const key = feedKey(tab, sort)
  const [posts, setPosts] = useState<Post[]>(() => readFeed(bootKey)?.posts ?? [])
  const [nextPage, setNextPage] = useState<number | null>(() => readFeed(bootKey)?.nextPage ?? null)
  const [stories, setStories] = useState<Story[]>(readStories)
  const [storiesLoaded, setStoriesLoaded] = useState(() => readStories().length > 0)
  const [loading, setLoading] = useState(() => readFeed(bootKey) == null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [reel, setReel] = useState<{ groups: Story[][]; group: number; index: number } | null>(null)
  const [storyUploading, setStoryUploading] = useState(false)
  const [storyPreview, setStoryPreview] = useState<string | null>(null)
  const [storyDraft, setStoryDraft] = useState<File | null>(null)
  const [commentId, setCommentId] = useState<number | null>(null)
  const { user, refresh } = useAuth()
  const toast = useToast()
  const badges = useInboxBadges()
  const mine = myStories(stories, user)
  const feedGen = useRef(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const nextPageRef = useRef(nextPage)
  nextPageRef.current = nextPage
  const loadingMoreRef = useRef(false)
  const navType = useNavigationType()
  const bootKeyRef = useRef(key)
  const restoreTargetRef = useRef(0)

  const applyPosts = (updater: (list: Post[]) => Post[]) => {
    setPosts((list) => {
      const next = updater(list)
      writeFeed(key, { posts: next, nextPage: nextPageRef.current })
      return next
    })
  }

  const changeTab = (next: FeedTab) => {
    homePrefs.tab = next
    localStorage.setItem('tebmoon-feed-tab', next)
    setTab(next)
  }

  const changeSort = (next: FeedSort) => {
    homePrefs.sort = next
    localStorage.setItem('tebmoon-feed-sort', next)
    setSort(next)
  }

  useEffect(() => {
    let gone = false
    const gen = ++feedGen.current
    const memHit = hasMemoryFeed(key)
    const cached = readFeed(key)
    const popRestore = key === bootKeyRef.current && navType === 'POP' && memHit
    const fresh = cached != null && Date.now() - cached.fetchedAt < FEED_FRESH_MS
    const keepCache = popRestore || fresh
    restoreTargetRef.current = keepCache && cached ? cached.scrollTop : 0

    if (cached) {
      setPosts(cached.posts)
      setNextPage(cached.nextPage)
      setLoading(false)
    } else {
      setPosts([])
      setNextPage(null)
      setLoading(true)
    }

    if (keepCache) return () => { gone = true }

    api<{ data: Post[]; next_page: number | null }>(feedUrl(tab, sort, 1)).then((feed) => {
      if (gone || gen !== feedGen.current) return
      setPosts(feed.data)
      setNextPage(feed.next_page)
      writeFeed(key, { posts: feed.data, nextPage: feed.next_page, scrollTop: 0 })
      scrollRef.current?.scrollTo({ top: 0 })
      setError('')
    }).catch((reason) => {
      if (!gone && !cached) setError(errText(reason))
    }).finally(() => {
      if (!gone) setLoading(false)
    })
    return () => { gone = true }
  }, [key])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return undefined

    const target = restoreTargetRef.current
    if (target > 0) {
      let stopped = false
      const stop = () => { stopped = true }
      el.addEventListener('wheel', stop, { once: true })
      el.addEventListener('touchstart', stop, { once: true })
      let frames = 0
      const timers: number[] = []
      const tick = () => {
        if (stopped) return
        el.scrollTop = target
        frames += 1
        if (frames < 4) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
      for (const delay of [200, 500, 900]) {
        timers.push(window.setTimeout(() => { if (!stopped) el.scrollTop = target }, delay))
      }
      return () => {
        stopped = true
        el.removeEventListener('wheel', stop)
        el.removeEventListener('touchstart', stop)
        timers.forEach((timer) => window.clearTimeout(timer))
      }
    }
    el.scrollTop = 0
    return undefined
  }, [key])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return undefined
    let ticking = false
    const save = () => {
      const entry = readFeed(key)
      if (entry) entry.scrollTop = el.scrollTop
    }
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        save()
      })
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      const entry = readFeed(key)
      if (entry) writeFeed(key, { posts: entry.posts })
    }
  }, [key])

  useEffect(() => {
    const sentinel = sentinelRef.current
    const root = scrollRef.current
    if (!sentinel || !root) return undefined
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      const next = nextPageRef.current
      if (!next || loadingMoreRef.current) return
      loadingMoreRef.current = true
      setLoadingMore(true)
      const gen = feedGen.current
      api<{ data: Post[]; next_page: number | null }>(feedUrl(tab, sort, next)).then((feed) => {
        if (gen !== feedGen.current) return
        setPosts((list) => {
          const seen = new Set(list.map((post) => post.id))
          const merged = [...list, ...feed.data.filter((post) => !seen.has(post.id))]
          writeFeed(key, { posts: merged, nextPage: feed.next_page })
          return merged
        })
        setNextPage(feed.next_page)
      }).catch(() => undefined).finally(() => {
        loadingMoreRef.current = false
        setLoadingMore(false)
      })
    }, { root, rootMargin: '600px 0px' })
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [key, tab, sort])

  useEffect(() => {
    let gone = false
    api<{ data: Story[] }>('/stories').then((storyList) => {
      if (gone) return
      writeStories(storyList.data)
      setStories(storyList.data)
    }).catch(() => undefined).finally(() => {
      if (!gone) setStoriesLoaded(true)
    })
    const expiryTimer = window.setInterval(() => {
      setStories((current) => {
        const active = activeStories(current)
        if (active.length === current.length) return current
        writeStories(active)
        return active
      })
    }, 30000)
    return () => {
      gone = true
      window.clearInterval(expiryTimer)
    }
  }, [])

  const publishStory = async (file: File) => {
    const preview = URL.createObjectURL(file)
    setStoryPreview(preview)
    setStoryUploading(true)
    const body = new FormData()
    body.append('media', file)
    try {
      const created = await api<{ data: Story }>('/stories', { method: 'POST', body })
      setStories((current) => {
        const next = mergeStoryLists(current, [created.data])
        writeStories(next)
        return next
      })
      const storyList = await api<{ data: Story[] }>('/stories')
      writeStories(storyList.data)
      setStories(storyList.data)
      URL.revokeObjectURL(preview)
      setStoryPreview(null)
      void refresh()
      toast.show('استوری منتشر شد', 'success')
    } catch (reason) {
      URL.revokeObjectURL(preview)
      setStoryPreview(null)
      toast.show(errText(reason), 'error')
    } finally {
      setStoryUploading(false)
    }
  }

  const tiles = buildStoryTiles(stories, user, storiesLoaded)
  const ownCover = storyPreview || assetUrl(mine[mine.length - 1]?.media_url, 240)
  const mineUnseen = mine.some((row) => !row.seen)

  const storyGroups = () => {
    const rows: Story[][] = []
    if (mine.length) rows.push(mine)
    for (const tile of tiles) {
      if (tile.items.length) rows.push(tile.items)
    }
    return rows
  }

  const openReel = (authorId: number | null, at = 0) => {
    const groups = storyGroups()
    const group = Math.max(0, groups.findIndex((rows) => rows[0]?.author.id === authorId || (authorId == null && rows[0]?.id === 0)))
    if (!groups[group]?.length && groups.length === 0) return
    setReel({ groups, group: groups[group] ? group : 0, index: at })
  }

  return (
    <>
      <header className="topbar">
        <Brand />
        <div className="topbar-actions">
          <Link className="icon-btn" to="/explore" aria-label="اکسپلور"><Icon name="explore" /></Link>
          {(user?.permissions?.message ?? true) && (
            <Link className="icon-btn" to="/messages" aria-label="پیام‌ها">
              <Icon name="direct" />
              {badges.messages > 0 && <span className="badge">{badges.messages > 9 ? '۹+' : String(badges.messages)}</span>}
            </Link>
          )}
          <Link className="icon-btn" to="/notifications" aria-label="اعلان‌ها">
            <Icon name="bell" />
            {badges.notices > 0 && <span className="badge">{badges.notices > 9 ? '۹+' : String(badges.notices)}</span>}
          </Link>
        </div>
      </header>
      <div className="screen-body" ref={scrollRef}>
        <div className="stories" dir="rtl" aria-label="استوری‌ها">
          {(user?.permissions?.story ?? true) && (
          <div className={`story story-own${ownCover ? ' has-story' : ''}${mineUnseen ? ' is-unseen' : ownCover ? ' is-seen' : ''}${storyUploading ? ' is-uploading' : ''}`}>
            {ownCover ? (
              <button className="story-tile" type="button" onClick={() => openReel(user?.id ?? null, 0)}>
                <img src={ownCover} alt="" decoding="async" /><span className="caption">شما</span>
              </button>
            ) : (
              <label className="story-tile">
                <span className="plus">+</span>
                <span className="own-label">استوری شما</span>
                <input hidden type="file" accept="image/*" onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) setStoryDraft(file)
                  event.currentTarget.value = ''
                }} />
              </label>
            )}
            {ownCover && (
              <label className="story-add" aria-label="استوری جدید">
                +
                <input hidden type="file" accept="image/*" onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) setStoryDraft(file)
                  event.currentTarget.value = ''
                }} />
              </label>
            )}
          </div>
          )}
          {tiles.map((story) => (
            <button
              key={story.id}
              className={`story${story.unseen ? ' is-unseen' : story.items.length ? ' is-seen' : ''}`}
              type="button"
              onClick={() => {
                if (story.items.length) {
                  const at = story.items.findIndex((row) => !row.seen)
                  openReel(story.items[0]?.author.id ?? null, at >= 0 ? at : 0)
                }
              }}
            >
              <span className="story-tile"><img src={assetUrl(story.src, 240) || story.src} alt="" loading="lazy" decoding="async" /><span className="caption">{story.name}</span></span>
            </button>
          ))}
        </div>

        <Segmented
          layoutId="home-feed-tab"
          ariaLabel="فیلتر فید"
          value={tab}
          onChange={changeTab}
          options={[
            { value: 'suggested', label: 'برای شما' },
            { value: 'following', label: 'دنبال‌شوندگان' },
          ]}
        />

        <div className="feed-filters" role="tablist" aria-label="مرتب‌سازی فید">
          {([
            { value: 'smart' as const, label: 'پیشنهادی' },
            { value: 'latest' as const, label: 'جدیدترین' },
            { value: 'views' as const, label: 'پربازدید' },
            { value: 'hot' as const, label: 'داغ‌ترین' },
          ]).map((option) => {
            const active = sort === option.value
            return (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={active}
                className={active ? 'chip filter-chip is-on' : 'chip filter-chip'}
                onClick={() => changeSort(option.value)}
              >
                {active && (
                  <motion.span
                    layoutId="home-sort-pill"
                    className="filter-chip-pill lg-nested-pill"
                    transition={IOS_SPRING}
                  >
                    <span className="lg-nested-pill__refract" aria-hidden="true" />
                    <span className="lg-nested-pill__tint" aria-hidden="true" />
                    <span className="lg-nested-pill__specular" aria-hidden="true" />
                  </motion.span>
                )}
                <span>{option.label}</span>
              </button>
            )
          })}
        </div>

        {loading && posts.length === 0 && <Skel />}
        {error && <div className="banner banner-danger" style={{ margin: '0 14px 12px' }}>{error}</div>}
        {!loading && posts.length === 0 && (
          <Empty
            icon="users"
            title="هنوز پستی نیست"
            text="همکارها را دنبال کنید یا اولین تجربه حرفه‌ای‌تان را منتشر کنید."
            action={<Link className="btn btn-primary btn-sm" to="/explore">مشاهده اکسپلور</Link>}
          />
        )}

        <div>
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              variant={tab === 'following' ? 'following' : 'featured'}
              onComment={() => setCommentId(post.id)}
              onChange={(next) => applyPosts((list) => list.map((item) => item.id === next.id ? next : item))}
              onRemove={() => {
                feedGen.current += 1
                applyPosts((list) => list.filter((item) => item.id !== post.id))
              }}
            />
          ))}
        </div>
        <div ref={sentinelRef} className="feed-sentinel" aria-hidden="true" />
        {loadingMore && <div className="feed-loading-more">در حال بارگذاری پست‌های بیشتر…</div>}
      </div>

      {reel && (
        <StoryReel
          groups={reel.groups}
          startGroup={reel.group}
          start={reel.index}
          onClose={() => setReel(null)}
          onSeen={(id) => setStories((rows) => {
            const next = rows.map((row) => row.id === id ? { ...row, seen: true } : row)
            writeStories(next)
            return next
          })}
          onDelete={(id) => {
            setStories((rows) => {
              const next = rows.filter((row) => row.id !== id)
              writeStories(next)
              return next
            })
            setReel((current) => {
              if (!current) return null
              const groups = current.groups.map((rows) => rows.filter((row) => row.id !== id)).filter((rows) => rows.length > 0)
              if (groups.length === 0) return null
              const group = Math.min(current.group, groups.length - 1)
              const index = Math.min(current.index, groups[group].length - 1)
              return { groups, group, index }
            })
            void api(`/stories/${id}`, { method: 'DELETE' }).catch((reason) => setError(errText(reason)))
          }}
        />
      )}
      {storyDraft && (
        <StoryStudio
          file={storyDraft}
          busy={storyUploading}
          onCancel={() => setStoryDraft(null)}
          onPublish={(file) => {
            void publishStory(file).then(() => setStoryDraft(null)).catch(() => setError('آپلود استوری ناموفق بود.'))
          }}
        />
      )}
      <CommentSheet
        postId={commentId}
        open={commentId != null}
        onClose={() => setCommentId(null)}
        onChange={(next) => applyPosts((list) => list.map((item) => item.id === next.id ? next : item))}
      />
    </>
  )
}

const MAX_POST_CHARS = 2000

export function Compose() {
  const navigate = useNavigate()
  const { user, refresh } = useAuth()
  const toast = useToast()
  const [body, setBody] = useState('')
  const [link, setLink] = useState('')
  const [title, setTitle] = useState('')
  const [linkOpen, setLinkOpen] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [slides, setSlides] = useState<import('../post-ui').ComposeSlide[]>([])
  const [coverIndex, setCoverIndex] = useState(0)
  const audienceGroups = user?.audience_groups ?? []
  const [audience, setAudience] = useState<string[]>(() => (user?.audience_groups ?? []).map((group) => group.key))
  const canPickAudience = user?.permissions?.audience && audienceGroups.length > 0
  const audienceAll = audienceGroups.length > 0 && audienceGroups.every((group) => audience.includes(group.key))

  const canSubmit = (body.trim().length > 0 || slides.length > 0 || link.trim().length > 0) && body.length <= MAX_POST_CHARS

  const submit = async () => {
    if (!canSubmit || busy) return
    setBusy(true)
    setError('')
    try {
      const form = new FormData()
      if (body.trim()) form.set('body', body.trim())
      if (link.trim()) form.set('link_url', link.trim())
      if (title.trim()) form.set('link_title', title.trim())
      slides.forEach((slide) => form.append('media[]', slide.file))
      form.set('cover_index', String(coverIndex))
      if (canPickAudience && !audienceAll) {
        audience.forEach((key) => form.append('audience[]', key))
      }
      const created = await api<{ data: Post }>('/posts', { method: 'POST', body: form })
      invalidateFeeds()
      void refresh()
      toast.show('پست شما منتشر شد', 'success')
      navigate(`/posts/${created.data.id}`)
    } catch (reason) {
      setError(errText(reason))
    } finally {
      setBusy(false)
    }
  }

  const counterClass = body.length > MAX_POST_CHARS
    ? 'compose-counter is-over'
    : body.length > MAX_POST_CHARS * 0.85
      ? 'compose-counter is-near'
      : 'compose-counter'

  return (
    <>
      <Top title="پست جدید" back />
      <form
        className="screen-body compose-studio"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        {user && (
          <div className="compose-author-bar">
            <Person user={user} />
            <span className="chip chip-teal">
              {canPickAudience && !audienceAll
                ? `نمایش برای ${audience.length} گروه`
                : 'انتشار عمومی'}
            </span>
          </div>
        )}
        <QuotaHint quotaKey="posts" />

        <div className="compose-card">
          <MentionBox
            multiline
            className="compose-textarea"
            value={body}
            onChange={setBody}
            placeholder="تجربه، نکته علمی یا گفت‌وگو با همکاران... برای منشن @ و برای برچسب # بنویسید"
          />
          <div className="compose-foot-meta">
            <span>پشتیبانی از @منشن و #هشتگ</span>
            <span className={counterClass}>{body.length} / {MAX_POST_CHARS}</span>
          </div>
        </div>

        <ComposeMediaPicker slides={slides} coverIndex={coverIndex} onSlides={setSlides} onCover={setCoverIndex} />

        {canPickAudience && (
          <div className="compose-card">
            <AudiencePicker groups={audienceGroups} value={audience} onChange={setAudience} />
          </div>
        )}

        <div className="compose-card">
          <button
            type="button"
            className={linkOpen ? 'compose-link-toggle is-open' : 'compose-link-toggle'}
            onClick={() => setLinkOpen((v) => !v)}
          >
            <span className="row"><Icon name="link" /> افزودن لینک مقاله یا خبر</span>
            <span className="chev" style={{ display: 'inline-flex' }}><Icon name="chevronDown" /></span>
          </button>

          <AnimatePresence initial={false}>
            {linkOpen && (
              <motion.div
                className="stack"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                style={{ overflow: 'hidden' }}
              >
                <input className="input ltr" value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://..." />
                <input className="input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="عنوان لینک (اختیاری)" />
                {link.trim() && (
                  <div className="post-link-card" style={{ margin: 0 }}>
                    <span className="post-link-icon"><Icon name="external" /></span>
                    <span className="post-link-body">
                      <span className="post-link-title">{title.trim() || link.trim()}</span>
                      <span className="post-link-host">{link.trim()}</span>
                    </span>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {error && <div className="error">{error}</div>}
      </form>
      <div className="sticky-submit-bar">
        <Button variant="gradient" block loading={busy} disabled={!canSubmit} type="button" onClick={() => void submit()}>
          <Icon name="send" /> انتشار پست
        </Button>
      </div>
    </>
  )
}

export function PostPage() {
  const { id } = useParams()
  const toast = useToast()
  const [post, setPost] = useState<Post | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    void api<{ data: Post }>(`/posts/${id}`).then((payload) => {
      setPost(payload.data)
      if (!payload.data.author.is_self) recordDetailView(payload.data.id)
    }).catch((reason) => setError(errText(reason)))
  }, [id])

  return (
    <>
      <Top
        title={post?.author.name || 'پست'}
        back
        action={(
          <button
            className="text-btn"
            type="button"
            onClick={() => void api('/reports', { method: 'POST', body: JSON.stringify({ type: 'post', id: Number(id), reason: 'other' }) })
              .then(() => toast.show('گزارش شما ثبت شد', 'info'))
              .catch((reason) => toast.show(errText(reason), 'error'))}
          >
            گزارش
          </button>
        )}
      />
      <div className="screen-body post-detail-screen">
        {error && <div className="error pad">{error}</div>}
        {post && <InstagramPostDetail post={post} onChange={setPost} onRemove={() => history.back()} />}
      </div>
    </>
  )
}

export function Communities() {
  const [items, setItems] = useState<CommunityCard[]>(() => readCache<CommunityCard[]>(communitiesKey) ?? [])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(() => readCache<CommunityCard[]>(communitiesKey) == null)
  useEffect(() => {
    let gone = false
    api<{ data: CommunityCard[] }>('/communities').then((payload) => {
      if (gone) return
      setItems(payload.data)
      writeCache(communitiesKey, payload.data)
      setError('')
    }).catch((reason) => {
      if (!gone && items.length === 0) setError(errText(reason))
    }).finally(() => {
      if (!gone) setLoading(false)
    })
    return () => { gone = true }
  }, [])
  return (
    <>
      <Top title="انجمن‌ها" />
      <div className="screen-body pad stack">
        {error && <div className="error">{error}</div>}
        {loading && items.length === 0 && <ListSkel rows={5} />}
        {items.map((item, idx) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ ...IOS_GENTLE_SPRING, delay: Math.min(idx * 0.04, 0.24) }}
          >
            <Link to={`/communities/${item.slug}`} className="card stack">
              <div className="community-card-head">
                <div className="row">
                  <span className="community-chip">{item.specialty.slice(0, 2)}</span>
                  <div>
                    <b style={{ display: 'block', fontSize: 15 }}>{item.name}</b>
                    <span className="chip chip-blue" style={{ marginTop: 2 }}>{item.specialty}</span>
                  </div>
                </div>
                {item.following && <span className="chip chip-teal"><Icon name="check" /> عضو</span>}
              </div>
              <p className="muted" style={{ fontSize: 13.5 }}>{item.description}</p>
              <div className="community-meta-row">
                <span><Icon name="users" /> {item.members_count} عضو</span>
                <span><Icon name="chat" /> {item.topics_count} موضوع</span>
              </div>
            </Link>
          </motion.div>
        ))}
      </div>
    </>
  )
}

export function CommunityPage() {
  const { slug } = useParams()
  const { user } = useAuth()
  const toast = useToast()
  const cachedList = readCache<CommunityCard[]>(communitiesKey)
  const cachedCard = cachedList?.find((row) => row.slug === slug) ?? null
  const [card, setCard] = useState<CommunityCard | null>(cachedCard)
  const [topics, setTopics] = useState<Topic[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(!cachedCard)
  const [followBusy, setFollowBusy] = useState(false)

  const load = () => {
    api<{ data: CommunityCard; topics: Topic[] }>(`/communities/${slug}`)
      .then((payload) => { setCard(payload.data); setTopics(payload.topics); setError('') })
      .catch((reason) => setError(errText(reason)))
      .finally(() => setLoading(false))
  }
  useEffect(load, [slug])

  return (
    <>
      <Top title={card?.name || 'انجمن'} back />
      <div className="screen-body pad stack">
        {error && <div className="error">{error}</div>}
        {loading && topics.length === 0 && <ListSkel rows={4} />}
        {card && (
          <div className="card stack">
            <div className="row between">
              <span className="chip chip-blue">{card.specialty}</span>
              <span className="faint">{card.members_count} عضو · {card.topics_count} موضوع</span>
            </div>
            <p style={{ fontSize: 14, lineHeight: 1.75 }}>{card.description}</p>
            <Button
              variant={card.following ? 'ghost' : 'primary'}
              block
              loading={followBusy}
              type="button"
              onClick={() => {
                setFollowBusy(true)
                void api(`/communities/${slug}/follow`, { method: card.following ? 'DELETE' : 'POST' })
                  .then(() => {
                    toast.show(card.following ? 'انجمن آنفالو شد' : 'به انجمن پیوستید', 'info')
                    load()
                  })
                  .finally(() => setFollowBusy(false))
              }}
            >
              {card.following ? 'عضو انجمن هستید' : 'پیوستن به انجمن'}
            </Button>
          </div>
        )}
        <div className="two">
          {(user?.permissions?.ask ?? true) && <Link className="btn btn-ghost" to={`/ask?community=${slug}`}><Icon name="chat" /> پرسیدن سؤال</Link>}
          {user?.permissions?.discussion && <Link className="btn btn-ghost" to={`/discussion?community=${slug}`}><Icon name="users" /> بحث تخصصی</Link>}
        </div>
        {(user?.can_create_case || user?.can_create_poll) && (
          <div className="two">
            {user?.can_create_case && <Link className="btn btn-ghost" to={`/case?community=${slug}`}><Icon name="book" /> طرح کیس</Link>}
            {user?.can_create_poll && <Link className="btn btn-ghost" to={`/poll?community=${slug}`}><Icon name="chart" /> نظرسنجی</Link>}
          </div>
        )}
        {!loading && topics.length === 0 && (
          <Empty icon="book" title="هنوز موضوعی نیست" text="اولین سؤال یا بحث این انجمن را شروع کنید." />
        )}
        {topics.map((topic) => (
          <Link key={topic.id} to={`/topics/${topic.id}`} className="card stack">
            <div className="row between">
              <div className="row">
                <span className={topic.kind === 'case' ? 'chip chip-coral' : topic.kind === 'poll' ? 'chip chip-violet' : topic.kind === 'question' ? 'chip chip-teal' : 'chip chip-blue'}>
                  {topic.kind === 'case' ? 'کیس بالینی' : topic.kind === 'poll' ? 'نظرسنجی' : topic.kind === 'question' ? 'پرسش' : 'بحث'}
                </span>
                {topic.is_demo && <span className="chip">نمونه ساختگی</span>}
                <AudienceBadge labels={topic.audience_labels} />
              </div>
              <span className="faint">{topic.reply_count ?? 0} پاسخ</span>
            </div>
            <b style={{ fontSize: 15 }}>{topic.title}</b>
          </Link>
        ))}
      </div>
    </>
  )
}

export function TopicPage() {
  const { id } = useParams()
  const { user, refresh } = useAuth()
  const toast = useToast()
  const [topic, setTopic] = useState<Topic | null>(null)
  const [replies, setReplies] = useState<Reply[]>([])
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<{ id: number; name: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const replyInputRef = useRef<HTMLTextAreaElement>(null)

  const load = () => {
    api<{ data: Topic; replies: Reply[] }>(`/topics/${id}`)
      .then((payload) => { setTopic(payload.data); setReplies(payload.replies) })
      .catch((reason) => setError(errText(reason)))
  }
  useEffect(load, [id])

  const pickReply = (target: { id: number; name: string }) => {
    setReplyTo(target)
    requestAnimationFrame(() => replyInputRef.current?.focus())
  }

  return (
    <>
      <Top title={topic?.community.name || 'موضوع'} back />
      <div className="screen-body pad stack">
        {error && <div className="error">{error}</div>}
        {topic && (
          <article className="card stack">
            {topic.disclaimer && (
              <div className="banner banner-warn">
                <Icon name="shield" />
                <span>{topic.disclaimer}</span>
              </div>
            )}
            {topic.is_demo && (
              <div className="banner banner-success">
                <Icon name="sparkles" />
                <span>این نمونه ساختگی است و توصیه بالینی واقعی نیست.</span>
              </div>
            )}
            <div className="row between">
              <Person user={topic.author} />
              <Badges user={topic.author} />
            </div>
            <AudienceBadge labels={topic.audience_labels} />
            <h2 style={{ fontSize: 17.5 }}>{topic.title}</h2>
            {topic.body && <p style={{ lineHeight: 1.85, fontSize: 14.2 }}>{topic.body}</p>}
            {topic.poll && (
              <div className="poll">
                {topic.poll.options.map((option) => {
                  const voted = topic.poll?.voted_option_id === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={voted ? 'poll-opt is-voted' : 'poll-opt'}
                      disabled={!user?.can_create_poll}
                      onClick={() => void api(`/topics/${id}/vote`, { method: 'POST', body: JSON.stringify({ option_id: option.id }) })
                        .then(() => {
                          toast.show('رأی شما ثبت شد', 'success')
                          load()
                        })
                        .catch((reason) => toast.show(errText(reason), 'error'))}
                    >
                      <motion.i
                        className="poll-opt-fill"
                        initial={{ width: 0 }}
                        animate={{ width: `${option.percent}%` }}
                        transition={IOS_GENTLE_SPRING}
                      />
                      <span className="poll-opt-inner">
                        <b>{option.label}{voted ? ' ✓' : ''}</b>
                        <em>{option.percent}٪</em>
                      </span>
                    </button>
                  )
                })}
                <span className="faint" style={{ marginTop: 2 }}>مجموع آرا: {topic.poll.total} رأی</span>
              </div>
            )}
          </article>
        )}

        {replies.map((reply) => {
          const thread = { id: reply.id, name: reply.author.name }
          return (
            <div key={reply.id} className="card stack">
              <Person user={reply.author} />
              <p style={{ fontSize: 14, lineHeight: 1.7 }}>{reply.body}</p>
              <div className="topic-reply-actions">
                <button type="button" className="ig-reply-btn" onClick={() => pickReply(thread)}>پاسخ</button>
              </div>
              {reply.replies && reply.replies.length > 0 && (
                <div className="topic-reply-nested stack">
                  {reply.replies.map((child) => (
                    <div key={child.id} className="ig-comment ig-comment--nested">
                      <div className="ig-comment-body">
                        <div className="ig-comment-bubble">
                          <div className="ig-comment-head">
                            <Person user={child.author} />
                          </div>
                          <p className="ig-comment-text">{child.body}</p>
                        </div>
                        <div className="ig-comment-meta">
                          <button type="button" className="ig-reply-btn" onClick={() => pickReply(thread)}>پاسخ</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}

        <form className="card stack" onSubmit={(event) => {
          event.preventDefault()
          if (!text.trim() || busy) return
          setBusy(true)
          void api(`/topics/${id}/replies`, {
            method: 'POST',
            body: JSON.stringify(replyTo ? { body: text.trim(), parent_id: replyTo.id } : { body: text.trim() }),
          })
            .then(() => {
              setText('')
              setReplyTo(null)
              toast.show('پاسخ شما ثبت شد', 'success')
              void refresh()
              load()
            })
            .catch((reason) => setError(errText(reason)))
            .finally(() => setBusy(false))
        }}>
          {replyTo && (
            <div className="ig-reply-strip" style={{ borderRadius: 12 }}>
              <span>پاسخ به <b>{replyTo.name}</b></span>
              <button type="button" className="text-btn" onClick={() => setReplyTo(null)}>انصراف</button>
            </div>
          )}
          <QuotaHint quotaKey="comments" />
          <textarea
            ref={replyInputRef}
            className="textarea"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={replyTo ? `پاسخ به ${replyTo.name}...` : 'دیدگاه تخصصی خود را بنویسید...'}
          />
          <Button variant="primary" block loading={busy} disabled={!text.trim()} type="submit">ارسال پاسخ</Button>
        </form>
      </div>
    </>
  )
}

export function CasePage() {
  return <TopicForm kind="case" title="طرح کیس ناشناس" />
}

export function PollPage() {
  return <TopicForm kind="poll" title="نظرسنجی تخصصی" />
}

export function AskPage() {
  return <TopicForm kind="question" title="پرسش در انجمن" />
}

export function DiscussionPage() {
  return <TopicForm kind="discussion" title="بحث تخصصی" />
}

type TopicKind = 'case' | 'poll' | 'question' | 'discussion'

const topicKindMeta: Record<TopicKind, { submit: string; titlePlaceholder: string; bodyLabel: string; bodyPlaceholder: string; success: string }> = {
  case: {
    submit: 'انتشار کیس',
    titlePlaceholder: 'مثلاً بیمار ۵۴ ساله با درد قفسه سینه',
    bodyLabel: 'شرح بالینی بدون شناسه',
    bodyPlaceholder: 'یافته‌ها، علائم و سؤال بالینی بدون هیچ اطلاعات هویتی...',
    success: 'کیس بالینی منتشر شد',
  },
  poll: {
    submit: 'انتشار نظرسنجی',
    titlePlaceholder: 'پرسش نظرسنجی تخصصی',
    bodyLabel: 'توضیح تکمیلی',
    bodyPlaceholder: 'زمینه و جزئیات نظرسنجی...',
    success: 'نظرسنجی منتشر شد',
  },
  question: {
    submit: 'انتشار سؤال',
    titlePlaceholder: 'سؤال خود را کوتاه بنویسید',
    bodyLabel: 'توضیح سؤال',
    bodyPlaceholder: 'جزئیات سؤال خود را بنویسید...',
    success: 'سؤال شما در انجمن منتشر شد',
  },
  discussion: {
    submit: 'انتشار بحث',
    titlePlaceholder: 'عنوان بحث تخصصی',
    bodyLabel: 'متن بحث',
    bodyPlaceholder: 'نکته یا موضوع علمی برای گفت‌وگو با همکاران...',
    success: 'بحث شما در انجمن منتشر شد',
  },
}

function TopicForm({ kind, title }: { kind: TopicKind; title: string }) {
  const navigate = useNavigate()
  const { user, refresh } = useAuth()
  const toast = useToast()
  const params = new URLSearchParams(window.location.search)
  const [slug, setSlug] = useState(params.get('community') || '')
  const [communities, setCommunities] = useState<CommunityCard[]>([])
  const [options, setOptions] = useState(['', ''])
  const [topicTitle, setTopicTitle] = useState('')
  const [topicBody, setTopicBody] = useState('')
  const [anonymous, setAnonymous] = useState(true)
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false)
  const [audience, setAudience] = useState<string[]>(() => (user?.audience_groups ?? []).map((group) => group.key))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const meta = topicKindMeta[kind]
  const canPickAudience = user?.permissions?.audience && (user?.audience_groups?.length ?? 0) > 0
  const audienceGroups = user?.audience_groups ?? []
  const audienceAll = audienceGroups.length > 0 && audienceGroups.every((group) => audience.includes(group.key))

  useEffect(() => {
    api<{ data: CommunityCard[] }>('/communities').then((payload) => {
      setCommunities(payload.data)
      setSlug((current) => current || payload.data[0]?.slug || '')
    }).catch(() => undefined)
  }, [])

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean)
    if (kind === 'poll' && cleanOptions.length < 2) {
      setError('حداقل دو گزینه برای نظرسنجی وارد کنید.')
      return
    }
    if (!slug) {
      setError('انجمن را انتخاب کنید.')
      return
    }
    setBusy(true)
    setError('')
    const payload = {
      kind,
      title: topicTitle.trim(),
      body: topicBody.trim(),
      anonymous: kind === 'case' ? anonymous : false,
      disclaimer_accepted: disclaimerAccepted,
      options: kind === 'poll' ? cleanOptions : undefined,
      audience: canPickAudience && !audienceAll ? audience : undefined,
    }
    void api<{ data: Topic }>(`/communities/${slug}/topics`, { method: 'POST', body: JSON.stringify(payload) })
      .then((created) => {
        void refresh()
        toast.show(meta.success, 'success')
        navigate(`/topics/${created.data.id}`)
      })
      .catch((reason) => setError(errText(reason)))
      .finally(() => setBusy(false))
  }

  return (
    <>
      <Top title={title} back />
      <form id="topic-form" className="screen-body pad stack" onSubmit={submit}>
        <div className="banner banner-warn">
          <Icon name="shield" />
          <span>اطلاعات هویتی بیمار، چهره، کد ملی و شماره تماس را ننویسید. این فضا جایگزین ویزیت نیست.</span>
        </div>
        <QuotaHint quotaKey="topics" />

        <div className="card stack">
          <Field label="انجمن تخصصی" htmlFor="topic-community">
            <GlassSelect
              id="topic-community"
              value={slug}
              onChange={setSlug}
              placeholder="انتخاب انجمن..."
              options={communities.map((item) => ({ value: item.slug, label: item.name }))}
            />
          </Field>

          <Field label="عنوان" htmlFor="topic-title">
            <input
              id="topic-title"
              className="input"
              value={topicTitle}
              onChange={(e) => setTopicTitle(e.target.value)}
              placeholder={meta.titlePlaceholder}
              required
            />
          </Field>

          <Field label={meta.bodyLabel} htmlFor="topic-body">
            <textarea
              id="topic-body"
              className="textarea"
              value={topicBody}
              onChange={(e) => setTopicBody(e.target.value)}
              placeholder={meta.bodyPlaceholder}
              required
            />
          </Field>
        </div>

        {canPickAudience && (
          <div className="card">
            <AudiencePicker groups={audienceGroups} value={audience} onChange={setAudience} />
          </div>
        )}

        {kind === 'poll' && (
          <div className="card stack">
            <div className="row between">
              <b style={{ fontSize: 14 }}>گزینه‌های نظرسنجی</b>
              <span className="faint">{options.length} از ۶</span>
            </div>
            <AnimatePresence initial={false}>
              {options.map((option, index) => (
                <motion.div
                  key={index}
                  className="poll-option-row"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18 }}
                >
                  <input
                    className="input"
                    value={option}
                    placeholder={`گزینه ${index + 1}`}
                    required={index < 2}
                    onChange={(event) => setOptions((list) => list.map((item, i) => (i === index ? event.target.value : item)))}
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      className="poll-option-remove"
                      aria-label={`حذف گزینه ${index + 1}`}
                      onClick={() => setOptions((list) => list.filter((_, i) => i !== index))}
                    >
                      <Icon name="trash" />
                    </button>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
            {options.length < 6 && (
              <Button variant="ghost" block type="button" onClick={() => setOptions((list) => [...list, ''])}>
                <Icon name="plus" /> افزودن گزینه جدید
              </Button>
            )}
          </div>
        )}

        <div className="stack">
          {kind === 'case' && (
            <label className="check">
              <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
              <span>انتشار بدون نام (نام شما نمایش داده نمی‌شود)</span>
            </label>
          )}
          {(kind === 'case' || kind === 'poll') && (
            <label className="check">
              <input type="checkbox" checked={disclaimerAccepted} onChange={(e) => setDisclaimerAccepted(e.target.checked)} required />
              <span>می‌دانم این محتوا توصیه درمانی یا اجماع علمی نیست.</span>
            </label>
          )}
        </div>

        {error && <div className="error">{error}</div>}
      </form>
      <div className="sticky-submit-bar">
        <Button variant="primary" block loading={busy} type="submit" form="topic-form">
          <Icon name="send" /> {meta.submit}
        </Button>
      </div>
    </>
  )
}
