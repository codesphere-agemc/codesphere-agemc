# Internships & Professors

The page is `/internships-professors`, in the Community menu. It shows only what companies and universities publish themselves, and every entry links to its source.

## How it stays up to date

The server refreshes it on its own, like the hackathon list:

- **Internships:** once a day.
- **Professors:** every 30 days.

If the server was asleep or restarting, it catches up within a minute of starting. Set `OPPORTUNITY_SYNC=off` to stop it. No API keys are needed.

To refresh by hand, from `server/`:

```bash
npm run refresh:opportunities                  # internships, and professors if they are due
npm run refresh:opportunities -- internships   # only internships
npm run refresh:opportunities -- professors    # only professors, even if checked recently
```

The command uses the database in `server/.env`. It prints how many entries it found and every source that failed. The server logs the same lines, and the last result of each source is in the `opportunityrefreshes` collection.

## When a source fails

- It keeps the listings it had, and the failure is logged. An empty job board counts as a failure.
- After 3 days without a successful read, its cards say when they were last confirmed. After 30 days they are hidden.
- A listing goes when its board no longer has it or its deadline has passed.

## Add a company

Edit `server/data/internshipCompanies.js`. The comment at the top explains how to find a company's board name. Then run the refresh and look for the company in the failures.

Only companies on Greenhouse, Lever or Ashby can be added. Choose ones that hire in India or remotely. Internships are matched to AI, CSE, ECE and EE by their title, then by their team; the words are at the top of `server/utils/internships.js`.

## Add a research programme

Copy an entry in `server/data/internshipProgrammes.js`; the comment at the top explains each part. A deadline is shown only if the official page states one that is still to come. Once it has passed, the programme is hidden until the page gives a new one.

Some pages have the year in their address, such as CERN's. Check those once a year.

## Add a professor

Add a line to `server/data/professors.json`:

```json
{"name":"…","title":"Associate Professor","field":"ECE","university":"…","department":"…","interests":["…"],"url":"https://official-profile","source":"https://official-list","checked":"2027-01-02"}
```

- `title`, `university` and `interests` come from the university's own page. Leave out anyone whose official pages don't agree or can't be read.
- `source` is the page with the name followed by the title. Leave it out if that is `url`.
- `checked` is the day you looked.
- `nameOnPage` is for a page that writes the name differently. `confirm` is a list of phrases to look for instead, when the title isn't next to the name.
- Only public academic information: no phone numbers, home addresses or email addresses.

Then run `npm run refresh:opportunities -- professors`. It reports anyone it can't find. In the monthly check:

- **A new title** on the official page is shown automatically.
- **Someone no longer listed** is hidden. If they moved, update their line.
- **A page that can't be read** changes nothing for 100 days after the last good check, then its people are hidden.

## Rules for reading other sites

`server/utils/politeFetch.js` follows each site's `robots.txt` and its crawl delay, and asks each site for one page at a time with at least a second between them. Don't add LinkedIn or Internshala.
