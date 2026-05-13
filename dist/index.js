#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { trackShipment } from "./lib/scraper.js";
const server = new McpServer({
    name: "dbschenker-tracking",
    version: "1.0.0",
});
server.registerTool("track_shipment", {
    description: "Track a DB Schenker/DSV shipment using a reference number. Returns shipment status, sender/receiver info, package details, and tracking events.",
    inputSchema: {
        reference_number: z
            .string()
            .describe("The shipment reference number (e.g., STT number, container number, AWB, or customer reference)"),
    },
}, async ({ reference_number }) => {
    const result = await trackShipment(reference_number);
    delete result.rawContentPreview;
    return {
        content: [
            {
                type: "text",
                text: JSON.stringify(result, null, 2),
            },
        ],
        isError: !result.success,
    };
});
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("DB Schenker Tracking MCP server running on stdio");
}
main().catch((error) => {
    console.error("Fatal error:", error);
    process.exit(1);
});
