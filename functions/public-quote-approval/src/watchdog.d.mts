export function runSessionWatchdog(args: {
  req: Record<string, unknown>;
  res: { json: (body: unknown, status?: number) => unknown };
  ctx: { endpoint: string; projectId: string; apiKey: string };
  log?: (msg: string) => void;
  error?: (msg: string) => void;
}): Promise<unknown>;
