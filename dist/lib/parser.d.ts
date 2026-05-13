import type { TrackingResult } from "../utils/types.js";
/**
 * This function runs inside the browser context via page.evaluate()
 * All logic must be self-contained - no external function calls allowed
 */
export declare function parseTrackingPage(refNum: string): TrackingResult;
