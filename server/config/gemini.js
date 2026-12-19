const Groq = require('groq-sdk');
const { retryOnRateLimit } = require('../utils/retryOnRateLimit');

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0 });

async function generateText(prompt) {
  return retryOnRateLimit(async () => {
    const completion = await groq.chat.completions.create({
      messages: [{ role: 'user', content: prompt }],
      model: 'openai/gpt-oss-20b',
    });
    return completion.choices[0]?.message?.content || '';
  });
}

module.exports = { generateText };