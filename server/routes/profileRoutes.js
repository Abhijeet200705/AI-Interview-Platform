const express = require('express');
const multer = require('multer');
const path = require('path');
require('@napi-rs/canvas');
const { PDFParse } = require('pdf-parse');
const { generateText } = require('../config/gemini');
const { protect } = require('../middleware/authMiddleware');
const aiLimiter = require('../middleware/aiRateLimit');
const { buildResumeSummaryPrompt } = require('../utils/InterviewPrompts');
const { parseResumeSummary } = require('../utils/aiResponses');
const User = require('../models/User');
const { z } = require('zod');
const validateBody = require('../middleware/validateBody');

const router = express.Router();
const MAX_RESUME_SIZE = 5 * 1024 * 1024;
const MAX_RESUME_TEXT_LENGTH = 50000;

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  skills: z.array(z.string().trim().min(1).max(100)).max(30),
  experience: z.string().trim().max(500),
  preferredJobRole: z.string().trim().max(100),
}).strict();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESUME_SIZE, files: 1 },
  fileFilter: (req, file, callback) => {
    if (file.mimetype !== 'application/pdf' || path.extname(file.originalname).toLowerCase() !== '.pdf') {
      return callback(new Error('Upload a PDF file with a .pdf extension.'));
    }
    return callback(null, true);
  },
});

function receiveResume(req, res, next) {
  upload.single('resume')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ message: 'Resume must be 5 MB or smaller.' });
    }
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ message: 'Could not process the uploaded file.' });
    }
    return res.status(400).json({ message: err.message });
  });
}

router.put('/', protect, validateBody(profileSchema), async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: {
          name: req.body.name,
          skills: req.body.skills,
          experience: req.body.experience,
          preferredJobRole: req.body.preferredJobRole,
        },
      },
      { new: true, runValidators: true },
    ).select('name email role skills experience preferredJobRole resumeSummary');

    if (!user) return res.status(404).json({ message: 'User not found' });
    return res.json({ user });
  } catch (err) {
    console.error('Profile update failed:', err);
    return res.status(500).json({ message: 'Profile update failed. Please try again.' });
  }
});

router.post('/resume', protect, aiLimiter, receiveResume, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Choose a PDF resume to upload.' });
    }
    if (req.file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return res.status(400).json({ message: 'The uploaded file is not a valid PDF.' });
    }

    const parser = new PDFParse({ data: req.file.buffer });
    let extractedText;
    try {
      const result = await parser.getText();
      extractedText = result.text.trim();
    } catch (err) {
      console.error('Failed to extract resume text:', err);
      return res.status(400).json({ message: 'Could not read this PDF. Try a text-based PDF resume.' });
    } finally {
      try {
        await parser.destroy();
      } catch (err) {
        console.error('Failed to release PDF parser resources:', err);
      }
    }

    if (!extractedText) {
      return res.status(400).json({ message: 'No selectable text was found in the PDF. Scanned resumes are not supported yet.' });
    }

    const wasTruncated = extractedText.length > MAX_RESUME_TEXT_LENGTH;
    const resumeText = extractedText.slice(0, MAX_RESUME_TEXT_LENGTH);
    let rawSummary;
    try {
      rawSummary = await generateText(buildResumeSummaryPrompt(resumeText));
    } catch (err) {
      console.error('Resume analysis AI request failed:', err);
      const rateLimited = err.status === 429 || err.statusCode === 429;
      return res.status(rateLimited ? 503 : 502).json({
        message: rateLimited
          ? 'Resume analysis is temporarily rate-limited. Please try again shortly.'
          : 'Resume analysis could not be completed. Please try again.',
      });
    }

    let resumeSummary;
    try {
      resumeSummary = parseResumeSummary(rawSummary);
    } catch (err) {
      console.error('AI returned an invalid resume summary:', err);
      return res.status(502).json({ message: 'Resume analysis returned an invalid result. Please try again.' });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { resumeText, resumeSummary } },
      { new: true, runValidators: true },
    ).select('resumeSummary');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.json({
      resumeSummary: user.resumeSummary,
      extractedTextLength: extractedText.length,
      textTruncated: wasTruncated,
    });
  } catch (err) {
    console.error('Resume upload failed:', err);
    return res.status(500).json({ message: 'Resume upload failed. Please try again.' });
  }
});

module.exports = router;
