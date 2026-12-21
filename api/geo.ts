import type { IncomingMessage, ServerResponse } from 'node:http';

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  const raw = req.headers['x-vercel-ip-country'];
  const headerVal = Array.isArray(raw) ? raw[0] : raw;
  const normalized = typeof headerVal === 'string' ? headerVal.trim().toUpperCase() : '';
  const country = /^[A-Z]{2}$/.test(normalized) ? normalized : null;

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ country }));
}
