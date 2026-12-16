import { test, expect } from "@playwright/test";
const url = new URL("./dist/index.html", import.meta.url).href;
for (const width of [1280, 390, 320]) {
  test("compare and inspect at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.goto(url);
    await page.waitForSelector(".ready");
    await expect(page.locator("strong")).toHaveText([
      "0.05",
      "1.75",
      "2.71",
      "2.38",
      "1.59",
      "2.27",
    ]);
    await expect(page.locator("rect").first()).toHaveAttribute(
      "style",
      /400px/,
    );
    await page.screenshot({
      path: "test-results/preview" + width + ".png",
      fullPage: true,
    });
    await page.click("#inspect");
    await expect(page.locator("article")).toContainText("78 words");
    await expect(page.locator("article")).toContainText(
      "They cancelled my train",
    );
    expect(
      await page
        .locator("dialog")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
    await page.keyboard.press("Escape");
    await page
      .locator(".graph")
      .first()
      .click({ position: { x: 1, y: 20 } });
    await expect(page.locator("#number")).toHaveText("01 / 07");
    await page.locator("#seek").press("ArrowRight");
    await expect(page.locator("#number")).toHaveText("02 / 07");
    await page.locator("#lines button").nth(2).click();
    await expect(page.locator("strong")).toHaveText([
      "0.12",
      "0.10",
      "0.02",
      "2.63",
      "0.08",
      "0.00",
    ]);
    expect(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    ).toBeTruthy();
  });
}
test("play, pause and replay", async ({ page }) => {
  await page.clock.install();
  await page.goto(url);
  await page.click("#restart");
  await page.clock.fastForward(3300);
  await expect(page.locator("#number")).toHaveText("02 / 07");
  await page.click("#play");
  await page.clock.fastForward(3400);
  await expect(page.locator("#number")).toHaveText("02 / 07");
  await page.locator("#seek").press("End");
  await page.click("#play");
  await expect(page.locator("#number")).toHaveText("01 / 07");
});
