const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const Interview = require('../models/Interview');
const User = require('../models/User');
const { generateText } = require('../config/gemini');
const { buildFirstQuestionPrompt, buildFollowUpPrompt, buildEvaluationPrompt } = require('../utils/InterviewPrompts');
const { parseEvaluation, parseFollowUpDecision } = require('../utils/aiResponses');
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
    const prompt = buildFirstQuestionPrompt({
      type,
      skills: user.skills,
      preferredJobRole: user.preferredJobRole,
      experience: user.experience,
      resumeSummary: user.resumeSummary,
      difficulty,
    });

    let questionText;
    try {
      questionText = (await generateText(prompt)).trim();
    } catch (err) {
      return aiFailure(res, err);
    }

    const usedFallback = !questionText;
    if (usedFallback) questionText = fallbackQuestion(type);

    const interview = await Interview.create({
      user: user._id,
      type,
      difficulty,
      startedAt,
      timeLimitSeconds: interviewTimeLimitSeconds,
      questions: [{ text: questionText, isFollowUp: false, isFallback: usedFallback }],
    });

    res.status(201).json({
      interviewId: interview._id,
      question: interview.questions[0],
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

    const currentQuestion = interview.questions[interview.questions.length - 1];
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