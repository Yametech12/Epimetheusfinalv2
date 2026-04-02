import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from 'dotenv';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import fetch from 'node-fetch';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  dotenv.config();
  const PORT = Number(process.env.PORT) || 3000;

  console.log(`Starting server in ${process.env.NODE_ENV || 'development'} mode`);

  // Basic security middlewares
  app.use(helmet());
  app.use(cors({ origin: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : '*' }));
  app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 100 }));

  app.use(express.json());

  // Validate critical environment variables (warn/fail early)
  const requiredEnvs = ['GEMINI_API_KEY'];
  const missing = requiredEnvs.filter(e => !process.env[e]);
  if (missing.length) {
    console.warn(`Missing required env vars: ${missing.join(', ')}. Proxy endpoints will fail without them.`);
  }

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, "dist");
    app.use(express.static(distPath));
    
    // Catch-all route for SPA fallback
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Generic raw proxy (fallback) - forwards body as-is to configured upstream URL.
  app.post('/api/gemini/raw', async (req, res) => {
    const apiUrl = process.env.GEMINI_API_URL || 'https://api.openai.com/v1/chat/completions';
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'Server not configured with GEMINI_API_KEY' });
    try {
      const upstream = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify(req.body),
      });
      const text = await upstream.text();
      res.status(upstream.status).send(text);
    } catch (err) {
      console.error('Error proxying to Gemini/OpenAI (raw):', err);
      res.status(502).json({ error: 'Upstream request failed' });
    }
  });

  // SDK-based proxy endpoints using @google/genai so client code can keep existing params.
  app.post('/api/gemini/sdk', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'Server not configured with GEMINI_API_KEY' });
    const { method, params } = req.body || {};
    if (!method) return res.status(400).json({ error: 'Missing method' });
    try {
      const ai = new GoogleGenAI({ apiKey });
      if (method === 'models.generateContent') {
        const result = await ai.models.generateContent(params);
        return res.json(result);
      }
      if (method === 'chats.create') {
        const chat = await ai.chats.create(params);
        return res.json(chat);
      }
      if (method === 'chats.sendMessage') {
        const { chatId, message } = params || {};
        if (!chatId) return res.status(400).json({ error: 'Missing chatId' });
        const result = await ai.chats.sendMessage({ chatId, message });
        return res.json(result);
      }
      return res.status(400).json({ error: 'Unsupported method' });
    } catch (err) {
      console.error('Error in /api/gemini/sdk:', err);
      res.status(502).json({ error: 'SDK call failed' });
    }
  });

  // Stream endpoint: returns newline-delimited JSON chunks from the SDK stream.
  app.post('/api/gemini/sdk-stream', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'Server not configured with GEMINI_API_KEY' });
    const { method, params } = req.body || {};
    if (method !== 'models.generateContentStream') return res.status(400).json({ error: 'Unsupported stream method' });
    try {
      const ai = new GoogleGenAI({ apiKey });
      const stream = await ai.models.generateContentStream(params);
      res.setHeader('Content-Type', 'application/x-ndjson');
      for await (const chunk of stream) {
        res.write(JSON.stringify(chunk) + '\n');
      }
      res.end();
    } catch (err) {
      console.error('Error in /api/gemini/sdk-stream:', err);
      res.status(502).json({ error: 'SDK stream failed' });
    }
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
