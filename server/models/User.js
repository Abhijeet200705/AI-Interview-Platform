const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['student', 'admin'], default: 'student' },
  skills: [{ type: String }],
  experience: { type: String },
  resumeText: { type: String, select: false, maxlength: 50000 },
  resumeSummary: {
    skills: [{ type: String }],
    projects: [{
      name: { type: String },
      description: { type: String },
      technologies: [{ type: String }],
    }],
    experience: [{
      title: { type: String },
      company: { type: String },
      dates: { type: String },
      description: { type: String },
    }],
    education: [{
      degree: { type: String },
      institution: { type: String },
      year: { type: String },
    }],
  },
  preferredJobRole: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);