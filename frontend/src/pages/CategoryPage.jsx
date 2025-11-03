import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  getCategoryEmails,
  getCategories,
  getGmailAccounts,
  bulkDeleteEmails,
  bulkUnsubscribeEmails,
} from '../utils/api';
import Header from '../components/Header';

function CategoryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [category, setCategory] = useState(null);
  const [emails, setEmails] = useState([]);
  const [gmailAccounts, setGmailAccounts] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [selectedEmails, setSelectedEmails] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [unsubscribing, setUnsubscribing] = useState(false);

  useEffect(() => {
    loadData();
  }, [id]);

  useEffect(() => {
    loadEmails();
  }, [id, selectedAccount]);

  async function loadData() {
    try {
      const [categoriesRes, accountsRes] = await Promise.all([
        getCategories(),
        getGmailAccounts(),
      ]);

      // Ensure we always work with arrays
      const categoriesData = Array.isArray(categoriesRes.data) ? categoriesRes.data : [];
      const accountsData = Array.isArray(accountsRes.data) ? accountsRes.data : [];

      const cat = categoriesData.find((c) => c.id === parseInt(id));
      setCategory(cat);
      setGmailAccounts(accountsData);
    } catch (error) {
      console.error('Error loading data:', error);
      setGmailAccounts([]);
    } finally {
      setLoading(false);
    }
  }

  async function loadEmails() {
    try {
      const emailsRes = await getCategoryEmails(id, selectedAccount);
      // Ensure we always set an array
      setEmails(Array.isArray(emailsRes.data) ? emailsRes.data : []);
      setSelectedEmails(new Set());
    } catch (error) {
      console.error('Error loading emails:', error);
      setEmails([]);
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
    if (!confirm(`Move ${selectedEmails.size} emails to Gmail Trash and remove from this app?`)) return;

    setDeleting(true);
    try {
      const response = await bulkDeleteEmails(Array.from(selectedEmails));
      const errors = response.data.errors || [];

      if (errors.length > 0) {
        alert(`Successfully processed ${selectedEmails.size - errors.length} out of ${selectedEmails.size} emails. ${errors.length} errors occurred.`);
      }

      await loadEmails();
      await loadData(); // Reload to update email counts
    } catch (error) {
      alert('Error deleting emails');
    } finally {
      setDeleting(false);
    }
  }

  async function handleBulkUnsubscribe() {
    if (selectedEmails.size === 0) return;
    const estimatedTime = selectedEmails.size * 15; // ~15 seconds per email
    const minutes = Math.ceil(estimatedTime / 60);
    if (!confirm(`Unsubscribe from ${selectedEmails.size} emails? This will take approximately ${minutes} minute${minutes > 1 ? 's' : ''} as it navigates each unsubscribe page. Please keep this tab open.`)) return;

    setUnsubscribing(true);
    try {
      const response = await bulkUnsubscribeEmails(Array.from(selectedEmails));
      const results = response.data.results || [];
      const successful = results.filter((r) => r.success).length;
      const failed = results.filter((r) => !r.success);

      let message = `Successfully unsubscribed from ${successful} out of ${selectedEmails.size} emails.\n\n`;

      // Show details of successful unsubscribes
      const successWithActions = results.filter(r => r.success && r.actions);
      if (successWithActions.length > 0) {
        message += 'AI Actions taken:\n';
        successWithActions.slice(0, 3).forEach((r, i) => {
          message += `\nEmail ${i + 1}: ${r.actions?.join(', ') || r.message}\n`;
        });
      }

      // Show errors
      if (failed.length > 0) {
        message += `\n\nFailed (${failed.length}): ${failed.slice(0, 3).map(f => f.error).join(', ')}`;
      }

      alert(message);
      await loadEmails();
      await loadData(); // Reload to update email counts
    } catch (error) {
      console.error('Error unsubscribing:', error);
      alert('Error unsubscribing from emails. Please try again.');
    } finally {
      setUnsubscribing(false);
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

          {gmailAccounts.length > 1 && (
            <div style={{ marginTop: '20px' }}>
              <label htmlFor="account-filter" style={{ marginRight: '10px', fontWeight: '500' }}>
                Filter by account:
              </label>
              <select
                id="account-filter"
                value={selectedAccount || ''}
                onChange={(e) => setSelectedAccount(e.target.value ? parseInt(e.target.value) : null)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '4px',
                  border: '1px solid #ccc',
                  fontSize: '14px',
                  minWidth: '250px'
                }}
              >
                <option value="">All accounts ({gmailAccounts.reduce((sum, acc) => sum + (Number(acc.email_count) || 0), 0)} emails)</option>
                {gmailAccounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.email} ({Number(account.email_count) || 0} emails)
                  </option>
                ))}
              </select>
            </div>
          )}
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
                  disabled={deleting || unsubscribing}
                  className="btn btn-danger"
                  style={{ marginLeft: 'auto' }}
                >
                  {deleting ? 'Deleting...' : 'Delete Selected'}
                </button>
                <button
                  onClick={handleBulkUnsubscribe}
                  disabled={deleting || unsubscribing}
                  className="btn btn-secondary"
                >
                  {unsubscribing ? 'Unsubscribing...' : 'Unsubscribe Selected'}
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