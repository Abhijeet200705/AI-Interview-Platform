const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const jwt = require('jsonwebtoken');
const express = require('express');
const Interview = require('../models/Interview');
const User = require('../models/User');

test('answer requests enforce ownership and return a cached result for duplicate submissions', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  const candidateId = '64b000000000000000000001';
  const otherUserId = '64b000000000000000000002';
  const interviewId = '64b000000000000000000003';
  const questionId = '64b000000000000000000004';
  let aiCalls = 0;
  const state = {
    _id: interviewId,
    user: candidateId,
    type: 'technical',
    status: 'in-progress',
    difficulty: 'easy',
    strongAnswerStreak: 0,
    weakAnswerStreak: 0,
    questions: [{ _id: questionId, text: 'Explain a design choice.' }],
    violations: [],
    save: async () => {},
  };

  const geminiPath = require.resolve('../config/gemini');
  const routePath = require.resolve('./InterviewRoutes');
  const originalGeminiModule = require.cache[geminiPath];
  require.cache[geminiPath] = {
    exports: {
      generateText: async () => {
        aiCalls += 1;
        return JSON.stringify({ action: 'end_round', question: '', score: 8 });
      },
    },
  };
  delete require.cache[routePath];
  const router = require('./InterviewRoutes');
  const app = express();
  app.use(express.json());
  app.use('/api/interview', router);
  const server = http.createServer(app);

  let releaseCandidateLookup;
  let signalCandidateLookup;
  const candidateLookupStarted = new Promise((resolve) => {
    signalCandidateLookup = resolve;
  });
  const candidateLookupBlocked = new Promise((resolve) => {
    releaseCandidateLookup = resolve;
  });
  let nonAuthUserLookups = 0;

  t.mock.method(User, 'findById', (id) => {
    const user = {
      _id: id.toString(),
      skills: ['JavaScript'],
      preferredJobRole: 'Developer',
      experience: '1 year',
    };
    return {
      select: async () => user,
      then: (resolve, reject) => {
        nonAuthUserLookups += 1;
        if (nonAuthUserLookups === 1) {
          signalCandidateLookup();
          return candidateLookupBlocked.then(() => resolve(user), reject);
        }
        return Promise.resolve(user).then(resolve, reject);
      },
    };
  });
  t.mock.method(Interview, 'findById', async () => state);
  t.mock.method(Interview, 'findOneAndUpdate', async (filter, update) => {
    if (state.activeAnswerRequestId) return null;
    state.activeAnswerRequestId = update.$set.activeAnswerRequestId;
    state.activeAnswerQuestionId = update.$set.activeAnswerQuestionId;
    return state;
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    delete require.cache[routePath];
    if (originalGeminiModule) require.cache[geminiPath] = originalGeminiModule;
    else delete require.cache[geminiPath];
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const url = `http://127.0.0.1:${server.address().port}/api/interview/${interviewId}/answer`;
  const body = JSON.stringify({
    answer: 'I chose this design because it is simpler.',
    questionId,
    requestId: '4bf92f35-0c1a-4d4a-9b41-6f7a7c149a01',
  });
  const makeRequest = (userId, requestBody = body) => fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${jwt.sign({ id: userId }, process.env.JWT_SECRET)}`,
      'Content-Type': 'application/json',
    },
    body: requestBody,
  });

  const unauthorized = await makeRequest(otherUserId);
  assert.equal(unauthorized.status, 403);

  const firstSubmission = makeRequest(candidateId);
  await candidateLookupStarted;
  const duplicateSubmission = await makeRequest(candidateId);
  assert.equal(duplicateSubmission.status, 409);

  releaseCandidateLookup();
  const firstResponse = await firstSubmission;
  assert.equal(firstResponse.status, 200);
  assert.equal((await firstResponse.json()).status, 'completed');

  const retryBody = JSON.stringify({
    answer: 'I chose this design because it is simpler.',
    questionId,
    requestId: '4bf92f35-0c1a-4d4a-9b41-6f7a7c149a02',
  });
  const retryResponse = await makeRequest(candidateId, retryBody);
  assert.equal(retryResponse.status, 200);
  assert.equal((await retryResponse.json()).status, 'completed');
  assert.equal(aiCalls, 1);
});
