import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import FormattedText from './FormattedText.jsx';

const PROMPT_CHIPS = [
  {
    label: '🕉️ 12 Jyotirlingas',
    query: 'List the 12 sacred Jyotirlingas with their locations and spiritual significance.',
  },
  {
    label: '🎟️ Tirumala Darshan Guide',
    query: 'Explain the different Tirumala darshan options and where devotees should verify current timings, rules and ticket availability.',
  },
  {
    label: '🌊 5 Pancha Bhoota Stalams',
    query: 'Explain the five Pancha Bhoota Stalams in South India and the elements they represent.',
  },
  {
    label: '🌺 Kamakhya Shakti Peetha',
    query: 'Explain the history, traditions and distinctive rituals associated with Kamakhya Temple in Assam.',
  },
  {
    label: '🏛️ Char Dham Route',
    query: 'Which temples constitute the traditional Char Dham pilgrimage, and how can a devotee plan the route?',
  },
];

const REQUEST_TIMEOUT_MS = 30000;

function normalizeSources(value) {
  if (!Array.isArray(value)) return [];

  return value
    .map((source) => {
      if (!source || typeof source !== 'object') return null;

      // The backend may return `url` or `uri`, depending on the response path.
      const url = source.url || source.uri;
      if (typeof url !== 'string') return null;

      try {
        const parsed = new URL(url);
        if (!['http:', 'https:'].includes(parsed.protocol)) return null;

        return {
          title:
            typeof source.title === 'string' && source.title.trim()
              ? source.title.trim()
              : parsed.hostname,
          url: parsed.href,
        };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function normalizeTemples(value) {
  if (!Array.isArray(value)) return [];

  return value.filter(
    (temple) =>
      temple &&
      typeof temple === 'object' &&
      (typeof temple.id === 'string' || typeof temple.id === 'number') &&
      typeof temple.name === 'string'
  );
}

export default function HomeAIConcierge({
  onSelectTemple,
  onOpenFullModal,
  dark = false,
}) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState('');
  const [error, setError] = useState('');
  const [sources, setSources] = useState([]);
  const [suggestedTemples, setSuggestedTemples] = useState([]);

  const handleAsk = async (textToAsk) => {
    const message = (typeof textToAsk === 'string' ? textToAsk : query).trim();

    if (!message || loading) return;

    setQuery(message);
    setLoading(true);
    setError('');
    setResponse('');
    setSources([]);
    setSuggestedTemples([]);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT_MS
    );

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ message }),
        signal: controller.signal,
      });

      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await res.json()
        : { error: await res.text() };

      if (!res.ok) {
        throw new Error(
          data?.error ||
            data?.message ||
            `TIRTHAVA AI request failed (HTTP ${res.status}).`
        );
      }

      const answer =
        typeof data?.reply === 'string' && data.reply.trim()
          ? data.reply.trim()
          : typeof data?.text === 'string' && data.text.trim()
            ? data.text.trim()
            : '';

      if (!answer) {
        throw new Error(
          'TIRTHAVA AI returned an empty response. Please try again.'
        );
      }

      setResponse(answer);
      setSources(normalizeSources(data.sources));
      setSuggestedTemples(normalizeTemples(data.suggestedTemples));
    } catch (err) {
      console.error('TIRTHAVA AI request error:', err);

      if (err?.name === 'AbortError') {
        setError(
          'The request took too long. Please check your connection and try again.'
        );
      } else if (err instanceof TypeError) {
        setError(
          'We could not reach the TIRTHAVA server. Check that the backend is running, then try again.'
        );
      } else {
        setError(
          err?.message ||
            'TIRTHAVA AI is temporarily unavailable. Please try again shortly.'
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  const clearResponse = () => {
    setResponse('');
    setError('');
    setSources([]);
    setSuggestedTemples([]);
  };

  const surfaceClass = dark
    ? 'bg-gradient-to-br from-gray-900 via-amber-950/30 to-gray-900 border-amber-600/40 shadow-amber-950/40'
    : 'bg-gradient-to-br from-amber-50 via-yellow-50/80 to-orange-50/40 border-amber-300 shadow-amber-200/50';

  return (
    <section className="max-w-6xl mx-auto px-4 mb-16" aria-label="TIRTHAVA AI concierge">
      <div
        className={`relative overflow-hidden rounded-3xl p-6 sm:p-8 border shadow-xl transition-all ${surfaceClass}`}
      >
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-48 h-48 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 -mb-10 -ml-10 w-48 h-48 bg-orange-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-amber-500/20">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-2xl" aria-hidden="true">✨</span>
                <span
                  className={`text-xs font-bold tracking-widest uppercase ${
                    dark ? 'text-amber-400' : 'text-amber-800'
                  }`}
                >
                  AI-Powered Sacred Knowledge
                </span>
              </div>

              <h2
                className={`text-2xl sm:text-3xl font-extrabold tracking-tight ${
                  dark ? 'text-yellow-400' : 'text-yellow-800'
                }`}
              >
                TIRTHAVA AI Divine Concierge
              </h2>

              <p className={`text-xs sm:text-sm mt-1 ${dark ? 'text-gray-300' : 'text-gray-600'}`}>
                Explore temple heritage, sthala puranas, traditions and pilgrimage planning.
                Verify changing darshan details with the temple administration.
              </p>
            </div>

            {onOpenFullModal && (
              <button
                type="button"
                onClick={onOpenFullModal}
                className={`self-start sm:self-center px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm border cursor-pointer ${
                  dark
                    ? 'bg-amber-900/40 text-amber-300 hover:bg-amber-900/60 border-amber-700/60'
                    : 'bg-white text-amber-800 hover:bg-amber-100 border-amber-300'
                }`}
              >
                <span>Full Chat View</span>
                <span aria-hidden="true">↗</span>
              </button>
            )}
          </div>

          <div className="mb-4">
            <p
              className={`text-[11px] font-bold uppercase tracking-wider mb-2 ${
                dark ? 'text-amber-400/80' : 'text-amber-700'
              }`}
            >
              Recommended devotional queries
            </p>

            <div className="flex flex-wrap gap-2">
              {PROMPT_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => handleAsk(chip.query)}
                  disabled={loading}
                  className={`text-xs px-3 py-1.5 rounded-xl border transition-all text-left font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    dark
                      ? 'bg-gray-800/80 text-gray-200 border-gray-700 hover:border-amber-500 hover:text-amber-300 hover:bg-gray-800'
                      : 'bg-white text-gray-800 border-amber-200/80 hover:border-amber-500 hover:text-amber-900 hover:bg-amber-50 shadow-sm'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              handleAsk();
            }}
            className="flex flex-col sm:flex-row gap-2 mb-6"
          >
            <div className="relative flex-1">
              <label htmlFor="tirthava-ai-question" className="sr-only">
                Ask TIRTHAVA AI a question
              </label>
              <input
                id="tirthava-ai-question"
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                maxLength={8000}
                placeholder="Ask about a temple, ritual, pilgrimage route or sacred tradition..."
                disabled={loading}
                className={`w-full px-4 py-3 rounded-2xl text-sm border focus:outline-none focus:ring-2 focus:ring-amber-500 transition shadow-inner disabled:opacity-70 ${
                  dark
                    ? 'bg-gray-800/90 border-gray-700 text-white placeholder-gray-400'
                    : 'bg-white border-amber-200 text-gray-900 placeholder-gray-500'
                }`}
              />
            </div>

            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="px-6 py-3 bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-600 hover:to-yellow-700 text-white font-bold rounded-2xl text-sm shadow-md transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Thinking...</span>
                </>
              ) : (
                <>
                  <span>Ask TIRTHAVA AI</span>
                  <span aria-hidden="true">🕉️</span>
                </>
              )}
            </button>
          </form>

          <AnimatePresence mode="wait">
            {(loading || response || error) && (
              <motion.div
                key={loading ? 'loading' : error ? 'error' : 'response'}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className={`p-5 rounded-2xl border transition-all ${
                  dark
                    ? 'bg-gray-950/70 border-amber-900/60 text-gray-200'
                    : 'bg-white/95 border-amber-200/90 text-gray-800 shadow-md'
                }`}
                aria-live="polite"
                aria-busy={loading}
              >
                {loading ? (
                  <div className="flex items-center gap-3 py-4">
                    <span className="w-5 h-5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
                    <span className={`text-sm italic ${dark ? 'text-amber-400' : 'text-amber-700'}`}>
                      Preparing your response...
                    </span>
                  </div>
                ) : error ? (
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className={`text-sm font-bold ${dark ? 'text-amber-300' : 'text-amber-900'}`}>
                          TIRTHAVA AI could not complete your request
                        </p>
                        <p className={`text-sm mt-2 ${dark ? 'text-gray-300' : 'text-gray-700'}`}>
                          {error}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={clearResponse}
                        className={`text-xs underline hover:no-underline cursor-pointer ${
                          dark ? 'text-gray-400' : 'text-gray-500'
                        }`}
                      >
                        Clear
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAsk(query)}
                      disabled={loading || !query.trim()}
                      className="mt-4 px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50"
                    >
                      Try again
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-amber-500/20">
                      <span className={`text-xs font-bold flex items-center gap-1.5 ${dark ? 'text-amber-400' : 'text-amber-800'}`}>
                        <span aria-hidden="true">🕉️</span> TIRTHAVA AI Response
                      </span>
                      <button
                        type="button"
                        onClick={clearResponse}
                        className={`text-xs underline hover:no-underline cursor-pointer ${
                          dark ? 'text-gray-400' : 'text-gray-500'
                        }`}
                      >
                        Clear
                      </button>
                    </div>

                    <div className="mb-4">
                      <FormattedText text={response} dark={dark} />
                    </div>

                    {sources.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-amber-500/20">
                        <p className={`text-[11px] font-bold uppercase tracking-wider mb-2 ${dark ? 'text-amber-400/80' : 'text-amber-800'}`}>
                          Reference links
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {sources.map((source) => (
                            <a
                              key={source.url}
                              href={source.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`text-[11px] px-2.5 py-1 rounded-lg border transition hover:underline flex items-center gap-1 ${
                                dark
                                  ? 'bg-gray-900 text-amber-300 border-gray-700 hover:border-amber-500'
                                  : 'bg-amber-50 text-amber-900 border-amber-200 hover:border-amber-400'
                              }`}
                            >
                              <span aria-hidden="true">🌐</span>
                              <span className="max-w-[200px] truncate">{source.title}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {suggestedTemples.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-amber-500/20">
                        <p className={`text-[11px] font-bold uppercase tracking-wider mb-2 ${dark ? 'text-amber-400/80' : 'text-amber-800'}`}>
                          Related temples in TIRTHAVA
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {suggestedTemples.map((temple) => (
                            <button
                              key={temple.id}
                              type="button"
                              onClick={() => onSelectTemple?.(temple.id)}
                              disabled={!onSelectTemple}
                              className={`p-2.5 rounded-xl border text-left transition hover:scale-[1.01] flex items-center justify-between cursor-pointer disabled:cursor-default ${
                                dark
                                  ? 'bg-gray-900/90 border-gray-800 hover:border-amber-500'
                                  : 'bg-amber-50/60 border-amber-200 hover:border-amber-400'
                              }`}
                            >
                              <div className="min-w-0 pr-2">
                                <p className={`text-xs font-bold truncate ${dark ? 'text-white' : 'text-gray-900'}`}>
                                  {temple.name}
                                </p>
                                <p className={`text-[10px] truncate ${dark ? 'text-gray-400' : 'text-gray-600'}`}>
                                  📍 {[temple.city, temple.state].filter(Boolean).join(', ') || 'India'}
                                </p>
                              </div>
                              <span className="text-xs text-amber-500 font-bold whitespace-nowrap">
                                View ›
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
