import { trackShipment } from "../lib/scraper.js";
export const trackShipmentTool = {
    name: "track_shipment",
    description: "Track a DB Schenker/DSV shipment using a reference number. Returns shipment status, sender/receiver info, package details, and tracking events.",
    inputSchema: {
        type: "object",
        properties: {
            reference_number: {
                type: "string",
                description: "The shipment reference number (e.g., STT number, container number, AWB, or customer reference)",
            },
        },
        required: ["reference_number"],
    },
};
export async function handleTrackShipment(args) {
    const referenceNumber = args.reference_number;
    if (!referenceNumber) {
        return {
            content: [
                {
                    type: "text",
                    text: JSON.stringify({
                        success: false,
                        error: {
                            code: "INVALID_REFERENCE",
                            message: "Reference number is required",
                        },
                    }, null, 2),
                },
            ],
            isError: true,
        };
    }
    const result = await trackShipment(referenceNumber);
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
}
