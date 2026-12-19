const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseEvaluation,
  parseFollowUpDecision,
  parseResumeSummary,
  parseCodingProblem,
  parseCodingReview,
  parseAptitudeSet,
} = require('./aiResponses');

test('parses a fenced follow-up response', () => {
  assert.deepEqual(
    parseFollowUpDecision('```json\n{"action":"follow_up","question":"Can you explain why?","score":8}\n```'),
    { action: 'follow_up', question: 'Can you explain why?', score: 8 },
  );
});

test('rejects invalid follow-up actions instead of ending the interview', () => {
  assert.throws(
    () => parseFollowUpDecision('{"action":"unknown","question":"","score":5}'),
    /invalid interview decision/,
  );
  assert.throws(
    () => parseFollowUpDecision('{"action":"follow_up","question":"More detail?","score":11}'),
    /invalid interview decision/,
  );
});

test('parses a valid evaluation and rejects out-of-range scores', () => {
  const response = JSON.stringify({
    overallScore: 82,
    criteria: [{ name: 'Accuracy', score: 80, feedback: 'Mostly correct.' }],
    topics: [{ name: 'React', score: 84, feedback: 'Explained hooks clearly.' }],
    strengths: ['Clear reasoning'],
    improvements: ['More detail'],
    summary: 'Good interview.',
  });

  assert.deepEqual(
    parseEvaluation(response),
    {
      overallScore: 82,
      criteria: [{ name: 'Accuracy', score: 80, feedback: 'Mostly correct.' }],
      topics: [{ name: 'React', score: 84, feedback: 'Explained hooks clearly.' }],
      strengths: ['Clear reasoning'],
      improvements: ['More detail'],
      summary: 'Good interview.',
    },
  );
  assert.throws(
    () => parseEvaluation(JSON.stringify({
      overallScore: 120,
      criteria: [{ name: 'Accuracy', score: 80, feedback: 'Good.' }],
      topics: [],
      strengths: [],
      improvements: [],
      summary: 'Bad score.',
    })),
    /invalid interview evaluation/,
  );
});

test('parses a structured resume summary and rejects unexpected fields', () => {
  const summary = {
    skills: [' React '],
    projects: [{ name: 'Portfolio', description: 'Built a portfolio site.', technologies: ['React'] }],
    experience: [{ title: 'Developer Intern', company: 'Example Co.', dates: '2024', description: 'Built features.' }],
    education: [{ degree: 'BSc', institution: 'Example University', year: '2025' }],
  };

  assert.deepEqual(parseResumeSummary(JSON.stringify(summary)), {
    skills: ['React'],
    projects: [{ name: 'Portfolio', description: 'Built a portfolio site.', technologies: ['React'] }],
    experience: [{ title: 'Developer Intern', company: 'Example Co.', dates: '2024', description: 'Built features.' }],
    education: [{ degree: 'BSc', institution: 'Example University', year: '2025' }],
  });
  assert.throws(
    () => parseResumeSummary(JSON.stringify({ ...summary, admin: true })),
    /invalid resume summary/,
  );
});

test('validates coding problems and structured code reviews', () => {
  const problem = {
    title: 'Find a pair',
    statement: 'Return indices of two values that sum to a target.',
    constraints: ['At least two values are provided.'],
    examples: [{ input: '[2, 7], target = 9', output: '[0, 1]', explanation: '2 + 7 = 9.' }],
  };
  assert.deepEqual(parseCodingProblem(JSON.stringify(problem)), problem);
  assert.throws(
    () => parseCodingProblem(JSON.stringify({ ...problem, solution: 'return []' })),
    /invalid coding problem/,
  );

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
  assert.deepEqual(parseCodingReview(JSON.stringify(review)), review);
  assert.throws(
    () => parseCodingReview(JSON.stringify({ ...review, correctness: { ...category, score: 101 } })),
    /invalid coding review/,
  );
});

test('validates exactly five aptitude questions with four distinct choices', () => {
  const question = {
    question: 'What is 2 + 2?',
    options: ['3', '4', '5', '6'],
    correctIndex: 1,
    explanation: 'Adding two and two gives four.',
    topic: 'Arithmetic',
  };
  const questions = Array.from({ length: 5 }, (_, index) => ({
    ...question,
    question: `${question.question} (${index + 1})`,
  }));
  assert.equal(parseAptitudeSet(JSON.stringify({ questions })).length, 5);
  assert.throws(
    () => parseAptitudeSet(JSON.stringify({ questions: questions.slice(1) })),
    /invalid aptitude question set/,
  );
  assert.throws(
    () => parseAptitudeSet(JSON.stringify({
      questions: questions.map((item, index) => index === 0
        ? { ...item, options: ['same', 'same', 'other', 'last'] }
        : item),
    })),
    /invalid aptitude question set/,
  );
});
