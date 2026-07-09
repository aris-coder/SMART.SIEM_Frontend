/**
 * Production server wrapper for TanStack Start SSR.
 * Bridges the Web-API fetch handler (from dist/server/server.js)
 * to a standard Node.js HTTP server.
 */
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import server from './dist/server/server.js';

const PORT = parseInt(process.env.PORT || '3001', 10);
const HOST = process.env.HOST || '0.0.0.0';
const CLIENT_DIR = join(new URL('.', import.meta.url).pathname, 'dist/client');

// MIME types for static assets
const MIME_TYPES = {
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.map': 'application/json',
};

/**
 * Convert a Node.js IncomingMessage to a standard Web Request.
 */
function toWebRequest(req) {
  const protocol = req.socket?.encrypted ? 'https' : 'http';
  const host = req.headers.host || 'localhost';
  const url = `${protocol}://${host}${req.url}`;

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value) {
      if (Array.isArray(value)) {
        for (const v of value) headers.append(key, v);
      } else {
        headers.set(key, value);
      }
    }
  }

  // Read the request body
  const body =
    req.method !== 'GET' && req.method !== 'HEAD'
      ? new Promise((resolve, reject) => {
          const chunks = [];
          req.on('data', (chunk) => chunks.push(chunk));
          req.on('end', () => resolve(Buffer.concat(chunks)));
          req.on('error', reject);
        })
      : null;

  return new Request(url, {
    method: req.method,
    headers,
    // The TanStack Start fetch handler may read the body lazily,
    // but we must provide it here for non-GET/HEAD.
    body,
  });
}

/**
 * Write a Web Response to a Node.js ServerResponse.
 */
async function writeResponse(webRes, nodeRes) {
  // Flatten headers
  const headers = {};
  webRes.headers.forEach((value, key) => {
    // h3 may set multiple Set-Cookie headers — flatten them as an array
    if (key.toLowerCase() === 'set-cookie') {
      if (!headers[key]) headers[key] = [];
      (Array.isArray(headers[key]) ? headers[key] : (headers[key] = [headers[key]])).push(value);
    } else {
      headers[key] = value;
    }
  });

  nodeRes.writeHead(webRes.status, headers);

  if (webRes.body) {
    const reader = webRes.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        nodeRes.write(value);
      }
    } catch (err) {
      console.error('Stream error:', err);
    } finally {
      reader.releaseLock();
    }
  }

  nodeRes.end();
}

const httpServer = createServer(async (req, res) => {
  try {
    // ── Static files ──
    // Serve built client assets before falling through to SSR.
    // This handles /assets/*, favicon, manifest, etc.
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const filePath = join(CLIENT_DIR, url.pathname);

    if (existsSync(filePath)) {
      const ext = extname(filePath);
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const content = readFileSync(filePath);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      res.end(content);
      return;
    }

    // ── SSR handler ──
    const webReq = toWebRequest(req);
    const webRes = await server.fetch(webReq);
    await writeResponse(webRes, res);
  } catch (err) {
    console.error('Unhandled request error:', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
    }
    res.end('Internal Server Error');
  }
});

httpServer.listen(PORT, HOST);
await once(httpServer, 'listening');
console.log(`🚀 SSR server listening on http://${HOST}:${PORT}`);
