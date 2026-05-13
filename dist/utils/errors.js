export function createErrorFromException(error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const lowerError = errorMessage.toLowerCase();
    if (lowerError.includes("timeout") || lowerError.includes("timed out")) {
        return {
            code: "TIMEOUT",
            message: "Request timed out",
            details: "The tracking service took too long to respond. Please try again later.",
        };
    }
    if (lowerError.includes("net::") ||
        lowerError.includes("network") ||
        lowerError.includes("econnrefused") ||
        lowerError.includes("enotfound") ||
        lowerError.includes("dns")) {
        return {
            code: "NETWORK_ERROR",
            message: "Network error occurred",
            details: `Unable to connect to the tracking service. Please check your internet connection. (${errorMessage})`,
        };
    }
    if (lowerError.includes("navigation") || lowerError.includes("page")) {
        return {
            code: "NETWORK_ERROR",
            message: "Failed to load tracking page",
            details: `The tracking page could not be loaded. The service may be temporarily unavailable. (${errorMessage})`,
        };
    }
    return {
        code: "UNKNOWN_ERROR",
        message: "An unexpected error occurred",
        details: errorMessage,
    };
}
export function createEmptyResult(referenceNumber, error) {
    return {
        success: false,
        shipment: {
            referenceNumber,
            status: "Error",
        },
        sender: {},
        receiver: {},
        packages: {},
        events: [],
        error,
    };
}
