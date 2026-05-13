import puppeteer, { Browser, Page } from "puppeteer";
import type { TrackingResult } from "../utils/types.js";
import { validateReferenceNumber } from "../utils/validation.js";
import { createErrorFromException, createEmptyResult } from "../utils/errors.js";
import { parseTrackingPage } from "./parser.js";

const DSV_TRACKING_URL = "https://mydsv.dsv.com/app/tracking-public/";

async function launchBrowser(): Promise<Browser> {
  const launchOptions: Parameters<typeof puppeteer.launch>[0] = {
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--single-process",
    ],
    timeout: 30000,
  };

  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    launchOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
  }

  return puppeteer.launch(launchOptions);
}

async function setupPage(browser: Browser): Promise<Page> {
  const page = await browser.newPage();
  await page.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
  );
  return page;
}

async function navigateToTracking(page: Page, referenceNumber: string): Promise<void> {
  const trackingUrl = `${DSV_TRACKING_URL}?refNumber=${encodeURIComponent(referenceNumber)}`;

  await page.goto(trackingUrl, {
    waitUntil: "networkidle2",
    timeout: 30000,
  });

  await delay(3000);
}

async function fillSearchFormIfNeeded(page: Page, referenceNumber: string): Promise<void> {
  const needsInput = await page.evaluate(() => {
    const text = document.body.innerText.toLowerCase();
    return text.includes("please fill in") || text.includes("reference number");
  });

  if (!needsInput) return;

  await page.waitForSelector("input", { timeout: 15000 });

  const inputFound = await page.evaluate((refNum: string) => {
    const inputs = document.querySelectorAll("input");
    for (const input of inputs) {
      const placeholder = (input.placeholder || "").toLowerCase();
      const type = input.type;
      const name = (input.name || "").toLowerCase();
      const id = (input.id || "").toLowerCase();

      if (
        type === "text" ||
        type === "search" ||
        placeholder.includes("reference") ||
        placeholder.includes("tracking") ||
        placeholder.includes("number") ||
        name.includes("reference") ||
        id.includes("reference")
      ) {
        input.value = refNum;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
    }

    const firstInput = document.querySelector("input[type='text'], input:not([type])") as HTMLInputElement;
    if (firstInput) {
      firstInput.value = refNum;
      firstInput.dispatchEvent(new Event("input", { bubbles: true }));
      firstInput.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    return false;
  }, referenceNumber);

  if (!inputFound) return;

  await delay(500);

  const buttonClicked = await page.evaluate(() => {
    const buttons = document.querySelectorAll("button");
    for (const button of buttons) {
      const text = button.textContent?.toLowerCase() || "";
      const ariaLabel = (button.getAttribute("aria-label") || "").toLowerCase();
      if (
        text.includes("track") ||
        text.includes("search") ||
        text.includes("find") ||
        ariaLabel.includes("search") ||
        button.type === "submit"
      ) {
        button.click();
        return true;
      }
    }

    const submitBtn = document.querySelector("button[type='submit'], form button");
    if (submitBtn) {
      (submitBtn as HTMLButtonElement).click();
      return true;
    }
    return false;
  });

  if (!buttonClicked) {
    await page.keyboard.press("Enter");
  }

  await delay(5000);

  try {
    await page.waitForNetworkIdle({ timeout: 10000 });
  } catch {
    // Continue even if timeout
  }
}

async function extractData(page: Page, referenceNumber: string): Promise<TrackingResult> {
  return page.evaluate(parseTrackingPage, referenceNumber);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function trackShipment(referenceNumber: string): Promise<TrackingResult> {
  const validationError = validateReferenceNumber(referenceNumber);
  if (validationError) {
    return createEmptyResult(referenceNumber, validationError);
  }

  let browser: Browser | null = null;

  try {
    browser = await launchBrowser();
    const page = await setupPage(browser);

    await navigateToTracking(page, referenceNumber);
    await fillSearchFormIfNeeded(page, referenceNumber);
    await delay(2000);

    return await extractData(page, referenceNumber);
  } catch (error) {
    const trackingError = createErrorFromException(error);
    return createEmptyResult(referenceNumber, trackingError);
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch {
        // Ignore browser close errors
      }
    }
  }
}
