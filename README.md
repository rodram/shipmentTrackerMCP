# DB Schenker / DSV Shipment Tracking MCP Server

An MCP (Model Context Protocol) server that tracks DB Schenker/DSV shipments using their public tracking website.

## Quick Start (3 Steps)

### 1. Build the Docker Image

```bash
docker build -t dbschenker-tracking-mcp .
```

### 2. Run the MCP Server

```bash
docker run -i --rm --security-opt seccomp=unconfined dbschenker-tracking-mcp
```

### 3. Test with a Query

**List available tools:**
```bash
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | docker run -i --rm --security-opt seccomp=unconfined dbschenker-tracking-mcp
```

**Track a shipment:**
```bash
echo '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"track_shipment","arguments":{"reference_number":"1806290829"}}}' | docker run -i --rm --security-opt seccomp=unconfined dbschenker-tracking-mcp
```

**Get clean JSON output (requires `jq`):**
```bash
echo '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"track_shipment","arguments":{"reference_number":"1806290829"}}}' | docker run -i --rm --security-opt seccomp=unconfined dbschenker-tracking-mcp 2>/dev/null | jq -r '.result.content[0].text' | jq .
```

---

## Project Structure

```
src/
├── index.ts          # MCP server entry point & tool registration
├── lib/
│   ├── scraper.ts    # Browser automation with Puppeteer
│   └── parser.ts     # HTML parsing logic
└── utils/
    ├── types.ts      # TypeScript interfaces
    ├── errors.ts     # Error handling utilities
    └── validation.ts # Input validation
```

---

## MCP Client Configuration

### Local (stdio mode)

Add to your MCP client config (e.g., `~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "dbschenker-tracking": {
      "command": "docker",
      "args": ["run", "-i", "--rm", "--security-opt", "seccomp=unconfined", "dbschenker-tracking-mcp"]
    }
  }
}
```

### Remote (HTTP/SSE mode)

Run the server in HTTP mode:

```bash
# Local
MCP_TRANSPORT=http PORT=3000 npm start

# Docker
docker run -d -p 3000:3000 -e MCP_TRANSPORT=http --security-opt seccomp=unconfined dbschenker-tracking-mcp
```

Connect from MCP clients using the SSE endpoint:
- **SSE endpoint:** `http://localhost:3000/sse`
- **Health check:** `http://localhost:3000/health`

For remote deployment (e.g., on a cloud server), replace `localhost` with your server's hostname.

---

## API Reference

### Tool: `track_shipment`

Track a shipment by reference number.

**Input:**
```json
{
  "reference_number": "1806290829"
}
```

**Output:**
```json
{
  "success": true,
  "shipment": {
    "referenceNumber": "1806290829",
    "status": "Delivered",
    "bookedDate": "2025/12/11",
    "deliveredDate": "2025/12/18 10:11"
  },
  "sender": {
    "name": "...",
    "postalCode": "46178",
    "city": "Sjuntorp",
    "country": "Sweden"
  },
  "receiver": {
    "name": "...",
    "postalCode": "...",
    "city": "...",
    "country": "France"
  },
  "packages": {
    "pieces": 1,
    "weight": "150 kg"
  },
  "events": [
    {
      "date": "2025/12/18",
      "time": "10:11",
      "country": "FR",
      "location": "Dourges",
      "status": "Delivered"
    }
  ]
}
```

**Error Response:**
```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "No shipment found for reference number: INVALID123",
    "details": "The shipment may have been archived or the reference number may be incorrect."
  }
}
```

---

## Error Codes

| Code | Description |
|------|-------------|
| `NOT_FOUND` | Shipment not found in the system |
| `INVALID_REFERENCE` | Reference number format is invalid |
| `NETWORK_ERROR` | Could not connect to tracking service |
| `TIMEOUT` | Request timed out |
| `PARSE_ERROR` | Failed to parse tracking page |
| `UNKNOWN_ERROR` | Unexpected error occurred |

---

## Security Considerations

When deploying in HTTP mode, consider the following:

| Concern | Mitigation |
|---------|------------|
| **CORS** | Set `ALLOWED_ORIGINS` env var to restrict origins (comma-separated) |
| **Session limits** | Max 100 concurrent sessions, 30-minute TTL |
| **Request size** | POST body limited to 1MB |
| **Input validation** | Reference numbers are sanitized (alphanumeric, hyphens, underscores only) |
| **Rate limiting** | Consider adding a reverse proxy (nginx, Cloudflare) for production |
| **HTTPS** | Use a reverse proxy or load balancer for TLS termination |

**Environment variables:**
```bash
ALLOWED_ORIGINS=https://example.com,https://app.example.com
MCP_TRANSPORT=http
PORT=3000
```

---

## Development

```bash
# Install dependencies
npm install

# Build TypeScript
npm run build

# Run locally (requires Chromium)
npm start

# Run in HTTP mode
npm run start:http

# Run with hot reload
npm run dev
```
