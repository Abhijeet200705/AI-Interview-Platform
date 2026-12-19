const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const jwt = require('jsonwebtoken');
const express = require('express');
const Interview = require('../models/Interview');
const User = require('../models/User');

async function createTestServer(t, { generateText }) {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  const candidateId = '64b000000000000000000001';
  const interviewId = '64b000000000000000000003';
  const questionIds = [
    '64b000000000000000000004',
    '64b000000000000000000005',
    '64b000000000000000000006',
    '64b000000000000000000007',
    '64b000000000000000000008',
  ];
  const user = {
    _id: candidateId,
    skills: ['JavaScript'],
    preferredJobRole: 'Developer',
    experience: '1 year',
  };
  const userQuery = {
    select: async () => user,
    then: (resolve, reject) => Promise.resolve(user).then(resolve, reject),
  };
  let state;
  const geminiPath = require.resolve('../config/gemini');
  const routePath = require.resolve('./InterviewRoutes');
  const originalGeminiModule = require.cache[geminiPath];
  require.cache[geminiPath] = { exports: { generateText } };
  delete require.cache[routePath];
  const router = require('./InterviewRoutes');
  const app = express();
  app.use(express.json());
  app.use('/api/interview', router);
  const server = http.createServer(app);

  t.mock.method(User, 'findById', () => userQuery);
  t.mock.method(Interview, 'create', async (document) => {
    state = {
      ...document,
      _id: interviewId,
      user: candidateId,
      status: document.status || 'in-progress',
      aptitudeAnsweredCount: document.aptitudeAnsweredCount || 0,
      aptitudeCorrectCount: document.aptitudeCorrectCount || 0,
      strongAnswerStreak: document.strongAnswerStreak || 0,
      weakAnswerStreak: document.weakAnswerStreak || 0,
      questions: document.questions.map((question, index) => ({
        ...question,
        _id: questionIds[index],
      })),
      save: async () => {},
    };
    return state;
  });
  t.mock.method(Interview, 'findById', async () => state);
  t.mock.method(Interview, 'findOneAndUpdate', async (_filter, update) => {
    if (state.activeAnswerRequestId) return null;
    state.activeAnswerRequestId = update.$set.activeAnswerRequestId;
    state.activeAnswerQuestionId = update.$set.activeAnswerQuestionId;
    return state;
  });
  t.mock.method(Interview, 'updateOne', async () => ({ modifiedCount: 1 }));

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

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/interview`;
  const token = jwt.sign({ id: candidateId }, process.env.JWT_SECRET);
  const request = (path, body) => fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  return { request, getState: () => state };
}

test('aptitude round scores answers deterministically and hides answer keys until completion', async (t) => {
  const generatedQuestions = Array.from({ length: 5 }, (_, index) => ({
    question: `Question ${index + 1}`,
    options: ['3', '4', '5', '6'],
    correctIndex: 1,
    explanation: 'Two plus two is four.',
    topic: index < 3 ? 'Arithmetic' : 'Reasoning',
  }));
  const { request, getState } = await createTestServer(t, {
    generateText: async () => JSON.stringify({ questions: generatedQuestions }),
  });

  const startResponse = await request('/start', { type: 'aptitude' });
  assert.equal(startResponse.status, 201);
  const started = await startResponse.json();
  assert.equal(started.aptitudeQuestion.question, 'Question 1');
  assert.equal(Object.hasOwn(started.aptitudeQuestion, 'correctIndex'), false);

  const invalidAnswer = await request(`/${started.interviewId}/answer`, {
    questionId: started.question._id,
    requestId: '4bf92f35-0c1a-4d4a-9b41-6f7a7c149a01',
    answer: '4',
  });
  assert.equal(invalidAnswer.status, 400);

  let response;
  for (let index = 0; index < 5; index += 1) {
    response = await request(`/${started.interviewId}/answer`, {
      questionId: getState().questions[index]._id,
      requestId: `4bf92f35-0c1a-4d4a-9b41-6f7a7c149a0${index + 1}`,
      answer: index === 4 ? '0' : '1',
    });
    assert.equal(response.status, 200);
  }

  const result = await response.json();
  assert.equal(result.status, 'completed');
  assert.equal(result.aptitudeResult.correctAnswers, 4);
  assert.equal(result.aptitudeResult.overallScore, 80);
  assert.equal(getState().evaluation.overallScore, 80);
  assert.deepEqual(
    getState().evaluation.topics.map(({ name, score }) => ({ name, score })),
    [{ name: 'Arithmetic', score: 100 }, { name: 'Reasoning', score: 50 }],
  );
});

test('coding submissions are reviewed, cached, and never executed', async (t) => {
  const problem = {
    title: 'Find a pair',
    statement: 'Return the indices of two values that sum to a target.',
    constraints: ['At least two values are provided.'],
    examples: [{ input: '[2, 7], target = 9', output: '[0, 1]', explanation: '2 + 7 = 9.' }],
  };
  const category = { score: 80, feedback: 'Reasoned through the example.' };
  const review = {
    overallScore: 80,
    correctness: category,
    complexity: category,
    edgeCases: category,
    style: category,
    explanation: category,
    summary: 'A clear and plausible approach.',
  };
  let generationCount = 0;
  const { request, getState } = await createTestServer(t, {
    generateText: async () => {
      generationCount += 1;
      return generationCount === 1
        ? JSON.stringify(problem)
        : JSON.stringify(review);
    },
  });

  const startResponse = await request('/start', { type: 'coding' });
  assert.equal(startResponse.status, 201);
  const started = await startResponse.json();
  assert.equal(started.codingProblem.title, problem.title);

  const submission = {
    requestId: '4bf92f35-0c1a-4d4a-9b41-6f7a7c149a11',
    language: 'javascript',
    code: 'return [0, 1];',
    explanation: 'I would use a map to find the complement.',
  };
  const firstResponse = await request(`/${started.interviewId}/coding-submission`, submission);
  assert.equal(firstResponse.status, 200);
  assert.equal((await firstResponse.json()).overallScore, 80);
  assert.equal(getState().codingSubmission.code, submission.code);
  assert.equal(getState().status, 'completed');

  const retryResponse = await request(`/${started.interviewId}/coding-submission`, submission);
  assert.equal(retryResponse.status, 200);
  assert.equal((await retryResponse.json()).overallScore, 80);
  assert.equal(generationCount, 2);
});
