// fetch() for api.github.com with the optional GITHUB_TOKEN. An expired or
// revoked token (401) is retried without it: public data needs none, only the
// hourly limit is lower. The token is then left out for an hour, because GitHub
// blocks an address that keeps sending a bad one.
const REST_MS = 60 * 60 * 1000;

let rejectedAt = 0;

async function githubFetch(url, { headers = {}, timeout = 10000, ...options } = {}) {
  const send = (extra) => fetch(url, { ...options, headers: { ...headers, ...extra }, signal: AbortSignal.timeout(timeout) });
  const token = process.env.GITHUB_TOKEN;
  if (!token || Date.now() - rejectedAt < REST_MS) return send();
  const response = await send({ Authorization: `Bearer ${token}` });
  if (response.status !== 401) return response;
  rejectedAt = Date.now();
  console.error('GitHub rejected GITHUB_TOKEN (401). Carrying on without it: put a new token in the environment.');
  return send();
}

module.exports = { githubFetch };
