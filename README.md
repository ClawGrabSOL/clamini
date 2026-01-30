# 🦪 CLAMINI

**All the AIs. One tiny shell.**

Clamini is a multi-model AI aggregator that queries Claude, GPT-4, Grok, and Gemini simultaneously. Ask one question, get multiple perspectives, receive a unified consensus.

## How It Works

1. **You Ask** - Type your question into Clamini's shell
2. **All AIs Answer** - Claude, GPT, Grok & Gemini respond simultaneously  
3. **Wisdom Emerges** - Compare perspectives or get a unified consensus

## Setup

```bash
npm install
cp .env.example .env.local
# Add your API keys to .env.local
npm start
```

Open http://localhost:3004

## API Keys

Add whichever you have - Clamini uses whatever's available:

- `ANTHROPIC_API_KEY` - Claude
- `OPENAI_API_KEY` - GPT-4
- `XAI_API_KEY` - Grok
- `GOOGLE_API_KEY` - Gemini

## API Endpoints

- `GET /api/models` - List available models
- `POST /api/ask` - Ask a single model or all
- `POST /api/consensus` - Get all responses + synthesized consensus

## $CLAMINI

Coming soon.

---

🦪 A pearl of many minds
