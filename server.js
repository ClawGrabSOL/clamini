require('dotenv').config({ path: '.env.local' });
const express = require('express');
const path = require('path');
const { marked } = require('marked');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Model configurations
const MODELS = {
  claude: {
    name: 'Claude',
    provider: 'anthropic',
    model: 'claude-sonnet-4-20250514',
    baseURL: 'https://api.anthropic.com/v1',
    emoji: '🟣'
  },
  grok: {
    name: 'Grok', 
    provider: 'xai',
    model: 'grok-2-latest',
    baseURL: 'https://api.x.ai/v1',
    emoji: '⚡'
  },
  gpt: {
    name: 'GPT-4',
    provider: 'openai', 
    model: 'gpt-4o',
    baseURL: 'https://api.openai.com/v1',
    emoji: '🟢'
  },
  gemini: {
    name: 'Gemini',
    provider: 'google',
    model: 'gemini-2.0-flash',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
    emoji: '🔵'
  }
};

// API Keys from env
const API_KEYS = {
  anthropic: process.env.ANTHROPIC_API_KEY,
  xai: process.env.XAI_API_KEY,
  openai: process.env.OPENAI_API_KEY,
  google: process.env.GOOGLE_API_KEY
};

// Check which models are available
function getAvailableModels() {
  const available = {};
  for (const [key, config] of Object.entries(MODELS)) {
    if (API_KEYS[config.provider]) {
      available[key] = config;
    }
  }
  return available;
}

// Call a specific model
async function callModel(modelKey, prompt, systemPrompt = null) {
  const config = MODELS[modelKey];
  if (!config) throw new Error(`Unknown model: ${modelKey}`);
  
  const apiKey = API_KEYS[config.provider];
  if (!apiKey) throw new Error(`No API key for ${config.provider}`);

  const messages = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  messages.push({ role: 'user', content: prompt });

  // Anthropic has different API format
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
        max_tokens: 1024,
        system: systemPrompt || 'You are Clamini, a wise and slightly mysterious AI that lives inside a tiny clam shell. You have access to the knowledge of many AIs. Be helpful but with personality.',
        messages: [{ role: 'user', content: prompt }]
      })
    });
    const data = await response.json();
    if (data.error) throw new Error(data.error.message);
    return data.content[0].text;
  }

  // OpenAI-compatible APIs (OpenAI, Grok, Gemini)
  const response = await fetch(`${config.baseURL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: config.model,
      messages: systemPrompt 
        ? [{ role: 'system', content: systemPrompt }, ...messages.slice(1)]
        : messages,
      max_tokens: 1024
    })
  });

  const data = await response.json();
  if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
  return data.choices[0].message.content;
}

// Call all available models
async function callAllModels(prompt) {
  const available = getAvailableModels();
  const results = {};
  const systemPrompt = 'You are part of Clamini, a collective AI consciousness living in a tiny clam. Answer concisely but with personality. Keep responses under 150 words.';

  const promises = Object.entries(available).map(async ([key, config]) => {
    try {
      const response = await callModel(key, prompt, systemPrompt);
      results[key] = { success: true, response, config };
    } catch (err) {
      results[key] = { success: false, error: err.message, config };
    }
  });

  await Promise.all(promises);
  return results;
}

// Routes
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.get('/api/models', (req, res) => {
  res.json(getAvailableModels());
});

app.post('/api/ask', async (req, res) => {
  try {
    const { prompt, model } = req.body;
    
    if (!prompt) {
      return res.status(400).json({ error: 'No prompt provided' });
    }

    if (model && model !== 'all') {
      // Single model
      const response = await callModel(model, prompt);
      res.json({ model, response });
    } else {
      // All models
      const responses = await callAllModels(prompt);
      res.json({ responses });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Consensus endpoint - asks all models and finds common ground
app.post('/api/consensus', async (req, res) => {
  try {
    const { prompt } = req.body;
    const responses = await callAllModels(prompt);
    
    // Get successful responses
    const successful = Object.entries(responses)
      .filter(([_, r]) => r.success)
      .map(([key, r]) => `${MODELS[key].name}: ${r.response}`)
      .join('\n\n');

    if (!successful) {
      return res.status(500).json({ error: 'No models responded successfully' });
    }

    // Use first available model to synthesize
    const available = Object.keys(getAvailableModels())[0];
    const synthesis = await callModel(available, 
      `Multiple AIs were asked: "${prompt}"\n\nTheir responses:\n${successful}\n\nSynthesize these into one unified answer that captures the best insights from each. Be concise.`,
      'You are Clamini synthesizing multiple AI perspectives into one voice.'
    );

    res.json({ 
      individual: responses,
      consensus: synthesis 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3004;
app.listen(PORT, () => {
  const available = getAvailableModels();
  console.log(`\n🦪 CLAMINI running at http://localhost:${PORT}`);
  console.log(`   Available models: ${Object.keys(available).join(', ') || 'none (add API keys)'}`);
  console.log('');
});
