const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const jwt = require('jsonwebtoken');
const express = require('express');
const User = require('../models/User');
const geminiPath = require.resolve('../config/gemini');
const originalGeminiModule = require.cache[geminiPath];
require.cache[geminiPath] = { exports: { generateText: async () => '' } };
const profileRoutes = require('./profileRoutes');
if (originalGeminiModule) require.cache[geminiPath] = originalGeminiModule;
else delete require.cache[geminiPath];

test('profile updates accept editable fields and reject unexpected fields', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  const userId = '64b000000000000000000001';
  const currentUser = { _id: userId, role: 'student' };
  let savedProfile;
  const userQuery = {
    select: async () => currentUser,
    then: (resolve, reject) => Promise.resolve(currentUser).then(resolve, reject),
  };
  t.mock.method(User, 'findById', () => userQuery);
  t.mock.method(User, 'findByIdAndUpdate', (_id, update) => ({
    select: async () => {
      savedProfile = { ...update.$set, email: 'candidate@example.test', role: 'student' };
      return savedProfile;
    },
  }));

  const app = express();
  app.use(express.json());
  app.use('/api/profile', profileRoutes);
  const server = http.createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const url = `http://127.0.0.1:${server.address().port}/api/profile`;
  const headers = {
    Authorization: `Bearer ${jwt.sign({ id: userId }, process.env.JWT_SECRET)}`,
    'Content-Type': 'application/json',
  };
  const profile = {
    name: 'Candidate',
    preferredJobRole: 'Software Engineer',
    experience: '2 years',
    skills: ['JavaScript', 'Node.js'],
  };

  const response = await fetch(url, {
    method: 'PUT',
    headers,
    body: JSON.stringify(profile),
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).user, {
    ...profile,
    email: 'candidate@example.test',
    role: 'student',
  });
  assert.deepEqual(savedProfile, {
    ...profile,
    email: 'candidate@example.test',
    role: 'student',
  });

  const invalidResponse = await fetch(url, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ ...profile, role: 'admin' }),
  });
  assert.equal(invalidResponse.status, 400);
});
