#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { z } from "zod";
import http from "http";
import { trackShipment } from "./lib/scraper.js";

function createServer(): McpServer {
  const server = new McpServer({
    name: "dbschenker-tracking",
    version: "1.0.0",
  });

  server.registerTool(
    "track_shipment",
    {
      description:
        "Track a DB Schenker/DSV shipment using a reference number. Returns shipment status, sender/receiver info, package details, and tracking events.",
      inputSchema: {
        reference_number: z
          .string()
          .describe("The shipment reference number (e.g., STT number, container number, AWB, or customer reference)"),
      },
    },
    async ({ reference_number }) => {
      const result = await trackShipment(reference_number);
      delete result.rawContentPreview;

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(result, null, 2),
          },
        ],
        isError: !result.success,
      };
    }
  );

  return server;
}

async function runStdio(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("DB Schenker Tracking MCP server running on stdio");
}

async function runHttp(port: number): Promise<void> {
  const sessions = new Map<string, { server: McpServer; transport: SSEServerTransport; createdAt: number }>();
  
  // Session cleanup - remove stale sessions after 30 minutes
  const SESSION_TTL_MS = 30 * 60 * 1000;
  const MAX_SESSIONS = 100;
  
  setInterval(() => {
    const now = Date.now();
    for (const [id, session] of sessions) {
      if (now - session.createdAt > SESSION_TTL_MS) {
        sessions.delete(id);
      }
    }
  }, 60 * 1000);

  const httpServer = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://${req.headers.host}`);

    // Security headers
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-XSS-Protection", "1; mode=block");
    
    // CORS - restrict in production
    const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",") || ["*"];
    const origin = req.headers.origin || "";
    if (allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin || "*");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    // Health check
    if (url.pathname === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok", service: "dbschenker-tracking-mcp" }));
      return;
    }

    // SSE endpoint for MCP
    if (url.pathname === "/sse") {
      // Rate limiting - max sessions
      if (sessions.size >= MAX_SESSIONS) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Too many active sessions" }));
        return;
      }

      const server = createServer();
      const transport = new SSEServerTransport("/messages", res);
      const sessionId = crypto.randomUUID();
      
      sessions.set(sessionId, { server, transport, createdAt: Date.now() });
      
      res.on("close", () => {
        sessions.delete(sessionId);
      });

      await server.connect(transport);
      return;
    }

    // Message endpoint for MCP
    if (url.pathname === "/messages" && req.method === "POST") {
      const sessionId = url.searchParams.get("sessionId");
      const session = sessionId ? sessions.get(sessionId) : null;

      if (!session) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid or missing session" }));
        return;
      }

      // Limit request body size (1MB max)
      const MAX_BODY_SIZE = 1024 * 1024;
      let body = "";
      let bodySize = 0;

      req.on("data", (chunk: Buffer) => {
        bodySize += chunk.length;
        if (bodySize > MAX_BODY_SIZE) {
          res.writeHead(413, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Request body too large" }));
          req.destroy();
          return;
        }
        body += chunk;
      });

      req.on("end", async () => {
        try {
          await session.transport.handlePostMessage(req, res, body);
        } catch (error) {
          console.error("Message handling error:", error);
          if (!res.writableEnded) {
            res.writeHead(500, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "Internal server error" }));
          }
        }
      });
      return;
    }

    // Not found
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });

  httpServer.listen(port, () => {
    console.log(`DB Schenker Tracking MCP server running on http://localhost:${port}`);
    console.log(`  - SSE endpoint: http://localhost:${port}/sse`);
    console.log(`  - Health check: http://localhost:${port}/health`);
  });
}

async function main(): Promise<void> {
  const mode = process.env.MCP_TRANSPORT || "stdio";
  const port = parseInt(process.env.PORT || "3000", 10);

  if (mode === "http" || mode === "sse") {
    await runHttp(port);
  } else {
    await runStdio();
  }
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
