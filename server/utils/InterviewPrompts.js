function buildFirstQuestionPrompt({ type, skills, preferredJobRole, experience }) {
  return `You are conducting a ${type} interview for a candidate applying for the role of "${preferredJobRole || 'Software Engineer'}".
Candidate's skills: ${skills?.length ? skills.join(', ') : 'not specified'}.
Candidate's experience: ${experience || 'not specified'}.

Ask exactly ONE opening interview question appropriate for a ${type} round.
Rules:
- Return ONLY the question text, no preamble, no numbering, no quotes.
- Keep it to 1-2 sentences.
- Make it relevant to the candidate's skills and the interview type.`;
}

function buildFollowUpPrompt({ type, previousQuestion, candidateAnswer, skills, preferredJobRole }) {
  return `You are conducting a ${type} interview for a candidate applying for "${preferredJobRole || 'Software Engineer'}".
Candidate's skills: ${skills?.length ? skills.join(', ') : 'not specified'}.

Previous question: "${previousQuestion}"
Candidate's answer: "${candidateAnswer}"

Decide what to do next. Respond with ONLY a valid JSON object, no markdown, no code fences, in exactly this shape:
{
  "action": "follow_up" | "next_topic" | "end_round",
  "question": "the next question text, or empty string if action is end_round"
}

Rules for deciding:
- If the answer was vague, incomplete, or you want to probe deeper on the SAME topic, use "follow_up".
- If the answer was sufficient and it's time for a NEW topic within the ${type} round, use "next_topic".
- If this feels like a natural point to end the round (around 5-6 questions total have been asked, use your judgement based on conversation depth), use "end_round" with an empty question.`;
}

function buildEvaluationPrompt({ type, preferredJobRole, questions }) {
  const transcript = questions
    .map((q, i) => `Q${i + 1}${q.isFollowUp ? ' (follow-up)' : ''}: ${q.text}\nA${i + 1}: ${q.answer || '(no answer given)'}`)
    .join('\n\n');

  return `You are evaluating a completed ${type} interview for a candidate applying for "${preferredJobRole || 'Software Engineer'}".

Here is the full transcript:
${transcript}

Evaluate the candidate's overall performance. Respond with ONLY a valid JSON object, no markdown, no code fences, in exactly this shape:
{
  "overallScore": <number from 0 to 100>,
  "criteria": [
    { "name": "Accuracy", "score": <number from 0 to 100>, "feedback": "short, evidence-based note" },
    { "name": "Relevance", "score": <number from 0 to 100>, "feedback": "short, evidence-based note" },
    { "name": "Depth and reasoning", "score": <number from 0 to 100>, "feedback": "short, evidence-based note" },
    { "name": "Communication clarity", "score": <number from 0 to 100>, "feedback": "short, evidence-based note" }
  ],
  "topics": [
    { "name": "topic actually covered", "score": <number from 0 to 100>, "feedback": "short, evidence-based note" }
  ],
  "strengths": ["short point 1", "short point 2"],
  "improvements": ["short point 1", "short point 2"],
  "summary": "2-3 sentence overall feedback summary"
}

Include each criterion exactly once. Infer topic names from the interview questions and answers; do not invent topics that were not discussed. Adapt "Accuracy" to the selected round (for example, behavioral appropriateness for HR and reasoning accuracy for aptitude). Base all scores on evidence in the transcript. Be honest and specific, not generic.`;
}

module.exports = { buildFirstQuestionPrompt, buildFollowUpPrompt, buildEvaluationPrompt };