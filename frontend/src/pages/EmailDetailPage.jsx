import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getEmail } from '../utils/api';
import Header from '../components/Header';

function EmailDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showHtml, setShowHtml] = useState(true);

  useEffect(() => {
    loadEmail();
  }, [id]);

  async function loadEmail() {
    try {
      const response = await getEmail(id);
      setEmail(response.data);
    } catch (error) {
      console.error('Error loading email:', error);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  if (!email) {
    return (
      <div>
        <Header />
        <div className="container">
          <div className="card">
            <h2>Email not found</h2>
            <button onClick={() => navigate('/')} className="btn btn-primary">
              Back to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Header />
      <div className="container">
        <div className="card">
          <button
            onClick={() => navigate(-1)}
            className="btn btn-secondary"
            style={{ marginBottom: '15px' }}
          >
            ← Back
          </button>

          <div style={{ marginBottom: '20px' }}>
            <h1 style={{ marginBottom: '15px' }}>{email.subject}</h1>
            <div style={{ color: '#666', fontSize: '14px' }}>
              <div><strong>From:</strong> {email.from_name} &lt;{email.from_email}&gt;</div>
              <div><strong>Date:</strong> {new Date(email.received_at).toLocaleString()}</div>
            </div>
          </div>

          <div style={{ borderTop: '1px solid #ddd', paddingTop: '20px' }}>
            <div style={{ marginBottom: '15px' }}>
              <strong>AI Summary:</strong>
              <p style={{ marginTop: '5px', color: '#666' }}>{email.summary}</p>
            </div>

            {email.body_html && email.body_text && (
              <div style={{ marginBottom: '15px' }}>
                <button
                  onClick={() => setShowHtml(!showHtml)}
                  className="btn btn-secondary"
                  style={{ padding: '5px 10px', fontSize: '12px' }}
                >
                  {showHtml ? 'Show Plain Text' : 'Show HTML'}
                </button>
              </div>
            )}

            <div style={{ 
              border: '1px solid #ddd', 
              padding: '20px', 
              borderRadius: '5px',
              background: '#f9f9f9'
            }}>
              {showHtml && email.body_html ? (
                <iframe
                  srcDoc={email.body_html}
                  style={{
                    width: '100%',
                    minHeight: '400px',
                    border: 'none',
                    background: 'white',
                  }}
                  title="Email content"
                />
              ) : (
                <pre style={{ 
                  whiteSpace: 'pre-wrap', 
                  wordWrap: 'break-word',
                  fontFamily: 'inherit',
                  margin: 0
                }}>
                  {email.body_text || 'No text content available'}
                </pre>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default EmailDetailPage;