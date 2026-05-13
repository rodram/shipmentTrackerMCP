import type { TrackingError } from "./types.js";
export declare function createErrorFromException(error: unknown): TrackingError;
export declare function createEmptyResult(referenceNumber: string, error: TrackingError): {
    success: boolean;
    shipment: {
        referenceNumber: string;
        status: string;
    };
    sender: {};
    receiver: {};
    packages: {};
    events: never[];
    error: TrackingError;
};
