import axios from 'axios';

// Use environment variable for API URL in production, fallback to /api for development
export const API_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

// Auth
export const getMe = () => api.get('/auth/me');
export const logout = () => api.post('/auth/logout');

// Gmail Accounts
export const getGmailAccounts = () => api.get('/gmail-accounts');
export const getGmailAccountConnectUrl = () => api.get('/gmail-accounts/connect');
export const addGmailAccount = (code) => api.post('/gmail-accounts', { code });
export const deleteGmailAccount = (id) => api.delete(`/gmail-accounts/${id}`);
export const syncGmailAccount = (id) => api.post(`/gmail-accounts/${id}/sync`);

// Categories
export const getCategories = () => api.get('/categories');
export const createCategory = (data) => api.post('/categories', data);
export const updateCategory = (id, data) => api.put(`/categories/${id}`, data);
export const deleteCategory = (id) => api.delete(`/categories/${id}`);

// Emails
export const getCategoryEmails = (categoryId, accountId = null) => {
  const params = accountId ? { account_id: accountId } : {};
  return api.get(`/categories/${categoryId}/emails`, { params });
};
export const getEmail = (id) => api.get(`/emails/${id}`);
export const deleteEmail = (id) => api.delete(`/emails/${id}`);
export const bulkDeleteEmails = (emailIds) => api.post('/emails/bulk-delete', { emailIds });
export const bulkUnsubscribeEmails = (emailIds) => api.post('/emails/bulk-unsubscribe', { emailIds }, { timeout: 300000 }); // 5 min timeout

// Email Processing
export const processEmails = () => api.post('/process-emails');

export default api;