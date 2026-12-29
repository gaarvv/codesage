import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import Shell from './components/Shell.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import Home from './pages/Home.jsx'
import MapPage from './pages/MapPage.jsx'
import Logbook from './pages/Logbook.jsx'
import Depot from './pages/Depot.jsx'
import NotFound from './pages/NotFound.jsx'
import Privacy from './pages/Privacy.jsx'

// These carry the code editor, so they load only when needed.
const Play = lazy(() => import('./pages/Play.jsx'))
const Build = lazy(() => import('./pages/Build.jsx'))
const Test = lazy(() => import('./pages/Test.jsx'))
const Project = lazy(() => import('./pages/Project.jsx'))
const ErrorBook = lazy(() => import('./pages/ErrorBook.jsx'))
const Sandbox = lazy(() => import('./pages/Sandbox.jsx'))
const Profile = lazy(() => import('./pages/Profile.jsx'))
const Arcade = lazy(() => import('./pages/Arcade.jsx'))
const Rush = lazy(() => import('./pages/Rush.jsx'))
const Switchyard = lazy(() => import('./pages/Switchyard.jsx'))
const Ordering = lazy(() => import('./pages/Ordering.jsx'))

const TITLES = { '/map': 'Map', '/arcade': 'Arcade', '/depot': 'Depot', '/sandbox': 'Sandbox', '/logbook': 'Logbook', '/errors': 'Error book', '/profile': 'Profile', '/privacy': 'Privacy' }

function PageChange() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
    if (!/^\/(play|build|test|project)\//.test(pathname)) {
      const name = TITLES[`/${pathname.split('/')[1]}`]
      document.title = name ? `${name} | CodeSage` : 'CodeSage: learn backend by running a railway'
    }
  }, [pathname])
  return null
}

export default function App() {
  const { pathname } = useLocation()
  return (
    <Shell>
      <PageChange />
      <ErrorBoundary key={pathname}>
        <Suspense fallback={<p className="page-wait">Loading…</p>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/map/:line?" element={<MapPage />} />
            <Route path="/depot" element={<Depot />} />
            <Route path="/play/:id" element={<Play />} />
            <Route path="/build/:module" element={<Build />} />
            <Route path="/test/:module" element={<Test />} />
            <Route path="/project/:line" element={<Project />} />
            <Route path="/errors" element={<ErrorBook />} />
            <Route path="/arcade" element={<Arcade />} />
            <Route path="/arcade/rush" element={<Rush />} />
            <Route path="/arcade/loop" element={<Ordering key="loop" game="loop" />} />
            <Route path="/arcade/yard" element={<Ordering key="yard" game="yard" />} />
            <Route path="/arcade/switch" element={<Switchyard />} />
            <Route path="/sandbox" element={<Sandbox />} />
            <Route path="/logbook" element={<Logbook />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </Shell>
  )
}
