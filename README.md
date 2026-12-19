# AI Interview Platform

An AI-powered interview practice app for candidates to practise technical,
HR, aptitude, and coding interview questions, receive answer-aware follow-ups,
and review an AI-generated scorecard.

## Current features

- Candidate registration and login with JWT authentication and bcrypt-hashed passwords.
- Candidate profiles with preferred role, skills, and experience.
- PDF resume upload (5 MB maximum), text extraction, and validated AI summary.
- Resume-aware opening questions and follow-ups based on extracted skills,
  projects, and experience.
- Experience-based starting difficulty that adapts after consecutive strong
  or weak answers.
- AI-generated opening questions and answer-aware follow-ups using Groq
  (`openai/gpt-oss-20b`).
- Duplicate answer-request protection and a server-enforced seven-question cap.
- AI-generated evaluation reports with overall score, criteria, topics,
  strengths, improvements, and a summary.
- Candidate interview history and a role-protected admin overview.
- Integrity-event logging for tab switches and fullscreen exits.
- Request validation, Helmet security headers, authentication/AI rate limits,
  and a configurable frontend CORS origin.

Integrity monitoring detects and records selected browser events; it cannot
prevent a candidate from leaving the page or guarantee that other resources
are not being used. Uploaded PDF files are processed in memory and are not
stored as files; extracted resume text and its validated summary are stored in
MongoDB. Raw extracted text is excluded from normal user queries.

The current coding round is a conversational interview round. It does not
include a code editor or execute candidate code. Voice interviewing, resume
analysis, adaptive difficulty, and proctoring-style onboarding are not yet
implemented.

## Technology

- React, Vite, React Router, and Axios
- Node.js and Express
- MongoDB and Mongoose
- Groq SDK (`openai/gpt-oss-20b`)
- JWT and bcrypt

## Local setup

### 1. Install dependencies

```powershell
cd server
npm install
cd ..\client
npm install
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

Copy `client/.env.example` to `client/.env` if the API is not at the default
`http://localhost:5000/api`, then set `VITE_API_BASE_URL` to the API base URL.
Do not commit `.env` files or real credentials.

### 3. Start the API and frontend

In one terminal:

```powershell
cd server
npm run dev
```

In another terminal:

```powershell
cd client
npm run dev
```

The API listens on port `5000` by default. Vite prints the frontend URL when
it starts.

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

- Voice interviewing with browser speech APIs and interruption handling.
- Consent-based microphone/camera checks and a pre-interview onboarding flow.
- Configurable integrity policy, violation timeline, and interview timer.
- A real coding editor and structured aptitude questions.
- Expanded scorecards, downloadable reports, dashboard filters/trends, and
  paginated admin analytics.

## Limitations

- Browser integrity events are signals only; tab-switch detection cannot
  prevent leaving the interview or prove that a candidate is not using other
  resources.
- The coding round currently uses text questions and answers; submitted code
  is not run or evaluated by a code-execution sandbox.
- Voice features are not implemented yet.
- Adaptive answer scores are AI-generated estimates and may be subjective.
- End-to-end behavior depends on MongoDB connectivity and the availability of
  the Groq service.
- Resume parsing currently requires selectable PDF text; scanned PDFs are not
  OCR-processed. Extracted text is capped at 50,000 characters for analysis.
