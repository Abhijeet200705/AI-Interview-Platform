import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

function SiteHeader() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link className="brand" to="/" aria-label="AI Interview Platform home">
          <span className="brand-mark" aria-hidden="true">AI</span>
          <span>AI Interview Platform</span>
        </Link>
        <nav className="site-nav" aria-label="Main navigation">
          {user ? (
            <>
              <Link
                to="/dashboard"
                aria-current={location.pathname === '/dashboard' ? 'page' : undefined}
              >
                Dashboard
              </Link>
              <Link to="/dashboard#reports">Reports</Link>
              <button type="button" className="button-quiet" onClick={handleLogout}>Logout</button>
            </>
          ) : (
            <>
              <Link to="/login" aria-current={location.pathname === '/login' ? 'page' : undefined}>Log in</Link>
              <Link className="button button-small" to="/register">Get started</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export default SiteHeader;
