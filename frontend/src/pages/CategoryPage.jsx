import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  getCategoryEmails,
  getCategories,
  bulkDeleteEmails,
  bulkUnsubscribeEmails,
} from '../utils/api';
import Header from '../components/Header';

function CategoryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [category, setCategory] = useState(null);
  const [emails, setEmails] = useState([]);
  const [selectedEmails, setSelectedEmails] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    loadData();
  }, [id]);

  async function loadData() {
    try {
      const [categoriesRes, emailsRes] = await Promise.all([
        getCategories(),
        getCategoryEmails(id),
      ]);
      
      const cat = categoriesRes.data.find((c) => c.id === parseInt(id));
      setCategory(cat);
      setEmails(emailsRes.data);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  }

  function toggleEmail(emailId) {
    const newSelected = new Set(selectedEmails);
    if (newSelected.has(emailId)) {
      newSelected.delete(emailId);
    } else {
      newSelected.add(emailId);
    }
    setSelectedEmails(newSelected);
  }

  function toggleSelectAll() {
    if (selectedEmails.size === emails.length) {
      setSelectedEmails(new Set());
    } else {
      setSelectedEmails(new Set(emails.map((e) => e.id)));
    }
  }

  async function handleBulkDelete() {
    if (selectedEmails.size === 0) return;
    if (!confirm(`Delete ${selectedEmails.size} emails?`)) return;

    setProcessing(true);
    try {
      await bulkDeleteEmails(Array.from(selectedEmails));
      await loadData();
      setSelectedEmails(new Set());
    } catch (error) {
      alert('Error deleting emails');
    } finally {
      setProcessing(false);
    }
  }

  async function handleBulkUnsubscribe() {
    if (selectedEmails.size === 0) return;
    if (!confirm(`Unsubscribe from ${selectedEmails.size} emails? This may take a while.`)) return;

    setProcessing(true);
    try {
      const response = await bulkUnsubscribeEmails(Array.from(selectedEmails));
      const successful = response.data.results.filter((r) => r.success).length;
      alert(`Successfully unsubscribed from ${successful} out of ${selectedEmails.size} emails`);
      await loadData();
      setSelectedEmails(new Set());
    } catch (error) {
      alert('Error unsubscribing from emails');
    } finally {
      setProcessing(false);
    }
  }

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  if (!category) {
    return (
      <div>
        <Header />
        <div className="container">
          <div className="card">
            <h2>Category not found</h2>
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
            onClick={() => navigate('/')}
            className="btn btn-secondary"
            style={{ marginBottom: '15px' }}
          >
            ← Back to Dashboard
          </button>
          <h1>{category.name}</h1>
          <p style={{ color: '#666', marginTop: '10px' }}>{category.description}</p>
        </div>

        {emails.length > 0 && (
          <div className="bulk-actions">
            <input
              type="checkbox"
              checked={selectedEmails.size === emails.length}
              onChange={toggleSelectAll}
              style={{ width: '18px', height: '18px' }}
            />
            <span style={{ marginLeft: '10px' }}>
              {selectedEmails.size > 0
                ? `${selectedEmails.size} selected`
                : 'Select all'}
            </span>
            {selectedEmails.size > 0 && (
              <>
                <button
                  onClick={handleBulkDelete}
                  disabled={processing}
                  className="btn btn-danger"
                  style={{ marginLeft: 'auto' }}
                >
                  Delete Selected
                </button>
                <button
                  onClick={handleBulkUnsubscribe}
                  disabled={processing}
                  className="btn btn-secondary"
                >
                  {processing ? 'Unsubscribing...' : 'Unsubscribe Selected'}
                </button>
              </>
            )}
          </div>
        )}

        {emails.length === 0 ? (
          <div className="card">
            <p style={{ textAlign: 'center', color: '#666', padding: '40px' }}>
              No emails in this category yet
            </p>
          </div>
        ) : (
          <ul className="email-list">
            {emails.map((email) => (
              <li
                key={email.id}
                className={`email-item ${selectedEmails.has(email.id) ? 'selected' : ''}`}
              >
                <div className="email-header">
                  <input
                    type="checkbox"
                    checked={selectedEmails.has(email.id)}
                    onChange={() => toggleEmail(email.id)}
                    className="email-checkbox"
                    onClick={(e) => e.stopPropagation()}
                  />
                  <div style={{ flex: 1 }} onClick={() => navigate(`/email/${email.id}`)}>
                    <div className="email-from">
                      {email.from_name || email.from_email}
                    </div>
                    <div className="email-subject">{email.subject}</div>
                    <div className="email-summary">{email.summary}</div>
                    <div style={{ fontSize: '12px', color: '#999', marginTop: '5px' }}>
                      {new Date(email.received_at).toLocaleDateString()} via {email.account_email}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default CategoryPage;