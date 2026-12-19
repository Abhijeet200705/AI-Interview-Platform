const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const Interview = require('../models/Interview');
const User = require('../models/User');
const { generateText } = require('../config/gemini');
const {
  buildFirstQuestionPrompt,
  buildFollowUpPrompt,
  buildEvaluationPrompt,
  buildCodingProblemPrompt,
  buildCodingReviewPrompt,
  buildAptitudeSetPrompt,
} = require('../utils/InterviewPrompts');
const {
  parseEvaluation,
  parseFollowUpDecision,
  parseCodingProblem,
  parseCodingReview,
  parseAptitudeSet,
} = require('../utils/aiResponses');
const { adaptDifficulty, getInitialDifficulty } = require('../utils/difficulty');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const validateBody = require('../middleware/validateBody');
const aiLimiter = require('../middleware/aiRateLimit');
const { maxIntegrityViolations, interviewTimeLimitSeconds } = require('../config/interviewPolicy');

const router = express.Router();

const startSchema = z.object({
  type: z.enum(['technical', 'hr', 'aptitude', 'coding']),
}).strict();

const answerSchema = z.object({
  answer: z.string().trim().min(1, 'Answer cannot be empty').max(5000, 'Answer must be 5,000 characters or fewer'),
  questionId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid question ID'),
  requestId: z.string().uuid('Invalid answer request ID'),
}).strict();

const codingSubmissionSchema = z.object({
  requestId: z.string().uuid('Invalid submission request ID'),
  language: z.enum(['javascript', 'python', 'java', 'cpp']),
  code: z.string().trim().min(1, 'Code cannot be empty').max(20000, 'Code must be 20,000 characters or fewer'),
  explanation: z.string().trim().min(1, 'Explanation cannot be empty').max(3000, 'Explanation must be 3,000 characters or fewer'),
}).strict();

const violationSchema = z.object({
  type: z.enum(['tab_switch', 'window_blur', 'fullscreen_exit']),
}).strict();

function isValidInterviewId(id) {
  return mongoose.isValidObjectId(id);
}

function interviewHasTimedOut(interview, now = Date.now()) {
  const startedAt = new Date(interview.startedAt).getTime();
  const timeLimitSeconds = interview.timeLimitSeconds || interviewTimeLimitSeconds;
  return now >= startedAt + timeLimitSeconds * 1000;
}

function fallbackQuestion(type) {
  const questions = {
    technical: 'Describe a technical challenge related to your role and how you approached it.',
    hr: 'Tell me about a time you received difficult feedback and how you responded.',
    aptitude: 'How do you break a complex problem into smaller, manageable steps?',
    coding: 'How would you approach solving a problem that requires finding duplicate values in a list?',
  };
  return questions[type];
}

function fallbackFollowUpQuestion(type) {
  const questions = {
    technical: 'What trade-offs did you consider, and how would you improve your solution?',
    hr: 'What did you learn from that experience, and what would you do differently now?',
    aptitude: 'Can you explain another way to approach the same problem?',
    coding: 'How would you test your approach against edge cases and improve its efficiency?',
  };
  return questions[type];
}

function getAptitudeQuestionResponse(interview, index) {
  const question = interview.questions[index];
  const aptitudeQuestion = interview.aptitudeQuestions[index];
  return {
    _id: question._id,
    question: aptitudeQuestion.question,
    options: aptitudeQuestion.options,
    topic: aptitudeQuestion.topic,
  };
}

function buildAptitudeEvaluation(interview) {
  const total = interview.aptitudeQuestions.length;
  const correct = interview.aptitudeCorrectCount;
  const topics = new Map();
  interview.aptitudeQuestions.forEach((question, index) => {
    const topic = topics.get(question.topic) || { total: 0, correct: 0 };
    topic.total += 1;
    if (question.options[question.correctIndex] === interview.questions[index].answer) {
      topic.correct += 1;
    }
    topics.set(question.topic, topic);
  });
  const topicResults = Array.from(topics, ([name, result]) => {
    const score = Math.round((result.correct / result.total) * 100);
    return {
      name,
      score,
      feedback: `${result.correct} of ${result.total} question(s) correct in this topic.`,
    };
  });
  const overallScore = Math.round((correct / total) * 100);

  return {
    overallScore,
    criteria: [{
      name: 'Answer accuracy',
      score: overallScore,
      feedback: `${correct} of ${total} questions answered correctly.`,
    }],
    topics: topicResults,
    strengths: topicResults.filter((topic) => topic.score >= 80).map((topic) => `Strong performance in ${topic.name}.`),
    improvements: topicResults.filter((topic) => topic.score < 60).map((topic) => `Review ${topic.name} concepts.`),
    summary: `You answered ${correct} of ${total} aptitude questions correctly (${overallScore}%).`,
    evaluatedAt: new Date(),
  };
}

function aiFailure(res, err) {
  console.error('AI request failed:', err);
  const rateLimited = err.status === 429 || err.statusCode === 429;
  return res.status(rateLimited ? 503 : 502).json({
    message: rateLimited
      ? 'The AI service is temporarily rate-limited. Please try again shortly.'
      : 'The AI service could not complete this request. Please try again.',
  });
}

router.get('/history', protect, async (req, res) => {
  try {
    const interviews = await Interview.find({ user: req.user._id })
      .select('type status evaluation.overallScore violations startedAt endedAt')
      .sort({ startedAt: -1 })
      .lean();

    res.json({ interviews });
  } catch (err) {
    console.error('Failed to load interview history:', err);
    res.status(500).json({ message: 'Failed to load interview history' });
  }
});

router.get('/admin/overview', protect, adminOnly, async (req, res) => {
  try {
    const [userCount, interviewCount, completedCount, scoreResult, recentInterviews] =
      await Promise.all([
        User.countDocuments(),
        Interview.countDocuments(),
        Interview.countDocuments({ status: 'completed' }),
        Interview.aggregate([
          { $match: { 'evaluation.overallScore': { $type: 'number' } } },
          { $group: { _id: null, averageScore: { $avg: '$evaluation.overallScore' } } },
        ]),
        Interview.find()
          .select('user type status evaluation.overallScore violations startedAt')
          .populate('user', 'name email')
          .sort({ startedAt: -1 })
          .limit(10)
          .lean(),
      ]);

    res.json({
      userCount,
      interviewCount,
      completedCount,
      averageScore: scoreResult[0]?.averageScore ?? null,
      recentInterviews,
    });
  } catch (err) {
    console.error('Failed to load admin overview:', err);
    res.status(500).json({ message: 'Failed to load admin overview' });
  }
});

router.post('/start', protect, aiLimiter, validateBody(startSchema), async (req, res) => {
  try {
    const { type } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const difficulty = getInitialDifficulty(user.experience);
    const startedAt = new Date();
    let questionText;
    let codingProblem;
    let aptitudeQuestions;
    try {
      if (type === 'coding') {
        const prompt = buildCodingProblemPrompt({
          preferredJobRole: user.preferredJobRole,
          skills: user.skills,
          difficulty,
          resumeSummary: user.resumeSummary,
        });
        codingProblem = parseCodingProblem(await generateText(prompt));
        questionText = codingProblem.title;
      } else if (type === 'aptitude') {
        const prompt = buildAptitudeSetPrompt({
          preferredJobRole: user.preferredJobRole,
          skills: user.skills,
          difficulty,
        });
        aptitudeQuestions = parseAptitudeSet(await generateText(prompt));
        questionText = aptitudeQuestions[0].question;
      } else {
        const prompt = buildFirstQuestionPrompt({
          type,
          skills: user.skills,
          preferredJobRole: user.preferredJobRole,
          experience: user.experience,
          resumeSummary: user.resumeSummary,
          difficulty,
        });
        questionText = (await generateText(prompt)).trim();
      }
    } catch (err) {
      if (err.message?.startsWith('AI returned an invalid')) {
        console.error('AI returned invalid interview start data:', err);
        return res.status(502).json({ message: 'The AI service returned invalid interview content. Please try again.' });
      }
      return aiFailure(res, err);
    }

    const usedFallback = !questionText;
    if (usedFallback && (type === 'coding' || type === 'aptitude')) {
      return res.status(502).json({ message: 'The AI service returned empty interview content. Please try again.' });
    }
    if (usedFallback) questionText = fallbackQuestion(type);

    const interview = await Interview.create({
      user: user._id,
      type,
      difficulty,
      startedAt,
      timeLimitSeconds: interviewTimeLimitSeconds,
      questions: type === 'aptitude'
        ? aptitudeQuestions.map((item) => ({ text: item.question, topic: item.topic }))
        : [{ text: questionText, isFollowUp: false, isFallback: usedFallback }],
      ...(codingProblem && { codingProblem }),
      ...(aptitudeQuestions && { aptitudeQuestions }),
    });

    res.status(201).json({
      interviewId: interview._id,
      question: interview.questions[0],
      ...(codingProblem && { codingProblem }),
      ...(aptitudeQuestions && {
        aptitudeQuestion: {
          _id: interview.questions[0]._id,
          question: aptitudeQuestions[0].question,
          options: aptitudeQuestions[0].options,
          topic: aptitudeQuestions[0].topic,
        },
      }),
      difficulty,
      startedAt,
      timeLimitSeconds: interview.timeLimitSeconds,
      ...(usedFallback && { warning: 'The AI returned an empty question, so a standard question is being used.' }),
    });
  } catch (err) {
    console.error('Failed to start interview:', err);
    res.status(500).json({ message: 'Failed to start interview. Please try again.' });
  }
});

router.post('/:interviewId/coding-submission', protect, aiLimiter, validateBody(codingSubmissionSchema), async (req, res) => {
  const { interviewId } = req.params;
  const { requestId, language, code, explanation } = req.body;

  try {
    if (!isValidInterviewId(interviewId)) {
      return res.status(400).json({ message: 'Invalid interview ID' });
    }

    const interview = await Interview.findById(interviewId);
    if (!interview) return res.status(404).json({ message: 'Interview not found' });
    if (interview.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not your interview' });
    }
    if (interview.codingSubmission?.requestId === requestId && interview.codingSubmission.response) {
      return res.json(interview.codingSubmission.response);
    }
    if (interview.type !== 'coding') {
      return res.status(400).json({ message: 'This is not a coding interview.' });
    }
    if (interview.status !== 'in-progress') {
      return res.status(400).json({ message: 'Interview is no longer active.' });
    }
    if (interviewHasTimedOut(interview)) {
      const timedOutInterview = await Interview.findOneAndUpdate(
        { _id: interviewId, user: req.user._id, status: 'in-progress' },
        { $set: { status: 'timed_out', endedAt: new Date() } },
        { new: true },
      );
      return res.json({ status: timedOutInterview?.status || 'timed_out' });
    }

    const question = interview.questions[0];
    if (!question) return res.status(500).json({ message: 'The coding problem is unavailable.' });
    const claimedInterview = await Interview.findOneAndUpdate(
      {
        _id: interviewId,
        user: req.user._id,
        type: 'coding',
        status: 'in-progress',
        activeAnswerRequestId: { $exists: false },
      },
      {
        $set: {
          activeAnswerRequestId: requestId,
          activeAnswerQuestionId: question._id,
        },
      },
      { new: true },
    );
    if (!claimedInterview) {
      res.set('Retry-After', '2');
      return res.status(409).json({ message: 'A coding submission is already being processed.' });
    }

    let review;
    try {
      const prompt = buildCodingReviewPrompt({
        problem: claimedInterview.codingProblem,
        language,
        code,
        explanation,
      });
      review = parseCodingReview(await generateText(prompt));
    } catch (err) {
      await Interview.updateOne(
        { _id: interviewId, activeAnswerRequestId: requestId },
        { $unset: { activeAnswerRequestId: 1, activeAnswerQuestionId: 1 } },
      );
      if (err.message?.startsWith('AI returned an invalid')) {
        console.error('AI returned an invalid coding review:', err);
        return res.status(502).json({ message: 'The AI service returned an invalid coding review. Please try again.' });
      }
      return aiFailure(res, err);
    }

    const criteria = [
      ['Correctness', review.correctness],
      ['Complexity', review.complexity],
      ['Edge cases', review.edgeCases],
      ['Code style', review.style],
      ['Approach explanation', review.explanation],
    ].map(([name, result]) => ({ name, score: result.score, feedback: result.feedback }));
    const response = { status: 'completed', overallScore: review.overallScore };
    const submittedAt = new Date();
    const submission = {
      requestId,
      language,
      code,
      explanation,
      review,
      submittedAt,
      response,
    };

    claimedInterview.questions[0].answer =
      `Language: ${language}\n\nCode:\n${code}\n\nExplanation:\n${explanation}`;
    claimedInterview.questions[0].answeredAt = submittedAt;
    claimedInterview.codingSubmission = submission;
    claimedInterview.evaluation = {
      overallScore: review.overallScore,
      criteria,
      topics: [{ name: claimedInterview.codingProblem.title, score: review.overallScore, feedback: review.summary }],
      strengths: criteria.filter((item) => item.score >= 80).map((item) => `${item.name}: ${item.feedback}`),
      improvements: criteria.filter((item) => item.score < 60).map((item) => `${item.name}: ${item.feedback}`),
      summary: review.summary,
      evaluatedAt: submittedAt,
    };
    claimedInterview.status = 'completed';
    claimedInterview.endedAt = submittedAt;
    claimedInterview.lastAnswerRequestId = requestId;
    claimedInterview.lastAnswerQuestionId = question._id;
    claimedInterview.lastAnswerResponse = response;
    claimedInterview.activeAnswerRequestId = undefined;
    claimedInterview.activeAnswerQuestionId = undefined;
    await claimedInterview.save();
    return res.json(response);
  } catch (err) {
    try {
      await Interview.updateOne(
        { _id: interviewId, activeAnswerRequestId: requestId },
        { $unset: { activeAnswerRequestId: 1, activeAnswerQuestionId: 1 } },
      );
    } catch (releaseError) {
      console.error('Failed to release coding submission lock:', releaseError);
    }
    console.error('Failed to submit coding solution:', err);
    return res.status(500).json({ message: 'Failed to submit coding solution. Please try again.' });
  }
});

// Submit an answer, get the next question (or end the round)
router.post('/:interviewId/answer', protect, aiLimiter, validateBody(answerSchema), async (req, res) => {
  const { interviewId } = req.params;
  const { answer, questionId, requestId } = req.body;

  try {
    if (!isValidInterviewId(interviewId)) {
      return res.status(400).json({ message: 'Invalid interview ID' });
    }

    const interview = await Interview.findById(interviewId);
    if (!interview) {
      return res.status(404).json({ message: 'Interview not found' });
    }
    if (interview.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not your interview' });
    }
    if (
      interview.lastAnswerResponse &&
      (interview.lastAnswerRequestId === requestId ||
        interview.lastAnswerQuestionId?.toString() === questionId)
    ) {
      return res.json(interview.lastAnswerResponse);
    }
    if (interview.status === 'completed') {
      return res.status(400).json({ message: 'Interview already completed' });
    }
    if (interview.status !== 'in-progress') {
      return res.status(400).json({ message: 'Interview is no longer active' });
    }
    if (interviewHasTimedOut(interview)) {
      const timedOutInterview = await Interview.findOneAndUpdate(
        { _id: interviewId, user: req.user._id, status: 'in-progress' },
        { $set: { status: 'timed_out', endedAt: new Date() } },
        { new: true },
      );
      if (timedOutInterview) return res.json({ status: timedOutInterview.status });
      const currentInterview = await Interview.findById(interviewId);
      return res.json({ status: currentInterview?.status || 'timed_out' });
    }

    if (interview.type === 'aptitude' && !/^[0-3]$/.test(answer)) {
      return res.status(400).json({ message: 'Select one of the four answer options.' });
    }

    const currentQuestion = interview.type === 'aptitude'
      ? interview.questions[interview.aptitudeAnsweredCount]
      : interview.questions[interview.questions.length - 1];
    if (!currentQuestion || currentQuestion._id.toString() !== questionId) {
      return res.status(409).json({ message: 'This question has changed. Please use the latest question.' });
    }
    if (interview.activeAnswerRequestId) {
      res.set('Retry-After', '2');
      return res.status(409).json({ message: 'Your answer is still being processed. Please retry shortly.' });
    }

    const claimedInterview = await Interview.findOneAndUpdate(
      {
        _id: interview._id,
        user: req.user._id,
        status: 'in-progress',
        activeAnswerRequestId: { $exists: false },
        questions: { $elemMatch: { _id: currentQuestion._id, answer: { $exists: false } } },
      },
      {
        $set: {
          activeAnswerRequestId: requestId,
          activeAnswerQuestionId: currentQuestion._id,
        },
      },
      { new: true },
    );

    if (!claimedInterview) {
      const latestInterview = await Interview.findById(interviewId);
      if (
        latestInterview?.lastAnswerResponse &&
        (latestInterview.lastAnswerRequestId === requestId ||
          latestInterview.lastAnswerQuestionId?.toString() === questionId)
      ) {
        return res.json(latestInterview.lastAnswerResponse);
      }
      res.set('Retry-After', '2');
      return res.status(409).json({ message: 'This answer is already being processed or the question has changed.' });
    }

    if (claimedInterview.type === 'aptitude') {
      const questionIndex = claimedInterview.aptitudeAnsweredCount;
      const aptitudeQuestion = claimedInterview.aptitudeQuestions[questionIndex];
      const questionToSave = claimedInterview.questions[questionIndex];
      const selectedIndex = Number(answer);
      if (!aptitudeQuestion || !questionToSave || selectedIndex >= aptitudeQuestion.options.length) {
        throw new Error('Aptitude question data is incomplete');
      }

      const isCorrect = selectedIndex === aptitudeQuestion.correctIndex;
      questionToSave.answer = aptitudeQuestion.options[selectedIndex];
      questionToSave.answeredAt = new Date();
      claimedInterview.aptitudeAnsweredCount += 1;
      if (isCorrect) claimedInterview.aptitudeCorrectCount += 1;

      const difficultyUpdate = adaptDifficulty({
        difficulty: claimedInterview.difficulty || 'easy',
        score: isCorrect ? 10 : 1,
        strongAnswerStreak: claimedInterview.strongAnswerStreak || 0,
        weakAnswerStreak: claimedInterview.weakAnswerStreak || 0,
      });
      claimedInterview.difficulty = difficultyUpdate.difficulty;
      claimedInterview.strongAnswerStreak = difficultyUpdate.strongAnswerStreak;
      claimedInterview.weakAnswerStreak = difficultyUpdate.weakAnswerStreak;

      const completed = claimedInterview.aptitudeAnsweredCount >= claimedInterview.aptitudeQuestions.length;
      if (completed) {
        claimedInterview.status = 'completed';
        claimedInterview.endedAt = new Date();
        claimedInterview.evaluation = buildAptitudeEvaluation(claimedInterview);
      }
      const response = completed
        ? {
          status: 'completed',
          difficulty: claimedInterview.difficulty,
          aptitudeResult: {
            correctAnswers: claimedInterview.aptitudeCorrectCount,
            totalQuestions: claimedInterview.aptitudeQuestions.length,
            overallScore: claimedInterview.evaluation.overallScore,
          },
        }
        : {
          status: 'in-progress',
          question: claimedInterview.questions[claimedInterview.aptitudeAnsweredCount],
          aptitudeQuestion: getAptitudeQuestionResponse(claimedInterview, claimedInterview.aptitudeAnsweredCount),
          answerFeedback: {
            correct: isCorrect,
            correctOption: aptitudeQuestion.options[aptitudeQuestion.correctIndex],
            explanation: aptitudeQuestion.explanation,
          },
          difficulty: claimedInterview.difficulty,
        };

      claimedInterview.lastAnswerRequestId = requestId;
      claimedInterview.lastAnswerQuestionId = questionToSave._id;
      claimedInterview.lastAnswerResponse = response;
      claimedInterview.activeAnswerRequestId = undefined;
      claimedInterview.activeAnswerQuestionId = undefined;
      await claimedInterview.save();
      return res.json(response);
    }

    let decision;
    let usedFallback = false;
    const claimedQuestion = claimedInterview.questions[claimedInterview.questions.length - 1];
    const user = await User.findById(req.user._id);
    const prompt = buildFollowUpPrompt({
      type: claimedInterview.type,
      previousQuestion: claimedQuestion.text,
      candidateAnswer: answer,
      skills: user?.skills,
      preferredJobRole: user?.preferredJobRole,
      resumeSummary: user?.resumeSummary,
      difficulty: claimedInterview.difficulty,
      strongAnswerStreak: claimedInterview.strongAnswerStreak,
      weakAnswerStreak: claimedInterview.weakAnswerStreak,
    });

    let rawResponse;
    try {
      rawResponse = await generateText(prompt);
    } catch (err) {
      await Interview.updateOne(
        { _id: interviewId, activeAnswerRequestId: requestId },
        { $unset: { activeAnswerRequestId: 1, activeAnswerQuestionId: 1 } },
      );
      return aiFailure(res, err);
    }

    try {
      decision = parseFollowUpDecision(rawResponse);
    } catch (err) {
      console.error('AI returned an invalid interview decision:', err);
      usedFallback = true;
      decision = { action: 'next_topic', question: fallbackFollowUpQuestion(claimedInterview.type) };
    }

    if (Number.isInteger(decision.score)) {
      const difficultyUpdate = adaptDifficulty({
        difficulty: claimedInterview.difficulty || 'easy',
        score: decision.score,
        strongAnswerStreak: claimedInterview.strongAnswerStreak || 0,
        weakAnswerStreak: claimedInterview.weakAnswerStreak || 0,
      });
      claimedInterview.difficulty = difficultyUpdate.difficulty;
      claimedInterview.strongAnswerStreak = difficultyUpdate.strongAnswerStreak;
      claimedInterview.weakAnswerStreak = difficultyUpdate.weakAnswerStreak;
    }

    const completed = decision.action === 'end_round' || claimedInterview.questions.length >= 7;
    const nextQuestion = completed
      ? null
      : {
        _id: new mongoose.Types.ObjectId(),
        text: decision.question.trim(),
        isFollowUp: decision.action === 'follow_up',
        isFallback: usedFallback,
      };
    const response = completed
      ? { status: 'completed', message: 'Interview round completed', difficulty: claimedInterview.difficulty }
      : {
        status: 'in-progress',
        question: nextQuestion,
        difficulty: claimedInterview.difficulty,
        ...(usedFallback && { warning: 'The AI response could not be validated, so a standard follow-up is being used.' }),
      };

    const answerToSave = claimedInterview.questions[claimedInterview.questions.length - 1];
    answerToSave.answer = answer;
    answerToSave.answeredAt = new Date();
    if (nextQuestion) claimedInterview.questions.push(nextQuestion);
    if (completed) {
      claimedInterview.status = 'completed';
      claimedInterview.endedAt = new Date();
    }
    claimedInterview.lastAnswerRequestId = requestId;
    claimedInterview.lastAnswerQuestionId = answerToSave._id;
    claimedInterview.lastAnswerResponse = response;
    claimedInterview.activeAnswerRequestId = undefined;
    claimedInterview.activeAnswerQuestionId = undefined;
    await claimedInterview.save();

    return res.json(response);
  } catch (err) {
    try {
      await Interview.updateOne(
        { _id: interviewId, activeAnswerRequestId: requestId },
        { $unset: { activeAnswerRequestId: 1, activeAnswerQuestionId: 1 } },
      );
    } catch (releaseError) {
      console.error('Failed to release answer lock:', releaseError);
    }
    console.error('Failed to submit interview answer:', err);
    return res.status(500).json({ message: 'Failed to submit answer. Please try again.' });
  }
});

router.post('/:interviewId/timeout', protect, async (req, res) => {
  try {
    const { interviewId } = req.params;
    if (!isValidInterviewId(interviewId)) {
      return res.status(400).json({ message: 'Invalid interview ID' });
    }

    const interview = await Interview.findById(interviewId);
    if (!interview) {
      return res.status(404).json({ message: 'Interview not found' });
    }
    if (interview.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not your interview' });
    }
    if (interview.status !== 'in-progress') {
      return res.json({ status: interview.status });
    }
    if (!interviewHasTimedOut(interview)) {
      return res.status(400).json({ message: 'The interview time limit has not elapsed.' });
    }

    const timedOutInterview = await Interview.findOneAndUpdate(
      { _id: interviewId, user: req.user._id, status: 'in-progress' },
      { $set: { status: 'timed_out', endedAt: new Date() } },
      { new: true },
    );
    return res.json({ status: timedOutInterview?.status || 'timed_out' });
  } catch (err) {
    console.error('Failed to end timed-out interview:', err);
    return res.status(500).json({ message: 'Could not end the interview after its time limit.' });
  }
});

// Log an integrity violation (tab switch / fullscreen exit)
router.post('/:interviewId/violation', protect, validateBody(violationSchema), async (req, res) => {
  try {
    const { interviewId } = req.params;
    const { type } = req.body;

    if (!isValidInterviewId(interviewId)) {
      return res.status(400).json({ message: 'Invalid interview ID' });
    }

    const interview = await Interview.findById(interviewId);
    if (!interview) {
      return res.status(404).json({ message: 'Interview not found' });
    }
    if (interview.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not your interview' });
    }
    if (interview.status !== 'in-progress') {
      return res.status(400).json({ message: 'Interview is already completed' });
    }

    const eventTimestamp = new Date();
    const updatedInterview = await Interview.findOneAndUpdate(
      { _id: interviewId, user: req.user._id, status: 'in-progress' },
      [
        {
          $set: {
            violations: {
              $concatArrays: [
                { $ifNull: ['$violations', []] },
                [{ _id: new mongoose.Types.ObjectId(), type, timestamp: eventTimestamp }],
              ],
            },
          },
        },
        {
          $set: {
            status: {
              $cond: [
                { $gte: [{ $size: '$violations' }, maxIntegrityViolations] },
                'terminated_integrity',
                '$status',
              ],
            },
            endedAt: {
              $cond: [
                { $gte: [{ $size: '$violations' }, maxIntegrityViolations] },
                eventTimestamp,
                '$endedAt',
              ],
            },
          },
        },
      ],
      { new: true, select: 'violations status' },
    );
    if (!updatedInterview) {
      return res.status(409).json({ message: 'Interview is no longer in progress' });
    }

    const violationCount = updatedInterview.violations.length;
    const terminated = updatedInterview.status === 'terminated_integrity';

    res.json({
      violationCount,
      status: updatedInterview.status,
      terminated,
      warning: terminated
        ? 'The configured integrity-event limit was reached. The interview has ended.'
        : `Integrity event recorded (${violationCount}/${maxIntegrityViolations}).`,
    });
  } catch (err) {
    console.error('Failed to record integrity event:', err);
    res.status(500).json({ message: 'Failed to record integrity event' });
  }
});

// Get (or generate) the evaluation report for a completed interview
router.get('/:interviewId/report', protect, aiLimiter, async (req, res) => {
  try {
    const { interviewId } = req.params;

    if (!isValidInterviewId(interviewId)) {
      return res.status(400).json({ message: 'Invalid interview ID' });
    }

    const interview = await Interview.findById(interviewId);
    if (!interview) {
      return res.status(404).json({ message: 'Interview not found' });
    }
    if (interview.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not your interview' });
    }
    if (!['completed', 'terminated_integrity', 'timed_out'].includes(interview.status)) {
      return res.status(400).json({ message: 'Interview is not finished yet' });
    }

    if (interview.evaluation?.evaluatedAt) {
      return res.json({ interview });
    }

    const prompt = buildEvaluationPrompt({
      type: interview.type,
      preferredJobRole: req.user.preferredJobRole,
      questions: interview.questions,
    });

    let rawResponse;
    try {
      rawResponse = await generateText(prompt);
    } catch (err) {
      return aiFailure(res, err);
    }

    let evalResult;
    try {
      evalResult = parseEvaluation(rawResponse);
    } catch (err) {
      console.error('AI returned an invalid evaluation:', err);
      return res.status(502).json({ message: 'The AI service returned an invalid report. Please try again.' });
    }

    interview.evaluation = {
      overallScore: evalResult.overallScore,
      criteria: evalResult.criteria,
      topics: evalResult.topics,
      strengths: evalResult.strengths,
      improvements: evalResult.improvements,
      summary: evalResult.summary,
      evaluatedAt: new Date(),
    };
    await interview.save();

    res.json({ interview });
  } catch (err) {
    console.error('Failed to generate interview report:', err);
    res.status(500).json({ message: 'Failed to generate interview report. Please try again.' });
  }
});

module.exports = router;