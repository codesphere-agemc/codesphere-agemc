// Checks the lists on the Internships & Professors page as they are now, and
// prints the totals. Fails if a check does. Reads the database in .env.
//   npm run check:opportunities
require('dotenv').config();
const mongoose = require('mongoose');
const { PARTS, verify } = require('../utils/opportunities');

const count = (items, keysOf) => {
  const counts = new Map();
  for (const item of items) for (const key of [keysOf(item)].flat()) counts.set(key, (counts.get(key) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([key, n]) => `${key} ${n}`).join(', ');
};
const TOTALS = {
  internships: [['work mode', (x) => x.mode], ['field', (x) => x.fields], ['year', (x) => (x.years.length ? x.years.map((year) => `year ${year}`) : 'not stated')], ['from', (x) => x.kind]],
  professors: [['institute', (x) => x.institute], ['field', (x) => x.fields], ['main field', (x) => x.fields[0]], ['BTech label', (x) => x.btech.label], ['title', (x) => x.title], ['contact', (x) => (x.email ? 'email' : x.phone ? 'phone only' : 'official page only')]],
};

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is missing from .env');
  if (process.env.NODE_ENV !== 'production') require('dns').setServers(['8.8.8.8', '1.1.1.1']);
  await mongoose.connect(process.env.MONGODB_URI);
  for (const part of Object.keys(PARTS)) {
    const items = await PARTS[part].list();
    const { ok, text } = await verify(part);
    console.log(`${part}: ${items.length}\n${text}`);
    for (const [name, keysOf] of TOTALS[part]) console.log(`  by ${name}: ${count(items, keysOf)}`);
    if (!ok) process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
