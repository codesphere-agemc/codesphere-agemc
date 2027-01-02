const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

// Some local networks refuse Node's SRV lookups for mongodb+srv:// URIs
// (querySrv ECONNREFUSED), so use public DNS outside production.
if (process.env.NODE_ENV !== 'production') {
  require('dns').setServers(['8.8.8.8', '1.1.1.1']);
}

const { measureRequests, startTraffic } = require('./utils/traffic');

const app = express();

const imagekit = require("./config/imagekit");

console.log("ImageKit client initialized:", !!imagekit);

const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
// The Android app serves its pages from https://localhost (Capacitor); an iOS
// build would use capacitor://localhost.
const APP_ORIGINS = ['https://localhost', 'capacitor://localhost'];
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || origin === clientUrl || APP_ORIGINS.includes(origin)
      || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json());
app.use(measureRequests);

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'CodeSphere API is running',
    // Render sets RENDER_GIT_COMMIT; the deploy check workflow reads it.
    commit: process.env.RENDER_GIT_COMMIT || null,
  });
});

const authRoutes = require('./routes/authRoutes');
const eventRoutes = require('./routes/eventRoutes');
const userRoutes = require('./routes/userRoutes');
const portfolioProjectRoutes = require('./routes/portfolioProjectRoutes');
const coreMemberRoutes = require('./routes/coreMemberRoutes');
const contactRoutes = require('./routes/contactRoutes');
const debugRoutes = require('./routes/debugRoutes');
// Challenge progress. Answer checking (/check) needs a Judge0 key; without
// one, students mark challenges done themselves.
const challengeRoutes = require('./routes/challengeRoutes');
const leaderboardRoutes = require('./routes/leaderboardRoutes');
const badgeRoutes = require('./routes/badgeRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const announcementRoutes = require('./routes/announcementRoutes');
const forumRoutes = require('./routes/forumRoutes');
const reverseRoutes = require('./routes/reverseRoutes');
const newsRoutes = require('./routes/newsRoutes');
const realtimeRoutes = require('./routes/realtimeRoutes');
const newsletterRoutes = require('./routes/newsletterRoutes');
const guideRoutes = require('./routes/guideRoutes');
const hackathonRoutes = require('./routes/hackathonRoutes');
const hostRoutes = require('./routes/hostRoutes');
const projectRoutes = require('./routes/projectRoutes');
const projectTeamRoutes = require('./routes/projectTeamRoutes');
const githubRoutes = require('./routes/githubRoutes');
const statsRoutes = require('./routes/statsRoutes');
const recruitmentRoutes = require('./routes/recruitmentRoutes');
const resultRoutes = require('./routes/resultRoutes');
const pushRoutes = require('./routes/pushRoutes');
const aptitudeRoutes = require('./routes/aptitudeRoutes');
const aptitudeTestRoutes = require('./routes/aptitudeTestRoutes');
const aptitudeProgressRoutes = require('./routes/aptitudeProgressRoutes');
const aptitudeDailyRoutes = require('./routes/aptitudeDailyRoutes');
const aptitudeAdminRoutes = require('./routes/aptitudeAdminRoutes');
const buildChallengeRoutes = require('./routes/buildChallengeRoutes');
const shareRoutes = require('./routes/shareRoutes');
const siteRoutes = require('./routes/siteRoutes');
const { startProjectSync } = require('./utils/projectSync');
const { startHackathonSync } = require('./utils/hackathonSync');
const { startNewsScheduler } = require('./utils/newsIngest');
const { startReverseNotifications } = require('./utils/reverseNotifications');
const { startDailyNews } = require('./utils/dailyNews');
const { startDailyPractice } = require('./utils/dailyPractice');
const { startPracticeReminders } = require('./utils/practiceReminders');
const { startSectionSpotlight } = require('./utils/sectionSpotlight');

app.use('/api/auth', authRoutes);
app.use('/api/events', require('./routes/eventDayRoutes')); // check-in, certificates and feedback; before eventRoutes (it has a /:id catch-all)
app.use('/api/events', eventRoutes);
app.use('/api/users', userRoutes);
app.use('/api/portfolio-projects', portfolioProjectRoutes); // profile portfolio (not the Project Hub)
app.use('/api/team-members', coreMemberRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/debug', debugRoutes);
app.use('/api/challenges', challengeRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/fast-answers', require('./routes/fastAnswerRoutes'));
app.use('/api/badges', badgeRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/forum', forumRoutes);
app.use('/api/reverse', reverseRoutes);
app.use('/api/news', newsRoutes);
app.use('/api/realtime', realtimeRoutes);
app.use('/api/newsletter', newsletterRoutes);
app.use('/api/guides', guideRoutes);
app.use('/api/hackathons', hackathonRoutes);
app.use('/api/host', hostRoutes);
app.use('/api/projects/challenges', buildChallengeRoutes); // before the /api/projects /:slug catch-all
app.use('/api/projects', projectTeamRoutes); // before projectRoutes (it has a /:slug catch-all)
app.use('/api/projects', projectRoutes);
app.use('/api/github', githubRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/today', require('./routes/todayRoutes'));
app.use('/api/recruitments', recruitmentRoutes);
app.use('/api/results', resultRoutes);
app.use('/api/aptitude/admin', aptitudeAdminRoutes);
app.use('/api/aptitude/tests', aptitudeTestRoutes);
app.use('/api/aptitude', aptitudeProgressRoutes);
app.use('/api/aptitude', aptitudeDailyRoutes);
app.use('/api/aptitude', aptitudeRoutes);
app.use('/api/push', pushRoutes); // admin: email any item to everyone
app.use('/api/insights', require('./routes/insightsRoutes')); // visits + admin analytics
app.use('/api/share', shareRoutes);
app.use('/api/app', require('./routes/appRoutes')); // Android app: updates and push devices
app.use('/api/launch', require('./routes/launchRoutes')); // New Year launch (/2027)
app.use('/api/hunt', require('./routes/huntRoutes')); // The Lost Commit treasure hunt (/hunt)
app.use('/api/changelog', require('./routes/changelogRoutes')); // Everyone's 2026 as release notes (/2026)
app.use('/api/capsule', require('./routes/capsuleRoutes')); // Time capsule and wish lanterns (/capsule)
app.use('/api/portfolio', require('./routes/portfolioRoutes')); // public pages at /p/<username>
app.use('/api/birthday', require('./routes/birthdayRoutes')); // triple XP, gifts and wishes on a member's birthday
app.use('/api/snow', require('./routes/snowRoutes')); // Snow builds on the boxes of a page
app.use('/api/aptitude-challenges', require('./routes/friendChallengeRoutes')); // five aptitude questions against a friend
app.use('/api/teammates', require('./routes/teammateRoutes')); // find a teammate, on hackathons and in Project Hub
app.use('/api/alumni', require('./routes/alumniRoutes')); // past members, and questions to them
app.use('/api/interviews', require('./routes/interviewRoutes')); // interview experiences written by members
app.use('/api/opportunities', require('./routes/opportunityRoutes')); // internships and professors
app.use('/api/search', require('./routes/searchRoutes')); // the search in the top bar
app.use('/api/site', siteRoutes); // site versions (navbar switch) and other admin site settings

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI is missing from .env');
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB connected successfully');

    // Saves visits and request counts for the admin Analytics page.
    startTraffic();
    // Daily feed fetching + scheduled digest announcements (NEWS_SCHEDULER=off to disable).
    startNewsScheduler();
    startReverseNotifications();
    // Daily news from Hacker News, DEV, RSS (+ GNews/NewsData if keys are set). DAILY_NEWS=off to disable.
    startDailyNews();
    // Live hackathons from Devpost, Devfolio, Unstop, Hack2Skill, HackerEarth (HACKATHON_SYNC=off to disable).
    startHackathonSync();
    // Internships every day, professors every month (OPPORTUNITY_SYNC=off to disable).
    require('./utils/opportunities').startOpportunities();
    // Daily refresh of published projects' GitHub details (PROJECT_SYNC=off to disable).
    startProjectSync();
    // Daily practice email (aptitude, bug, project, coding problem), 8 AM IST, live server only (DAILY_PRACTICE_EMAIL=off, DAILY_PRACTICE_HOUR=0-23).
    startDailyPractice();
    // App notifications: aptitude challenge at 9 AM, daily bug at 6 PM IST, live server only (DAILY_PRACTICE_NOTIFICATIONS=off).
    startPracticeReminders();
    // The Lost Commit: a notification when a clue opens, 7 PM on 1 to 5 January, live server only.
    require('./utils/huntReminders').startHuntReminders();
    // Asks attendees for feedback when an event ends, live server only.
    require('./utils/eventFeedback').startEventFeedback();
    // Asks members whose graduation year has passed if they've graduated, live server only (GRADUATION_CHECK=off).
    require('./utils/alumni').startGraduationCheck();
    // Weekly section spotlight email, a different section each week (SECTION_SPOTLIGHT=off, SPOTLIGHT_DAY, SPOTLIGHT_HOUR).
    startSectionSpotlight();
    // Starts birthdays at midnight IST, live server only (BIRTHDAYS=off).
    require('./utils/birthdayJob').startBirthdays();
    // Tells admins at 9 AM IST about answers that came in too fast, live server only (FAST_ANSWERS=off).
    require('./utils/fastAnswers').startFastAnswers();
    // Gives the time capsule letters back on 31 December 2027, live server only.
    require('./utils/capsule').startCapsule();

    app.listen(PORT, () => {
      console.log(`CodeSphere API running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Server startup failed:', error.message);
    process.exit(1);
  }
}

startServer();