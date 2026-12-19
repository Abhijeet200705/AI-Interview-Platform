const { protect } = require('../middleware/authMiddleware');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const validateBody = require('../middleware/validateBody');
const { z } = require('zod');

const router = express.Router();

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().trim().email('Invalid email format').max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  skills: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
  experience: z.string().trim().max(500).optional(),
  preferredJobRole: z.string().trim().max(100).optional(),
}).strict();

const loginSchema = z.object({
  email: z.string().trim().email('Invalid email format').max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128),
}).strict();

// Register
router.post('/register', validateBody(registerSchema), async (req, res) => {
  try {
    const { name, email, password, skills, experience, preferredJobRole } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      skills: skills || [],
      experience: experience || '',
      preferredJobRole: preferredJobRole || '',
    });

    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        skills: user.skills,
        experience: user.experience,
        preferredJobRole: user.preferredJobRole,
        resumeSummary: user.resumeSummary || null,
      },
    });
  } catch (err) {
    console.error('Registration failed:', err);
    res.status(500).json({ message: 'Registration failed. Please try again.' });
  }
});

// Login
router.post('/login', validateBody(loginSchema), async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        skills: user.skills,
        experience: user.experience,
        preferredJobRole: user.preferredJobRole,
        resumeSummary: user.resumeSummary || null,
      },
    });
  } catch (err) {
    console.error('Login failed:', err);
    res.status(500).json({ message: 'Login failed. Please try again.' });
  }
});


// Returns the logged-in user's profile
router.get('/me', protect, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;