const test = require('node:test');
const assert = require('node:assert/strict');
const { parseEvaluation, parseFollowUpDecision } = require('./aiResponses');

test('parses a fenced follow-up response', () => {
  assert.deepEqual(
    parseFollowUpDecision('```json\n{"action":"follow_up","question":"Can you explain why?"}\n```'),
    { action: 'follow_up', question: 'Can you explain why?' },
  );
});

test('rejects invalid follow-up actions instead of ending the interview', () => {
  assert.throws(
    () => parseFollowUpDecision('{"action":"unknown","question":""}'),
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
