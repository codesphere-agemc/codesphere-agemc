// Shared labels for Project Hub Build Challenges.

export const CHALLENGE_TYPES = [
  { id: 'implementation', label: 'Implementation', icon: 'bi-hammer' },
  { id: 'debugging', label: 'Debugging', icon: 'bi-bug' },
  { id: 'system-design', label: 'System Design', icon: 'bi-diagram-3' },
  { id: 'ai-engineering', label: 'AI Engineering', icon: 'bi-cpu' },
];

export const CHALLENGE_DIFFICULTIES = ['Easy', 'Medium', 'Hard'];

export const typeOf = (id) => CHALLENGE_TYPES.find((t) => t.id === id) || CHALLENGE_TYPES[0];

// What a student's status means on a card or detail page.
export const MY_STATUS = {
  new: { label: 'Not started', tone: '' },
  started: { label: 'In progress', tone: 'info' },
  submitted: { label: 'Under review', tone: 'warn' },
  returned: { label: 'Returned: fix and resubmit', tone: 'bad' },
  passed: { label: 'Passed', tone: 'good' },
};
