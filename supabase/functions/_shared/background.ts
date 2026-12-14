/**
 * Registers non-blocking background tasks (WA, Telegram, email notifications)
 * with Supabase EdgeRuntime.waitUntil so responses return immediately without
 * prematurely truncating in-flight outbound requests.
 */

export function runInBackground(task: Promise<unknown>, label: string): void {
  const guarded = task.catch((err) => {
    const name = err instanceof Error ? err.name : 'Error';
    console.warn(`[bg:${label}] failed (${name})`);
  });
  const rt = (globalThis as unknown as {
    EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void };
  }).EdgeRuntime;
  if (typeof rt?.waitUntil === 'function') {
    rt.waitUntil(guarded);
  }
}
