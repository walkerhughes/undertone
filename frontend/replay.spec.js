import { test, expect, chromium } from "@playwright/test";
const url = new URL("./dist/index.html", import.meta.url).href;
for (const width of [1280, 390, 320]) {
  test("compare and inspect at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.goto(url);
    await page.waitForSelector("#lines");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("strong")).toHaveText([
      "9%",
      "86%",
      "99%",
      "19%",
      "63%",
      "22%",
      "99%",
      "93%",
      "99%",
      "34%",
      "38%",
      "36%",
    ]);
    await expect(page.locator(".playhead").first()).toHaveAttribute(
      "style",
      /66.66/,
    );
    await page.screenshot({
      path: "test-results/preview" + width + ".png",
      fullPage: true,
    });
    await expect(page.locator(".series polyline")).toHaveCount(12);
    await page
      .getByRole("button", { name: /^fear$/i })
      .first()
      .click();
    await expect(page.locator('.series g[opacity="1"] polyline')).toHaveCount(
      2,
    );
    await page
      .getByRole("button", { name: /^fear$/i })
      .first()
      .click();
    await page.getByRole("tab", { name: "Ribbons" }).click();
    await expect(page.locator(".ribbons i")).toHaveCount(12);
    await page.click("#inspect");
    await expect(page.getByRole("dialog")).toContainText("78 words");
    await expect(page.getByRole("dialog")).toContainText(
      "They cancelled my train",
    );
    expect(
      await page
        .getByRole("dialog")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.getByRole("button", { name: "Playback speed" }).click();
    await page.getByRole("menuitemradio", { name: "2×" }).click();
    await expect(
      page.getByRole("button", { name: "Playback speed" }),
    ).toHaveText("2×");
    await page
      .locator(".graph")
      .first()
      .click({ position: { x: 1, y: 20 } });
    await expect(page.locator(".counter")).toHaveText("01 / 07");
    await page.getByRole("slider").press("ArrowRight");
    await expect(page.locator(".counter")).toHaveText("02 / 07");
    await page.locator("#lines button").nth(2).click();
    await expect(page.locator("strong")).toHaveText([
      "8%",
      "14%",
      "6%",
      "5%",
      "3%",
      "4%",
      "99%",
      "11%",
      "4%",
      "22%",
      "3%",
      "26%",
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
  await expect(page.locator(".counter")).toHaveText("02 / 07");
  await page.click("#play");
  await page.clock.fastForward(3400);
  await expect(page.locator(".counter")).toHaveText("02 / 07");
  await page.getByRole("slider").press("End");
  await page.click("#play");
  await expect(page.locator(".counter")).toHaveText("01 / 07");
});

test("dictate, switch views, and finish without losing the transcript", async ({
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Uses Chromium's synthetic microphone");
  const browser = await chromium.launch({
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
    ],
  });
  try {
    const page = await browser.newPage();
    const origin = "http://127.0.0.1:8765";
    await page.route(origin + "/", (route) =>
      route.fulfill({ path: "dist/index.html", contentType: "text/html" }),
    );
    const probabilities = {
      joy: 0.9,
      frustration: 0.01,
      fear: 0.07,
      surprise: 0.4,
      relief: 0.2,
      sadness: 0.03,
    };
    const state = "I am delighted.";
    const window = { model: "test", state, latency_ms: 23, probabilities };
    let sendReading;
    await page.routeWebSocket("ws://127.0.0.1:8765/live", (socket) => {
      let spoken = false;
      const send = (data) => socket.send(JSON.stringify(data));
      sendReading = send;
      socket.onMessage((message) => {
        if (message === "stop") {
          send({ done: true });
          return;
        }
        if (spoken) return;
        spoken = true;
        send({ text: state, revision: 2 });
        send({ short: window, long: window, revision: 2 });
        send({
          short: { ...window, probabilities: { ...probabilities, joy: 0 } },
          long: window,
          revision: 1,
        });
      });
      send({ ready: true });
    });
    await page.goto(origin);
    await page.getByRole("button", { name: "Start dictation" }).click();
    await expect(page.locator("#speech")).toHaveText(state);
    await expect(
      page.getByRole("button", { name: "joy" }).first(),
    ).toContainText("90%");
    const lists = page.locator(".readings");
    const labels = async (index) =>
      lists
        .nth(index)
        .locator("button")
        .evaluateAll((buttons) =>
          buttons.map((b) => b.getAttribute("aria-label")),
        );
    const initial = [
      "joy",
      "surprise",
      "relief",
      "fear",
      "sadness",
      "frustration",
    ];
    expect(await labels(0)).toEqual(initial);
    expect(await labels(1)).toEqual(initial);
    const fear = lists.first().getByRole("button", { name: "fear" });
    await fear.click();
    // Observe real CSS transforms during the next layout animation.
    await fear.evaluate((button) => {
      window.movement = [];
      const sample = () => {
        window.movement.push(button.getBoundingClientRect().top);
        if (window.movement.length < 60) requestAnimationFrame(sample);
      };
      sample();
    });
    const changed = {
      ...window,
      probabilities: { ...probabilities, fear: 0.99 },
    };
    sendReading({ text: state, revision: 3 });
    sendReading({ short: changed, long: window, revision: 3 });
    const next = [
      "fear",
      "joy",
      "surprise",
      "relief",
      "sadness",
      "frustration",
    ];
    await expect.poll(() => labels(0)).toEqual(next);
    expect(await labels(1)).toEqual(initial);
    await expect(fear).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(() => page.evaluate(() => new Set(window.movement).size))
      .toBeGreaterThan(2);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const tie = { ...window, probabilities: { ...probabilities, fear: 0.9 } };
    sendReading({ text: state, revision: 4 });
    sendReading({ short: tie, long: tie, revision: 4 });
    await expect(fear).toContainText("90%");
    expect(await labels(0)).toEqual(next);
    expect(await labels(1)).toEqual([
      "joy",
      "fear",
      "surprise",
      "relief",
      "sadness",
      "frustration",
    ]);
    await page.getByRole("tab", { name: "Ribbons" }).click();
    await expect(page.locator(".ribbons i")).toHaveCount(2);
    expect(await labels(0)).toEqual([
      "frustration",
      "joy",
      "relief",
      "sadness",
      "fear",
      "surprise",
    ]);
    await page.getByRole("tab", { name: "Time series" }).click();
    expect(await labels(0)).toEqual(next);
    await page.getByRole("button", { name: "Stop dictation" }).click();
    await expect(page.getByRole("status")).toHaveText("Dictation complete");
    await expect(page.locator("#speech")).toHaveText(state);
  } finally {
    await browser.close();
  }
});
