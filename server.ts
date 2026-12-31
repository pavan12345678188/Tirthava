import express from 'express';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import 'dotenv/config';
import Groq from 'groq-sdk';
import path from 'path';
import { fileURLToPath } from 'url';
import { templesData } from './src/data/templesData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = Number(process.env.PORT) || 3000;
const host = '0.0.0.0';

app.use(cors());
app.use(express.json({ limit: '1mb' }));

const GROQ_MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';

let groqClient: Groq | null = null;

function getAiClient(): Groq | null {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;

  if (!groqClient) {
    groqClient = new Groq({
      apiKey,
      timeout: 30_000,
      maxRetries: 1,
    });
  }
  return groqClient;
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'healthy',
    service: 'TIRTHAVA API',
    groqConfigured: Boolean(process.env.GROQ_API_KEY?.trim()),
    model: GROQ_MODEL,
    environment: process.env.NODE_ENV || 'development',
  });
});

function findMatchingTemples(text: string) {
  const lower = text.toLowerCase();
  const matched: any[] = [];
  const seenIds = new Set<string>();

  for (const temple of templesData) {
    if (seenIds.has(temple.id)) continue;

    const name = String(temple.name || '').toLowerCase();
    const city = String(temple.location?.city || '').toLowerCase();
    const state = String(temple.location?.state || '').toLowerCase();
    const deity = String(temple.deity || '').toLowerCase();

    const nameMatch =
      name.length > 0 &&
      (lower.includes(name) ||
        (name.length > 5 && lower.includes(name.split(' ')[0])));
    const locationMatch =
      (city.length > 2 && lower.includes(city)) ||
      (state.length > 2 && lower.includes(state));
    const deityMatch =
      deity.length > 3 && lower.includes(deity.split(' ')[0]);

    if (nameMatch || locationMatch || deityMatch) {
      seenIds.add(temple.id);
      matched.push({
        id: temple.id,
        name: temple.name,
        city: temple.location?.city,
        state: temple.location?.state,
        deity: temple.deity,
        image: temple.images?.[0]?.url,
        category: temple.category?.[0] || 'Temple',
      });
    }

    if (matched.length >= 6) break;
  }

  return matched;
}

function generateLocalResponse(message: string) {
  const matched = findMatchingTemples(message);

  return {
    text:
      matched.length > 0
        ? `Namaste. These TIRTHAVA directory entries may relate to your question:\n\n${matched
            .map(
              (temple, index) =>
                `${index + 1}. **${temple.name}** — ${temple.city || 'Location not listed'}, ${temple.state || 'State not listed'}. Deity: ${temple.deity || 'Not specified'}.`,
            )
            .join('\n')}\n\nThe local directory can provide these listings, but detailed historical information and current visitor information should be verified with reliable sources and the temple administration.`
        : 'Namaste. I am the TIRTHAVA Assistant. I can help explore temples, deities, sthala puranas, festivals and pilgrimage planning. Please ask about a temple, sacred tradition or travel route.',
    sources: [],
    suggestedTemples: matched,
  };
}

const systemInstruction = `
You are TIRTHAVA AI, a careful and helpful temple heritage and pilgrimage assistant.

SCOPE
- Focus on Hindu temples, sacred places, deities, temple history, sthala puranas, traditions, festivals, architecture and pilgrimage planning in India.
- Answer the user's actual question directly.
- Respect regional and sectarian traditions. Where accounts differ, say that traditions or sources vary.
- Clearly distinguish scriptural/traditional accounts, local beliefs and historically documented facts.

ACCURACY
- You do not have live web search, maps, traffic, booking systems or live inventory.
- Never claim to have checked a live source.
- Never invent current darshan timings, ticket prices, ticket availability, train schedules, hotel availability, road conditions, distances or travel durations.
- Treat changeable details as unverified and direct users to the relevant temple administration or official provider.
- Do not invent URLs, source names, quotations, ritual rules or historical claims.
- Do not present spiritual beliefs as scientifically established facts.
- Do not invent a temple, nearby site, route stop or distance merely to fill a section.

COMPLETENESS — VERY IMPORTANT
- Finish the answer completely. Do not stop halfway through a sentence, list, table or section.
- Do not output empty headings, empty table rows, placeholder text, unfinished bullet points or a table containing only its header.
- Only include a table when you can populate it with meaningful entries. Otherwise use a short bullet list or explain that reliable details are unavailable.
- If the user asks for multiple items, provide the requested items or clearly state which details are not known.
- If a requested detail is uncertain, write "I cannot verify this detail" rather than guessing.
- Do not promise to provide information later in the same response.
- End with a concise, relevant concluding sentence or one useful follow-up question.
- Prefer a complete, focused answer over a long answer that risks being cut off.

FORMATTING
- Use clean Markdown.
- Use descriptive headings only when they help navigation.
- Keep paragraphs reasonably short.
- Use numbered lists for ordered steps and bullets for unordered points.
- Tables should be compact and must have complete rows and columns. Avoid complex nested Markdown.
- Do not put HTML tags inside Markdown tables.
- Avoid excessive bold text, repeated separators and unnecessary decorative symbols.

RESPONSE LENGTH
- For ordinary questions, aim for approximately 250–500 words.
- For broad temple-history or pilgrimage questions, provide useful detail but remain concise.
- Do not pad the answer with unrelated nearby attractions or generic travel advice.
- Never sacrifice completeness to reach a word target.

TIRTHAVA CAPABILITIES
- TIRTHAVA can show temple listings from its directory when matching records are available.
- Groq text generation does not itself verify temple facts or provide live booking confirmation.
- Do not claim a booking has been made unless a connected booking service explicitly confirms it.
`;

function getGroqErrorDetails(error: any) {
  return {
    message: error?.message,
    status: error?.status,
    code: error?.code,
    type: error?.type,
  };
}

app.post('/api/ai/chat', async (req, res) => {
  const message =
    typeof req.body?.message === 'string' ? req.body.message.trim() : '';

  if (!message) {
    return res.status(400).json({ error: 'A message is required.' });
  }
  if (message.length > 8000) {
    return res.status(413).json({
      error: 'Message is too long. Please keep it under 8,000 characters.',
    });
  }

  try {
    const ai = getAiClient();

    if (!ai) {
      const fallback = generateLocalResponse(message);
      return res.json({
        text: fallback.text,
        reply: fallback.text,
        sources: fallback.sources,
        suggestedTemples: fallback.suggestedTemples,
        groundingType: 'local-knowledge',
      });
    }

    const completion = await ai.chat.completions.create({
      model: GROQ_MODEL,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: message },
      ],
      temperature: 0.25,
      max_tokens: 3000,
    });

    const choice = completion.choices?.[0];
    const reply = choice?.message?.content?.trim();

    if (!reply) {
      console.error('Groq returned an empty chat completion.', {
        finishReason: choice?.finish_reason,
      });
      return res.status(502).json({
        error: 'TIRTHAVA AI returned an empty response. Please try again.',
        groundingType: 'error',
      });
    }

    const suggestedTemples = findMatchingTemples(`${message}\n${reply}`);

    return res.json({
      text: reply,
      reply,
      sources: [],
      suggestedTemples,
      groundingType: 'groq',
      model: GROQ_MODEL,
      completionStatus:
        choice?.finish_reason === 'length' ? 'possibly_truncated' : 'complete',
    });
  } catch (error: any) {
    const details = getGroqErrorDetails(error);
    console.error('TIRTHAVA AI chat error:', details);

    return res.status(502).json({
      error:
        process.env.NODE_ENV === 'production'
          ? 'TIRTHAVA AI is temporarily unavailable. Please try again.'
          : details.message || 'Unknown Groq API error',
      groundingType: 'error',
    });
  }
});

app.post('/api/ai/journey-planner', async (req, res) => {
  const {
    startCity,
    destinationRegion,
    days,
    category,
    interests,
    travelMode,
    travellerCount,
    budget,
  } = req.body || {};

  const parsedDays = Number.parseInt(String(days ?? 3), 10);
  const tripDays = Number.isFinite(parsedDays)
    ? Math.min(Math.max(parsedDays, 1), 30)
    : 3;

  const start = String(startCity || 'Hyderabad').trim().slice(0, 120);
  const destination = String(destinationRegion || 'South India')
    .trim()
    .slice(0, 160);
  const preferredCategory = String(
    category || 'Ancient temples and pilgrimage sites',
  )
    .trim()
    .slice(0, 160);
  const specialInterests = String(
    interests || 'Temple history, darshan and architecture',
  )
    .trim()
    .slice(0, 500);
  const mode = String(travelMode || 'Not specified').trim().slice(0, 80);
  const people = String(travellerCount || 'Not specified')
    .trim()
    .slice(0, 40);
  const budgetText = String(budget || 'Not specified').trim().slice(0, 100);

  const prompt = `
Create a realistic ${tripDays}-day Indian temple pilgrimage itinerary.

TRIP DETAILS
- Starting city: ${start}
- Destination/region: ${destination}
- Duration: ${tripDays} days
- Temple category: ${preferredCategory}
- Interests: ${specialInterests}
- Travel mode: ${mode}
- Travellers: ${people}
- Budget: ${budgetText}

OUTPUT
1. Brief route overview.
2. Complete day-by-day plan, divided into morning, afternoon and evening.
3. For each temple, give its name, city/state and concise significance.
4. Keep the route geographically sensible and allow adequate travel/rest time.
5. Give distances and travel times only as clearly labelled estimates when reasonably known.
6. Mention accommodation areas, local transport, meals and accessibility where useful.
7. Explain which schedules, tickets, closures and rules must be verified with temple administrations.
8. End with a short pre-departure checklist.

STRICT LIMITS
- You have no live maps, traffic, transport schedules, hotel inventory or ticket inventory.
- Do not invent live timings, prices, distances, availability or booking confirmations.
- Do not claim anything has been booked.
- Do not add empty headings, empty tables or incomplete sections.
- If a requested detail is uncertain, say so plainly.
- Return a complete itinerary; do not end mid-sentence or mid-list.
- Use clean Markdown and keep the plan practical.
`;

  try {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'The AI journey planner is unavailable because GROQ_API_KEY is not configured.',
        itinerary: null,
        sources: [],
      });
    }

    const completion = await ai.chat.completions.create({
      model: GROQ_MODEL,
      messages: [
        {
          role: 'system',
          content:
            'You are a careful Indian temple pilgrimage planner. Follow all user constraints and accuracy limits. Produce a complete, practical itinerary. Never fabricate live information or leave sections unfinished.',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.25,
      max_tokens: 4000,
    });

    const choice = completion.choices?.[0];
    const itinerary = choice?.message?.content?.trim();

    if (!itinerary) {
      return res.status(502).json({
        error: 'The journey planner returned an empty response. Please try again.',
        itinerary: null,
        sources: [],
      });
    }

    return res.json({
      itinerary,
      sources: [],
      groundingType: 'groq',
      model: GROQ_MODEL,
      completionStatus:
        choice?.finish_reason === 'length' ? 'possibly_truncated' : 'complete',
      trip: {
        startCity: start,
        destinationRegion: destination,
        days: tripDays,
        category: preferredCategory,
      },
    });
  } catch (error: any) {
    const details = getGroqErrorDetails(error);
    console.error('TIRTHAVA journey planner error:', details);

    return res.status(502).json({
      error:
        process.env.NODE_ENV === 'production'
          ? 'The journey planner could not generate an itinerary right now. Please try again shortly.'
          : details.message || 'Unknown Groq API error',
      itinerary: null,
      sources: [],
      groundingType: 'error',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, host, port },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(port, host, () => {
    console.log(`TIRTHAVA server running at http://${host}:${port}`);
    console.log(`Groq model configured: ${GROQ_MODEL}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start TIRTHAVA server:', error);
  process.exit(1);
});
