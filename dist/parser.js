/**
 * This function runs inside the browser context via page.evaluate()
 * All logic must be self-contained - no external function calls allowed
 */
export function parseTrackingPage(refNum) {
    const result = {
        success: false,
        shipment: {
            referenceNumber: refNum,
            status: "Unknown",
        },
        sender: {},
        receiver: {},
        packages: {},
        events: [],
    };
    const allText = document.body.innerText;
    const lowerText = allText.toLowerCase();
    // === CHECK FOR ERRORS ===
    if ((lowerText.includes("not found") && !lowerText.includes("please fill")) ||
        lowerText.includes("no results found") ||
        lowerText.includes("no shipment found") ||
        lowerText.includes("could not find")) {
        result.error = {
            code: "NOT_FOUND",
            message: `No shipment found for reference number: ${refNum}`,
            details: "The shipment may have been archived or the reference number may be incorrect.",
        };
        return result;
    }
    if (lowerText.includes("invalid reference") || lowerText.includes("invalid format")) {
        result.error = {
            code: "INVALID_REFERENCE",
            message: `Invalid reference number format: ${refNum}`,
            details: "Please check the reference number and try again.",
        };
        return result;
    }
    if (lowerText.includes("please fill in") && lowerText.includes("reference number") && !lowerText.includes("sender")) {
        result.error = {
            code: "PARSE_ERROR",
            message: "Failed to retrieve tracking data",
            details: "The tracking page did not return results. The reference number may be invalid or the service may be temporarily unavailable.",
        };
        return result;
    }
    // === HELPER: EXTRACT TEXT BETWEEN LABELS ===
    const extractBetween = (text, startLabel, endLabels) => {
        const startIdx = text.toLowerCase().indexOf(startLabel.toLowerCase());
        if (startIdx === -1)
            return undefined;
        let endIdx = text.length;
        for (const endLabel of endLabels) {
            const idx = text.toLowerCase().indexOf(endLabel.toLowerCase(), startIdx + startLabel.length);
            if (idx !== -1 && idx < endIdx) {
                endIdx = idx;
            }
        }
        return text.substring(startIdx + startLabel.length, endIdx).trim();
    };
    // === HELPER: PARSE ADDRESS LINE ===
    const parseAddressLine = (addressLine) => {
        const postalMatch = addressLine.match(/(\d{4,5}),?\s*([^,]+),?\s*(\w+)?/);
        if (postalMatch) {
            return {
                postalCode: postalMatch[1],
                city: postalMatch[2]?.trim(),
                country: postalMatch[3]?.trim(),
            };
        }
        return null;
    };
    // === EXTRACT SHIPMENT STATUS ===
    if (lowerText.includes("delivered")) {
        result.shipment.status = "Delivered";
    }
    else if (lowerText.includes("out for delivery")) {
        result.shipment.status = "Out for Delivery";
    }
    else if (lowerText.includes("in transit") || lowerText.includes("departed")) {
        result.shipment.status = "In Transit";
    }
    else if (lowerText.includes("arrived")) {
        result.shipment.status = "Arrived";
    }
    else if (lowerText.includes("collected") || lowerText.includes("picked up")) {
        result.shipment.status = "Collected";
    }
    else if (lowerText.includes("booked")) {
        result.shipment.status = "Booked";
    }
    // === EXTRACT SENDER INFO ===
    const senderSection = extractBetween(allText, "Sender", ["Receiver", "Consignee", "Package", "Shipment", "Weight"]);
    if (senderSection) {
        const lines = senderSection.split("\n").map(l => l.trim()).filter(l => l.length > 0);
        if (lines.length > 0) {
            result.sender.name = lines[0];
            const addressLine = lines.find(l => /\d{4,5}/.test(l));
            if (addressLine) {
                result.sender.raw = addressLine;
                const parsed = parseAddressLine(addressLine);
                if (parsed) {
                    result.sender.postalCode = parsed.postalCode;
                    result.sender.city = parsed.city;
                    result.sender.country = parsed.country;
                }
            }
        }
    }
    // === EXTRACT RECEIVER INFO ===
    let receiverSection = extractBetween(allText, "Receiver", ["Package", "Shipment", "Weight", "Details", "History", "Events"]);
    if (!receiverSection) {
        receiverSection = extractBetween(allText, "Consignee", ["Package", "Shipment", "Weight", "Details", "History", "Events"]);
    }
    if (receiverSection) {
        const lines = receiverSection.split("\n").map(l => l.trim()).filter(l => l.length > 0);
        if (lines.length > 0) {
            result.receiver.name = lines[0];
            const addressLine = lines.find(l => /\d{4,5}/.test(l));
            if (addressLine) {
                result.receiver.raw = addressLine;
                const parsed = parseAddressLine(addressLine);
                if (parsed) {
                    result.receiver.postalCode = parsed.postalCode;
                    result.receiver.city = parsed.city;
                    result.receiver.country = parsed.country;
                }
            }
        }
    }
    // === EXTRACT PACKAGE DETAILS ===
    const weightMatch = allText.match(/(?:weight|gross)[:\s]*(\d+(?:[.,]\d+)?\s*(?:kg|KG|lbs?)?)/i);
    if (weightMatch) {
        result.packages.weight = weightMatch[1].trim();
    }
    const volumeMatch = allText.match(/(?:volume|cbm)[:\s]*(\d+(?:[.,]\d+)?\s*(?:m3|m³|cbm)?)/i);
    if (volumeMatch) {
        result.packages.volume = volumeMatch[1].trim();
    }
    const piecesMatch = allText.match(/(?:pieces?|pcs|qty|quantity|collis?)[:\s]*(\d+)/i);
    if (piecesMatch) {
        result.packages.pieces = parseInt(piecesMatch[1], 10);
    }
    const loadingMetersMatch = allText.match(/(?:loading\s*meters?|ldm)[:\s]*(\d+(?:[.,]\d+)?)/i);
    if (loadingMetersMatch) {
        result.packages.loadingMeters = loadingMetersMatch[1].trim();
    }
    const goodsMatch = allText.match(/(?:goods|description|content)[:\s]*([^\n]{3,100})/i);
    if (goodsMatch) {
        result.packages.goodsDescription = goodsMatch[1].trim();
    }
    // === EXTRACT DATES ===
    const bookedMatch = allText.match(/booked[:\s]*(\d{4}[/-]\d{2}[/-]\d{2}|\d{2}[/-]\d{2}[/-]\d{4})/i);
    if (bookedMatch) {
        result.shipment.bookedDate = bookedMatch[1];
    }
    const deliveredMatch = allText.match(/delivered[:\s]*(\d{4}[/-]\d{2}[/-]\d{2}\s*\d{1,2}:\d{2}|\d{2}[/-]\d{2}[/-]\d{4}\s*\d{1,2}:\d{2})/i);
    if (deliveredMatch) {
        result.shipment.deliveredDate = deliveredMatch[1];
    }
    // === EXTRACT TRACKING EVENTS ===
    const datePattern = /\d{4}[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{4}/;
    const timePattern = /\d{1,2}:\d{2}/;
    const countryPattern = /\b([A-Z]{2})\b/;
    const statusKeywords = ["booked", "collected", "arrived", "departed", "out for delivery", "delivered", "not loaded", "loaded"];
    const rows = document.querySelectorAll("table tbody tr, [class*='event'], [class*='timeline'] > *, [class*='history'] li");
    rows.forEach((row) => {
        const text = row.textContent?.trim() || "";
        if (text.length < 10 || text.length > 300)
            return;
        if (text.includes("Items per page") || text.includes("Event Country Location"))
            return;
        const dateMatch = text.match(datePattern);
        if (!dateMatch)
            return;
        const timeMatch = text.match(timePattern);
        const countryMatch = text.match(countryPattern);
        let eventStatus = "";
        for (const keyword of statusKeywords) {
            if (text.toLowerCase().includes(keyword)) {
                eventStatus = keyword.charAt(0).toUpperCase() + keyword.slice(1);
                break;
            }
        }
        let location = "";
        const locationMatch = text.match(/(?:[A-Z]{2}\s+)?([A-Za-zÀ-ÿ\s-]+?)(?:\s+\d{4}[./-]|\s*$)/);
        if (locationMatch && locationMatch[1]) {
            location = locationMatch[1].trim();
            for (const keyword of statusKeywords) {
                location = location.replace(new RegExp(keyword, "gi"), "").trim();
            }
        }
        result.events.push({
            date: dateMatch[0],
            time: timeMatch ? timeMatch[0] : "",
            country: countryMatch ? countryMatch[1] : "",
            location: location,
            status: eventStatus,
            description: text.replace(/\s+/g, " ").trim(),
        });
    });
    // Fallback: parse from raw text lines
    if (result.events.length === 0) {
        const lines = allText.split("\n");
        for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed.length < 15 || trimmed.length > 200)
                continue;
            if (trimmed.includes("Items per page"))
                continue;
            const dateMatch = trimmed.match(datePattern);
            if (!dateMatch)
                continue;
            const timeMatch = trimmed.match(timePattern);
            let eventStatus = "";
            for (const keyword of statusKeywords) {
                if (trimmed.toLowerCase().includes(keyword)) {
                    eventStatus = keyword.charAt(0).toUpperCase() + keyword.slice(1);
                    break;
                }
            }
            result.events.push({
                date: dateMatch[0],
                time: timeMatch ? timeMatch[0] : "",
                country: "",
                location: "",
                status: eventStatus,
                description: trimmed,
            });
        }
    }
    // === DEDUPLICATE & SORT EVENTS ===
    const seen = new Set();
    result.events = result.events
        .filter((event) => {
        if (event.description.length > 200)
            return false;
        const key = `${event.date}-${event.time}-${event.status}`;
        if (seen.has(key))
            return false;
        seen.add(key);
        return true;
    })
        .slice(0, 30);
    result.events.sort((a, b) => {
        const dateA = a.date + " " + a.time;
        const dateB = b.date + " " + b.time;
        return dateB.localeCompare(dateA);
    });
    // Set success if we have meaningful data
    result.success = result.events.length > 0 || result.shipment.status !== "Unknown";
    return result;
}
