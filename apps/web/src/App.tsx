import type { ReactNode } from 'react'
import { useState } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { motion } from 'motion/react'
import { useAuth } from './auth'
import { LiquidGlassDefs, LiquidGlassSurface } from './glass'
import { IOS_EASE, IOS_SPRING } from './motion'
import { UpgradeSheet } from './pro'
import { Sheet, Skel } from './ui'
import { Icon } from './icons'
import {
  Apply, Bookmarks, Employer, Jobs, JobPage, Join, Login, Notifications, Otp, Pending, Settings,
} from './screens/account'
import { AskPage, CasePage, Communities, CommunityPage, Compose, DiscussionPage, Home, PollPage, PostPage, TopicPage } from './screens/social'
import { InsightsPage, PostInsightsPage } from './screens/insights'
import { Chat, DoctorPage, EditProfile, Explore, Messages, Profile } from './screens/talk'

function Guest({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <Skel />
  if (!user) return children
  if (user.account_status !== 'verified') return <Navigate to={user.role ? '/pending' : '/join'} replace />
  return <Navigate to={user.role === 'employer' ? '/employer' : '/'} replace />
}

function RequireAuth() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Skel />
  if (!user) return <Navigate to="/login" replace />
  if (user.account_status !== 'verified') {
    const allowed = location.pathname === '/join' || location.pathname === '/pending'
    if (!allowed) return <Navigate to={user.role ? '/pending' : '/join'} replace />
  } else if (user.role === 'employer' && location.pathname !== '/employer') {
    return <Navigate to="/employer" replace />
  } else if (user.permissions) {
    const permissions = user.permissions
    const path = location.pathname
    const forbidden =
      (path === '/compose' && !permissions.post) ||
      (path === '/case' && !permissions.case) ||
      (path === '/poll' && !permissions.poll) ||
      (path === '/discussion' && !permissions.discussion) ||
      (path === '/ask' && !permissions.ask) ||
      (path.startsWith('/messages') && !permissions.message) ||
      (path.startsWith('/jobs') && !permissions.jobs) ||
      (path.startsWith('/insights') && !permissions.insights)
    if (forbidden) return <Navigate to="/" replace />
  }
  return <Outlet />
}

function Shell() {
  const location = useLocation()
  const navType = useNavigationType()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [sheet, setSheet] = useState(false)
  const permissions = user?.permissions
  const canJobs = permissions?.jobs ?? true
  const mainPaths = canJobs
    ? ['/', '/communities', '/jobs', '/profile']
    : ['/', '/communities', '/explore', '/profile']
  const showTabs = user?.account_status === 'verified' && user.role !== 'employer' && mainPaths.includes(location.pathname)
  const isMainTab = mainPaths.includes(location.pathname)
  const offset = navType === 'POP' ? 24 : -24
  const askOnly = permissions != null && permissions.ask && !permissions.post && !permissions.case && !permissions.poll && !permissions.discussion

  return (
    <div className="app-root">
      <LiquidGlassDefs />
      <div className="app-column">
        <motion.div
          key={location.pathname}
          className="screen is-active"
          data-tabbar={showTabs ? 'on' : 'off'}
          initial={isMainTab ? { opacity: 0, scale: 0.986 } : { opacity: 0, x: offset, scale: 0.988 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          transition={{ duration: isMainTab ? 0.22 : 0.3, ease: IOS_EASE }}
        >
          <Outlet />
        </motion.div>

        {showTabs && (
          <LiquidGlassSurface
            as="nav"
            variant="pill"
            className="tabbar"
            radius={26}
            bezel={20}
            scale={-28}
            blur={18}
            ariaLabel="منوی اصلی"
          >
            <Tab to="/" icon="home" label="خانه" />
            <Tab to="/communities" icon="users" label="انجمن" />
            <motion.button
              whileTap={{ scale: 0.88 }}
              transition={IOS_SPRING}
              className="tab tab-create"
              type="button"
              onClick={() => {
                if (askOnly) {
                  navigate('/ask')
                } else {
                  setSheet(true)
                }
              }}
            >
              <span className="create-btn"><Icon name="plus" />{askOnly ? 'سؤال' : 'انتشار'}</span>
            </motion.button>
            {canJobs
              ? <Tab to="/jobs" icon="briefcase" label="فرصت‌ها" />
              : <Tab to="/explore" icon="explore" label="اکسپلور" />}
            <Tab to="/profile" icon="user" label="پروفایل" />
          </LiquidGlassSurface>
        )}

        <Sheet open={sheet} onClose={() => setSheet(false)}>
          <h2>انتشار محتوای جدید</h2>
          {(permissions?.post ?? true) && (
            <Link className="sheet-item" to="/compose" onClick={() => setSheet(false)}>
              <span className="sheet-item-icon tone-cobalt"><Icon name="edit" /></span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>پست اجتماعی</div>
                <div className="muted" style={{ fontSize: 12 }}>متن، تصویر، تجربه روزمره یا لینک مقاله</div>
              </div>
            </Link>
          )}
          {(permissions?.ask ?? true) && (
            <Link className="sheet-item" to="/ask" onClick={() => setSheet(false)}>
              <span className="sheet-item-icon tone-teal"><Icon name="chat" /></span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>پرسش در انجمن</div>
                <div className="muted" style={{ fontSize: 12 }}>سؤال خود را از جامعه بپرسید</div>
              </div>
            </Link>
          )}
          {permissions?.discussion && (
            <Link className="sheet-item" to="/discussion" onClick={() => setSheet(false)}>
              <span className="sheet-item-icon tone-violet"><Icon name="users" /></span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>بحث تخصصی</div>
                <div className="muted" style={{ fontSize: 12 }}>گفت‌وگوی تخصصی با همکاران در انجمن</div>
              </div>
            </Link>
          )}
          {(permissions?.case ?? user?.can_create_case) && (
            <Link className="sheet-item" to="/case" onClick={() => setSheet(false)}>
              <span className="sheet-item-icon tone-coral"><Icon name="book" /></span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>طرح کیس ناشناس</div>
                <div className="muted" style={{ fontSize: 12 }}>مشورت همکاران بدون افشای مشخصات بیمار</div>
              </div>
            </Link>
          )}
          {(permissions?.poll ?? user?.can_create_poll) && (
            <Link className="sheet-item" to="/poll" onClick={() => setSheet(false)}>
              <span className="sheet-item-icon tone-amber"><Icon name="chart" /></span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>نظرسنجی تخصصی</div>
                <div className="muted" style={{ fontSize: 12 }}>سنجش دیدگاه کادر درمان در انجمن</div>
              </div>
            </Link>
          )}
        </Sheet>
        <UpgradeSheet />
      </div>
    </div>
  )
}

function Tab({ to, icon, label }: { to: string; icon: string; label: string }) {
  const location = useLocation()
  const active = location.pathname === to
  return (
    <Link to={to} className={active ? 'tab is-active' : 'tab'}>
      {active && (
        <motion.span
          layoutId="tab-pill"
          className="tab-active-pill lg-nested-pill"
          transition={IOS_SPRING}
        >
          <span className="lg-nested-pill__refract" aria-hidden="true" />
          <span className="lg-nested-pill__tint" aria-hidden="true" />
          <span className="lg-nested-pill__specular" aria-hidden="true" />
        </motion.span>
      )}
      <Icon name={icon} filled={active} />
      <span>{label}</span>
    </Link>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path="/login" element={<Guest><Login /></Guest>} />
        <Route path="/otp" element={<Guest><Otp /></Guest>} />
        <Route element={<RequireAuth />}>
          <Route path="/" element={<Home />} />
          <Route path="/join" element={<Join />} />
          <Route path="/pending" element={<Pending />} />
          <Route path="/compose" element={<Compose />} />
          <Route path="/posts/:id" element={<PostPage />} />
          <Route path="/communities" element={<Communities />} />
          <Route path="/communities/:slug" element={<CommunityPage />} />
          <Route path="/topics/:id" element={<TopicPage />} />
          <Route path="/case" element={<CasePage />} />
          <Route path="/poll" element={<PollPage />} />
          <Route path="/ask" element={<AskPage />} />
          <Route path="/discussion" element={<DiscussionPage />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/messages/:id" element={<Chat />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/profile/edit" element={<EditProfile />} />
          <Route path="/doctors/:slug" element={<DoctorPage />} />
          <Route path="/explore" element={<Explore />} />
          <Route path="/search" element={<Navigate to="/explore" replace />} />
          <Route path="/jobs" element={<Jobs />} />
          <Route path="/jobs/:id" element={<JobPage />} />
          <Route path="/jobs/:id/apply" element={<Apply />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/insights" element={<InsightsPage />} />
          <Route path="/insights/posts/:id" element={<PostInsightsPage />} />
          <Route path="/bookmarks" element={<Bookmarks />} />
          <Route path="/employer" element={<Employer />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
