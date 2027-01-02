# Internships & Professors

The page is `/internships-professors`, in the Community menu. It shows only what companies, government schemes and institutes publish themselves, and every entry links to its source.

## How it stays up to date

The server refreshes it on its own, like the hackathon list:

- **Internships:** once a day.
- **Professors:** every 30 days, each person's official page is read again.

If the server was asleep or restarting, it catches up within a minute of starting. Set `OPPORTUNITY_SYNC=off` to stop it. No API keys are needed.

To refresh by hand, from `server/`:

```bash
npm run refresh:opportunities                  # internships, and professors if they are due
npm run refresh:opportunities -- internships   # only internships
npm run refresh:opportunities -- professors    # only professors, even if checked recently
npm run check:opportunities                    # run the checks and print every total, without reading any site
```

These use the database in `server/.env`. The refresh prints how many entries it found, every source that failed and the result of the checks. The server logs the same lines, and the last result of each source is in the `opportunityrefreshes` collection.

## The automatic checks

They run after every refresh, and `check:opportunities` exits with an error if one fails:

- At least 90% of the internships are in India, and none outside India is on-site or hybrid.
- Every internship is for undergraduates in engineering, with a work mode, company and place.
- There are at least 200 professors, each with a name, title, institute, field and official link.
- Every BTech label has a quote and a link behind it.
- There are no duplicates, nobody at two institutes, and no private email addresses or mobile numbers.

## When a source fails

- It keeps the listings it had, and the failure is logged. An empty job board counts as a failure.
- After 3 days without a successful read, its cards say when they were last confirmed. After 30 days they are hidden.
- A listing goes when its board no longer has it or its deadline has passed.

## What counts as an internship here

The rules are in `server/utils/internshipRules.js`:

- **Place:** in India, or remote and open to students in India. Remote roles abroad are cut to 10% of the list if there are more.
- **Level:** undergraduate. A listing that needs a master's, a PhD, a finished degree or full-time experience is left out, and so is one from an employer that charges students a fee.
- **Year of study:** only from a year or graduation year in the listing. Otherwise the card says "Year not stated". A graduation year is turned into a year of study again each time the list is shown.
- **Field:** from the title, then the team, then the skills.

## Add a company

Edit `server/data/internshipCompanies.js`. The comment at the top explains how to find a company's board name. Then run the refresh and look for the company in the failures.

Greenhouse, Lever, Ashby, Workday and Amazon Jobs can be read. Choose companies with jobs in India.

## AICTE's internship portal

Most listings come from AICTE, the government's internship portal. It has many small employers, so at most 5 listings are shown from each, and only engineering work is kept. Students apply on the portal with their own account.

## Add a research programme

Copy an entry in `server/data/internshipProgrammes.js`; the comment at the top explains each part. A deadline is shown only if the official page states one that is still to come. Once it has passed, the programme is hidden until the page gives a new one.

## Professors

`server/data/professors/` has one file for each institute. They are written by a collector that reads the official pages listed in `server/data/facultyPages.js`. Don't edit them by hand: the next run replaces them.

To add an institute or a department, add a line to `facultyPages.js` (the comment at the top explains each option), then from `server/`:

```bash
npm run collect:professors -- iitk nitt   # only these
npm run collect:professors                # every institute not done in the last 25 days
```

- It does one institute at a time and saves each when it is done, so a run that stops carries on where it left off.
- An institute that can't be read keeps its last file, and is named at the end.
- Pages are kept in `server/.cache/` for 25 days. Delete that folder to read everything again.
- An email or phone number is kept only if the institute's own page shows it. Nothing is guessed, and addresses that a site hides from programs are left hidden.
- Only regular faculty are kept. Contract, visiting, adjunct and retired staff are left out, and so are departments outside engineering.
- People who work somewhere else now are left out too: past faculty, anyone on lien or deputation, and affiliates whose own post is at another university.
- Someone who has moved may stay on their old institute's page for years. The checks notice the same name with the same topics at two institutes. Add the old one to `moved` in `facultyPages.js`, with a link to the newer page.
- Some institutes don't say who is in which department. Their people are kept only if most of their own research topics are engineering ones, and no department is shown.

Some institutes aren't listed because their pages can't be read this way: the list is built by a script, needs a login, or is closed to programs by `robots.txt`. Don't work around that.

Look through the changes before you commit them. Run it again about once a term to pick up new professors: the monthly check in the server doesn't add anyone. That check does this:

- **A new title** on the official page is shown automatically.
- **Someone no longer listed** is hidden.
- **A quote that has gone** from its page takes the BTech label with it.
- **A page that can't be read** changes nothing for 100 days after the last good check. Then its people are hidden.

### BTech labels

A label is shown only after someone has read the sentence behind it. The collector finds likely sentences and writes the new ones to `server/.cache/to-review.json`. Open each link, then add its `key` to `server/data/btechReviewed.json` with one of these:

- `"open"`: the page says BTech students can apply or work with them now.
- `"guided"`: the page lists BTech projects or interns they have guided.
- `false`: neither. For example, it is only for PhD students, or there are no vacancies.

Then run the collector again for that institute. Everyone else is shown as "Not confirmed".

A list of students is quoted by its heading only, such as "B.Tech Projects". The students didn't ask to be named here, so don't add their names to `btechReviewed.json` either.

## Rules for reading other sites

`server/utils/politeFetch.js` follows each site's `robots.txt` and its crawl delay, and asks each site for one page at a time with at least a second between them. Don't add LinkedIn or Internshala: their terms don't allow it. A LinkedIn link is shown only if a professor's own official page gives it.
