// Refreshes the Internships & Professors page now. Usage (from server/):
//   npm run refresh:opportunities                 internships, and professors if a month has passed
//   npm run refresh:opportunities -- internships  only internships
//   npm run refresh:opportunities -- professors   only professors, even if checked recently
require('dotenv').config();
const mongoose = require('mongoose');
const { PARTS, isDue, refresh, report, verify } = require('../utils/opportunities');

async function main() {
  const asked = process.argv.slice(2);
  const unknown = asked.find((part) => !PARTS[part]);
  if (unknown) throw new Error(`"${unknown}" isn't one of: ${Object.keys(PARTS).join(', ')}`);
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is missing from .env');
  if (process.env.NODE_ENV !== 'production') require('dns').setServers(['8.8.8.8', '1.1.1.1']);
  await mongoose.connect(process.env.MONGODB_URI);

  const parts = asked.length ? asked : ['internships', ...(await isDue('professors') ? ['professors'] : [])];
  let worked = true;
  await Promise.all(parts.map(async (part) => {
    const sources = await refresh(part);
    console.log(`${report(part, sources)}\n${(await verify(part)).text}`);
    worked &&= sources.some((source) => source.ok);
  }));
  if (!worked) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
