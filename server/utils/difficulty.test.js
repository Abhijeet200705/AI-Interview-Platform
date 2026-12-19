const test = require('node:test');
const assert = require('node:assert/strict');
const { adaptDifficulty, getInitialDifficulty } = require('./difficulty');

test('chooses a starting difficulty from stated experience', () => {
  assert.equal(getInitialDifficulty(''), 'easy');
  assert.equal(getInitialDifficulty('6 months as a developer intern'), 'easy');
  assert.equal(getInitialDifficulty('3 years building web applications'), 'medium');
  assert.equal(getInitialDifficulty('7 years as a senior engineer'), 'hard');
});

test('changes difficulty after two consecutive strong or weak answers', () => {
  const afterOneStrong = adaptDifficulty({ difficulty: 'easy', score: 9 });
  assert.deepEqual(afterOneStrong, {
    difficulty: 'easy',
    strongAnswerStreak: 1,
    weakAnswerStreak: 0,
  });
  assert.deepEqual(adaptDifficulty({ ...afterOneStrong, score: 8 }), {
    difficulty: 'medium',
    strongAnswerStreak: 0,
    weakAnswerStreak: 0,
  });

  const afterOneWeak = adaptDifficulty({ difficulty: 'hard', score: 3 });
  assert.deepEqual(adaptDifficulty({ ...afterOneWeak, score: 4 }), {
    difficulty: 'medium',
    strongAnswerStreak: 0,
    weakAnswerStreak: 0,
  });
  assert.deepEqual(adaptDifficulty({ difficulty: 'easy', score: 10, strongAnswerStreak: 1 }), {
    difficulty: 'medium',
    strongAnswerStreak: 0,
    weakAnswerStreak: 0,
  });
});

test('resets streaks after a neutral answer and validates scores', () => {
  assert.deepEqual(
    adaptDifficulty({ difficulty: 'medium', score: 6, strongAnswerStreak: 1, weakAnswerStreak: 1 }),
    { difficulty: 'medium', strongAnswerStreak: 0, weakAnswerStreak: 0 },
  );
  assert.throws(() => adaptDifficulty({ difficulty: 'medium', score: 11 }), /integer from 1 to 10/);
});
