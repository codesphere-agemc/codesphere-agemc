// A rejected GITHUB_TOKEN must not take the open-source board down with it.
process.env.GITHUB_TOKEN = 'expired';
const { githubFetch } = require('../../utils/githubFetch');

let fails = 0;
const check = (label, ok) => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`); };

(async () => {
  const calls = [];
  let status = 200;
  const realNow = Date.now;
  console.error = () => {};
  global.fetch = async (url, { headers }) => {
    calls.push(headers.Authorization || 'none');
    return { ok: !headers.Authorization || status === 200, status: headers.Authorization ? status : 200, kept: headers.Accept };
  };
  const first = await githubFetch('https://api.github.com/x', { headers: { Accept: 'json' } });
  check('a good token is used, and the other headers kept', first.ok && calls.join() === 'Bearer expired' && first.kept === 'json');
  status = 403;
  check('a rate limit is passed on, not retried', (await githubFetch('https://api.github.com/x')).status === 403 && calls.length === 2);
  status = 401;
  check('a rejected token: tried again without it', (await githubFetch('https://api.github.com/x')).ok && calls.slice(2).join() === 'Bearer expired,none');
  check('and not sent again straight away', (await githubFetch('https://api.github.com/x')).ok && calls.slice(4).join() === 'none');
  Date.now = () => realNow() + 61 * 60 * 1000;
  status = 200;
  await githubFetch('https://api.github.com/x');
  check('tried again after an hour', calls.at(-1) === 'Bearer expired');
  console.log(fails ? `${fails} FAILED` : 'All GitHub checks passed.');
  process.exit(fails ? 1 : 0);
})();
