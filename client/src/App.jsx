
import { lazy, Suspense, useEffect } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useParams,
} from 'react-router-dom';

import { AuthProvider, useAuth } from './context/AuthContext';
import { NoticeProvider } from './context/NoticeContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import WinterSnowfall from './components/WinterSnowfall';
import ChristmasMusic from './components/ChristmasMusic';

import VideoBackground from './components/VideoBackground';
import BadgeCelebration from './components/BadgeCelebration';
import SnowLayer from './components/SnowLayer';
import SnowCaps from './components/SnowCaps';
import { FloatingThemeToggle } from './components/ThemeToggle';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import ExplorePlatform from './components/ExplorePlatform';
import RecentUpdates from './components/RecentUpdates';
import SeasonRace from './components/SeasonRace';
import RewardsPopup from './components/RewardsPopup';
import Events from './components/Events';
import TeamCarousel from './components/TeamCarousel';
import CTA from './components/CTA';
import About from './components/About';
import Footer from './components/Footer';

import Login from './pages/Login';
import Register from './pages/Register';
import ResetPassword from './pages/ResetPassword';
import Admin from './pages/Admin';
import UpdateDetails from './pages/UpdateDetails';
import EventsPage from './pages/EventsPage';
import EventDetails from './pages/EventDetails';
import Team from './pages/Team';
import Contact from './pages/Contact';
import CodingClub from './pages/CodingClub';
import GetApp from './pages/GetApp';
import GetAppBanner from './components/GetAppBanner';
import OpenSource from './pages/OpenSource';
import Playground from './pages/Playground';
import Leaderboard from './pages/Leaderboard';
import Forum from './pages/Forum';
import ForumNew from './pages/ForumNew';
import ForumThread from './pages/ForumThread';
import AdminForum from './pages/AdminForum';
import ReverseCoding from './pages/ReverseCoding';
import ReverseChallenge from './pages/ReverseChallenge';
import AdminReverse from './pages/AdminReverse';
import News from './pages/News';
import AdminNews from './pages/AdminNews';
import Materials from './pages/Materials';
import Aptitude from './pages/Aptitude';
import AptitudeTopic from './pages/AptitudeTopic';
import AptitudePractice from './pages/AptitudePractice';
import AptitudeTests from './pages/AptitudeTests';
import AptitudeExam from './pages/AptitudeExam';
import AptitudeResult from './pages/AptitudeResult';
import AptitudeProgress from './pages/AptitudeProgress';
import AptitudeMistakes from './pages/AptitudeMistakes';
import AptitudeDaily from './pages/AptitudeDaily';
import AptitudeLeaderboard from './pages/AptitudeLeaderboard';
import AdminAptitude from './pages/AdminAptitude';
import BuildChallenge from './pages/BuildChallenge';
import AdminMaterials from './pages/AdminMaterials';
import Hackathons from './pages/Hackathons';
import HackathonDetail from './pages/HackathonDetail';
import AdminHackathons from './pages/AdminHackathons';
import HostSubmit from './pages/HostSubmit';
import MyHosting from './pages/MyHosting';
import AdminReview from './pages/AdminReview';
import ProjectHub from './pages/ProjectHub';
import ProjectDetail from './pages/ProjectDetail';
import ProjectEditor from './pages/ProjectEditor';
import GuidedProject from './pages/GuidedProject';
import AdminProjects from './pages/AdminProjects';
import Recruitments from './pages/Recruitments';
import RecruitmentDetail from './pages/RecruitmentDetail';
import RecruitmentEditor from './pages/RecruitmentEditor';
import AdminRecruitments from './pages/AdminRecruitments';
import AdminSiteVersions from './pages/AdminSiteVersions';
import AdminNewYear from './pages/AdminNewYear';
import LaunchBanner from './components/LaunchBanner';
import HuntSpot from './components/HuntSpot';
import AdminAnalytics from './pages/AdminAnalytics';
import VisitTracker from './components/VisitTracker';
import Results from './pages/Results';
import ResultDetail from './pages/ResultDetail';
import AdminResults from './pages/AdminResults';
import ResultEditor from './pages/ResultEditor';

import UserDashboard from './pages/UserDashboard';
import { AdminToolLayout } from './components/AdminNav';
import { rememberPage } from './lib/returnTo';
import { useSeo } from './lib/seo';
import { usePauseOffscreen } from './lib/offscreen';
import { isAdminUser } from './lib/roles';
import { isApp } from './lib/platform';
import { isEventCertificate } from './lib/certificateLink';

// The New Year launch: loaded only by people who open it.
const Launch2027 = lazy(() => import('./pages/Launch2027'));
const Hunt = lazy(() => import('./pages/Hunt'));
const Certificate = lazy(() => import('./pages/Certificate'));
const Changelog2026 = lazy(() => import('./pages/Changelog2026'));
const Capsule = lazy(() => import('./pages/Capsule'));
const Interviews = lazy(() => import('./pages/Interviews'));
const InterviewDetail = lazy(() => import('./pages/InterviewDetail'));
const InterviewEditor = lazy(() => import('./pages/InterviewEditor'));
const AdminInterviews = lazy(() => import('./pages/AdminInterviews'));
const ChallengeFriend = lazy(() => import('./pages/ChallengeFriend'));
const AptitudeRevise = lazy(() => import('./pages/AptitudeRevise'));

// The day of an event: also loaded only when opened.
const CheckIn = lazy(() => import('./pages/CheckIn'));
const CheckInScreen = lazy(() => import('./pages/CheckInScreen'));
const EventCertificate = lazy(() => import('./pages/EventCertificate'));
const EventFeedback = lazy(() => import('./pages/EventFeedback'));
const AdminEventAfter = lazy(() => import('./pages/AdminEventAfter'));

// Event certificates have codes that start with EV-; the rest are the hunt's.
function AnyCertificate() {
  const { code } = useParams();
  return isEventCertificate(code) ? <EventCertificate /> : <Certificate />;
}

function HomePage() {
  useSeo({ path: '/' });
  usePauseOffscreen();
  // In the Christmas version the hero's 3D night sky replaces the campus video.
  const { christmas } = useTheme();
  return (
    <>
      {!christmas && <VideoBackground />}
      <Navbar />

      <main>
        <Hero />
        <SeasonRace />
        <RecentUpdates />
        <ExplorePlatform />
        <Events />
        <About />
        <TeamCarousel />
        <CTA />
      </main>

      <RewardsPopup />
      <LaunchBanner />

      <Footer />
    </>
  );
}

// Protect routes that require authentication.
// anyRole: any signed-in user (students and admins), e.g. forum posting.
// staff: a staff role (moderator, news-editor, challenge-editor); admins and
// students holding that role may enter.
// Guests may only see these pages; everything else asks them to sign in first
// and brings them back to the page they wanted afterwards.
function ProtectedRoute({ children, adminOnly = false, anyRole = false, staff = null }) {
  const { user, token } = useAuth();

  if (!user || !token) {
    return <Navigate to="/login" replace />;
  }

  if (staff) {
    const allowed = isAdminUser(user) || user.staffRoles?.includes(staff);
    return allowed ? children : <Navigate to="/" replace />;
  }

  if (adminOnly && !isAdminUser(user)) {
    return <Navigate to="/user" replace />;
  }

  if (!adminOnly && !anyRole && user.role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  return children;
}

function RoleBasedMemberProfile() {
  const { user } = useAuth();
  const { username } = useParams();
  const location = useLocation();

  if (!user || !username) {
    return <Navigate to="/login" replace />;
  }

  const dashboardPath = user.role === 'admin' ? '/admin' : '/user';
  const targetPath = `${dashboardPath}/${encodeURIComponent(username)}`;

  if (location.pathname !== targetPath) {
    return <Navigate
      to={targetPath}
      replace
      state={user.role === 'admin' ? { activeSection: 'users' } : undefined}
    />;
  }

  return user.role === 'admin' ? <Admin /> : <UserDashboard />;
}

// Scroll to the top whenever the route changes.
function ScrollToTop() {
  const { pathname, search, hash } = useLocation();

  // Remember the page, so signing in can bring the visitor back here.
  useEffect(() => {
    rememberPage(pathname + search + hash);
  }, [pathname, search, hash]);

  useEffect(() => {
    if (pathname !== '/reverse-coding' && !pathname.startsWith('/reverse-coding/')) {
      try {
        sessionStorage.removeItem('codesphere_rc_status');
      } catch {
        // Ignore storage errors.
      }
    }
  }, [pathname]);

  useEffect(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: 'auto',
    });
  }, [pathname]);

  return null;
}

function AppRoutes() {
  const userPages = [
    '/user',
    '/user/overview',
    '/user/milestone',
    '/user/me',
    '/user/activities',
    '/user/results',
    '/user/discover',
    '/user/projects',
    '/user/skills',
    '/user/badges',
    '/user/settings',
  ];

  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/events" element={<ProtectedRoute anyRole><EventsPage /></ProtectedRoute>} />
      <Route path="/team" element={<ProtectedRoute anyRole><Team /></ProtectedRoute>} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/coding-club" element={<CodingClub />} />
      <Route path="/app" element={<GetApp />} />

      <Route path="/open-source" element={<ProtectedRoute anyRole><OpenSource /></ProtectedRoute>} />

      <Route path="/playground" element={<ProtectedRoute anyRole><Playground /></ProtectedRoute>} />

      <Route path="/leaderboard" element={<ProtectedRoute anyRole><Leaderboard /></ProtectedRoute>} />

      <Route path="/forum" element={<ProtectedRoute anyRole><Forum /></ProtectedRoute>} />
      <Route path="/forum/new" element={<ProtectedRoute anyRole><ForumNew /></ProtectedRoute>} />
      <Route path="/forum/:id" element={<ProtectedRoute anyRole><ForumThread /></ProtectedRoute>} />
      <Route path="/admin/forum" element={<ProtectedRoute staff="moderator"><AdminToolLayout><AdminForum /></AdminToolLayout></ProtectedRoute>} />

      <Route path="/reverse-coding" element={<ProtectedRoute anyRole><ReverseCoding /></ProtectedRoute>} />
      <Route path="/reverse-coding/:slug" element={<ProtectedRoute anyRole><ReverseChallenge /></ProtectedRoute>} />
      <Route path="/admin/reverse-coding" element={<ProtectedRoute staff="challenge-editor"><AdminToolLayout><AdminReverse /></AdminToolLayout></ProtectedRoute>} />
      
      {/* Aptitude: browsing is open; practice, tests and progress need sign-in. */}
      <Route path="/aptitude" element={<Aptitude />} />
      <Route path="/aptitude/topics/:slug" element={<AptitudeTopic />} />
      <Route path="/aptitude/practice" element={<AptitudePractice />} />
      <Route path="/aptitude/tests" element={<AptitudeTests />} />
      <Route path="/aptitude/exam/:attemptId" element={<AptitudeExam />} />
      <Route path="/aptitude/results/:attemptId" element={<AptitudeResult />} />
      <Route path="/aptitude/progress" element={<AptitudeProgress />} />
      <Route path="/aptitude/mistakes" element={<AptitudeMistakes />} />
      <Route path="/aptitude/revise" element={<Suspense fallback={null}><AptitudeRevise /></Suspense>} />
      <Route path="/aptitude/challenge" element={<Suspense fallback={null}><ChallengeFriend /></Suspense>} />
      <Route path="/aptitude/challenge/:code" element={<Suspense fallback={null}><ChallengeFriend /></Suspense>} />
      <Route path="/aptitude/daily" element={<AptitudeDaily />} />
      <Route path="/aptitude/leaderboard" element={<AptitudeLeaderboard />} />
      <Route path="/materials" element={<ProtectedRoute anyRole><Materials /></ProtectedRoute>} />
      <Route path="/materials/:slug" element={<ProtectedRoute anyRole><Materials /></ProtectedRoute>} />
      <Route path="/admin/materials" element={<ProtectedRoute staff="challenge-editor"><AdminToolLayout><AdminMaterials /></AdminToolLayout></ProtectedRoute>} />
      
      <Route path="/host" element={<ProtectedRoute><MyHosting /></ProtectedRoute>} />
      <Route path="/host/:kind/new" element={<ProtectedRoute><HostSubmit /></ProtectedRoute>} />
      <Route path="/host/:kind/:id/edit" element={<ProtectedRoute><HostSubmit /></ProtectedRoute>} />
      
      <Route path="/admin/review" element={<ProtectedRoute staff="hackathon-organizer"><AdminToolLayout><AdminReview /></AdminToolLayout></ProtectedRoute>} />
      
      <Route path="/projects" element={<ProtectedRoute anyRole><ProjectHub /></ProtectedRoute>} />
      <Route path="/projects/new" element={<ProtectedRoute anyRole><ProjectEditor /></ProtectedRoute>} />
      {/* Guided projects: open to read and share; starting one needs sign-in. */}
      <Route path="/projects/guided/:slug" element={<GuidedProject />} />
      <Route path="/projects/challenges/:slug" element={<ProtectedRoute anyRole><BuildChallenge /></ProtectedRoute>} />
      <Route path="/projects/:id/edit" element={<ProtectedRoute anyRole><ProjectEditor /></ProtectedRoute>} />
      <Route path="/projects/:slug" element={<ProtectedRoute anyRole><ProjectDetail /></ProtectedRoute>} />
      {/* Recruitment & Interviews: open to read and share; applying and posting need sign-in. */}
      <Route path="/recruitments" element={<Recruitments />} />
      <Route path="/recruitments/new" element={<ProtectedRoute anyRole><RecruitmentEditor /></ProtectedRoute>} />
      <Route path="/recruitments/:id/edit" element={<ProtectedRoute anyRole><RecruitmentEditor /></ProtectedRoute>} />
      <Route path="/recruitments/:slug" element={<RecruitmentDetail />} />
      <Route path="/admin/recruitments" element={<ProtectedRoute adminOnly><AdminToolLayout><AdminRecruitments /></AdminToolLayout></ProtectedRoute>} />

      {/* Interview experiences written by members */}
      <Route path="/interviews" element={<ProtectedRoute anyRole><Suspense fallback={null}><Interviews /></Suspense></ProtectedRoute>} />
      <Route path="/interviews/new" element={<ProtectedRoute><Suspense fallback={null}><InterviewEditor key="new" /></Suspense></ProtectedRoute>} />
      <Route path="/interviews/:id" element={<ProtectedRoute anyRole><Suspense fallback={null}><InterviewDetail /></Suspense></ProtectedRoute>} />
      <Route path="/interviews/:id/edit" element={<ProtectedRoute><Suspense fallback={null}><InterviewEditor /></Suspense></ProtectedRoute>} />
      <Route path="/admin/interviews" element={<ProtectedRoute adminOnly><AdminToolLayout><Suspense fallback={null}><AdminInterviews /></Suspense></AdminToolLayout></ProtectedRoute>} />

      <Route path="/admin/analytics" element={<ProtectedRoute adminOnly><AdminToolLayout><AdminAnalytics /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/site-versions" element={<ProtectedRoute adminOnly><AdminToolLayout><AdminSiteVersions /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/new-year" element={<ProtectedRoute adminOnly><AdminToolLayout><AdminNewYear /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/2027" element={<Suspense fallback={null}><Launch2027 /></Suspense>} />
      <Route path="/2026" element={<Suspense fallback={null}><Changelog2026 /></Suspense>} />
      <Route path="/capsule" element={<Suspense fallback={null}><Capsule /></Suspense>} />
      <Route path="/hunt" element={<Suspense fallback={null}><Hunt /></Suspense>} />
      <Route path="/certificate/:code" element={<Suspense fallback={null}><AnyCertificate /></Suspense>} />
      <Route path="/results" element={<ProtectedRoute anyRole><Results /></ProtectedRoute>} />
      <Route path="/results/:slug" element={<ProtectedRoute anyRole><ResultDetail /></ProtectedRoute>} />
      <Route path="/admin/aptitude" element={<ProtectedRoute staff="aptitude-editor"><AdminToolLayout><AdminAptitude /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/results" element={<ProtectedRoute staff="hackathon-organizer"><AdminToolLayout><AdminResults /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/results/new" element={<ProtectedRoute staff="hackathon-organizer"><AdminToolLayout><ResultEditor /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/results/:id/edit" element={<ProtectedRoute staff="hackathon-organizer"><AdminToolLayout><ResultEditor /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/projects" element={<ProtectedRoute staff="project-reviewer"><AdminToolLayout><AdminProjects /></AdminToolLayout></ProtectedRoute>} />
      
      <Route path="/hackathons" element={<ProtectedRoute anyRole><Hackathons /></ProtectedRoute>} />
      <Route path="/hackathons/:slug" element={<ProtectedRoute anyRole><HackathonDetail /></ProtectedRoute>} />
      <Route path="/admin/hackathons" element={<ProtectedRoute staff="hackathon-organizer"><AdminToolLayout><AdminHackathons /></AdminToolLayout></ProtectedRoute>} />
      
      <Route path="/news" element={<ProtectedRoute anyRole><News /></ProtectedRoute>} />
      <Route path="/news/:slug" element={<ProtectedRoute anyRole><News /></ProtectedRoute>} />
      <Route path="/admin/news" element={<ProtectedRoute staff="news-editor"><AdminToolLayout><AdminNews /></AdminToolLayout></ProtectedRoute>} />

      {/* Authentication pages */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* Checking in at the door: open to guests, who sign in after scanning. */}
      <Route path="/check-in/:id" element={<Suspense fallback={null}><CheckIn /></Suspense>} />
      <Route path="/feedback/:id" element={<ProtectedRoute><Suspense fallback={null}><EventFeedback /></Suspense></ProtectedRoute>} />
      <Route path="/admin/events/:id" element={<ProtectedRoute adminOnly><AdminToolLayout><Suspense fallback={null}><AdminEventAfter /></Suspense></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/events/:id/check-in" element={<ProtectedRoute adminOnly><Suspense fallback={null}><CheckInScreen /></Suspense></ProtectedRoute>} />

      <Route path="/events/:slug" element={<ProtectedRoute anyRole><EventDetails /></ProtectedRoute>} />

      {/* Protected user dashboard */}
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <Navigate to="/user/me" replace />
          </ProtectedRoute>
        }
      />
      
      <Route path="/updates/:id" element={<ProtectedRoute><UpdateDetails /></ProtectedRoute>} />

      {/* Protected dashboard pages and member profiles */}
      {userPages.map((path) => (
        <Route
          key={path}
          path={path}
          element={
            <ProtectedRoute>
              <UserDashboard />
            </ProtectedRoute>
          }
        />
      ))}
      <Route
        path="/user/:username"
        element={
          <ProtectedRoute anyRole>
            <RoleBasedMemberProfile />
          </ProtectedRoute>
        }
      />
      <Route
        path="/user/*"
        element={
          <ProtectedRoute>
            <UserDashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin/:username"
        element={
          <ProtectedRoute anyRole>
            <RoleBasedMemberProfile />
          </ProtectedRoute>
        }
      />

      {/* Protected admin dashboard */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute adminOnly>
            <Admin />
          </ProtectedRoute>
        }
      />

      {/* Unknown routes */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

// The Android app's native glue (back button, links, live updates, push).
// Never loaded on the website.
const MobileApp = isApp() ? lazy(() => import('./mobile/MobileApp')) : null;

// Snow and music on every page, except the New Year ones, which have a night sky
// of their own, and check-in and feedback, where people are in a hurry.
const PLAIN_PAGE = /^\/(2026|2027|hunt|capsule|certificate\/.+|check-in\/.+|feedback\/.+|admin\/events\/.+\/check-in)$/;
function SeasonalLayers() {
  const { pathname } = useLocation();
  if (PLAIN_PAGE.test(pathname)) return null;
  return (
    <>
      <WinterSnowfall />
      <ChristmasMusic />
      <SnowLayer />
      <SnowCaps />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />

      <AuthProvider>
        {/* Inside AuthProvider: admins may switch to versions that are off for everyone else. */}
        <ThemeProvider>
          <NoticeProvider>
            <SeasonalLayers />
            <VisitTracker />
            <AppRoutes />
            <HuntSpot />
            <FloatingThemeToggle />
            <BadgeCelebration />
            <GetAppBanner />
            {MobileApp && (
              <Suspense fallback={null}>
                <MobileApp />
              </Suspense>
            )}
          </NoticeProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
