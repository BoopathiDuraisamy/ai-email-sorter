import { findUnsubscribeLink } from '../services/unsubscribe.js';

// Note: Only testing link finding. The full AI-powered unsubscribe automation
// (Puppeteer + OpenAI integration) is not unit tested due to complexity.
// It requires browser automation and API mocking which is tested manually.

describe('Unsubscribe Service', () => {
  describe('findUnsubscribeLink', () => {
    it('should find unsubscribe link with text', () => {
      const html = `
        <html>
          <body>
            <p>Don't want to receive these emails?</p>
            <a href="https://example.com/unsubscribe?token=abc123">Unsubscribe here</a>
          </body>
        </html>
      `;

      const link = findUnsubscribeLink(html);
      expect(link).toBe('https://example.com/unsubscribe?token=abc123');
    });

    it('should find unsubscribe link in href', () => {
      const html = `
        <html>
          <body>
            <a href="https://example.com/unsubscribe">Click here</a>
          </body>
        </html>
      `;

      const link = findUnsubscribeLink(html);
      expect(link).toBe('https://example.com/unsubscribe');
    });

    it('should find opt-out link', () => {
      const html = `
        <html>
          <body>
            <a href="https://example.com/optout">Opt out</a>
          </body>
        </html>
      `;

      const link = findUnsubscribeLink(html);
      expect(link).toBe('https://example.com/optout');
    });

    it('should find manage preferences link', () => {
      const html = `
        <html>
          <body>
            <a href="https://example.com/preferences">Manage preferences</a>
          </body>
        </html>
      `;

      const link = findUnsubscribeLink(html);
      expect(link).toBe('https://example.com/preferences');
    });

    it('should return null if no unsubscribe link found', () => {
      const html = `
        <html>
          <body>
            <p>This is a regular email with no unsubscribe link.</p>
            <a href="https://example.com">Visit our website</a>
          </body>
        </html>
      `;

      const link = findUnsubscribeLink(html);
      expect(link).toBeNull();
    });
  });
});