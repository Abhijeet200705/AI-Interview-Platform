const test = require('node:test');
const assert = require('node:assert/strict');
const { retryOnRateLimit } = require('./retryOnRateLimit');

test('retries rate limits twice with exponential backoff', async () => {
  let calls = 0;
  const delays = [];
  const result = await retryOnRateLimit(
    async () => {
      calls += 1;
      if (calls < 3) {
        const error = new Error('Rate limited');
        error.status = 429;
        throw error;
      }
      return 'ok';
    },
    async (delay) => delays.push(delay),
  );

  assert.equal(result, 'ok');
  assert.equal(calls, 3);
  assert.deepEqual(delays, [250, 500]);
});

test('does not retry non-rate-limit failures or exceed two retries', async () => {
  let calls = 0;
  const serverError = Object.assign(new Error('Server error'), { status: 500 });
  await assert.rejects(
    retryOnRateLimit(async () => {
      calls += 1;
      throw serverError;
    }, async () => {}),
    serverError,
  );
  assert.equal(calls, 1);

  calls = 0;
  const rateLimitError = Object.assign(new Error('Rate limited'), { status: 429 });
  await assert.rejects(
    retryOnRateLimit(async () => {
      calls += 1;
      throw rateLimitError;
    }, async () => {}),
    rateLimitError,
  );
  assert.equal(calls, 3);
});
