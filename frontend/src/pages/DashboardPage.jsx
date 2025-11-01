import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import {
  getCategories,
  createCategory,
  deleteCategory,
  getGmailAccounts,
  deleteGmailAccount,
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
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      const [categoriesRes, accountsRes] = await Promise.all([
        getCategories(),
        getGmailAccounts(),
      ]);
      setCategories(categoriesRes.data);
      setGmailAccounts(accountsRes.data);
    } catch (error) {
      console.error('Error loading data:', error);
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
    } catch (error) {
      console.error('Error deleting account:', error);
    }
  }

  async function handleProcessEmails() {
    setProcessing(true);
    setMessage('');
    try {
      const response = await processEmails();
      setMessage(`Processed ${response.data.processed} emails`);
    } catch (error) {
      setMessage('Error processing emails');
    } finally {
      setProcessing(false);
    }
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
          <h2>Connected Gmail Accounts</h2>
          <ul className="account-list">
            {gmailAccounts.map((account) => (
              <li key={account.id} className="account-item">
                <span>{account.email}</span>
                {gmailAccounts.length > 1 && (
                  <button
                    onClick={() => handleDeleteAccount(account.id)}
                    className="btn btn-danger"
                    style={{ padding: '5px 10px', fontSize: '12px' }}
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button
            onClick={() => window.location.href = '/api/auth/google'}
            className="btn btn-secondary"
            style={{ marginTop: '10px' }}
          >
            Add Another Account
          </button>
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