import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [skillsInput, setSkillsInput] = useState('');
  const [experience, setExperience] = useState('');
  const [preferredJobRole, setPreferredJobRole] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const skillsArray = skillsInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    try {
      await register(name, email, password, skillsArray, experience, preferredJobRole);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'We couldn’t create your account. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card auth-card-wide">
        <span className="eyebrow">START YOUR PRACTICE</span>
        <h1>Create your account</h1>
        <p className="auth-description">Set up your profile to make each practice round more relevant.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
        <div className="form-field">
          <label htmlFor="register-name">Name</label>
          <input id="register-name" type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={100} required />
        </div>
        <div className="form-field">
          <label htmlFor="register-email">Email</label>
          <input id="register-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} required />
        </div>
        <div className="form-field">
          <label htmlFor="register-password">Password</label>
          <input
            id="register-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
            maxLength={128}
            minLength={8}
          />
          <span className="field-hint">Use at least 8 characters.</span>
        </div>
        <div className="form-field">
          <label htmlFor="register-skills">Skills (comma separated)</label>
          <input
            id="register-skills"
            type="text"
            value={skillsInput}
            onChange={(e) => setSkillsInput(e.target.value)}
            maxLength={500}
            placeholder="React, Node.js, MongoDB"
          />
        </div>
        <div className="form-field">
          <label htmlFor="register-experience">Experience</label>
          <input
            id="register-experience"
            type="text"
            value={experience}
            onChange={(e) => setExperience(e.target.value)}
            maxLength={500}
            placeholder="e.g. 6 months internship in MERN"
          />
        </div>
        <div className="form-field">
          <label htmlFor="register-role">Preferred Job Role</label>
          <input
            id="register-role"
            type="text"
            value={preferredJobRole}
            onChange={(e) => setPreferredJobRole(e.target.value)}
            maxLength={100}
            placeholder="e.g. Software Engineer Intern"
          />
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button auth-submit" type="submit" disabled={loading}>
          {loading ? 'Registering...' : 'Register'}
        </button>
        </form>
        <p className="auth-switch">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </div>
    </div>
  );
}

export default Register;