# AI Interview Platform

An AI-powered interview practice app for candidates to practise technical,
HR, aptitude, and coding interview questions, receive answer-aware follow-ups,
and review an AI-generated scorecard.

## Current features

- Candidate registration and login with JWT authentication and bcrypt-hashed passwords.
- Candidate profiles with preferred role, skills, and experience.
- A public landing page and a dashboard hub for starting interview rounds,
  reviewing reports, updating profile details, and analyzing a resume.
- PDF resume upload (5 MB maximum), text extraction, and validated AI summary.
- Resume-aware opening questions and follow-ups based on extracted skills,
  projects, and experience.
- Experience-based starting difficulty that adapts after consecutive strong
  or weak answers.
- Browser speech playback for interviewer questions and optional voice
  transcription with an editable transcript.
- Four-step pre-interview consent, optional microphone/camera checks, and
  fullscreen entry.
- Tab-switch, window-blur, and fullscreen-exit event timeline with a configurable
  auto-end threshold and round timer.
- AI-generated opening questions and answer-aware follow-ups using Groq
  (`openai/gpt-oss-20b`).
- Coding interview problems with a Monaco editor, language selection, and a
  structured AI review of correctness, complexity, edge cases, code style, and
  the candidate's written explanation. Submitted code is never executed.
- Five-question aptitude rounds with validated multiple-choice options,
  deterministic answer scoring, topic breakdowns, and answer explanations.
- Duplicate answer and coding-submission request protection and a
  server-enforced seven-question cap for conversational rounds.
- AI-generated evaluation reports with overall score, criteria, topics,
  strengths, improvements, and a summary.
- Candidate interview history and a role-protected admin overview.
- Integrity-event logging for tab switches and fullscreen exits.
- Request validation, Helmet security headers, authentication/AI rate limits,
  and a configurable frontend CORS origin.

Integrity monitoring detects and records selected browser events; it cannot
prevent a candidate from leaving the page or guarantee that other resources
are not being used. The default policy ends a round after three recorded events.
Uploaded PDF files are processed in memory and are not stored as files;
extracted resume text and its validated summary are stored in MongoDB. Raw
extracted text is excluded from normal user queries.
Voice recognition starts only after the candidate selects **Answer by voice**
and grants browser microphone permission. No camera is requested by the voice
interview flow. The browser voice adapter is isolated under
`client/src/services/voice/` so a provider can be replaced later.

Coding and aptitude rounds use structured flows. Coding submissions are
reviewed by the AI model without execution or sandboxing; aptitude answers are
scored deterministically on the server. Voice interviewing, resume analysis,
and adaptive difficulty are supported in conversational rounds.

## Technology

- React, Vite, React Router, Axios, and Monaco Editor
- Node.js and Express
- MongoDB and Mongoose
- Groq SDK (`openai/gpt-oss-20b`)
- JWT and bcrypt

## Local setup

### 1. Install dependencies

From the repository root:

```powershell
npm install
npm install --prefix server
npm install --prefix client
```

### 2. Configure environment variables

Copy `server/.env.example` to `server/.env` and set:

| Variable | Purpose |
| --- | --- |
| `PORT` | API port; defaults to `5000` |
| `CLIENT_URL` | Allowed frontend origin; defaults to `http://localhost:5173` |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret used to sign authentication tokens |
| `GROQ_API_KEY` | Groq API key |
| `MAX_INTEGRITY_VIOLATIONS` | Integrity-event threshold before auto-ending; defaults to `3` |
| `INTERVIEW_TIME_LIMIT_MINUTES` | Interview duration; defaults to `30` minutes |

Copy `client/.env.example` to `client/.env` if the API is not at the default
`http://localhost:5000/api`, then set `VITE_API_BASE_URL` to the API base URL.
Do not commit `.env` files or real credentials.

### 3. Start the API and frontend

Open two terminals from the repository root.

In the first terminal:

```powershell
cd server
npm run dev
```

In the second terminal:

```powershell
cd client
npm run dev
```

The client opens `http://localhost:5173` in Google Chrome. The API runs at
`http://localhost:5000`. Stop each server with **Ctrl+C** in its own terminal.
Alternatively, run `npm run dev` from the repository root to start both apps
together.

For troubleshooting, the API needs a reachable MongoDB URI for sign-in and
interview data. AI interview features also require a valid Groq API key.

## Admin access

Admin endpoints are role-protected. Public registration does not accept a role
field, so a trusted account must be assigned the `admin` role directly in
MongoDB. The dashboard's admin overview displays aggregate interview counts,
average evaluated score, and recent interviews.

## Validation and tests

Run server tests:

```powershell
cd server
npm test
```

Build and lint the frontend:

```powershell
cd client
npm run build
npm run lint
```

Live interview and report generation require a reachable MongoDB instance and
a valid Groq API key.

## Planned work

The following larger product capabilities are not part of the current
implementation:

- Expanded scorecards, downloadable reports, dashboard filters/trends, and
  paginated admin analytics.

## Limitations

- Browser integrity events are signals only; tab-switch detection cannot
  prevent leaving the interview or prove that a candidate is not using other
  resources.
- Coding review is an AI reasoning-based assessment, not a compiler or test
  runner. It may miss bugs or incorrectly assess complexity; submitted code is
  not run in a sandbox.
- Microphone and camera checks are optional. Camera preview and the lighting
  estimate run locally in the browser; video is never uploaded or stored.
- Voice recognition support varies by browser; Chrome and Edge generally have
  the broadest Web Speech API support. Browser speech recognition may use
  browser-vendor services. No paid speech provider is configured. If a browser
  does not support speech recognition, candidates can still type answers.
- Adaptive answer scores are AI-generated estimates and may be subjective.
- End-to-end behavior depends on MongoDB connectivity and the availability of
  the Groq service.
- Resume parsing currently requires selectable PDF text; scanned PDFs are not
  OCR-processed. Extracted text is capped at 50,000 characters for analysis.
