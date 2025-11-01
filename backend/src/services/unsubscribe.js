import puppeteer from 'puppeteer';
import * as cheerio from 'cheerio';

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
       href.toLowerCase().includes('unsubscribe'))
    );
  }).first().attr('href');

  return unsubscribeLink || null;
}

export async function unsubscribeFromEmail(emailHtml) {
  const unsubscribeLink = findUnsubscribeLink(emailHtml);
  
  if (!unsubscribeLink) {
    return { success: false, error: 'No unsubscribe link found' };
  }

  let browser;
  try {
    browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
    
    // Navigate to unsubscribe page
    await page.goto(unsubscribeLink, { 
      waitUntil: 'networkidle2',
      timeout: 30000 
    });

    // Wait a bit for page to fully load
    await page.waitForTimeout(2000);

    // Look for unsubscribe buttons/links
    const unsubscribeSelectors = [
      'button:has-text("unsubscribe")',
      'button:has-text("Unsubscribe")',
      'a:has-text("unsubscribe")',
      'a:has-text("Unsubscribe")',
      'input[type="submit"][value*="unsubscribe" i]',
      'button[value*="unsubscribe" i]',
      'button:has-text("Confirm")',
      'button:has-text("Yes")',
      'button:has-text("Remove")',
    ];

    let clicked = false;
    for (const selector of unsubscribeSelectors) {
      try {
        const elements = await page.$$(selector);
        for (const element of elements) {
          const text = await element.evaluate(el => el.textContent?.toLowerCase() || '');
          if (text.includes('unsubscribe') || text.includes('confirm') || text.includes('yes') || text.includes('remove')) {
            await element.click();
            clicked = true;
            break;
          }
        }
        if (clicked) break;
      } catch (e) {
        // Continue to next selector
      }
    }

    // Try to find and fill any forms
    try {
      // Look for email input and fill it
      const emailInput = await page.$('input[type="email"]');
      if (emailInput) {
        await emailInput.type('user@example.com');
      }

      // Look for checkboxes that might be opt-out checkboxes
      const checkboxes = await page.$$('input[type="checkbox"]');
      for (const checkbox of checkboxes) {
        const label = await checkbox.evaluate(el => {
          const parent = el.closest('label');
          return parent ? parent.textContent?.toLowerCase() : '';
        });
        if (label && (label.includes('unsubscribe') || label.includes('opt out'))) {
          await checkbox.click();
        }
      }

      // Look for submit button if we filled a form
      if (emailInput) {
        const submitBtn = await page.$('button[type="submit"], input[type="submit"]');
        if (submitBtn) {
          await submitBtn.click();
          clicked = true;
        }
      }
    } catch (e) {
      console.error('Error filling form:', e);
    }

    await page.waitForTimeout(2000);
    
    await browser.close();

    return { 
      success: true, 
      message: clicked ? 'Unsubscribe action completed' : 'Navigated to unsubscribe page'
    };
  } catch (error) {
    if (browser) await browser.close();
    console.error('Error unsubscribing:', error);
    return { success: false, error: error.message };
  }
}