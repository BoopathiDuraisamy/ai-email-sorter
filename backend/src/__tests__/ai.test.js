import { categorizeEmail, summarizeEmail } from '../services/ai.js';

// Mock OpenAI
jest.mock('openai', () => {
  return {
    default: jest.fn().mockImplementation(() => ({
      chat: {
        completions: {
          create: jest.fn()
        }
      }
    }))
  };
});

describe('AI Service', () => {
  describe('categorizeEmail', () => {
    it('should categorize an email correctly', async () => {
      const OpenAI = (await import('openai')).default;
      const mockCreate = OpenAI.mock.results[0].value.chat.completions.create;
      
      mockCreate.mockResolvedValue({
        choices: [{ message: { content: 'Newsletter' } }]
      });

      const email = {
        subject: 'Weekly Tech Newsletter',
        fromName: 'TechCo',
        fromEmail: 'news@techco.com',
        bodyText: 'Here are this week\'s top tech stories...'
      };

      const categories = [
        { id: 1, name: 'Newsletter', description: 'Marketing newsletters and updates' },
        { id: 2, name: 'Work', description: 'Work-related emails' }
      ];

      const result = await categorizeEmail(email, categories);
      expect(result).toEqual(categories[0]);
      expect(mockCreate).toHaveBeenCalled();
    });

    it('should return null if no category matches', async () => {
      const OpenAI = (await import('openai')).default;
      const mockCreate = OpenAI.mock.results[0].value.chat.completions.create;
      
      mockCreate.mockResolvedValue({
        choices: [{ message: { content: 'NONE' } }]
      });

      const email = {
        subject: 'Test',
        fromName: 'Test',
        fromEmail: 'test@test.com',
        bodyText: 'Test email'
      };

      const categories = [
        { id: 1, name: 'Newsletter', description: 'Newsletters' }
      ];

      const result = await categorizeEmail(email, categories);
      expect(result).toBeNull();
    });
  });

  describe('summarizeEmail', () => {
    it('should generate a summary', async () => {
      const OpenAI = (await import('openai')).default;
      const mockCreate = OpenAI.mock.results[0].value.chat.completions.create;
      
      const expectedSummary = 'Weekly newsletter with tech updates and industry news.';
      mockCreate.mockResolvedValue({
        choices: [{ message: { content: expectedSummary } }]
      });

      const email = {
        subject: 'Weekly Tech Newsletter',
        fromName: 'TechCo',
        fromEmail: 'news@techco.com',
        bodyText: 'Here are this week\'s top tech stories...'
      };

      const result = await summarizeEmail(email);
      expect(result).toBe(expectedSummary);
      expect(mockCreate).toHaveBeenCalled();
    });

    it('should handle errors gracefully', async () => {
      const OpenAI = (await import('openai')).default;
      const mockCreate = OpenAI.mock.results[0].value.chat.completions.create;
      
      mockCreate.mockRejectedValue(new Error('API Error'));

      const email = {
        subject: 'Test',
        fromName: 'Test',
        fromEmail: 'test@test.com',
        bodyText: 'Test'
      };

      const result = await summarizeEmail(email);
      expect(result).toBe('Unable to generate summary.');
    });
  });
});