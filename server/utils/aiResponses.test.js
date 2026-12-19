const test = require('node:test');
const assert = require('node:assert/strict');
const { parseEvaluation, parseFollowUpDecision, parseResumeSummary } = require('./aiResponses');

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
