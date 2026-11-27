import { appendFileSync, mkdirSync } from "fs";
import { join } from "path";

/**
 * Local, secret-free counter of 1Claw API calls made by this app.
 * Never writes request bodies or authorization headers.
 */
export function recordCall(method: string, path: string, status: number): void {
  const line = `${new Date().toISOString()} ${method} ${path} -> ${status}\n`;
  try {
    const dir = join(process.cwd(), "notes");
    mkdirSync(dir, { recursive: true });
    appendFileSync(join(dir, "api-calls.log"), line);
  } catch {
    // preview hosts may be read-only; counting still happens in-process
  }
  const g = globalThis as unknown as { __oneclawCalls?: number };
  g.__oneclawCalls = (g.__oneclawCalls || 0) + 1;
}

export function callsThisProcess(): number {
  const g = globalThis as unknown as { __oneclawCalls?: number };
  return g.__oneclawCalls || 0;
}
