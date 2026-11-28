const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.avif': 'image/avif' };

function createServer() {
    return http.createServer(async (request, response) => {
        let parsedUrl;
        try { parsedUrl = new URL(request.url, 'http://localhost'); }
        catch { response.writeHead(400).end(); return; }
        const relative = decodeURIComponent(parsedUrl.pathname).replace(/^\/+/, '') || 'PREDA-KICKS-GUI-BAN-BE_3.html';

        if (relative === 'api/chat-demo') {
            if (request.method === 'OPTIONS') {
                response.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }).end();
                return;
            }
            let rawBody = '';
            request.on('data', chunk => { rawBody += chunk; });
            request.on('end', async () => {
                try {
                    const { default: chatDemoHandler } = await import('../api/chat-demo.js');
                    let body = {};
                    try { body = rawBody ? JSON.parse(rawBody) : {}; } catch {}
                    const reqShim = { method: request.method, query: Object.fromEntries(parsedUrl.searchParams), body };
                    const resShim = {
                        _headers: {},
                        setHeader(k, v) { this._headers[k] = v; },
                        status(code) {
                            return {
                                json: obj => {
                                    const str = JSON.stringify(obj);
                                    response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...this._headers });
                                    response.end(str);
                                },
                                end: () => { response.writeHead(code, this._headers); response.end(); },
                            };
                        },
                    };
                    await chatDemoHandler(reqShim, resShim);
                } catch (err) {
                    response.writeHead(500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: err.message }));
                }
            });
            return;
        }

        if (!['GET', 'HEAD'].includes(request.method)) {
            response.writeHead(405, { Allow: 'GET, HEAD' }).end();
            return;
        }
        if (relative === 'api/chat-config') {
            const payload = JSON.stringify({
                webhookUrl: (process.env.NEXT_PUBLIC_N8N_CHAT_URL || process.env.VITE_N8N_CHAT_URL || process.env.N8N_CHAT_URL || '').trim() || 'DÁN_CHAT_WEBHOOK_URL_N8N_VÀO_ĐÂY',
            });
            response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
            response.end(request.method === 'HEAD' ? undefined : payload);
            return;
        }
        const target = path.resolve(root, relative);
        if (!target.startsWith(root + path.sep) || relative.split(/[\\/]/).some(part => part.startsWith('.'))) {
            response.writeHead(403).end();
            return;
        }
        fs.realpath(target, (error, resolved) => {
            if (error) { response.writeHead(404).end(); return; }
            if (!resolved.toLowerCase().startsWith((root + path.sep).toLowerCase())) { response.writeHead(403).end(); return; }
            fs.stat(resolved, (statError, stat) => {
                if (statError || !stat.isFile()) { response.writeHead(404).end(); return; }
                response.writeHead(200, { 'Content-Type': types[path.extname(resolved).toLowerCase()] || 'application/octet-stream', 'Content-Length': stat.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
                if (request.method === 'HEAD') { response.end(); return; }
                const stream = fs.createReadStream(resolved);
                stream.on('error', () => response.destroy());
                response.on('close', () => stream.destroy());
                stream.pipe(response);
            });
        });
    });
}

if (require.main === module) {
    const server = createServer();
    server.on('error', error => {
        console.error(error.code === 'EADDRINUSE' ? 'Port 8094 is in use. Check the existing preview server before starting another.' : error.message);
        process.exitCode = 1;
    });
    server.listen(8094, '127.0.0.1', () => console.log('PREDA 3D: http://127.0.0.1:8094/?preview3d=1'));
}

module.exports = { createServer };
