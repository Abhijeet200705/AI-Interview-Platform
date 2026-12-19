const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  text: { type: String, required: true },
  topic: { type: String },
  isFollowUp: { type: Boolean, default: false },
  isFallback: { type: Boolean, default: false },
  answer: { type: String },
  answeredAt: { type: Date },
}, { _id: true });

const codingProblemSchema = new mongoose.Schema({
  title: { type: String, required: true },
  statement: { type: String, required: true },
  constraints: [{ type: String }],
  examples: [{
    input: { type: String, required: true },
    output: { type: String, required: true },
    explanation: { type: String, required: true },
  }],
}, { _id: false });

const aptitudeQuestionSchema = new mongoose.Schema({
  question: { type: String, required: true },
  options: [{ type: String, required: true }],
  correctIndex: { type: Number, min: 0, max: 3, required: true },
  explanation: { type: String, required: true },
  topic: { type: String, required: true },
}, { _id: false });

const interviewSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['technical', 'hr', 'aptitude', 'coding'], required: true },
  status: {
    type: String,
    enum: ['in-progress', 'completed', 'terminated_integrity', 'timed_out'],
    default: 'in-progress',
  },
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'easy' },
  strongAnswerStreak: { type: Number, min: 0, default: 0 },
  weakAnswerStreak: { type: Number, min: 0, default: 0 },
  timeLimitSeconds: { type: Number, min: 1 },
  questions: [questionSchema],
  codingProblem: { type: codingProblemSchema },
  codingSubmission: {
    requestId: { type: String },
    language: { type: String, enum: ['javascript', 'python', 'java', 'cpp'] },
    code: { type: String, maxlength: 20000 },
    explanation: { type: String, maxlength: 3000 },
    review: { type: mongoose.Schema.Types.Mixed },
    submittedAt: { type: Date },
    response: { type: mongoose.Schema.Types.Mixed },
  },
  aptitudeQuestions: [aptitudeQuestionSchema],
  aptitudeAnsweredCount: { type: Number, min: 0, default: 0 },
  aptitudeCorrectCount: { type: Number, min: 0, default: 0 },
  activeAnswerRequestId: { type: String },
  activeAnswerQuestionId: { type: mongoose.Schema.Types.ObjectId },
  lastAnswerRequestId: { type: String },
  lastAnswerQuestionId: { type: mongoose.Schema.Types.ObjectId },
  lastAnswerResponse: { type: mongoose.Schema.Types.Mixed },
  violations: [{
    type: { type: String, enum: ['tab_switch', 'window_blur', 'fullscreen_exit'] },
    timestamp: { type: Date, default: Date.now },
  }],
  evaluation: {
    overallScore: { type: Number },
    criteria: [{
      name: { type: String },
      score: { type: Number, min: 0, max: 100 },
      feedback: { type: String },
    }],
    topics: [{
      name: { type: String },
      score: { type: Number, min: 0, max: 100 },
      feedback: { type: String },
    }],
    strengths: [{ type: String }],
    improvements: [{ type: String }],
    summary: { type: String },
    evaluatedAt: { type: Date },
  },
  startedAt: { type: Date, default: Date.now },
  endedAt: { type: Date },
}, { timestamps: true });

module.exports = mongoose.model('Interview', interviewSchema);