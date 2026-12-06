import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useDragControls } from 'motion/react'
import { api, when } from './api'
import { useAuth } from './auth'
import { LiquidGlassSurface } from './glass'
import { useImpression, type ImpressionSource } from './impressions'
import { IOS_GENTLE_SPRING, IOS_SHEET_SPRING, IOS_SPRING } from './motion'
import { QuotaHint } from './pro'
import type { Comment, Post } from './types'
import { Avatar, ListSkel, MediaCarousel, MentionBox, MentionText, Person, PostOwnerActions, VerifiedSeal, postCover, PostCard, errText, useToast } from './ui'
import { Icon } from './icons'

const faCount = new Intl.NumberFormat('fa-IR')

type ReplyTarget = { id: number; name: string }

function authorLink(user: Comment['author']): string | null {
  if (user.anonymous || !user.slug) return null
  return user.is_self ? '/profile' : `/doctors/${user.slug}`
}

function IgCommentBlock({
  comment,
  onReplyToThread,
}: {
  comment: Comment
  onReplyToThread: (target: ReplyTarget) => void
}) {
  const thread = { id: comment.id, name: comment.author.name }
  const href = authorLink(comment.author)
  return (
    <motion.article
      className="ig-comment"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={IOS_GENTLE_SPRING}
    >
      <Avatar user={comment.author} small />
      <div className="ig-comment-body">
        <div className="ig-comment-bubble">
          <div className="ig-comment-head">
            {href
              ? <Link className="ig-comment-author" to={href}>{comment.author.name}</Link>
              : <span className="ig-comment-author">{comment.author.name}</span>}
            <VerifiedSeal user={comment.author} />
          </div>
          <p className="ig-comment-text"><MentionText text={comment.body} /></p>
        </div>
        <div className="ig-comment-meta">
          {comment.created_at && <time>{when(comment.created_at)}</time>}
          <button type="button" className="ig-reply-btn" onClick={() => onReplyToThread(thread)}>پاسخ</button>
        </div>
        {comment.replies?.map((reply) => {
          const replyHref = authorLink(reply.author)
          return (
            <article key={reply.id} className="ig-comment ig-comment--nested">
              <Avatar user={reply.author} small />
              <div className="ig-comment-body">
                <div className="ig-comment-bubble">
                  <div className="ig-comment-head">
                    {replyHref
                      ? <Link className="ig-comment-author" to={replyHref}>{reply.author.name}</Link>
                      : <span className="ig-comment-author">{reply.author.name}</span>}
                    <VerifiedSeal user={reply.author} />
                  </div>
                  <p className="ig-comment-text"><MentionText text={reply.body} /></p>
                </div>
                <div className="ig-comment-meta">
                  {reply.created_at && <time>{when(reply.created_at)}</time>}
                  <button type="button" className="ig-reply-btn" onClick={() => onReplyToThread(thread)}>پاسخ</button>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </motion.article>
  )
}

export function CommentSheet({
  postId,
  open,
  onClose,
  onChange,
}: {
  postId: number | null
  open: boolean
  onClose: () => void
  onChange?: (post: Post) => void
}) {
  const { user, refresh } = useAuth()
  const toast = useToast()
  const [post, setPost] = useState<Post | null>(null)
  const [loading, setLoading] = useState(false)
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const dragControls = useDragControls()

  useEffect(() => {
    if (!open || !postId) return
    setLoading(true)
    setError('')
    setReplyTo(null)
    void api<{ data: Post }>(`/posts/${postId}`)
      .then((payload) => setPost(payload.data))
      .catch((reason) => setError(errText(reason)))
      .finally(() => setLoading(false))
  }, [open, postId])

  const reload = () => {
    if (!postId) return
    void api<{ data: Post }>(`/posts/${postId}`).then((payload) => {
      setPost(payload.data)
      onChange?.(payload.data)
    })
  }

  const pickReply = (target: ReplyTarget) => {
    setReplyTo(target)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="comment-sheet-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          role="presentation"
        >
          <motion.div
            className="sheet-motion"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={IOS_SHEET_SPRING}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 280 }}
            dragElastic={{ top: 0, bottom: 0.35 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 85 || info.velocity.y > 420) onClose()
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <LiquidGlassSurface variant="sheet" className="comment-sheet" radius={28} bezel={20} scale={-22} blur={22}>
              <div
                className="comment-sheet-handle-zone"
                onPointerDown={(event) => dragControls.start(event)}
                aria-hidden="true"
              >
                <span className="comment-sheet-handle" />
              </div>
              <header className="comment-sheet-head">
                <div className="comment-sheet-title">
                  <h2>نظرات</h2>
                  {post && post.comments_count > 0 && <span className="chip chip-blue">{faCount.format(post.comments_count)}</span>}
                </div>
                <button className="icon-btn" type="button" aria-label="بستن" onClick={onClose}><Icon name="close" /></button>
              </header>
              <div className="comment-sheet-body">
                {error && <div className="error" style={{ marginBottom: 10 }}>{error}</div>}
                {loading && !post && <ListSkel rows={4} />}
                {post?.comments?.map((comment) => (
                  <IgCommentBlock key={comment.id} comment={comment} onReplyToThread={pickReply} />
                ))}
                {!loading && post && (post.comments?.length ?? 0) === 0 && (
                  <div className="ig-post-empty">هنوز نظری ثبت نشده است — اولین نفر باشید.</div>
                )}
              </div>
              <form
                className="comment-sheet-compose"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (!postId || !text.trim() || busy) return
                  setBusy(true)
                  setError('')
                  void api(`/posts/${postId}/comments`, {
                    method: 'POST',
                    body: JSON.stringify(replyTo ? { body: text.trim(), parent_id: replyTo.id } : { body: text.trim() }),
                  })
                    .then(() => {
                      setText('')
                      setReplyTo(null)
                      reload()
                      void refresh()
                      toast.show('نظر شما ثبت شد', 'success')
                    })
                    .catch((reason) => setError(errText(reason)))
                    .finally(() => setBusy(false))
                }}
              >
                <AnimatePresence initial={false}>
                  {replyTo && (
                    <motion.div
                      className="ig-reply-strip"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={IOS_SPRING}
                      style={{ overflow: 'hidden' }}
                    >
                      <span>پاسخ به <b>{replyTo.name}</b></span>
                      <button type="button" className="text-btn" onClick={() => setReplyTo(null)}>انصراف</button>
                    </motion.div>
                  )}
                </AnimatePresence>
                <div style={{ padding: '6px 14px 0' }}><QuotaHint quotaKey="comments" /></div>
                <div className="ig-compose-row">
                  {user && <Avatar user={user} small />}
                  <div className="ig-compose-pill">
                    <MentionBox
                      inputRef={inputRef}
                      className="ig-compose-input"
                      value={text}
                      onChange={setText}
                      placeholder={replyTo ? `پاسخ به ${replyTo.name}...` : 'نظر خود را بنویسید... (@ منشن)'}
                    />
                    <button className="ig-compose-send" type="submit" disabled={busy || !text.trim()} aria-label="ارسال نظر">
                      <Icon name="send" />
                    </button>
                  </div>
                </div>
              </form>
            </LiquidGlassSurface>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function CommentRow({ comment }: { comment: Comment }) {
  return <IgCommentBlock comment={comment} onReplyToThread={() => undefined} />
}

function IgPostToolbar({
  post,
  saved,
  onSave,
  onLike,
  onRepost,
}: {
  post: Post
  saved: boolean
  onSave: () => void
  onLike: () => void
  onRepost: () => void
}) {
  return (
    <section className="ig-post-toolbar">
      <div className="ig-post-actions">
        <motion.button whileTap={{ scale: 0.88 }} transition={IOS_SPRING} className={post.reacted ? 'ig-act like is-on' : 'ig-act like'} type="button" onClick={onLike} aria-pressed={post.reacted}>
          <Icon name="heart" filled={post.reacted} />
          {post.reactions_count > 0 && <span>{faCount.format(post.reactions_count)}</span>}
        </motion.button>
        <motion.button whileTap={{ scale: 0.88 }} transition={IOS_SPRING} className="ig-act" type="button" onClick={() => document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth' })} aria-label="نظرات">
          <Icon name="comment" filled={false} />
          {post.comments_count > 0 && <span>{faCount.format(post.comments_count)}</span>}
        </motion.button>
        <motion.button whileTap={{ scale: 0.88 }} transition={IOS_SPRING} className={post.reposted ? 'ig-act repost is-on' : 'ig-act repost'} type="button" onClick={onRepost} aria-label="بازنشر" aria-pressed={post.reposted}>
          <Icon name="repost" />
          {post.reposts_count > 0 && <span>{faCount.format(post.reposts_count)}</span>}
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.88 }}
          transition={IOS_SPRING}
          className={saved ? 'ig-act bookmark is-on' : 'ig-act bookmark'}
          type="button"
          aria-label="ذخیره"
          aria-pressed={saved}
          onClick={onSave}
        >
          <Icon name="bookmark" filled={saved} />
        </motion.button>
      </div>
      {post.body && (
        <p className="ig-post-caption">
          <b>{post.author.name}</b> <MentionText text={post.body} />
        </p>
      )}
      {post.created_at && <time className="ig-post-time">{when(post.created_at)}</time>}
    </section>
  )
}

export function InstagramPostDetail({
  post,
  onChange,
  onRemove,
}: {
  post: Post
  onChange: (post: Post) => void
  onRemove?: () => void
}) {
  const { user, refresh } = useAuth()
  const toast = useToast()
  const [saved, setSaved] = useState(post.bookmarked)
  useEffect(() => { setSaved(post.bookmarked) }, [post.bookmarked, post.id])
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const hasMedia = post.media.length > 0 || !!postCover(post)

  const reload = () => {
    void api<{ data: Post }>(`/posts/${post.id}`).then((payload) => onChange(payload.data)).catch((reason) => setError(errText(reason)))
  }

  const toggleLike = () => {
    void api<{ data: Post }>(`/posts/${post.id}/reactions`, { method: post.reacted ? 'DELETE' : 'POST' })
      .then((payload) => onChange(payload.data))
      .catch((reason) => toast.show(errText(reason), 'error'))
  }

  const repost = () => {
    const undo = post.reposted
    void api<{ data: Post }>(`/posts/${post.id}/repost`, { method: undo ? 'DELETE' : 'POST', body: undo ? undefined : JSON.stringify({}) })
      .then((payload) => {
        onChange({ ...post, reposts_count: payload.data.reposts_count, reposted: payload.data.reposted })
        toast.show(undo ? 'بازنشر لغو شد' : 'بازنشر شد', undo ? 'info' : 'success')
      })
      .catch((reason) => toast.show(errText(reason), 'error'))
  }

  const save = () => {
    const next = !saved
    setSaved(next)
    void api(`/posts/${post.id}/bookmark`, { method: saved ? 'DELETE' : 'POST' })
      .then(() => {
        onChange({ ...post, bookmarked: next })
        toast.show(next ? 'ذخیره شد' : 'از ذخیره‌شده‌ها برداشته شد', 'info')
      })
      .catch((reason) => {
        setSaved(!next)
        toast.show(errText(reason), 'error')
      })
  }

  const pickReply = (target: ReplyTarget) => {
    setReplyTo(target)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  return (
    <article className="ig-post" aria-label="جزئیات پست">
      <div className="ig-post-scroll">
        <header className="ig-author">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <Person user={post.author} />
            <VerifiedSeal user={post.author} />
          </div>
          <PostOwnerActions post={post} onChange={onChange} onRemove={onRemove} />
        </header>
        {hasMedia && <MediaCarousel post={post} className="ig-post-media" />}
        <IgPostToolbar post={post} saved={saved} onSave={save} onLike={toggleLike} onRepost={repost} />
        <div className="ig-post-feed" id="comments">
          {post.comments_count > 0 && (
            <p className="ig-post-count">{faCount.format(post.comments_count)} نظر</p>
          )}
          {post.comments?.map((comment) => (
            <IgCommentBlock key={comment.id} comment={comment} onReplyToThread={pickReply} />
          ))}
          {(post.comments?.length ?? 0) === 0 && (
            <div className="ig-post-empty">هنوز نظری نیست — اولین نفر باشید.</div>
          )}
        </div>
      </div>
      {replyTo && (
        <div className="ig-reply-strip">
          <span>پاسخ به <b>{replyTo.name}</b></span>
          <button type="button" className="text-btn" onClick={() => setReplyTo(null)} aria-label="لغو پاسخ">انصراف</button>
        </div>
      )}
      <form
        className="ig-compose"
        onSubmit={(event) => {
          event.preventDefault()
          if (!text.trim() || busy) return
          setBusy(true)
          setError('')
          void api(`/posts/${post.id}/comments`, {
            method: 'POST',
            body: JSON.stringify(replyTo ? { body: text.trim(), parent_id: replyTo.id } : { body: text.trim() }),
          })
            .then(() => {
              setText('')
              setReplyTo(null)
              reload()
              void refresh()
              toast.show('نظر شما ثبت شد', 'success')
            })
            .catch((reason) => setError(errText(reason)))
            .finally(() => setBusy(false))
        }}
      >
        {error && <div className="error ig-compose-error">{error}</div>}
        <div style={{ marginBottom: 6 }}><QuotaHint quotaKey="comments" /></div>
        <div className="ig-compose-row">
          {user && <Avatar user={user} small />}
          <div className="ig-compose-pill">
            <MentionBox
              inputRef={inputRef}
              className="ig-compose-input"
              value={text}
              onChange={setText}
              placeholder={replyTo ? `پاسخ به ${replyTo.name}...` : 'افزودن نظر... برای منشن @ بنویسید'}
            />
            <button className="ig-compose-send" type="submit" disabled={busy || !text.trim()} aria-label="ارسال نظر">
              <Icon name="send" />
            </button>
          </div>
        </div>
      </form>
    </article>
  )
}

function PostGridCell({
  post,
  index,
  tallClass,
  impressionSource,
  onOpen,
}: {
  post: Post
  index: number
  tallClass: string
  impressionSource?: ImpressionSource
  onOpen?: (post: Post, index: number) => void
}) {
  const impressionRef = useImpression(
    post.id,
    impressionSource ?? 'profile',
    Boolean(impressionSource) && !post.author.is_self,
  )
  const cover = postCover(post, 480)
  const label = post.body?.slice(0, 72) || post.link_title || 'پست'
  const inner = (
    <>
      {cover
        ? <img src={cover} alt="" loading="lazy" decoding="async" />
        : (
          <span className="post-grid-text">
            <span className="post-grid-text-quote">{label}</span>
            <span className="post-grid-text-meta">{post.author.specialty_title || post.author.name}</span>
          </span>
        )}
      {post.media.length > 1 && <span className="post-grid-stack" aria-hidden="true">❐</span>}
      {post.type === 'repost' && <span className="post-grid-badge" aria-hidden="true"><Icon name="repost" /></span>}
      {post.media[0]?.kind === 'video' && <span className="post-grid-badge video" aria-hidden="true">▶</span>}
    </>
  )
  return onOpen
    ? (
      <button ref={impressionRef} className={`post-grid-cell${tallClass}`} type="button" onClick={() => onOpen(post, index)} role="listitem">
        {inner}
      </button>
    )
    : (
      <Link ref={impressionRef} className={`post-grid-cell${tallClass}`} to={`/posts/${post.id}`} role="listitem">
        {inner}
      </Link>
    )
}

export function PostGrid({
  posts,
  aspect = 'portrait',
  variant = 'default',
  impressionSource,
  onOpen,
}: {
  posts: Post[]
  aspect?: 'square' | 'portrait'
  variant?: 'default' | 'explore'
  impressionSource?: ImpressionSource
  onOpen?: (post: Post, index: number) => void
}) {
  if (posts.length === 0) return null
  const cls = variant === 'explore' ? 'post-grid post-grid--explore' : `post-grid post-grid--${aspect}`
  return (
    <div className={cls} role="list">
      {posts.map((post, index) => {
        const blockIdx = Math.floor(index / 5)
        const tallClass = variant === 'explore' && index % 5 === 0
          ? (blockIdx % 2 === 0 ? ' is-tall-right' : ' is-tall-left')
          : ''
        return (
          <PostGridCell
            key={post.id}
            post={post}
            index={index}
            tallClass={tallClass}
            impressionSource={impressionSource}
            onOpen={onOpen}
          />
        )
      })}
    </div>
  )
}

export function PostViewer({
  posts,
  startIndex,
  onClose,
}: {
  posts: Post[]
  startIndex: number
  onClose: () => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [commentId, setCommentId] = useState<number | null>(null)
  const [items, setItems] = useState(posts)

  useEffect(() => {
    setItems(posts)
  }, [posts])

  useEffect(() => {
    const node = trackRef.current
    if (!node) return
    const slide = node.children[startIndex] as HTMLElement | undefined
    slide?.scrollIntoView({ block: 'start' })
  }, [startIndex])

  return (
    <div className="post-viewer">
      <header className="post-viewer-head">
        <button className="icon-btn" type="button" aria-label="بستن" onClick={onClose}><Icon name="back" /></button>
        <span style={{ fontWeight: 700 }}>اکسپلور</span>
      </header>
      <div ref={trackRef} className="post-viewer-scroll">
        {items.map((post) => (
          <section key={post.id} className="post-viewer-slide">
            <PostCard
              post={post}
              variant="featured"
              impressionSource="explore"
              onComment={() => setCommentId(post.id)}
              onChange={(next) => setItems((rows) => rows.map((row) => (row.id === next.id ? next : row)))}
            />
          </section>
        ))}
      </div>
      <CommentSheet
        postId={commentId}
        open={commentId != null}
        onClose={() => setCommentId(null)}
        onChange={(next) => setItems((rows) => rows.map((row) => (row.id === next.id ? next : row)))}
      />
    </div>
  )
}

export type ComposeSlide = { id: string; file: File; preview: string }

export function ComposeMediaField({
  slides,
  coverIndex,
  onSlides,
  onCover,
}: {
  slides: ComposeSlide[]
  coverIndex: number
  onSlides: (rows: ComposeSlide[]) => void
  onCover: (index: number) => void
}) {
  const addFiles = (list: FileList | null) => {
    if (!list) return
    const next = [...slides]
    for (const file of Array.from(list)) {
      next.push({ id: `${Date.now()}-${Math.random()}-${file.name}`, file, preview: URL.createObjectURL(file) })
    }
    onSlides(next.slice(0, 6))
  }

  const remove = (id: string) => {
    const idx = slides.findIndex((item) => item.id === id)
    const row = slides[idx]
    if (row) URL.revokeObjectURL(row.preview)
    const next = slides.filter((item) => item.id !== id)
    onSlides(next)
    if (coverIndex >= next.length) onCover(Math.max(0, next.length - 1))
  }

  const active = slides[coverIndex] ?? slides[0]
  const fileInput = (
    <input hidden type="file" accept="image/*,video/mp4,video/webm" multiple onChange={(event) => { addFiles(event.target.files); event.currentTarget.value = '' }} />
  )

  return (
    <div className="compose-picker">
      {active ? (
        <motion.div
          key={active.id}
          className="compose-stage"
          initial={{ opacity: 0.6, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.2 }}
        >
          {active.file.type.startsWith('video')
            ? <video src={active.preview} controls playsInline />
            : <img src={active.preview} alt="" />}
        </motion.div>
      ) : (
        <label className="compose-stage compose-stage-empty">
          <span className="compose-stage-empty-icon"><Icon name="image" /></span>
          <strong>افزودن تصویر یا ویدیو</strong>
          <span>تا ۶ فایل رسانه — اسلاید انتخابی کاور فید خواهد بود</span>
          {fileInput}
        </label>
      )}
      {slides.length > 0 && (
        <div className="compose-film">
          <AnimatePresence>
            {slides.map((slide, index) => (
              <motion.button
                key={slide.id}
                type="button"
                layout
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className={index === coverIndex ? 'compose-thumb is-cover' : 'compose-thumb'}
                onClick={() => onCover(index)}
              >
                <img src={slide.preview} alt="" />
                {index === coverIndex && <span className="cover-tag">کاور</span>}
                <span
                  className="remove"
                  role="button"
                  tabIndex={-1}
                  aria-label="حذف فایل"
                  onClick={(event) => { event.stopPropagation(); remove(slide.id) }}
                >
                  ×
                </span>
              </motion.button>
            ))}
          </AnimatePresence>
          {slides.length < 6 && (
            <label className="compose-add-tile" aria-label="افزودن فایل بیشتر">
              +
              {fileInput}
            </label>
          )}
        </div>
      )}
    </div>
  )
}
