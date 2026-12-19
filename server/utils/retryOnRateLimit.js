async function retryOnRateLimit(operation, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))) {
  let retries = 0;

  while (true) {
    try {
      return await operation();
    } catch (err) {
      const status = err.status || err.statusCode || err.response?.status;
      if (status !== 429 || retries >= 2) {
        throw err;
      }

      await wait(250 * (2 ** retries));
      retries += 1;
    }
  }
}

module.exports = { retryOnRateLimit };
