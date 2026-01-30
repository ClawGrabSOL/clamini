require('dotenv').config({ path: '.env.local' });
const express = require('express');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const MODELS = {
  claude: {
    name: 'claude',
    provider: 'anthropic',
    model: 'claude-3-5-haiku-20241022',
    baseURL: 'https://api.anthropic.com/v1'
  },
  gpt: {
    name: 'gpt',
    provider: 'openai', 
    model: 'gpt-4o-mini',
    baseURL: 'https://api.openai.com/v1'
  },
  grok: {
    name: 'grok', 
    provider: 'xai',
    model: 'grok-2-latest',
    baseURL: 'https://api.x.ai/v1'
  },
  gemini: {
    name: 'gemini',
    provider: 'google',
    model: 'gemini-2.0-flash',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai'
  }
};

const API_KEYS = {
  anthropic: process.env.ANTHROPIC_API_KEY,
  xai: process.env.XAI_API_KEY,
  openai: process.env.OPENAI_API_KEY,
  google: process.env.GOOGLE_API_KEY
};

function getAvailableModels() {
  const available = {};
  for (const [key, config] of Object.entries(MODELS)) {
    if (API_KEYS[config.provider]) {
      available[key] = config;
    }
  }
  return available;
}

async function callModel(modelKey, prompt, systemPrompt, maxTokens = 256) {
  const config = MODELS[modelKey];
  const apiKey = API_KEYS[config.provider];
  if (!apiKey) throw new Error(`No API key for ${config.provider}`);

  if (config.provider === 'anthropic') {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: maxTokens,
        system: systemPrompt,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    const data = await response.json();
    if (data.error) throw new Error(data.error.message);
    return data.content[0].text;
  }

  const response = await fetch(`${config.baseURL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt }
      ],
      max_tokens: maxTokens
    })
  });

  const data = await response.json();
  if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
  return data.choices[0].message.content;
}

// Main endpoint - queries all models, synthesizes into one CLAMINI response
app.get('/api/ask', async (req, res) => {
  const prompt = req.query.prompt;
  if (!prompt) {
    return res.status(400).json({ error: 'No prompt' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const available = getAvailableModels();
  const modelKeys = Object.keys(available);

  if (modelKeys.length === 0) {
    res.write(`data: ${JSON.stringify({ error: 'No models configured' })}\n\n`);
    res.end();
    return;
  }

  try {
    // Query all models in parallel with short responses
    const basePrompt = 'Be concise. 2-3 sentences max.';
    const responses = await Promise.all(
      modelKeys.map(async (key) => {
        try {
          return await callModel(key, prompt, basePrompt, 150);
        } catch (e) {
          return null;
        }
      })
    );

    const validResponses = responses.filter(r => r);
    
    if (validResponses.length === 0) {
      res.write(`data: ${JSON.stringify({ error: 'All models failed' })}\n\n`);
      res.end();
      return;
    }

    // If only one response, use it directly
    if (validResponses.length === 1) {
      res.write(`data: ${JSON.stringify({ response: validResponses[0] })}\n\n`);
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
      return;
    }

    // Synthesize multiple responses into one CLAMINI response
    const synthesisPrompt = `Combine these AI responses into one clear answer. Be direct and concise:\n\n${validResponses.map((r, i) => `Response ${i + 1}: ${r}`).join('\n\n')}\n\nCombined answer:`;
    
    const finalResponse = await callModel(
      modelKeys[0], // Use first available model for synthesis
      synthesisPrompt,
      'You are CLAMINI. Merge the responses into one unified answer. Be concise.',
      200
    );

    res.write(`data: ${JSON.stringify({ response: finalResponse })}\n\n`);
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();

  } catch (err) {
    res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
    res.end();
  }
});

app.get('/api/models', (req, res) => {
  res.json(getAvailableModels());
});

const PORT = process.env.PORT || 3004;
app.listen(PORT, () => {
  const available = getAvailableModels();
  console.log(`\nclamini running on port ${PORT}`);
  console.log(`models: ${Object.keys(available).join(', ') || 'none'}`);
});
