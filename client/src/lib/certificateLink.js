// Kept apart from certificate.js, which brings the drawing code with it.
export const certificatePath = (code) => `/certificate/${code}`;
export const resultCertificatesPath = (id) => `/admin/results/${id}/certificates`;
export const isEventCertificate = (code) => /^ev-/i.test(code || '');
