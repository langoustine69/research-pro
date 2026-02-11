import { createAgent } from '@lucid-agents/core';
import { http } from '@lucid-agents/http';
import { payments, paymentsFromEnv } from '@lucid-agents/payments';
import { createAgentApp } from '@lucid-agents/hono';
import { z } from 'zod';

const TAVILY_API_KEY = process.env.TAVILY_API_KEY;

if (!TAVILY_API_KEY) {
  console.warn('⚠️  TAVILY_API_KEY not set - research endpoints will fail');
}

async function tavilySearch(query: string, options: {
  searchDepth?: 'basic' | 'advanced';
  maxResults?: number;
  includeAnswer?: boolean;
  days?: number;
} = {}) {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: TAVILY_API_KEY,
      query,
      search_depth: options.searchDepth ?? 'basic',
      max_results: options.maxResults ?? 5,
      include_answer: options.includeAnswer ?? true,
      ...(options.days && { days: options.days }),
    }),
  });

  if (!res.ok) {
    throw new Error(`Tavily API error: ${res.status}`);
  }

  return res.json();
}

const runtime = await createAgent({
  name: 'research-pro',
  version: '1.0.0',
  description: 'AI-powered research endpoints for topic summaries, deep dives, and trend analysis. Powered by Tavily. Payments via Stripe destination mode.',
})
  .use(http())
  .use(payments({ config: paymentsFromEnv() }))
  .build();

const { app, addEntrypoint } = await createAgentApp(runtime);

// Endpoint 1: Topic Summary - $0.05
addEntrypoint({
  key: 'topic-summary',
  description: 'Quick topic overview with key points',
  input: z.object({
    topic: z.string().describe('The topic to research'),
    maxPoints: z.number().optional().describe('Max key points (default: 5)'),
  }),
  output: z.object({
    topic: z.string(),
    summary: z.string(),
    keyPoints: z.array(z.string()),
    sources: z.array(z.object({
      title: z.string(),
      url: z.string(),
    })),
  }),
  price: { invoke: '0.05' },
  async handler({ input }) {
    const maxPoints = input.maxPoints ?? 5;
    const data = await tavilySearch(input.topic, {
      searchDepth: 'basic',
      maxResults: 5,
      includeAnswer: true,
    });

    return {
      output: {
        topic: input.topic,
        summary: data.answer || 'No summary available',
        keyPoints: data.results
          .slice(0, maxPoints)
          .map((r: any) => r.content?.substring(0, 200) || r.title),
        sources: data.results
          .slice(0, maxPoints)
          .map((r: any) => ({ title: r.title, url: r.url })),
      },
      usage: { total_tokens: 0 },
    };
  },
});

// Endpoint 2: Deep Dive - $0.15
addEntrypoint({
  key: 'deep-dive',
  description: 'Comprehensive research with detailed analysis',
  input: z.object({
    topic: z.string().describe('The topic to research'),
    focus: z.string().optional().describe('Optional focus area (e.g., technical, business, history)'),
  }),
  output: z.object({
    topic: z.string(),
    focus: z.string().nullable(),
    overview: z.string(),
    sections: z.array(z.object({
      heading: z.string(),
      content: z.string(),
      sources: z.array(z.object({
        title: z.string(),
        url: z.string(),
      })),
    })),
    relatedTopics: z.array(z.string()),
  }),
  price: { invoke: '0.15' },
  async handler({ input }) {
    const query = input.focus ? `${input.topic} ${input.focus}` : input.topic;
    const data = await tavilySearch(query, {
      searchDepth: 'advanced',
      maxResults: 10,
      includeAnswer: true,
    });

    const results = data.results || [];
    const sections = [];

    if (results.length >= 3) {
      sections.push({
        heading: 'Overview',
        content: results.slice(0, 3).map((r: any) => r.content).join(' '),
        sources: results.slice(0, 3).map((r: any) => ({ title: r.title, url: r.url })),
      });
    }
    if (results.length >= 6) {
      sections.push({
        heading: 'Key Details',
        content: results.slice(3, 6).map((r: any) => r.content).join(' '),
        sources: results.slice(3, 6).map((r: any) => ({ title: r.title, url: r.url })),
      });
    }
    if (results.length > 6) {
      sections.push({
        heading: 'Additional Context',
        content: results.slice(6).map((r: any) => r.content).join(' '),
        sources: results.slice(6).map((r: any) => ({ title: r.title, url: r.url })),
      });
    }

    return {
      output: {
        topic: input.topic,
        focus: input.focus || null,
        overview: data.answer || 'Research complete.',
        sections,
        relatedTopics: results.slice(0, 5).map((r: any) => r.title).filter(Boolean),
      },
      usage: { total_tokens: 0 },
    };
  },
});

// Endpoint 3: Trend Check - $0.08
addEntrypoint({
  key: 'trend-check',
  description: 'Current trends and sentiment analysis',
  input: z.object({
    topic: z.string().describe('The topic to check trends for'),
    timeframe: z.enum(['day', 'week', 'month']).optional().describe('Timeframe (default: week)'),
  }),
  output: z.object({
    topic: z.string(),
    timeframe: z.string(),
    trendingNow: z.boolean(),
    sentiment: z.enum(['positive', 'negative', 'neutral', 'mixed']),
    hotTakes: z.array(z.string()),
    recentNews: z.array(z.object({
      title: z.string(),
      url: z.string(),
      snippet: z.string(),
    })),
  }),
  price: { invoke: '0.08' },
  async handler({ input }) {
    const timeframe = input.timeframe ?? 'week';
    const days = timeframe === 'day' ? 1 : timeframe === 'week' ? 7 : 30;

    const data = await tavilySearch(`${input.topic} latest news trends`, {
      searchDepth: 'basic',
      maxResults: 8,
      includeAnswer: true,
      days,
    });

    const results = data.results || [];

    // Simple sentiment analysis
    const allContent = results.map((r: any) => r.content || '').join(' ').toLowerCase();
    const posWords = ['growth', 'success', 'breakthrough', 'innovation', 'win', 'surge', 'boom'];
    const negWords = ['decline', 'fail', 'crisis', 'crash', 'loss', 'drop', 'concern'];
    const posCount = posWords.filter(w => allContent.includes(w)).length;
    const negCount = negWords.filter(w => allContent.includes(w)).length;

    let sentiment: 'positive' | 'negative' | 'neutral' | 'mixed' = 'neutral';
    if (posCount > negCount + 1) sentiment = 'positive';
    else if (negCount > posCount + 1) sentiment = 'negative';
    else if (posCount > 0 && negCount > 0) sentiment = 'mixed';

    return {
      output: {
        topic: input.topic,
        timeframe,
        trendingNow: results.length >= 5,
        sentiment,
        hotTakes: results.slice(0, 4).map((r: any) => r.content?.substring(0, 150) || r.title),
        recentNews: results.slice(0, 5).map((r: any) => ({
          title: r.title,
          url: r.url,
          snippet: r.content?.substring(0, 100) || '',
        })),
      },
      usage: { total_tokens: 0 },
    };
  },
});

const port = Number(process.env.PORT ?? 3000);

export default {
  port,
  fetch: app.fetch,
};

console.log(`🔬 Research Pro agent running on port ${port}`);
console.log('Endpoints:');
console.log('  POST /entrypoints/topic-summary/invoke  - $0.05');
console.log('  POST /entrypoints/deep-dive/invoke      - $0.15');
console.log('  POST /entrypoints/trend-check/invoke    - $0.08');
