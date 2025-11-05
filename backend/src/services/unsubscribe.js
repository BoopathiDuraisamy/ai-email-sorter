import puppeteer from 'puppeteer';
import * as cheerio from 'cheerio';
import OpenAI from 'openai';
import fs from 'fs';
import path from 'path';

// Helper to add timeout to promises
function withTimeout(promise, timeoutMs, errorMessage = 'Operation timed out') {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(errorMessage)), timeoutMs)
    )
  ]);
}

// Helper to wait for Chrome installation to complete
async function waitForChromeInstallation(maxWaitMs = 90000) {
  if (!process.env.PUPPETEER_CACHE_DIR || process.env.NODE_ENV !== 'production') {
    return null; // Not applicable in development
  }

  const cacheDir = process.env.PUPPETEER_CACHE_DIR;
  const chromeDir = path.join(cacheDir, 'chrome');
  const checkInterval = 5000; // Check every 5 seconds
  const startTime = Date.now();

  console.log('Checking if Chrome is installed...');

  while (Date.now() - startTime < maxWaitMs) {
    try {
      if (fs.existsSync(chromeDir)) {
        const versions = fs.readdirSync(chromeDir);
        if (versions.length > 0) {
          const chromeVersion = versions[0];
          const chromePath = path.join(chromeDir, chromeVersion, 'chrome-linux64', 'chrome');

          if (fs.existsSync(chromePath)) {
            console.log(`✓ Chrome found at: ${chromePath}`);
            return chromePath;
          }
        }
      }

      const elapsed = Math.round((Date.now() - startTime) / 1000);
      console.log(`Chrome not ready yet... waiting (${elapsed}s elapsed)`);
      await new Promise(resolve => setTimeout(resolve, checkInterval));
    } catch (error) {
      console.warn('Error checking Chrome installation:', error);
    }
  }

  console.error('Chrome installation timeout - giving up');
  return null;
}

let openaiClient = null;

function getOpenAIClient() {
  if (!openaiClient && process.env.OPENAI_API_KEY) {
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }
  return openaiClient;
}

export function findUnsubscribeLink(emailHtml) {
  const $ = cheerio.load(emailHtml);

  // Look for unsubscribe links
  const unsubscribeLink = $('a').filter((i, el) => {
    const href = $(el).attr('href');
    const text = $(el).text().toLowerCase();
    return (
      href &&
      (text.includes('unsubscribe') ||
       text.includes('opt out') ||
       text.includes('remove me') ||
       text.includes('manage preferences') ||
       href.toLowerCase().includes('unsubscribe'))
    );
  }).first().attr('href');

  return unsubscribeLink || null;
}

async function getAIGuidance(pageContent, actionsTaken) {
  const openai = getOpenAIClient();

  if (!openai) {
    return null;
  }

  try {
    const prompt = `You are helping to automatically unsubscribe from an email list.

Page content (text and interactive elements):
${pageContent}

Actions already taken: ${actionsTaken.join(', ') || 'None yet'}

Analyze the page and provide the next action to complete the unsubscribe process. Respond in JSON format:
{
  "action": "click|select|fill|check|done|none",
  "selector": "CSS selector or element description",
  "value": "value to fill/select (if applicable)",
  "reason": "why this action makes sense"
}

Actions:
- "fill": Fill form fields (email, textarea). Use email from user or a placeholder. Fill textareas with unsubscribe reason.
- "select": Select from dropdown menu (choose any valid option if specific unsubscribe option not found)
- "check": Check the "unsubscribe all" checkbox if available
- "click": Click submit/confirm/unsubscribe buttons
- "done": All steps completed
- "none": No action needed

Common patterns:
- FIRST: Fill required form fields (email, dropdowns, textareas, checkboxes)
  * For email fields: check labels, placeholders, name attributes, and IDs
  * Labels may be separate elements or wrapping the input
- THEN: Click "Unsubscribe", "Confirm", "Yes, unsubscribe", "Submit" buttons
- Check for checkboxes labeled "unsubscribe from all" or similar
- Select ANY valid option from required dropdown menus
- Fill ALL required textareas with a simple unsubscribe reason
- CRITICAL: Avoid clicking "Subscribe" buttons - only click "Unsubscribe" or neutral "Submit"
- Avoid "Cancel" or "Keep me subscribed" options`;

    const response = await openai.chat.completions.create({
      model: 'gpt-4',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
      max_tokens: 300,
    });

    const guidance = JSON.parse(response.choices[0].message.content);
    return guidance;
  } catch (error) {
    console.error('Error getting AI guidance:', error);
    return null;
  }
}

async function unsubscribeFromEmailInternal(emailHtml) {
  const unsubscribeLink = findUnsubscribeLink(emailHtml);

  if (!unsubscribeLink) {
    return { success: false, error: 'No unsubscribe link found' };
  }

  let browser;
  try {
    console.log('Launching browser for unsubscribe...');

    // Configuration for production environments - optimized for memory
    const puppeteerOptions = {
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-features=VizDisplayCompositor',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-default-apps',
        '--disable-sync',
        '--metrics-recording-only',
        '--mute-audio',
        '--no-first-run',
        '--safebrowsing-disable-auto-update',
        '--disable-images', // Save memory by not loading images
        '--single-process' // Use single process mode (saves ~100MB per browser)
      ]
    };

    // In production with custom cache dir, wait for Chrome installation if needed
    if (process.env.PUPPETEER_CACHE_DIR && process.env.NODE_ENV === 'production') {
      const chromePath = await waitForChromeInstallation();

      if (chromePath) {
        console.log(`Using Chrome at: ${chromePath}`);
        puppeteerOptions.executablePath = chromePath;
      } else {
        console.error('Chrome installation not complete - unsubscribe will fail');
        return {
          success: false,
          error: 'Chrome is still being installed. Please try again in 30-60 seconds.'
        };
      }
    }

    browser = await puppeteer.launch(puppeteerOptions);
    console.log('Browser launched successfully');

    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');

    // Navigate to unsubscribe page with shorter timeout
    await page.goto(unsubscribeLink, {
      waitUntil: 'domcontentloaded', // Faster than networkidle2
      timeout: 15000 // Reduced from 30 seconds
    });

    await page.waitForTimeout(1000); // Reduced from 2 seconds

    const actionsTaken = [];
    const maxAttempts = 3; // Reduced from 5 to prevent long waits
    let attempts = 0;

    while (attempts < maxAttempts) {
      attempts++;

      // Get page content for AI analysis
      const pageContent = await page.evaluate(() => {
        const getInteractiveElements = () => {
          const elements = [];

          // Get buttons
          document.querySelectorAll('button, input[type="submit"], input[type="button"]').forEach((el, i) => {
            elements.push(`Button ${i}: "${el.textContent?.trim() || el.value}" (${el.className})`);
          });

          // Get links
          document.querySelectorAll('a').forEach((el, i) => {
            if (el.textContent?.trim()) {
              elements.push(`Link ${i}: "${el.textContent.trim()}"`);
            }
          });

          // Get checkboxes
          document.querySelectorAll('input[type="checkbox"]').forEach((el, i) => {
            const label = el.closest('label')?.textContent || el.parentElement?.textContent || '';
            elements.push(`Checkbox ${i}: "${label.trim()}" (${el.checked ? 'checked' : 'unchecked'})`);
          });

          // Get select dropdowns
          document.querySelectorAll('select').forEach((el, i) => {
            const options = Array.from(el.options).map(opt => opt.text).join(', ');
            elements.push(`Dropdown ${i}: options=[${options}]`);
          });

          // Get input fields
          document.querySelectorAll('input[type="text"], input[type="email"]').forEach((el, i) => {
            const label = el.closest('label')?.textContent || el.placeholder || '';
            elements.push(`Input ${i}: "${label.trim()}" (${el.type})`);
          });

          // Get textareas
          document.querySelectorAll('textarea').forEach((el, i) => {
            const label = el.closest('label')?.textContent || el.placeholder || '';
            elements.push(`Textarea ${i}: "${label.trim()}"`);
          });

          return elements;
        };

        return {
          text: document.body.innerText.substring(0, 2000),
          interactive: getInteractiveElements()
        };
      });

      const contentStr = `Page text: ${pageContent.text}\n\nInteractive elements:\n${pageContent.interactive.join('\n')}`;

      // Check if page already shows unsubscribe confirmation
      const pageTextLower = pageContent.text.toLowerCase();
      if (pageTextLower.includes('unsubscribed') ||
          pageTextLower.includes('successfully removed') ||
          pageTextLower.includes('no longer receive') ||
          pageTextLower.includes('preference updated')) {
        actionsTaken.push('One-click unsubscribe - no action needed');
        break;
      }

      // Get AI guidance if available
      const guidance = await getAIGuidance(contentStr, actionsTaken);

      // If no AI guidance, fall back to basic pattern matching
      if (!guidance) {

        // First, try to fill any form fields
        try {
          // Fill email input
          const emailInputs = await page.$$('input[type="email"]');
          if (emailInputs.length > 0) {
            await emailInputs[0].type('user@example.com');
            actionsTaken.push('Filled email field (basic pattern)');
            await page.waitForTimeout(300);
          } else {
            // Try text inputs - check placeholder, name, id, and label
            const textInputs = await page.$$('input[type="text"]');
            for (const input of textInputs) {
              const isEmailField = await input.evaluate(el => {
                const label = el.closest('label')?.textContent?.toLowerCase() ||
                             document.querySelector(`label[for="${el.id}"]`)?.textContent?.toLowerCase() || '';
                const placeholder = el.placeholder?.toLowerCase() || '';
                const name = el.name?.toLowerCase() || '';
                const id = el.id?.toLowerCase() || '';

                return label.includes('email') || label.includes('address') ||
                       placeholder.includes('email') || placeholder.includes('address') ||
                       name.includes('email') || name.includes('address') ||
                       id.includes('email') || id.includes('address');
              });

              if (isEmailField) {
                await input.type('user@example.com');
                actionsTaken.push('Filled email field (basic pattern)');
                await page.waitForTimeout(300);
                break;
              }
            }
          }

          // Select from dropdown
          const selectFilled = await page.evaluate(() => {
            const selects = Array.from(document.querySelectorAll('select'));
            for (const select of selects) {
              const options = Array.from(select.options);
              // Select first valid non-empty option
              for (const option of options) {
                if (option.value && option.value.trim() !== '') {
                  select.value = option.value;
                  select.dispatchEvent(new Event('change', { bubbles: true }));
                  return true;
                }
              }
            }
            return false;
          });
          if (selectFilled) {
            actionsTaken.push('Selected dropdown option (basic pattern)');
            await page.waitForTimeout(300);
          }

          // Fill textarea
          const textareas = await page.$$('textarea');
          if (textareas.length > 0) {
            await textareas[0].type('No longer interested.');
            actionsTaken.push('Filled textarea (basic pattern)');
            await page.waitForTimeout(300);
          }

          // Check "unsubscribe all" checkbox
          const checkboxChecked = await page.evaluate(() => {
            const checkboxes = Array.from(document.querySelectorAll('input[type="checkbox"]'));
            for (const checkbox of checkboxes) {
              const label = checkbox.closest('label')?.textContent?.toLowerCase() ||
                           checkbox.parentElement?.textContent?.toLowerCase() || '';
              const name = checkbox.name?.toLowerCase() || '';
              const id = checkbox.id?.toLowerCase() || '';

              if ((label.includes('unsubscribe') && label.includes('all')) ||
                  (name.includes('unsubscribe') && name.includes('all')) ||
                  (id.includes('unsubscribe') && id.includes('all'))) {
                checkbox.checked = true;
                checkbox.dispatchEvent(new Event('change', { bubbles: true }));
                return true;
              }
            }
            return false;
          });
          if (checkboxChecked) {
            actionsTaken.push('Checked unsubscribe all checkbox (basic pattern)');
            await page.waitForTimeout(300);
          }
        } catch (fillError) {
          console.error('Error filling form fields:', fillError);
        }

        // Then try to click submit/unsubscribe button
        const clickResult = await page.evaluate(() => {
          const buttons = Array.from(document.querySelectorAll('button, input[type="submit"], input[type="button"], a'));
          for (const btn of buttons) {
            const text = (btn.textContent || btn.value || '').toLowerCase();

            // Check if it's an unsubscribe-related button
            if (text.includes('unsubscribe') || text.includes('confirm') ||
                text.includes('yes') || text.includes('submit')) {

              // Skip buttons we should avoid
              if (text.includes('cancel') || text.includes('keep') || text.includes('stay')) {
                continue;
              }

              // CRITICAL: Avoid "Subscribe" buttons (but allow "Unsubscribe")
              // Check if text contains "subscribe" without "unsubscribe"
              if (text.includes('subscribe') && !text.includes('unsubscribe')) {
                continue;
              }

              return { clicked: true, buttonText: btn.textContent || btn.value };
            }
          }
          return { clicked: false, buttonText: null };
        });

        if (clickResult.clicked) {
          await page.evaluate((btnText) => {
            const buttons = Array.from(document.querySelectorAll('button, input[type="submit"], input[type="button"], a'));
            for (const btn of buttons) {
              if ((btn.textContent || btn.value) === btnText) {
                btn.click();
                return true;
              }
            }
          }, clickResult.buttonText);

          actionsTaken.push(`Clicked "${clickResult.buttonText}" (basic pattern)`);
          await page.waitForTimeout(1000); // Reduced from 2 seconds
        } else {
          actionsTaken.push('No clear unsubscribe button found');
        }
        break; // Exit after one attempt without AI
      }

      if (guidance.action === 'done' || guidance.action === 'none') {
        break;
      }

      actionsTaken.push(`${guidance.action}: ${guidance.reason}`);

      // Execute the action
      try {
        if (guidance.action === 'click') {
          // Try to find and click the element based on AI description
          const clicked = await page.evaluate((description) => {
            const findButton = () => {
              const buttons = Array.from(document.querySelectorAll('button, input[type="submit"], input[type="button"], a'));
              for (const btn of buttons) {
                const text = (btn.textContent || btn.value || '').toLowerCase();
                if (text.includes('unsubscribe') ||
                    text.includes('confirm') ||
                    text.includes('yes') ||
                    text.includes('opt out') ||
                    text.includes('remove')) {
                  // Avoid "cancel" or "keep subscribed" buttons
                  if (text.includes('cancel') || text.includes('keep') || text.includes('stay')) {
                    continue;
                  }
                  // CRITICAL: Avoid "Subscribe" buttons (but allow "Unsubscribe")
                  if (text.includes('subscribe') && !text.includes('unsubscribe')) {
                    continue;
                  }
                  return btn;
                }
              }
              return null;
            };

            const element = findButton();
            if (element) {
              element.click();
              return true;
            }
            return false;
          }, guidance.selector);

          if (clicked) {
            await page.waitForTimeout(1000); // Reduced from 2 seconds
          }
        } else if (guidance.action === 'select' && guidance.value) {
          // Find and select from dropdown
          const selected = await page.evaluate((value) => {
            const selects = Array.from(document.querySelectorAll('select'));
            for (const select of selects) {
              const options = Array.from(select.options);
              // First try to find options matching the AI's suggestion
              for (const option of options) {
                if (option.text.toLowerCase().includes('unsubscribe') ||
                    option.text.toLowerCase().includes('all') ||
                    option.text.toLowerCase().includes('opt out')) {
                  select.value = option.value;
                  select.dispatchEvent(new Event('change', { bubbles: true }));
                  return true;
                }
              }
              // If no match, select the first valid non-empty option
              for (const option of options) {
                if (option.value && option.value.trim() !== '') {
                  select.value = option.value;
                  select.dispatchEvent(new Event('change', { bubbles: true }));
                  return true;
                }
              }
            }
            return false;
          }, guidance.value);
          await page.waitForTimeout(1000);
        } else if (guidance.action === 'fill' && guidance.value) {
          // Fill input fields (email, text, textarea)

          // Try to fill email input first
          const emailInputs = await page.$$('input[type="email"]');
          if (emailInputs.length > 0) {
            await emailInputs[0].type(guidance.value);
            await page.waitForTimeout(500);
          } else {
            // Try text inputs - check placeholder, name, id, and label
            const textInputs = await page.$$('input[type="text"]');
            for (const input of textInputs) {
              const inputInfo = await input.evaluate(el => {
                const label = el.closest('label')?.textContent?.toLowerCase() ||
                             document.querySelector(`label[for="${el.id}"]`)?.textContent?.toLowerCase() || '';
                return {
                  placeholder: el.placeholder?.toLowerCase() || '',
                  name: el.name?.toLowerCase() || '',
                  id: el.id?.toLowerCase() || '',
                  label: label
                };
              });

              if (inputInfo.placeholder.includes('email') || inputInfo.name.includes('email') ||
                  inputInfo.id.includes('email') || inputInfo.label.includes('email') ||
                  inputInfo.placeholder.includes('address') || inputInfo.name.includes('address') ||
                  inputInfo.id.includes('address') || inputInfo.label.includes('address')) {
                await input.type(guidance.value);
                await page.waitForTimeout(500);
                break;
              }
            }
          }

          // Also fill textarea if it exists
          const textareas = await page.$$('textarea');
          if (textareas.length > 0) {
            await textareas[0].type('No longer interested in receiving these emails.');
            await page.waitForTimeout(500);
          }
        } else if (guidance.action === 'check') {
          // Check checkboxes for unsubscribing
          await page.evaluate(() => {
            const checkboxes = Array.from(document.querySelectorAll('input[type="checkbox"]'));
            for (const checkbox of checkboxes) {
              const label = checkbox.closest('label')?.textContent?.toLowerCase() ||
                           checkbox.parentElement?.textContent?.toLowerCase() || '';
              const name = checkbox.name?.toLowerCase() || '';
              const id = checkbox.id?.toLowerCase() || '';

              // Check if it's an "unsubscribe all" or similar checkbox
              if (label.includes('unsubscribe') && label.includes('all') ||
                  name.includes('unsubscribe') && name.includes('all') ||
                  id.includes('unsubscribe') && id.includes('all')) {
                checkbox.checked = true;
                checkbox.dispatchEvent(new Event('change', { bubbles: true }));
                return true;
              }
            }
            return false;
          });
          await page.waitForTimeout(500);
        }
      } catch (actionError) {
        console.error(`Error executing action ${guidance.action}:`, actionError);
      }
    }

    await browser.close();

    return {
      success: true,
      message: `Unsubscribe completed with ${actionsTaken.length} actions`,
      actions: actionsTaken
    };
  } catch (error) {
    if (browser) await browser.close();
    console.error('Error unsubscribing:', error);
    return { success: false, error: error.message };
  }
}

// Export wrapper with timeout and cleanup
export async function unsubscribeFromEmail(emailHtml) {
  let browser = null;

  try {
    // Set max timeout of 60 seconds per email
    const result = await withTimeout(
      unsubscribeFromEmailInternal(emailHtml),
      60000,
      'Unsubscribe operation timed out after 60 seconds'
    );
    return result;
  } catch (error) {
    console.error('Timeout or error in unsubscribe:', error);

    // Ensure browser is closed on timeout
    if (browser) {
      try {
        await browser.close();
      } catch (closeError) {
        console.error('Error closing browser:', closeError);
      }
    }

    return { success: false, error: error.message };
  }
}