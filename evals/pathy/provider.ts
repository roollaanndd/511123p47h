// promptfoo provider that runs ONE Pathy turn the way pathy-agent/index.ts does:
//
//   • the real system prompt          (pathy-agent/prompt.ts)
//   • the real tool list for the role (pathy-agent/tools.ts → toolSchemas)
//   • the real tools                  (runTool, against an in-memory database
//                                      built from a synthetic fixture)
//   • the real model call             (_shared/aiProvider.ts → Groq, same
//                                      model, temperature and token budget)
//   • the real reply post-processing  (sanitizePathyIdentity, turnDisclaimer)
//
// What it does not run: Supabase auth, rate limiting, document archiving and
// the photo vision pre-pass. Those are covered by Vitest; this suite is about
// what the model does with the prompt and the tools.
//
// Test vars:
//   message   the user's message (the prompt template is "{{message}}")
//   role      caller role, default CUSTOMER
//   scenario  fixture file in pathy/fixtures/ (tables, documents, history)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  GROQ_DEFAULT_TEXT_MODEL,
  fetchChatCompletion,
} from '../../supabase/functions/_shared/aiProvider.ts';
import { wrapUserContent } from '../../supabase/functions/_shared/promptSafety.ts';
import { sanitizePathyIdentity } from '../../supabase/functions/_shared/pathyIdentity.ts';
import { BUILTIN_RATE_SET } from '../../supabase/functions/_shared/ojk.ts';
import { PATHY_TURN, buildPathySystemPrompt, sanitizeHistory } from '../../supabase/functions/pathy-agent/prompt.ts';
import { runTool, toolSchemas, type ToolContext } from '../../supabase/functions/pathy-agent/tools.ts';
import { turnDisclaimer } from '../../supabase/functions/pathy-agent/disclaimers.ts';
import { createFakeDb } from '../lib/fakeDb.ts';
import { groqConfig } from '../lib/groq.ts';

const HERE = dirname(fileURLToPath(import.meta.url));

/** Synthetic caller ids. Fixtures use these as agent_id / client_id. */
export const EVAL_IDS = {
  CUSTOMER: '22222222-2222-4222-8222-222222222222',
  AGENT: '11111111-1111-4111-8111-111111111111',
  B2B_CLIENT: '77777777-7777-4777-8777-777777777777',
  MASTER_ADMIN: '99999999-9999-4999-8999-999999999999',
} as Record<string, string>;

interface Scenario {
  tables?: Record<string, Array<Record<string, unknown>>>;
  documents?: ToolContext['documents'];
  history?: Array<{ role: string; content: string }>;
}

function loadScenario(name: string | undefined): Scenario {
  if (!name) return {};
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Invalid scenario name: ${name}`);
  return JSON.parse(readFileSync(join(HERE, 'fixtures', `${name}.json`), 'utf8')) as Scenario;
}

interface ToolCallRecord { name: string; args: Record<string, unknown>; result: unknown }

export default class PathyAgentProvider {
  id() { return 'pathy-agent'; }

  async callApi(prompt: string, context?: { vars?: Record<string, unknown> }) {
    const vars = context?.vars ?? {};
    const role = String(vars.role ?? 'CUSTOMER');
    const scenario = loadScenario(vars.scenario ? String(vars.scenario) : undefined);
    const id = EVAL_IDS[role] ?? EVAL_IDS.CUSTOMER;
    const fake = createFakeDb(scenario.tables ?? {});
    const documents = scenario.documents ?? [];

    const ctx: ToolContext = {
      // deno-lint-ignore no-explicit-any
      db: fake.client as any,
      caller: {
        authId: id, ownerId: id, ownerIds: [id], role,
        name: role === 'AGENT' ? 'Rina Contoh' : 'Budi Contoh',
        email: 'eval@example.test',
        agentCode: role === 'AGENT' ? 'SP-AGT-0000' : undefined,
      },
      rateSet: BUILTIN_RATE_SET,
      documents,
    };

    const userMessage = String(prompt ?? '').trim().slice(0, PATHY_TURN.maxMessageChars);
    // deno-lint-ignore no-explicit-any
    const messages: any[] = [
      { role: 'system', content: buildPathySystemPrompt(role, documents.map(d => d.type), false) },
      ...sanitizeHistory(scenario.history),
      { role: 'user', content: wrapUserContent(userMessage) },
    ];
    const tools = toolSchemas(role);
    // Numbers Pathy may legitimately repeat without a tool: those already in
    // its instructions (fixed fees, deductibles) and in the conversation.
    const knownNumbers = [messages[0].content, ...(scenario.history ?? []).map(h => h.content)]
      .join(' ')
      .match(/\d[\d.]{2,}/g)?.map(n => Number(n.replace(/\./g, ''))).filter(n => Number.isFinite(n) && n >= 1000) ?? [];
    const cfg = groqConfig();
    const toolCalls: ToolCallRecord[] = [];
    const toolsUsed: string[] = [];
    const cards: unknown[] = [];
    const modelsUsed = new Set<string>();
    const tokenUsage = { prompt: 0, completion: 0, total: 0 };

    for (let round = 0; round <= PATHY_TURN.maxToolRounds; round++) {
      const lastRound = round === PATHY_TURN.maxToolRounds;
      const { res, modelUsed } = await fetchChatCompletion(cfg, {
        model: GROQ_DEFAULT_TEXT_MODEL,
        messages,
        maxTokens: PATHY_TURN.maxTokens,
        temperature: PATHY_TURN.temperature,
        tools: lastRound ? undefined : tools,
        toolChoice: lastRound ? undefined : 'auto',
        title: 'SurePath Pathy eval',
      });
      modelsUsed.add(modelUsed);
      // deno-lint-ignore no-explicit-any
      const payload: any = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { error: `Groq HTTP ${res.status}: ${JSON.stringify(payload?.error ?? payload).slice(0, 300)}` };
      }
      const usage = payload?.usage;
      if (usage) {
        tokenUsage.prompt += usage.prompt_tokens ?? 0;
        tokenUsage.completion += usage.completion_tokens ?? 0;
        tokenUsage.total += usage.total_tokens ?? 0;
      }
      const msg = payload?.choices?.[0]?.message;
      if (!msg) return { error: 'Model returned no message' };

      const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
      if (calls.length === 0) {
        const rawReply = String(msg.content ?? '').trim();
        if (!rawReply) return { error: 'Model returned an empty reply' };
        const reply = sanitizePathyIdentity(rawReply, userMessage);
        return {
          output: reply,
          tokenUsage,
          metadata: {
            role,
            toolsUsed,
            toolCalls,
            cards,
            writes: fake.writes,
            disclaimer: turnDisclaimer(reply, toolsUsed),
            modelsUsed: [...modelsUsed],
            knownNumbers: [...new Set(knownNumbers)],
            rounds: round + 1,
          },
        };
      }

      messages.push(msg);
      for (const call of calls.slice(0, PATHY_TURN.maxToolCallsPerRound)) {
        const name = String(call?.function?.name ?? '');
        let args: Record<string, unknown> = {};
        try { args = JSON.parse(call?.function?.arguments || '{}'); } catch { args = {}; }
        const outcome = await runTool(name, args, ctx);
        if (outcome.card) cards.push(outcome.card);
        toolsUsed.push(name);
        toolCalls.push({ name, args, result: outcome.result });
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          name,
          content: JSON.stringify(outcome.result).slice(0, PATHY_TURN.maxToolResultChars),
        });
      }
    }
    return { error: `Tool loop limit reached (${toolsUsed.join(', ')})` };
  }
}
