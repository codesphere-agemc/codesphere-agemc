
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    // Basic account information
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },

    username: {
      type: String,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      unique: true,
      sparse: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      select: false,
    },

    // Sign-ins from before this time no longer work (utils/tokens.js).
    passwordChangedAt: { type: Date },

    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },

    // Academic information
    collegeName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
      default:
        'ALIPURDUAR GOVERNMENT ENGINEERING AND MANAGEMENT COLLEGE',
    },

    yearOfStudy: {
      type: String,
      required: true,
      // Graduated: signed up as a past member. Alumni: confirmed by an admin (utils/alumni.js).
      enum: ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Graduated', 'Alumni'],
    },

    // Developer profile information
    profileImage: {
      url: {
        type: String,
        default: '',
      },
      fileId: {
        type: String,
        default: '',
      },
    },

    bio: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },

    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: '',
    },

    city: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },

    gender: {
      type: String,
      enum: ['', 'Male', 'Female', 'Prefer not to say', 'Other'],
      default: '',
    },

    // YYYY-MM-DD. The full date is for the member and admins (utils/memberDetails.js);
    // others see the day and month (publicBirthday in utils/birthday.js).
    dateOfBirth: {
      type: String,
      trim: true,
      default: '',
    },
    // The member has used their one correction of it.
    birthDateFixed: { type: Boolean, default: false },
    // The club doesn't see their birthday, on the day or before.
    birthdayHidden: { type: Boolean, default: false },

    degree: {
      type: String,
      trim: true,
      default: '',
    },

    department: {
      type: String,
      trim: true,
      default: '',
    },

    graduationYear: {
      type: String,
      trim: true,
      default: '',
    },

    github: {
      type: String,
      trim: true,
      default: '',
    },

    linkedin: {
      type: String,
      trim: true,
      default: '',
    },

    portfolio: {
      type: String,
      trim: true,
      default: '',
    },

    skillDetails: {
      type: [{
        name: { type: String, trim: true, required: true },
        level: {
          type: String,
          enum: ['Beginner', 'Intermediate', 'Advanced'],
          default: 'Intermediate',
        },
      }],
      default: [],
    },

    codingProfiles: {
      type: [{
        platform: { type: String, trim: true, required: true },
        url: { type: String, trim: true, required: true },
      }],
      default: [],
    },

    achievements: {
      type: [{
        title: { type: String, trim: true, required: true },
        category: { type: String, trim: true, default: '' },
        issuer: { type: String, trim: true, default: '' },
        year: { type: String, trim: true, default: '' },
        link: { type: String, trim: true, default: '' },
        order: { type: Number, min: 0 },
      }],
      default: [],
    },

    // Self-reported by the Profile page when the profile reaches 100%.
    profileComplete: {
      type: Boolean,
      default: false,
    },
    // Up to 3 earned badge ids the student pins to their profile.
    badgeShowcase: {
      type: [String],
      default: [],
    },
    // Extra staff permissions an admin can grant to a student:
    // moderator (forum), news-editor (Tech News), challenge-editor (Reverse Coding),
    // and admin: the full admin dashboard (see isAdmin in middleware/authMiddleware.js).
    staffRoles: {
      type: [String],
      enum: ['moderator', 'news-editor', 'challenge-editor', 'hackathon-organizer', 'project-reviewer', 'aptitude-editor', 'admin'],
      default: [],
    },
    // GitHub OAuth identity for Project Hub verification; separate from the profile URL.
    githubConnection: {
      id: { type: Number, default: null },
      login: { type: String, default: '' },
      connectedAt: { type: Date, default: null },
    },
    // Saved resume (PDF or image on ImageKit), visible only to its owner.
    resume: {
      url: { type: String, default: '' },
      fileId: { type: String, default: '' },
      name: { type: String, default: '' },
      size: { type: Number, default: 0 },
      type: { type: String, default: '' },
      uploadedAt: { type: Date, default: null },
    },
    // Daily "Today in Tech" email (separate from the weekly newsletter).
    dailyNewsOptIn: { type: Boolean, default: false },
    newsletterOptIn: {
      type: Boolean,
      default: false,
    },
    updateEmailsOptOut: { type: Boolean, default: false },
    // Half-year race emails (admin announcements and the winners email): on
    // unless the member turns them off.
    raceEmailsOptOut: { type: Boolean, default: false },
    // Daily practice email (utils/dailyPractice.js): on unless turned off.
    practiceEmailsOptOut: { type: Boolean, default: false },
    // Birthday email (utils/birthdayJob.js): on unless turned off.
    birthdayEmailsOptOut: { type: Boolean, default: false },
    // When they were asked if they've graduated (utils/alumni.js), once only.
    graduationAskedAt: Date,
    // Last time the Android app was used or checked for notifications (kept to about 12 hours).
    appSeenAt: Date,
    // Notification types the student has muted (see utils/notify.js).
    mutedNotifications: {
      type: [String],
      default: [],
    },
    // Set by forum moderators: no forum posting until this date.
    forumMutedUntil: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('User', userSchema);
