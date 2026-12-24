// Builds the same provider config the edge functions build, from GROQ_API_KEY
// in the environment (a GitHub Actions secret in CI). The edge functions'
// own resolveAiProvider() reads Supabase env and Vault, which do not exist
// here, so this is the one piece the harness supplies itself.
import { GROQ_ENDPOINT, type AiProviderConfig } from '../../supabase/functions/_shared/aiProvider.ts';

export function groqConfig(): AiProviderConfig {
  const apiKey = (process.env.GROQ_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not set. Add it as a GitHub Actions secret, or export it locally to run the evals.');
  }
  return {
    provider: 'groq',
    apiKey,
    // Overridable only so the harness can be smoke-tested against a local stub.
    endpoint: process.env.EVAL_GROQ_ENDPOINT || GROQ_ENDPOINT,
    keySource: 'env:GROQ_API_KEY',
  };
}
