import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Minimal valid 1x1 PNG buffer for upload testing
const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR;

async function snap(page: import("@playwright/test").Page, name: string) {
  if (!SCREENSHOT_DIR) return;
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}.png`), fullPage: false });
}

test.describe("JANASEVA AI Full End-to-End Workflows", () => {
  test("verifies JS-2026-000042 Day 9 scenario and executes full multi-role petition lifecycle", async ({
    page,
  }) => {
    // 1. Administrator logs in & checks dashboard + JS-2026-000042 demo scenario
    await page.goto("/login");
    await snap(page, "01_login");
    await page.getByText("Administrator").click();
    await page.getByRole("button", { name: /Sign In to Workspace/i }).click();

    await expect(page.getByText("Administrative Overview")).toBeVisible();
    await expect(page.getByText("Total Registered")).toBeVisible();
    await page.waitForTimeout(500);
    await snap(page, "02_admin_dashboard");

    // Search for JS-2026-000042
    await page.getByRole("link", { name: "All Petitions", exact: true }).click();
    await page.getByLabel("Search petitions").fill("JS-2026-000042");
    await expect(page.getByRole("link", { name: "JS-2026-000042" })).toBeVisible();
    await snap(page, "03_petition_list_search");
    await page.getByRole("link", { name: "JS-2026-000042" }).click();

    await expect(page.getByRole("heading", { name: "Land Record Correction" })).toBeVisible();
    await expect(page.getByText("8 days")).toBeVisible();
    await expect(page.getByText(/Officer B/i).first()).toBeVisible();
    await expect(page.getByText(/Officer A/i).first()).toBeVisible();
    await expect(page.getByText(/Previous Assignments/i)).toBeVisible();
    await snap(page, "04_petition_details_js_0042");

    // Log out Admin
    await page.getByRole("button", { name: /Sign Out/i }).click();
    await expect(page.getByText("Authorized Staff Sign In")).toBeVisible();

    // 2. Staff logs in, uploads document, runs OCR/AI, registers petition
    await page.getByText("Office Staff").click();
    await page.getByRole("button", { name: /Sign In to Workspace/i }).click();
    await expect(page.getByText("Administrative Overview")).toBeVisible();

    await page.getByRole("link", { name: "Register Petition", exact: true }).first().click();
    await expect(page.getByText("Register Citizen Petition")).toBeVisible();

    const tmpPng = path.join(process.cwd(), "e2e-sample-scan.png");
    fs.writeFileSync(tmpPng, Buffer.from(SAMPLE_PNG_BASE64, "base64"));
    try {
      await page.locator('input[type="file"]').setInputFiles(tmpPng);
      await expect(page.getByRole("main").getByText("e2e-sample-scan.png")).toBeVisible();
      await page.getByRole("button", { name: /Run OCR/i }).click();
      await expect(page.getByText(/OCR Output/i)).toBeVisible({ timeout: 20000 });
    } finally {
      if (fs.existsSync(tmpPng)) fs.unlinkSync(tmpPng);
    }

    // Fill reviewed petition particulars
    await page.getByPlaceholder("Full name of citizen").fill("E2E Test Citizen");
    await page.getByPlaceholder("+91 98XXX XXXXX").fill("+91 98400 99887");
    await page.getByPlaceholder("Door no., street, locality").fill("14 Market Street, Lalgudi");
    await page.getByPlaceholder("e.g. Tiruchirappalli").fill("Tiruchirappalli");
    await page.getByPlaceholder("e.g. Lalgudi").fill("Lalgudi");
    await page.getByPlaceholder("e.g. Poovalur").fill("Poovalur");
    await page
      .getByPlaceholder("Concise summary of the grievance")
      .fill("Water pipeline leakage near ward 5");
    await page
      .getByPlaceholder("Detailed description of the citizen's request or complaint...")
      .fill("Drinking water supply pipe has been leaking on Market Street for three days.");

    await page.getByRole("button", { name: /Suggest Category from Text/i }).click();
    await expect(page.getByText(/Suggested:/i)).toBeVisible();
    await snap(page, "05_petition_registration_ai");

    await page.getByRole("button", { name: /Submit & Generate Reference ID/i }).click();
    await expect(page.getByText("Petition Registered Successfully")).toBeVisible();

    const refText = await page.locator("p.text-2xl.font-bold").textContent();
    expect(refText).toMatch(/^JS-\d{4}-\d{6}$/);
    const createdRef = refText!.trim();

    await page.getByRole("button", { name: /Sign Out/i }).click();
    await expect(page.getByText("Authorized Staff Sign In")).toBeVisible();

    // 3. Administrator assigns petition to Officer A
    await page.getByText("Administrator", { exact: true }).click();
    await page.getByRole("button", { name: /Sign In to Workspace/i }).click();

    await page.getByRole("link", { name: "All Petitions", exact: true }).click();
    await page.getByLabel("Search petitions").fill(createdRef);
    await page.getByRole("link", { name: createdRef }).click();

    await page.getByRole("button", { name: /Assign Official/i }).click();
    const officialSelect = page.locator("div.fixed select");
    const optA = await officialSelect
      .locator("option", { hasText: "Officer A" })
      .getAttribute("value");
    await officialSelect.selectOption(optA!);
    await page
      .getByPlaceholder("Explain jurisdiction or operational reason for assignment...")
      .fill("Assigning to Officer A for water inspection");
    await page.getByRole("button", { name: /^Continue$/i }).click();
    await page.getByRole("button", { name: /Confirm Assignment/i }).click();
    await expect(page.getByText(/Officer A/i).first()).toBeVisible();

    await page.getByRole("button", { name: /Sign Out/i }).click();
    await expect(page.getByText("Authorized Staff Sign In")).toBeVisible();

    // 4. Officer A logs in, tests unauthorized /users access blocked, opens assigned petition & updates status
    await page.getByText("Officer A", { exact: true }).click();
    await page.getByRole("button", { name: /Sign In to Workspace/i }).click();
    await expect(page.getByText(/Official Workspace/i)).toBeVisible();
    await snap(page, "06_official_workspace");

    // Attempt restricted admin route -> redirected to official dashboard
    await page.goto("/users");
    await expect(page).toHaveURL(/\/official-dashboard/);

    await page.getByRole("link", { name: createdRef }).click();
    await page.locator("select").first().selectOption("Under Enquiry");
    await page
      .getByPlaceholder("Enter verified findings, survey request, or disposal remarks...")
      .fill("Field inspection scheduled with water engineer");
    await page.getByRole("button", { name: /Update Case Status/i }).click();
    await page.getByRole("button", { name: /Confirm Status Update/i }).click();
    await expect(page.getByText("Field inspection scheduled with water engineer")).toBeVisible();

    await page.getByRole("button", { name: /Sign Out/i }).click();
    await expect(page.getByText("Authorized Staff Sign In")).toBeVisible();

    // 5. Administrator reassigns to Officer B and verifies previous assignment preserved
    await page.getByText("Administrator", { exact: true }).click();
    await page.getByRole("button", { name: /Sign In to Workspace/i }).click();

    await page.getByRole("link", { name: "All Petitions", exact: true }).click();
    await page.getByLabel("Search petitions").fill(createdRef);
    await page.getByRole("link", { name: createdRef }).click();

    await page.getByRole("button", { name: /Reassign Official/i }).click();
    const reassignSelect = page.locator("div.fixed select");
    const optB = await reassignSelect
      .locator("option", { hasText: "Officer B" })
      .getAttribute("value");
    await reassignSelect.selectOption(optB!);
    await page
      .getByPlaceholder("Explain jurisdiction or operational reason for assignment...")
      .fill("Transferred to Officer B for follow-up");
    await page.getByRole("button", { name: /^Continue$/i }).click();
    await page.getByRole("button", { name: /Confirm Reassignment/i }).click();

    await expect(page.getByText(/Previous Assignments \(1\)/i)).toBeVisible();
    await expect(page.getByText(/Officer A/i).first()).toBeVisible();
    await expect(page.getByText(/Officer B/i).first()).toBeVisible();
  });
});
