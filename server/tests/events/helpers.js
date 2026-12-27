// A throwaway database and server for the event tests.
const path = require('path');
process.env.JWT_SECRET = 'test-secret';
process.env.IMAGEKIT_PRIVATE_KEY = 'x';
const { MongoMemoryServer } = require('mongodb-memory-server');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const SERVER = path.resolve(__dirname, '../..');
const load = (file) => require(path.join(SERVER, file));

async function start(routes) {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const app = express();
  app.use(express.json());
  routes.forEach(([at, file]) => app.use(at, load(file)));
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const server = app.listen(0);

  let fails = 0;
  const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${!ok && extra !== '' ? `  (${JSON.stringify(extra)})` : ''}`); };
  const ids = {};
  const tokens = {};
  const add = async (model, key, doc) => {
    const { insertedId } = await load(`models/${model}`).collection.insertOne(doc);
    ids[key] = String(insertedId);
    tokens[key] = jwt.sign({ id: ids[key] }, 'test-secret');
  };
  const call = async (method, url, body, who) => {
    const res = await fetch(`http://localhost:${server.address().port}/api${url}`, {
      method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${tokens[who]}` } : {}) }, body: body && JSON.stringify(body),
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };

  // The clock the server sees.
  const realNow = Date.now;
  let shift = 0;
  Date.now = () => realNow() + shift;
  const goTo = (time) => { shift = new Date(time).getTime() - realNow(); };

  const finish = async () => {
    server.close();
    await mongoose.disconnect();
    await mongo.stop();
    console.log(fails ? `\n${fails} failed` : '\nAll passed');
    process.exit(fails ? 1 : 0);
  };
  return { add, call, check, finish, goTo, ids, load };
}

// Runs a test file, and fails it if anything throws.
const run = (test) => test().catch((error) => { console.error(error); process.exit(1); });

module.exports = { run, start };
