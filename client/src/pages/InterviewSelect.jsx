import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

const INTERVIEW_TYPES = [
  { id: 'technical', label: 'Technical Round', description: 'Core CS concepts and role-specific technical questions' },
  { id: 'hr', label: 'HR Round', description: 'Behavioral and situational questions' },
  { id: 'aptitude', label: 'Aptitude Round', description: 'Logical reasoning and quantitative questions' },
  { id: 'coding', label: 'Coding Round', description: 'Live problem-solving and code explanation' },
];

function InterviewSelect() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleSelect = (type) => {
    navigate(`/interview/${type}/setup`);
  };

  return (
    <div className="page-container interview-select-page">
      <span className="eyebrow">CHOOSE YOUR NEXT PRACTICE ROUND</span>
      <h1>Hi {user?.name}, what would you like to practice?</h1>
      <p className="page-intro">Choose a round to get started. Your profile helps tailor questions to your goals.</p>
      <section className="resume-readiness">
        <h3>Resume analysis</h3>
        {user?.resumeSummary ? (
          <>
            <p>Resume analyzed and ready. Interview questions will be tailored using your resume.</p>
            <p>Skills extracted: {user.resumeSummary.skills?.join(', ') || 'None found'}</p>
            <p>Projects indexed: {user.resumeSummary.projects?.length || 0}</p>
          </>
        ) : (
          <p>No analyzed resume yet. You can upload one from your dashboard; interviews will still work without it.</p>
        )}
      </section>
      <div className="interview-options-grid">
        {INTERVIEW_TYPES.map((type) => (
          <article
            key={type.id}
            className="interview-option-card"
          >
            <h3>{type.label}</h3>
            <p>{type.description}</p>
            <button className="button button-outline" onClick={() => handleSelect(type.id)}>Start {type.label} <span aria-hidden="true">→</span></button>
          </article>
        ))}
      </div>
    </div>
  );
}

export default InterviewSelect;