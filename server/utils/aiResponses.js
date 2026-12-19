function parseJsonResponse(response) {
  if (typeof response !== 'string' || !response.trim()) {
    throw new Error('AI returned an empty response');
  }

  const cleaned = response
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');

  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error('AI returned invalid JSON');
  }
}

function parseFollowUpDecision(response) {
  const decision = parseJsonResponse(response);
  const actions = ['follow_up', 'next_topic', 'end_round'];

  if (
    !decision ||
    typeof decision !== 'object' ||
    Array.isArray(decision) ||
    !actions.includes(decision.action) ||
    typeof decision.question !== 'string' ||
    (decision.action !== 'end_round' && !decision.question.trim())
  ) {
    throw new Error('AI returned an invalid interview decision');
  }

  return { action: decision.action, question: decision.question.trim() };
}

function parseEvaluation(response) {
  const evaluation = parseJsonResponse(response);
  const validStringList = (value) =>
    Array.isArray(value) && value.every((item) => typeof item === 'string');
  const validScores = (value) =>
    Array.isArray(value) &&
    value.every((item) =>
      item &&
      typeof item.name === 'string' &&
      item.name.trim() &&
      Number.isFinite(item.score) &&
      item.score >= 0 &&
      item.score <= 100 &&
      typeof item.feedback === 'string' &&
      item.feedback.trim(),
    );

  if (
    !evaluation ||
    typeof evaluation !== 'object' ||
    Array.isArray(evaluation) ||
    !Number.isFinite(evaluation.overallScore) ||
    evaluation.overallScore < 0 ||
    evaluation.overallScore > 100 ||
    !validScores(evaluation.criteria) ||
    !evaluation.criteria.length ||
    !validScores(evaluation.topics) ||
    !validStringList(evaluation.strengths) ||
    !validStringList(evaluation.improvements) ||
    typeof evaluation.summary !== 'string' ||
    !evaluation.summary.trim()
  ) {
    throw new Error('AI returned an invalid interview evaluation');
  }

  return {
    overallScore: evaluation.overallScore,
    criteria: evaluation.criteria,
    topics: evaluation.topics,
    strengths: evaluation.strengths,
    improvements: evaluation.improvements,
    summary: evaluation.summary.trim(),
  };
}

module.exports = { parseFollowUpDecision, parseEvaluation };
