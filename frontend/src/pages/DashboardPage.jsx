import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import {
  getCategories,
  createCategory,
  deleteCategory,
  getGmailAccounts,
  getGmailAccountConnectUrl,
  deleteGmailAccount,
  syncGmailAccount,
  processEmails,
} from '../utils/api';
import CategoryModal from '../components/CategoryModal';
import Header from '../components/Header';

function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [gmailAccounts, setGmailAccounts] = useState([]);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [syncingAccounts, setSyncingAccounts] = useState({});
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadData();

    // Check for OAuth callback params
    const params = new URLSearchParams(window.location.search);
    if (params.get('account_added')) {
      setMessage('Account added successfully!');
      window.history.replaceState({}, '', window.location.pathname);
      loadData();
    } else if (params.get('error')) {
      const error = params.get('error');
      const errorMessages = {
        no_code: 'No authorization code received',
        invalid_state: 'Invalid state parameter',
        account_exists: 'This account is already connected',
        auth_failed: 'Failed to authenticate account',
        user_not_found: 'User session expired. Please log in again.',
        no_refresh_token: 'Could not obtain access token. Try disconnecting and reconnecting.'
      };
      setMessage(`Error: ${errorMessages[error] || error}`);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  async function loadData() {
    try {
      const [categoriesRes, accountsRes] = await Promise.all([
        getCategories(),
        getGmailAccounts(),
      ]);
      // Ensure we always set arrays, even if API returns unexpected data
      setCategories(Array.isArray(categoriesRes.data) ? categoriesRes.data : []);
      setGmailAccounts(Array.isArray(accountsRes.data) ? accountsRes.data : []);
    } catch (error) {
      console.error('Error loading data:', error);
      // Set empty arrays on error
      setCategories([]);
      setGmailAccounts([]);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateCategory(data) {
    try {
      await createCategory(data);
      await loadData();
      setShowCategoryModal(false);
    } catch (error) {
      console.error('Error creating category:', error);
      alert('Error creating category. Name must be unique.');
    }
  }

  async function handleDeleteCategory(id) {
    if (!confirm('Are you sure you want to delete this category?')) return;
    
    try {
      await deleteCategory(id);
      await loadData();
    } catch (error) {
      console.error('Error deleting category:', error);
    }
  }

  async function handleDeleteAccount(id) {
    if (!confirm('Are you sure you want to remove this Gmail account?')) return;

    try {
      await deleteGmailAccount(id);
      await loadData();
      setMessage('Account removed successfully');
    } catch (error) {
      console.error('Error deleting account:', error);
      setMessage('Error removing account');
    }
  }

  async function handleAddAccount() {
    try {
      const response = await getGmailAccountConnectUrl();
      window.location.href = response.data.url;
    } catch (error) {
      console.error('Error getting connect URL:', error);
      setMessage('Error initiating account connection');
    }
  }

  async function handleSyncAccount(accountId) {
    setSyncingAccounts(prev => ({ ...prev, [accountId]: true }));
    setMessage('');

    // Get account email for better messaging
    const account = gmailAccounts.find(acc => acc.id === accountId);
    const accountEmail = account?.email || 'account';

    try {
      const response = await syncGmailAccount(accountId);
      const { processed, errors = [] } = response.data;

      if (errors.length > 0) {
        setMessage(`Synced ${processed} emails from ${accountEmail} with ${errors.length} errors. Check account status for details.`);
      } else if (processed === 0) {
        setMessage(`No new emails to sync from ${accountEmail}`);
      } else {
        setMessage(`Successfully synced ${processed} emails from ${accountEmail}`);
      }
      await loadData();
    } catch (error) {
      console.error('Error syncing account:', error);
      const errorMsg = error.response?.data?.error || 'Unknown error';
      setMessage(`Error syncing ${accountEmail}: ${errorMsg}`);
    } finally {
      setSyncingAccounts(prev => ({ ...prev, [accountId]: false }));
    }
  }

  async function handleProcessEmails() {
    setProcessing(true);
    setMessage('');
    try {
      const response = await processEmails();
      const { processed, errors = [] } = response.data;

      if (errors.length > 0) {
        setMessage(`Processed ${processed} emails with ${errors.length} errors. Check account status for details.`);
      } else {
        setMessage(`Successfully processed ${processed} emails from all accounts`);
      }
      await loadData();
    } catch (error) {
      console.error('Error processing emails:', error);
      const errorMsg = error.response?.data?.error || 'Unknown error';
      setMessage(`Error processing emails: ${errorMsg}`);
    } finally {
      setProcessing(false);
    }
  }

  function formatDateTime(dateString) {
    if (!dateString) return 'Never';
    const date = new Date(dateString);
    return date.toLocaleString();
  }

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  return (
    <div>
      <Header />
      <div className="container">
        <div className="card">
          <h2>Welcome, {user?.name}</h2>
          <p style={{ color: '#666', marginTop: '10px' }}>
            Manage your email categories and connected accounts
          </p>
        </div>

        {message && (
          <div className="success">{message}</div>
        )}

        {/* Gmail Accounts Section */}
        <div className="card gmail-accounts">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h2>Connected Gmail Accounts</h2>
            <button
              onClick={handleAddAccount}
              className="btn btn-primary"
            >
              Add Account
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            {gmailAccounts.map((account) => (
              <div
                key={account.id}
                style={{
                  border: '1px solid #e0e0e0',
                  borderRadius: '8px',
                  padding: '15px',
                  backgroundColor: account.status === 'error' ? '#fff5f5' : '#fff'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: '600', fontSize: '16px', marginBottom: '8px' }}>
                      {account.email}
                    </div>
                    <div style={{ fontSize: '14px', color: '#666', marginBottom: '5px' }}>
                      <strong>Emails:</strong> {account.email_count || 0}
                    </div>
                    <div style={{ fontSize: '14px', color: '#666', marginBottom: '5px' }}>
                      <strong>Last synced:</strong> {formatDateTime(account.last_sync_at)}
                    </div>
                    {account.status === 'error' && account.last_error && (
                      <div style={{ fontSize: '13px', color: '#d32f2f', marginTop: '5px', padding: '8px', backgroundColor: '#ffebee', borderRadius: '4px' }}>
                        <strong>Error:</strong> {account.last_error}
                      </div>
                    )}
                    <div style={{ marginTop: '8px' }}>
                      <span
                        style={{
                          fontSize: '12px',
                          padding: '4px 8px',
                          borderRadius: '4px',
                          backgroundColor: account.status === 'error' ? '#ffebee' : '#e8f5e9',
                          color: account.status === 'error' ? '#d32f2f' : '#2e7d32',
                          fontWeight: '500'
                        }}
                      >
                        {account.status === 'error' ? 'Error' : 'Active'}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexDirection: 'column' }}>
                    <button
                      onClick={() => handleSyncAccount(account.id)}
                      disabled={syncingAccounts[account.id]}
                      className="btn btn-secondary"
                      style={{ padding: '8px 15px', fontSize: '13px', whiteSpace: 'nowrap' }}
                    >
                      {syncingAccounts[account.id] ? 'Syncing...' : 'Sync Now'}
                    </button>
                    {gmailAccounts.length > 1 && (
                      <button
                        onClick={() => handleDeleteAccount(account.id)}
                        className="btn btn-danger"
                        style={{ padding: '8px 15px', fontSize: '13px' }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Process Emails Button */}
        <div className="card">
          <h3>Email Processing</h3>
          <p style={{ color: '#666', marginBottom: '15px' }}>
            Manually trigger email import and categorization
          </p>
          <button
            onClick={handleProcessEmails}
            disabled={processing}
            className="btn btn-primary"
          >
            {processing ? 'Processing...' : 'Process New Emails'}
          </button>
        </div>

        {/* Categories Section */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h2>Email Categories</h2>
            <button
              onClick={() => setShowCategoryModal(true)}
              className="btn btn-primary"
            >
              Add Category
            </button>
          </div>

          {categories.length === 0 ? (
            <p style={{ color: '#666', textAlign: 'center', padding: '40px' }}>
              No categories yet. Add one to start sorting your emails!
            </p>
          ) : (
            <div className="category-grid">
              {categories.map((category) => (
                <div
                  key={category.id}
                  className="category-card"
                  onClick={() => navigate(`/category/${category.id}`)}
                >
                  <h3>{category.name}</h3>
                  <p>{category.description}</p>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteCategory(category.id);
                    }}
                    className="btn btn-danger"
                    style={{ marginTop: '15px', padding: '5px 10px', fontSize: '12px' }}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showCategoryModal && (
        <CategoryModal
          onClose={() => setShowCategoryModal(false)}
          onSubmit={handleCreateCategory}
        />
      )}
    </div>
  );
}

export default DashboardPage;