import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useEffect } from 'react';
import { API_URL } from '../utils/api';

function LoginPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      navigate('/');
    }
  }, [user, navigate]);

  const handleLogin = () => {
    // In production, use full backend URL. In dev, use relative /api path
    const authUrl = `${API_URL}/auth/google`;
    window.location.href = authUrl;
  };

  return (
    <div className="container" style={{ 
      display: 'flex', 
      justifyContent: 'center', 
      alignItems: 'center', 
      minHeight: '100vh' 
    }}>
      <div className="card" style={{ maxWidth: '400px', textAlign: 'center' }}>
        <h1 style={{ marginBottom: '20px' }}>AI Email Sorter</h1>
        <p style={{ marginBottom: '30px', color: '#666' }}>
          Sort and manage your emails with AI-powered categorization
        </p>
        <button 
          onClick={handleLogin} 
          className="btn btn-primary"
          style={{ width: '100%', padding: '12px' }}
        >
          Sign in with Google
        </button>
      </div>
    </div>
  );
}

export default LoginPage;