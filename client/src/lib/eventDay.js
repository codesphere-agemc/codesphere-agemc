// Dates and links shared by check-in, event certificates and feedback.
const india = (at, options) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...options }).format(new Date(at));

export const eventDay = (at) => india(at, { weekday: 'long', day: 'numeric', month: 'long' });
export const shortDay = (at) => india(at, { day: 'numeric', month: 'short', year: 'numeric' });
export const eventTime = (at) => india(at, { hour: 'numeric', minute: '2-digit' });

export const feedbackPath = (id) => `/feedback/${id}`;
export const checkInPath = (id) => `/check-in/${id}`;
export const afterEventPath = (id) => `/admin/events/${id}`;
export const checkInScreenPath = (id) => `/admin/events/${id}/check-in`;
