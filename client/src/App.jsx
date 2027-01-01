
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
import { BirthdayProvider, useBirthday } from './context/BirthdayContext';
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
import PageLoad from './components/PageLoad';

import GetAppBanner from './components/GetAppBanner';
import DetailsPopup from './components/DetailsPopup';
import PushPrompt from './components/PushPrompt';
import LaunchBanner from './components/LaunchBanner';
import HuntCard from './components/HuntCard';
import HuntCarry from './components/HuntCarry';
import HuntSpot from './components/HuntSpot';
import VisitTracker from './components/VisitTracker';

import { lazyPage } from './lib/lazyPage';
import { rememberPage } from './lib/returnTo';
import { useSeo } from './lib/seo';
import { usePauseOffscreen } from './lib/offscreen';
import { isBusyPage } from './lib/birthday';
import { isAdminUser } from './lib/roles';
import { isApp } from './lib/platform';
import { isEventCertificate } from './lib/certificateLink';

// Each page is downloaded only when someone opens it. A page has to import every
// style file it uses: styles from other pages may not be there.
const Admin = lazyPage(() => import('./pages/Admin'));
const AdminAlumni = lazyPage(() => import('./pages/AdminAlumni'));
const AdminAnalytics = lazyPage(() => import('./pages/AdminAnalytics'));
const AdminAptitude = lazyPage(() => import('./pages/AdminAptitude'));
const AdminEventAfter = lazyPage(() => import('./pages/AdminEventAfter'));
const AdminFastAnswers = lazyPage(() => import('./pages/AdminFastAnswers'));
const AdminForum = lazyPage(() => import('./pages/AdminForum'));
const AdminHackathons = lazyPage(() => import('./pages/AdminHackathons'));
const AdminInterviews = lazyPage(() => import('./pages/AdminInterviews'));
const AdminMaterials = lazyPage(() => import('./pages/AdminMaterials'));
const AdminNews = lazyPage(() => import('./pages/AdminNews'));
const AdminNewYear = lazyPage(() => import('./pages/AdminNewYear'));
const AdminProjects = lazyPage(() => import('./pages/AdminProjects'));
const AdminRecruitments = lazyPage(() => import('./pages/AdminRecruitments'));
const AdminResultCertificates = lazyPage(() => import('./pages/AdminResultCertificates'));
const AdminResults = lazyPage(() => import('./pages/AdminResults'));
const AdminReverse = lazyPage(() => import('./pages/AdminReverse'));
const AdminReview = lazyPage(() => import('./pages/AdminReview'));
const AdminSiteVersions = lazyPage(() => import('./pages/AdminSiteVersions'));
const Alumni = lazyPage(() => import('./pages/Alumni'));
const Aptitude = lazyPage(() => import('./pages/Aptitude'));
const AptitudeDaily = lazyPage(() => import('./pages/AptitudeDaily'));
const AptitudeExam = lazyPage(() => import('./pages/AptitudeExam'));
const AptitudeLeaderboard = lazyPage(() => import('./pages/AptitudeLeaderboard'));
const AptitudeMistakes = lazyPage(() => import('./pages/AptitudeMistakes'));
const AptitudePractice = lazyPage(() => import('./pages/AptitudePractice'));
const AptitudeProgress = lazyPage(() => import('./pages/AptitudeProgress'));
const AptitudeResult = lazyPage(() => import('./pages/AptitudeResult'));
const AptitudeRevise = lazyPage(() => import('./pages/AptitudeRevise'));
const AptitudeTests = lazyPage(() => import('./pages/AptitudeTests'));
const AptitudeTopic = lazyPage(() => import('./pages/AptitudeTopic'));
const BuildChallenge = lazyPage(() => import('./pages/BuildChallenge'));
const Capsule = lazyPage(() => import('./pages/Capsule'));
const Certificate = lazyPage(() => import('./pages/Certificate'));
const ChallengeFriend = lazyPage(() => import('./pages/ChallengeFriend'));
const Changelog2026 = lazyPage(() => import('./pages/Changelog2026'));
const CheckIn = lazyPage(() => import('./pages/CheckIn'));
const CheckInScreen = lazyPage(() => import('./pages/CheckInScreen'));
const CodingClub = lazyPage(() => import('./pages/CodingClub'));
const Contact = lazyPage(() => import('./pages/Contact'));
const Portfolio = lazyPage(() => import('./pages/Portfolio'));
const EventCertificate = lazyPage(() => import('./pages/EventCertificate'));
const EventDetails = lazyPage(() => import('./pages/EventDetails'));
const EventFeedback = lazyPage(() => import('./pages/EventFeedback'));
const EventsPage = lazyPage(() => import('./pages/EventsPage'));
const Forum = lazyPage(() => import('./pages/Forum'));
const ForumNew = lazyPage(() => import('./pages/ForumNew'));
const ForumThread = lazyPage(() => import('./pages/ForumThread'));
const GetApp = lazyPage(() => import('./pages/GetApp'));
const GuidedProject = lazyPage(() => import('./pages/GuidedProject'));
const HackathonDetail = lazyPage(() => import('./pages/HackathonDetail'));
const Hackathons = lazyPage(() => import('./pages/Hackathons'));
const HostSubmit = lazyPage(() => import('./pages/HostSubmit'));
const Hunt = lazyPage(() => import('./pages/Hunt'));
const InterviewDetail = lazyPage(() => import('./pages/InterviewDetail'));
const InterviewEditor = lazyPage(() => import('./pages/InterviewEditor'));
const Interviews = lazyPage(() => import('./pages/Interviews'));
const Launch2027 = lazyPage(() => import('./pages/Launch2027'));
const Leaderboard = lazyPage(() => import('./pages/Leaderboard'));
const Login = lazyPage(() => import('./pages/Login'));
const Materials = lazyPage(() => import('./pages/Materials'));
const MyHosting = lazyPage(() => import('./pages/MyHosting'));
const News = lazyPage(() => import('./pages/News'));
const OpenSource = lazyPage(() => import('./pages/OpenSource'));
const Opportunities = lazyPage(() => import('./pages/Opportunities'));
const Playground = lazyPage(() => import('./pages/Playground'));
const ProjectDetail = lazyPage(() => import('./pages/ProjectDetail'));
const ProjectEditor = lazyPage(() => import('./pages/ProjectEditor'));
const ProjectHub = lazyPage(() => import('./pages/ProjectHub'));
const RecruitmentDetail = lazyPage(() => import('./pages/RecruitmentDetail'));
const RecruitmentEditor = lazyPage(() => import('./pages/RecruitmentEditor'));
const Recruitments = lazyPage(() => import('./pages/Recruitments'));
const Register = lazyPage(() => import('./pages/Register'));
const ResetPassword = lazyPage(() => import('./pages/ResetPassword'));
const ResultDetail = lazyPage(() => import('./pages/ResultDetail'));
const ResultEditor = lazyPage(() => import('./pages/ResultEditor'));
const Results = lazyPage(() => import('./pages/Results'));
const ReverseChallenge = lazyPage(() => import('./pages/ReverseChallenge'));
const ReverseCoding = lazyPage(() => import('./pages/ReverseCoding'));
const Team = lazyPage(() => import('./pages/Team'));
const UpdateDetails = lazyPage(() => import('./pages/UpdateDetails'));
const UserDashboard = lazyPage(() => import('./pages/UserDashboard'));
const AdminToolLayout = lazyPage(() => import('./components/AdminNav').then((m) => ({ default: m.AdminToolLayout })));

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
        <HuntCard home />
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
    <PageLoad>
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
      <Route path="/aptitude/revise" element={<AptitudeRevise />} />
      <Route path="/aptitude/challenge" element={<ChallengeFriend />} />
      <Route path="/aptitude/challenge/:code" element={<ChallengeFriend />} />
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

      {/* Internships and professors' research interests: public information, open to read and share. */}
      <Route path="/internships-professors" element={<Opportunities />} />

      {/* Past members */}
      <Route path="/alumni" element={<ProtectedRoute anyRole><Alumni /></ProtectedRoute>} />
      <Route path="/admin/alumni" element={<ProtectedRoute adminOnly><AdminToolLayout><AdminAlumni /></AdminToolLayout></ProtectedRoute>} />

      {/* Interview experiences written by members */}
      <Route path="/interviews" element={<ProtectedRoute anyRole><Interviews /></ProtectedRoute>} />
      <Route path="/interviews/new" element={<ProtectedRoute><InterviewEditor key="new" /></ProtectedRoute>} />
      <Route path="/interviews/:id" element={<ProtectedRoute anyRole><InterviewDetail /></ProtectedRoute>} />
      <Route path="/interviews/:id/edit" element={<ProtectedRoute><InterviewEditor /></ProtectedRoute>} />
      <Route path="/admin/interviews" element={<ProtectedRoute adminOnly><AdminToolLayout><AdminInterviews /></AdminToolLayout></ProtectedRoute>} />

      <Route path="/admin/fast-answers" element={<ProtectedRoute adminOnly><AdminToolLayout><AdminFastAnswers /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/analytics" element={<ProtectedRoute adminOnly><AdminToolLayout><AdminAnalytics /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/site-versions" element={<ProtectedRoute adminOnly><AdminToolLayout><AdminSiteVersions /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/new-year" element={<ProtectedRoute adminOnly><AdminToolLayout><AdminNewYear /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/2027" element={<Launch2027 />} />
      <Route path="/2026" element={<Changelog2026 />} />
      <Route path="/capsule" element={<Capsule />} />
      <Route path="/hunt" element={<Hunt />} />
      {/* A member's public portfolio: open to anyone once they turn it on. */}
      <Route path="/p/:username" element={<Portfolio />} />
      <Route path="/certificate/:code" element={<AnyCertificate />} />
      <Route path="/results" element={<ProtectedRoute anyRole><Results /></ProtectedRoute>} />
      <Route path="/results/:slug" element={<ProtectedRoute anyRole><ResultDetail /></ProtectedRoute>} />
      <Route path="/admin/aptitude" element={<ProtectedRoute staff="aptitude-editor"><AdminToolLayout><AdminAptitude /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/results" element={<ProtectedRoute staff="hackathon-organizer"><AdminToolLayout><AdminResults /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/results/new" element={<ProtectedRoute staff="hackathon-organizer"><AdminToolLayout><ResultEditor /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/results/:id/certificates" element={<ProtectedRoute staff="hackathon-organizer"><AdminToolLayout><AdminResultCertificates /></AdminToolLayout></ProtectedRoute>} />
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
      <Route path="/check-in/:id" element={<CheckIn />} />
      <Route path="/feedback/:id" element={<ProtectedRoute><EventFeedback /></ProtectedRoute>} />
      <Route path="/admin/events/:id" element={<ProtectedRoute adminOnly><AdminToolLayout><AdminEventAfter /></AdminToolLayout></ProtectedRoute>} />
      <Route path="/admin/events/:id/check-in" element={<ProtectedRoute adminOnly><CheckInScreen /></ProtectedRoute>} />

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
    </PageLoad>
  );
}

// The Android app's native glue (back button, links, live updates, push).
// Never loaded on the website.
const MobileApp = isApp() ? lazy(() => import('./mobile/MobileApp')) : null;

// Snow and music on every page, except the New Year ones, which have a night sky
// of their own, and check-in and feedback, where people are in a hurry.
const PLAIN_PAGE = /^\/(2026|2027|hunt|capsule|p\/.+|certificate\/.+|check-in\/.+|feedback\/.+|admin\/events\/.+\/check-in)$/;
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

// Downloaded only by a member whose birthday it is.
const BirthdayParty = lazy(() => import('./components/BirthdayParty'));
function Birthday() {
  const { pathname } = useLocation();
  const { birthday } = useBirthday();
  if (!birthday || PLAIN_PAGE.test(pathname) || isBusyPage(pathname)) return null;
  return <Suspense fallback={null}><BirthdayParty day={birthday.day} /></Suspense>;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />

      <AuthProvider>
        {/* Inside AuthProvider: admins may switch to versions that are off for everyone else. */}
        <ThemeProvider>
          <NoticeProvider>
            <BirthdayProvider>
              <SeasonalLayers />
              <VisitTracker />
              <AppRoutes />
              <HuntSpot />
              <HuntCarry />
              <FloatingThemeToggle />
              <BadgeCelebration />
              <GetAppBanner />
              <DetailsPopup />
              <PushPrompt />
              <Birthday />
              {MobileApp && (
                <Suspense fallback={null}>
                  <MobileApp />
                </Suspense>
              )}
            </BirthdayProvider>
          </NoticeProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
