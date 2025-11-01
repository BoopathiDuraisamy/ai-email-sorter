import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
});

// Auth
export const getMe = () => api.get('/auth/me');
export const logout = () => api.post('/auth/logout');

// Gmail Accounts
export const getGmailAccounts = () => api.get('/gmail-accounts');
export const addGmailAccount = (code) => api.post('/gmail-accounts', { code });
export const deleteGmailAccount = (id) => api.delete(`/gmail-accounts/${id}`);

// Categories
export const getCategories = () => api.get('/categories');
export const createCategory = (data) => api.post('/categories', data);
export const updateCategory = (id, data) => api.put(`/categories/${id}`, data);
export const deleteCategory = (id) => api.delete(`/categories/${id}`);

// Emails
export const getCategoryEmails = (categoryId) => api.get(`/categories/${categoryId}/emails`);
export const getEmail = (id) => api.get(`/emails/${id}`);
export const deleteEmail = (id) => api.delete(`/emails/${id}`);
export const bulkDeleteEmails = (emailIds) => api.post('/emails/bulk-delete', { emailIds });
export const bulkUnsubscribeEmails = (emailIds) => api.post('/emails/bulk-unsubscribe', { emailIds });

// Email Processing
export const processEmails = () => api.post('/process-emails');

export default api;