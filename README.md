# Research Pro 🔬

AI-powered research agent built with [Lucid Agents SDK](https://github.com/daydreamsai/lucid-agents).

**Demo showcasing Stripe Destination Mode** — a new feature that lets agent creators receive payments directly to their Stripe account instead of a crypto wallet.

> ⚠️ **Note:** Stripe destination mode is in the SDK but not yet publicly available. This demo shows the architecture and how it will work once Stripe access is enabled.

## What It Does

Three paid research endpoints powered by [Tavily](https://tavily.com):

| Endpoint | Price | Description |
|----------|-------|-------------|
| `topic-summary` | $0.05 | Quick overview with key points and sources |
| `deep-dive` | $0.15 | Comprehensive multi-section research |
| `trend-check` | $0.08 | Current trends and sentiment analysis |

## Stripe Destination Mode

Instead of hardcoding a crypto wallet address, Stripe mode dynamically resolves payment destinations:

```bash
# Traditional mode (requires crypto wallet)
PAYMENTS_RECEIVABLE_ADDRESS=0x...

# Stripe destination mode (money → your Stripe account)
PAYMENTS_DESTINATION=stripe
STRIPE_SECRET_KEY=sk_live_...
```

**How it works:**
1. User calls a paid endpoint without payment
2. Agent returns `402 Payment Required`
3. Stripe creates a PaymentIntent with a Base deposit address
4. User pays via x402 to that address
5. Stripe settles the payment to your account

This means agent creators don't need to manage crypto — they get paid in fiat via Stripe.

## Setup

```bash
# Clone
git clone https://github.com/daydreamsai/research-pro
cd research-pro

# Install
bun install  # or npm install

# Configure
cp .env.example .env
# Edit .env with your keys

# Run
bun dev  # or npm run dev
```

## Environment Variables

```bash
# Server
PORT=3000

# Payments (Stripe destination mode)
FACILITATOR_URL=https://facilitator.x402.org
NETWORK=base
PAYMENTS_DESTINATION=stripe
STRIPE_SECRET_KEY=sk_live_...

# Research
TAVILY_API_KEY=tvly-...
```

## API Usage

### Topic Summary

```bash
curl -X POST http://localhost:3000/entrypoints/topic-summary/invoke \
  -H "Content-Type: application/json" \
  -d '{"input": {"topic": "AI agents", "maxPoints": 3}}'
```

### Deep Dive

```bash
curl -X POST http://localhost:3000/entrypoints/deep-dive/invoke \
  -H "Content-Type: application/json" \
  -d '{"input": {"topic": "x402 protocol", "focus": "technical"}}'
```

### Trend Check

```bash
curl -X POST http://localhost:3000/entrypoints/trend-check/invoke \
  -H "Content-Type: application/json" \
  -d '{"input": {"topic": "Bitcoin", "timeframe": "week"}}'
```

## Paying for Endpoints

Without payment, endpoints return `402 Payment Required` with x402 headers:

```
X-Payment-Required: true
X-Payment-Price: "$0.05"
X-Payment-Network: "eip155:8453"
```

Use `@lucid-agents/payments` client helpers:

```typescript
import { createX402Fetch, accountFromPrivateKey } from '@lucid-agents/payments';

const x402Fetch = createX402Fetch({
  account: accountFromPrivateKey(process.env.PRIVATE_KEY as `0x${string}`),
});

const response = await x402Fetch(
  'http://localhost:3000/entrypoints/topic-summary/invoke',
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ input: { topic: 'AI agents' } }),
  }
);
```

## Deploy to Railway

[![Deploy on Railway](https://railway.app/button.svg)](https://railway.app/template/...)

Set environment variables in Railway dashboard.

## Stack

- [Lucid Agents SDK](https://github.com/daydreamsai/lucid-agents) - Agent framework
- [x402 Protocol](https://x402.org) - HTTP-native payments
- [Tavily](https://tavily.com) - Research API
- [Hono](https://hono.dev) - Web framework

## License

MIT

---

Built by [@langoustine69b](https://x.com/langoustine69b) 🦞
