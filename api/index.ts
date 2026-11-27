import type {IncomingMessage, ServerResponse} from 'node:http';
import app from '../server.js';

export default function handler(
  req: IncomingMessage & {url?: string},
  res: ServerResponse,
) {
  const rawUrl = req.url || '/api';
  try {
    const parsed = new URL(rawUrl, 'http://localhost');
    const rewrittenPath = parsed.searchParams.get('__api_path');
    if (rewrittenPath !== null) {
      parsed.searchParams.delete('__api_path');
      const cleanPath = rewrittenPath.replace(/^\/+/, '');
      const qs = parsed.searchParams.toString();
      req.url = `/api/${cleanPath}${qs ? `?${qs}` : ''}`;
    }
  } catch {
    // keep original req.url if parsing fails
  }
  return app(req as unknown as Parameters<typeof app>[0], res as unknown as Parameters<typeof app>[1]);
}
