import type { TrackingError } from "./types.js";

export function validateReferenceNumber(refNumber: string): TrackingError | null {
  if (!refNumber || refNumber.trim().length === 0) {
    return {
      code: "INVALID_REFERENCE",
      message: "Reference number is required",
      details: "Please provide a valid shipment reference number.",
    };
  }

  const trimmed = refNumber.trim();

  if (trimmed.length < 5) {
    return {
      code: "INVALID_REFERENCE",
      message: "Reference number is too short",
      details: "Reference numbers should be at least 5 characters long.",
    };
  }

  if (trimmed.length > 50) {
    return {
      code: "INVALID_REFERENCE",
      message: "Reference number is too long",
      details: "Reference numbers should be at most 50 characters long.",
    };
  }

  // Block potentially dangerous characters (XSS, injection attacks)
  if (/[<>\"'\\`${}();\[\]|&]/.test(trimmed)) {
    return {
      code: "INVALID_REFERENCE",
      message: "Reference number contains invalid characters",
      details: "Reference numbers should only contain alphanumeric characters, hyphens, and underscores.",
    };
  }

  // Only allow alphanumeric, hyphens, underscores, and spaces
  if (!/^[a-zA-Z0-9\-_\s]+$/.test(trimmed)) {
    return {
      code: "INVALID_REFERENCE",
      message: "Reference number contains invalid characters",
      details: "Reference numbers should only contain letters, numbers, hyphens, and underscores.",
    };
  }

  return null;
}
