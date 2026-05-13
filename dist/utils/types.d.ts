export interface TrackingEvent {
    date: string;
    time: string;
    location: string;
    country: string;
    status: string;
    description: string;
}
export interface Address {
    name?: string;
    street?: string;
    postalCode?: string;
    city?: string;
    country?: string;
    raw?: string;
}
export interface PackageDetails {
    pieces?: number;
    weight?: string;
    volume?: string;
    dimensions?: string;
    goodsDescription?: string;
    loadingMeters?: string;
}
export interface ShipmentInfo {
    referenceNumber: string;
    bookingNumber?: string;
    serviceType?: string;
    status: string;
    bookedDate?: string;
    collectedDate?: string;
    deliveredDate?: string;
    estimatedDelivery?: string;
}
export type ErrorCode = "NOT_FOUND" | "INVALID_REFERENCE" | "NETWORK_ERROR" | "TIMEOUT" | "PARSE_ERROR" | "UNKNOWN_ERROR";
export interface TrackingError {
    code: ErrorCode;
    message: string;
    details?: string;
}
export interface TrackingResult {
    success: boolean;
    shipment: ShipmentInfo;
    sender: Address;
    receiver: Address;
    packages: PackageDetails;
    events: TrackingEvent[];
    error?: TrackingError;
    rawContentPreview?: string;
}
