import OpenAI from 'openai';

let openai = null;

function getOpenAI() {
  if (!openai) {
    openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
  }
  return openai;
}

export async function categorizeEmail(email, categories) {
  const categoryDescriptions = categories
    .map(c => `- ${c.name}: ${c.description}`)
    .join('\n');

  const prompt = `You are an email categorization assistant. Given an email and a list of categories, determine which category the email best fits into.

Email:
Subject: ${email.subject}
From: ${email.fromName} <${email.fromEmail}>
Body: ${email.bodyText || email.bodyHtml?.substring(0, 1000)}

Categories:
${categoryDescriptions}

Respond with ONLY the category name that best fits this email. If none fit well, respond with "NONE".`;

  try {
    const response = await getOpenAI().chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are an email categorization assistant. Respond with only the category name.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.3,
      max_tokens: 50
    });

    const categoryName = response.choices[0].message.content.trim();
    const matchedCategory = categories.find(c => 
      c.name.toLowerCase() === categoryName.toLowerCase()
    );

    return matchedCategory || null;
  } catch (error) {
    console.error('Error categorizing email:', error);
    return null;
  }
}

export async function summarizeEmail(email) {
  const content = email.bodyText || email.bodyHtml?.replace(/<[^>]*>/g, '').substring(0, 2000);

  const prompt = `Summarize this email in 1-2 concise sentences:

Subject: ${email.subject}
From: ${email.fromName} <${email.fromEmail}>

${content}

Provide a brief, actionable summary.`;

  try {
    const response = await getOpenAI().chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are an email summarization assistant. Provide concise, actionable summaries.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.5,
      max_tokens: 100
    });

    return response.choices[0].message.content.trim();
  } catch (error) {
    console.error('Error summarizing email:', error);
    return 'Unable to generate summary.';
  }
}