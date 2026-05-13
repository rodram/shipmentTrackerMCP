export declare const trackShipmentTool: {
    name: string;
    description: string;
    inputSchema: {
        type: "object";
        properties: {
            reference_number: {
                type: string;
                description: string;
            };
        };
        required: string[];
    };
};
export declare function handleTrackShipment(args: Record<string, unknown>): Promise<{
    content: {
        type: "text";
        text: string;
    }[];
    isError: boolean;
}>;
