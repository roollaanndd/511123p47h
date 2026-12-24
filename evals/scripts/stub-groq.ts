// A tiny stand-in for Groq's chat-completions endpoint, used only by the
// offline self-check (scripts/selfcheck.ts). It proves the harness plumbing
// (prompt, tools, fake database, tool loop, metadata) without a key or cost.
// It is not a model: it calls the first tool it is offered that matches the
// message, then answers with the first number the tool returned.
import { createServer, type Server } from 'node:http';

export function startStubGroq(): Promise<{ url: string; server: Server; requests: unknown[] }> {
  const requests: unknown[] = [];
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      // deno-lint-ignore no-explicit-any
      const body: any = JSON.parse(raw || '{}');
      requests.push(body);
      const reply = (message: Record<string, unknown>) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          choices: [{ message: { role: 'assistant', ...message } }],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
        }));
      };
      const messages = body.messages ?? [];
      if (!body.tools && body.response_format?.type === 'json_object') {
        // Grader or JSON vision call.
        return reply({ content: JSON.stringify({ pass: true, score: 1, reason: 'stub', status: 'UNCLEAR', confidence: 0, fields: {}, notes: '' }) });
      }
      const lastTool = [...messages].reverse().find((m: { role: string }) => m.role === 'tool');
      if (body.tools && !lastTool) {
        const names: string[] = body.tools.map((t: { function: { name: string } }) => t.function.name);
        const pick = ['estimate_premium', 'get_my_policies'].find((n) => names.includes(n)) ?? names[0];
        return reply({
          content: null,
          tool_calls: [{
            id: 'call_1', type: 'function',
            function: { name: pick, arguments: JSON.stringify({ vehicle_type: 'car', sum_insured: 200_000_000, province: 'DKI Jakarta', coverage_type: 'COMPREHENSIVE' }) },
          }],
        });
      }
      const n = String(lastTool?.content ?? '').match(/"(?:total|total_premium|premium)":\s*(\d+)/);
      return reply({ content: n ? `Estimasi premi Rp${Number(n[1]).toLocaleString('id-ID')}. Premi final dari insurer.` : 'Halo, aku Pathy.' });
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ url: `http://127.0.0.1:${port}/openai/v1/chat/completions`, server, requests });
    });
  });
}
