// Preloaded into the promptfoo process by scripts/promptfoo.mjs.
//
// Even with PROMPTFOO_DISABLE_TELEMETRY set, promptfoo 0.128 still sends one
// "telemetry disabled" event, and some commands look up promptfoo's cloud.
// None of that carries our prompts or results, but SurePath's evals have no
// reason to talk to promptfoo's servers at all, so every request to them is
// refused here, before it leaves the machine. Calls to Groq are untouched.
const BLOCKED = /(^|\.)(promptfoo\.app|promptfoo\.dev|posthog\.com)$/i;

const realFetch = globalThis.fetch;
globalThis.fetch = async function guardedFetch(input, init) {
  let host = '';
  try {
    host = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url).hostname;
  } catch { /* not a URL we can read: let it through */ }
  if (host && BLOCKED.test(host)) {
    return new Response(null, { status: 204, statusText: 'blocked by evals/scripts/no-phone-home.mjs' });
  }
  return realFetch(input, init);
};
