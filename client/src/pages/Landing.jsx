import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

const steps = [
  {
    number: '01',
    title: 'Build your profile',
    description: 'Add your target role, skills, experience, or a resume to personalize your practice.',
  },
  {
    number: '02',
    title: 'Choose a round',
    description: 'Practice technical, HR, aptitude, and coding interviews at your own pace.',
  },
  {
    number: '03',
    title: 'Practice out loud',
    description: 'Answer interview questions and follow-ups, with optional browser voice controls.',
  },
  {
    number: '04',
    title: 'Learn from your report',
    description: 'Review your score, strengths, and practical areas to improve after each round.',
  },
];

const features = [
  ['Resume-based questions', 'Use your experience and projects to tailor interview practice.'],
  ['AI follow-ups', 'Go beyond scripted prompts with relevant, answer-aware questions.'],
  ['Voice interview', 'Listen to questions and optionally answer with speech transcription.'],
  ['Detailed reports', 'Review scores, feedback, strengths, and areas to improve.'],
  ['Integrity monitoring', 'See a transparent record of selected focus and fullscreen events.'],
];

function Landing() {
  const { user } = useAuth();

  return (
    <>
      <section className="landing-hero">
        <div className="hero-copy">
          <span className="eyebrow"><span className="status-dot" /> Your next interview starts here</span>
          <h1>AI Interview Platform</h1>
          <p className="hero-subtitle">
            Practice technical, HR, aptitude and coding interviews with an AI interviewer.
            Build confidence with focused practice and feedback that helps you improve.
          </p>
          <div className="hero-actions">
            {user ? (
              <Link className="button" to="/dashboard">Open Dashboard</Link>
            ) : (
              <>
                <Link className="button" to="/register">Get Started <span aria-hidden="true">→</span></Link>
                <Link className="button button-secondary" to="/login">Login</Link>
              </>
            )}
          </div>
          <p className="hero-note">Practice on your schedule. Keep your progress in one place.</p>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <div className="hero-card">
            <div className="hero-card-top"><span className="brand-mark">AI</span><span className="live-pill">PRACTICE MODE</span></div>
            <p className="hero-card-label">YOUR INTERVIEW SESSION</p>
            <h2>Make every answer count.</h2>
            <div className="hero-card-line" />
            <div className="hero-card-bottom"><span>Adaptive questions</span><span>Personal feedback</span></div>
          </div>
          <div className="floating-tag tag-top">✦ Role-aware practice</div>
          <div className="floating-tag tag-bottom">01 / 04&nbsp; · &nbsp;Choose your round</div>
        </div>
      </section>

      <section className="content-section" aria-labelledby="how-it-works">
        <div className="section-heading">
          <span className="eyebrow">A clear path to confident answers</span>
          <h2 id="how-it-works">How it works</h2>
          <p>Prepare with a simple loop: personalize, practice, and improve.</p>
        </div>
        <div className="steps-grid">
          {steps.map((step) => (
            <article className="step-card" key={step.number}>
              <span className="step-number">{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="content-section features-section" aria-labelledby="features-heading">
        <div className="section-heading">
          <span className="eyebrow">Everything you need to prepare</span>
          <h2 id="features-heading">Practice with purpose</h2>
          <p>Tools that help you prepare thoughtfully, with your privacy in mind.</p>
        </div>
        <div className="features-grid">
          {features.map(([title, description], index) => (
            <article className="feature-card" key={title}>
              <span className="feature-icon" aria-hidden="true">{['↗', '✳', '◖', '▤', '◎'][index]}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-cta">
        <div>
          <span className="eyebrow">One good practice session at a time</span>
          <h2>Show up ready for your next opportunity.</h2>
        </div>
        {user ? (
          <Link className="button" to="/dashboard">Open Dashboard <span aria-hidden="true">→</span></Link>
        ) : (
          <Link className="button" to="/register">Create your account <span aria-hidden="true">→</span></Link>
        )}
      </section>

      <footer className="site-footer">
        <Link className="brand" to="/"><span className="brand-mark" aria-hidden="true">AI</span>AI Interview Platform</Link>
        <p>Practice thoughtfully. Improve with every round.</p>
        <span>© {new Date().getFullYear()} AI Interview Platform</span>
      </footer>
    </>
  );
}

export default Landing;
