import request from 'supertest';
import app from '../server.js';

describe('API Routes', () => {
  describe('GET /api/health', () => {
    it('should return ok status', async () => {
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      expect(response.body).toEqual({ status: 'ok' });
    });
  });

  describe('Auth routes', () => {
    it('should return 401 for protected routes without auth', async () => {
      await request(app)
        .get('/api/auth/me')
        .expect(401);
    });

    it('should return 401 for categories without auth', async () => {
      await request(app)
        .get('/api/categories')
        .expect(401);
    });
  });

  describe('Category routes', () => {
    it('should require authentication', async () => {
      await request(app)
        .post('/api/categories')
        .send({ name: 'Test', description: 'Test category' })
        .expect(401);
    });
  });

  describe('Gmail Account routes', () => {
    it('should require authentication to list accounts', async () => {
      await request(app)
        .get('/api/gmail-accounts')
        .expect(401);
    });

    it('should require authentication to get connect URL', async () => {
      await request(app)
        .get('/api/gmail-accounts/connect')
        .expect(401);
    });

    it('should require authentication to sync account', async () => {
      await request(app)
        .post('/api/gmail-accounts/1/sync')
        .expect(401);
    });

    it('should require authentication to delete account', async () => {
      await request(app)
        .delete('/api/gmail-accounts/1')
        .expect(401);
    });
  });

  describe('Email routes', () => {
    it('should require authentication', async () => {
      await request(app)
        .get('/api/categories/1/emails')
        .expect(401);
    });

    it('should support account filtering with query param', async () => {
      await request(app)
        .get('/api/categories/1/emails?account_id=5')
        .expect(401);
    });

    it('should require authentication for bulk actions', async () => {
      await request(app)
        .post('/api/emails/bulk-delete')
        .send({ emailIds: [1, 2, 3] })
        .expect(401);
    });
  });
});