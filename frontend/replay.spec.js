import { test, expect, chromium } from "@playwright/test";
const url = new URL("./dist/index.html", import.meta.url).href;
for (const width of [1280, 390, 320]) {
  test("compare and inspect at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.goto(url);
    await expect(page.locator("header h1")).toHaveText(
      "Real-time emotion labeling in live conversation",
    );
    await expect(page.locator(".title-row p")).toHaveText(
      "OpenAI’s Realtime API transcribes your conversation while Jev labels the emotions present as you speak.",
    );
    await expect(page.locator(".title-row p")).toHaveCSS("font-weight", "400");
    await expect(page.locator(".transcript h2")).toHaveText("Transcript");
    await expect(page.locator("nav")).toHaveCount(0);
    await expect(page.locator("#mic")).toHaveText("Open dictation");
    await expect(page.locator("#speech")).not.toBeEmpty();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator(".series polyline")).toHaveCount(12);
    const short = page.locator(".window").first();
    const long = page.locator(".window").last();
    await expect(short.locator("h3")).toContainText("Current");
    await expect(long.locator("h3")).toContainText("Sustained");
    await expect(short.locator(".jump")).toHaveCount(3);
    await short.locator(".jump").first().click();
    await expect(page.locator("[data-past]")).toBeVisible();
    await long.getByRole("button", { name: "Biggest jumps" }).click();
    await expect(page.getByRole("menuitem")).toHaveCount(3);
    await page.getByRole("menuitem").first().click();
    await short.getByRole("button", { name: "joy", exact: true }).click();
    await expect(page.locator('.series g[opacity="1"] polyline')).toHaveCount(
      2,
    );
    await page.getByRole("tab", { name: "Ribbons" }).click();
    await expect(page.locator(".ribbons i")).toHaveCount(2);
    await page.click("#inspect");
    await expect(page.getByRole("dialog")).toContainText("Text Jev analyzed");
    await expect(page.getByRole("dialog")).not.toContainText(
      "Exact Jev questions",
    );
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "How it works" }).click();
    await expect(page.getByRole("dialog").locator("li")).toHaveCount(4);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Playback speed" }).click();
    await page.getByRole("menuitemradio", { name: "2×" }).click();
    await expect(
      page.getByRole("button", { name: "Playback speed" }),
    ).toContainText("2×");
    expect(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    ).toBe(true);
  });
}
test("replay synchronizes words, readings and both chart styles", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto(url);
  const transcript = await page.locator("#speech").textContent();
  await expect(page.locator("#play")).toHaveAccessibleName("Pause");
  await page.clock.fastForward(2000);
  await page.click("#play");
  const word = page.locator("#speech mark");
  await expect(word).toHaveText(/^\S+$/);
  await expect(page.locator("[data-future]")).toBeVisible();
  await expect(page.locator("#speech")).toHaveText(transcript);
  const counter = await page.locator(".counter").textContent();
  await page.clock.fastForward(3000);
  await expect(page.locator(".counter")).toHaveText(counter);
  for (const tab of ["Time series", "Ribbons"]) {
    await page.getByRole("tab", { name: tab }).click();
    const masks = await page
      .locator(".traces")
      .evaluateAll((els) => els.map((e) => getComputedStyle(e).maskImage));
    expect(masks[0]).toContain("linear-gradient");
    expect(masks[1]).toBe(masks[0]);
  }
  await page.click("#play");
  await page.clock.fastForward(65000);
  await expect(page.locator("[data-future]")).toHaveCount(0);
  await expect(page.locator("#play")).toHaveAccessibleName("Play");
  await page.reload();
  await expect(page.locator("#play")).toHaveAccessibleName("Pause");
  await expect(
    page.getByRole("button", { name: "Playback speed" }),
  ).toContainText("1.5×");
  await page.clock.fastForward(2000);
  await expect(word).toHaveText(/^\S+$/);
  await expect(page.locator("[data-future]")).toBeVisible();
  await expect(page.locator(".counter")).toHaveText(/^00:03/);
});
test("dictate, rewind, replay and revisit the example without losing the transcript", async ({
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
    const origin = "http://127.0.0.1:5173";
    await page.route(origin + "/", (route) =>
      route.fulfill({ path: "dist/index.html", contentType: "text/html" }),
    );
    const probabilities = {
      joy: 0.9,
      annoyance: 0.01,
      fear: 0.07,
      surprise: 0.4,
      relief: 0.2,
      sadness: 0.03,
    };
    const state = "I am delighted.";
    const window = { model: "test", state, latency_ms: 23, probabilities };
    let sendReading;
    await page.routeWebSocket("ws://127.0.0.1:8787/live", (socket) => {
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
      "annoyance",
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
    const next = ["fear", "joy", "surprise", "relief", "sadness", "annoyance"];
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
      "annoyance",
    ]);
    await page.getByRole("tab", { name: "Ribbons" }).click();
    await expect(page.locator(".ribbons i")).toHaveCount(2);
    expect(await labels(0)).toEqual([
      "annoyance",
      "joy",
      "relief",
      "sadness",
      "fear",
      "surprise",
    ]);
    await page.getByRole("tab", { name: "Time series" }).click();
    expect(await labels(0)).toEqual(next);
    const publish = (revision, text, fear) => {
      sendReading({ text, revision });
      const words = text.split(" ");
      const result = {
        ...window,
        state: words.slice(-80).join(" "),
        probabilities: { ...probabilities, fear },
      };
      sendReading({ revision, short: result, long: result });
    };
    const early = "My flight is late.";
    const jump = early + " I'm scared.";
    publish(5, early, 0.1);
    publish(6, jump, 0.94);
    await expect(fear).toContainText("94%");
    const previous = page.getByRole("button", { name: "Previous reading" });
    await previous.click();
    await expect(page.locator("[data-past]")).toHaveText(early);
    await expect(page.locator("[data-future]")).toHaveText("I'm scared.");
    await expect(fear).toContainText("10%");
    const rest =
      " But I just got a call from the ticket agent who said they would hold the connecting flight until I get there.";
    publish(7, jump + rest, 0.25);
    await expect(page.locator("[data-future]")).toHaveText(
      "I'm scared." + rest,
    );
    await expect(fear).toContainText("10%");
    await page.getByRole("button", { name: "Next reading" }).click();
    await expect(page.locator("#speech mark")).toHaveText("I'm scared.");
    await expect(fear).toContainText("94%");
    await page.click("#inspect");
    await expect(
      page.getByRole("dialog").locator("section p").first(),
    ).toHaveText(jump);
    await expect(page.getByRole("dialog")).toContainText("+84 pp");
    const inspector = page.getByRole("dialog");
    await expect(inspector.locator("mark")).toHaveText("I'm scared.");
    await expect(inspector.locator("tbody tr")).toHaveCount(6);
    await inspector
      .getByRole("button", { name: "Inspect previous reading" })
      .click();
    await expect(inspector.locator("section p").first()).toHaveText(early);
    await inspector
      .getByRole("button", { name: "Inspect next reading" })
      .click();
    await expect(inspector.locator("section p").first()).toHaveText(jump);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Live", exact: true }).click();
    await expect(page.locator("[data-future]")).toHaveCount(0);
    // Reach past the old 30-reading ribbon limit and correct the opening.
    for (let revision = 8; revision < 40; revision++)
      publish(revision, jump + rest + " More".repeat(revision - 7), 0.2);
    const final = "My flight was late. I'm scared." + rest + " More".repeat(32);
    publish(40, final, 0.02);
    await expect(fear).toContainText("2%");
    await page.getByRole("button", { name: "Stop dictation" }).click();
    await expect(page.getByRole("status")).toHaveText("Dictation complete");
    await expect(page.locator("#speech")).toHaveText(final);
    for (const tab of ["Time series", "Ribbons"]) {
      await page.getByRole("tab", { name: tab }).click();
      const graph = await page.locator(".graph").last().boundingBox();
      await page.mouse.move(graph.x + graph.width - 1, graph.y + 10);
      await page.mouse.down();
      await page.mouse.move(graph.x + 0.1, graph.y + 10, { steps: 5 });
      await page.mouse.up();
      await expect(page.locator("[data-past]")).toHaveText(state);
      await expect(page.locator(".playhead").first()).toHaveAttribute(
        "style",
        await page.locator(".playhead").last().getAttribute("style"),
      );
      await page.getByRole("slider").press("ArrowRight");
      await expect(fear).toContainText("99%");
      await page.getByRole("slider").press("End");
      await expect(page.locator("#speech")).toHaveText(final);
      await page.getByRole("slider").press("ArrowLeft");
      await expect(page.locator("[data-past]")).toContainText(early);
      await page.getByRole("slider").press("End");
      await expect(page.locator("#speech")).toHaveText(final);
    }
    await page.getByRole("button", { name: "Biggest jumps" }).first().click();
    await page.getByRole("menuitem").filter({ hasText: "+84 pp" }).click();
    await expect(page.locator("#speech mark")).toHaveText("I'm scared.");
    await page.getByRole("button", { name: "Example", exact: true }).click();
    await expect(page.locator("#speech")).not.toHaveText(final);
    await page.getByRole("button", { name: "My transcript" }).click();
    await expect(page.locator("#speech")).toHaveText(final);
    await page.click("#restart");
    await expect(page.locator("[data-future]")).toBeVisible();
    await expect(page.locator("#play")).toHaveAccessibleName("Play");
    await expect(page.locator("#speech")).toHaveText(final);
    await page.getByRole("button", { name: "New dictation" }).click();
    await expect(page.locator("#speech")).toHaveText(state);
    await page.getByRole("button", { name: "Stop dictation" }).click();
    await expect(page.getByRole("status")).toHaveText("Dictation complete");
    await expect(page.locator("#speech")).toHaveText(state);
  } finally {
    await browser.close();
  }
});

test("a granted mic buffers speech and stop until ready, and discards rejected audio", async () => {
  const browser = await chromium.launch({
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
    ],
  });
  try {
    const page = await browser.newPage({ permissions: ["microphone"] });
    const origin = "http://127.0.0.1:5173";
    await page.route(origin + "/", (route) =>
      route.fulfill({ path: "dist/index.html", contentType: "text/html" }),
    );
    await page.addInitScript(() => {
      const devices = navigator.mediaDevices;
      const get = devices.getUserMedia.bind(devices);
      devices.getUserMedia = async (options) => {
        const stream = await get(options);
        window.track = stream.getAudioTracks()[0];
        return stream;
      };
    });
    let server;
    const received = [];
    await page.routeWebSocket("ws://127.0.0.1:8787/live", (socket) => {
      server = socket;
      socket.onMessage((frame) => received.push(frame));
    });
    await page.goto(origin);
    const mic = page.locator("#mic");
    await mic.click();
    await expect(mic).toHaveText("Stop dictation");
    // Stop before the handshake, after the worklet has captured several frames.
    await expect(page.locator(".counter")).not.toHaveText("00:00.0");
    await mic.click();
    const trackState = () => page.evaluate(() => window.track.readyState);
    await expect.poll(trackState).toBe("ended");
    expect(received).toEqual([]);
    server.send(JSON.stringify({ ready: true }));
    await expect.poll(() => received.at(-1) === "stop").toBe(true);
    expect(received.length).toBeGreaterThan(3);
    expect(received.slice(0, -1).every((frame) => frame.length === 2400)).toBe(
      true,
    );
    server.send(JSON.stringify({ text: "First words", revision: 1 }));
    server.send(JSON.stringify({ done: true }));
    await expect(mic).toHaveText("New dictation");
    received.length = 0;
    const first = server;
    await mic.click();
    await expect(mic).toHaveText("Stop dictation");
    await expect.poll(() => server !== first).toBe(true);
    server.send(JSON.stringify({ error: "Session limit reached." }));
    await expect(page.getByRole("status")).toHaveText("Session limit reached.");
    await expect.poll(trackState).toBe("ended");
    expect(received).toEqual([]);
    await expect(page.locator("#speech")).toHaveText("First words");
  } finally {
    await browser.close();
  }
});

test("cancel while connecting, then retry after a server error", async ({
  page,
}) => {
  const origin = "http://127.0.0.1:5173";
  await page.route(origin + "/", (route) =>
    route.fulfill({ path: "dist/index.html", contentType: "text/html" }),
  );
  let connections = 0;
  await page.routeWebSocket("ws://127.0.0.1:8787/live", (socket) => {
    connections++;
    if (connections === 2)
      socket.send(JSON.stringify({ error: "Service unavailable" }));
  });
  await page.goto(origin);
  const start = page.getByRole("button", { name: "Start dictation" });
  await start.click();
  await expect.poll(() => connections).toBe(1);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("status")).toHaveText("Cancelled");
  await start.click();
  await expect(page.getByRole("status")).toHaveText("Service unavailable");
  await start.click();
  await expect.poll(() => connections).toBe(3);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("status")).toHaveText("Cancelled");
});

if (process.env.VITE_LIVE_URL) {
  test("hosted access reports rate limits before microphone setup", async ({
    page,
  }) => {
    const origin = "https://undertone.example";
    await page.setViewportSize({ width: 320, height: 820 });
    await page.route(origin + "/", (route) =>
      route.fulfill({
        path: "dist/hosted/index.html",
        contentType: "text/html",
      }),
    );
    const endpoint = new URL(process.env.VITE_LIVE_URL);
    expect(endpoint.protocol).toBe("wss:");
    expect(endpoint.pathname).toBe("/live");
    await page.routeWebSocket(endpoint.href, (socket) => {
      socket.send(JSON.stringify({ error: "Session limit reached." }));
    });
    await page.goto(origin);
    const start = page.getByRole("button", { name: "Start dictation" });
    await expect(start).toBeEnabled();
    await expect(page.getByLabel("Access code")).toHaveCount(0);
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320);
    await start.click();
    await expect(page.getByRole("status")).toHaveText("Session limit reached.");
  });
}

test("live words stay grey until Jev scores the matching revision", async ({
  page,
}) => {
  const origin = "http://127.0.0.1:5173";
  await page.route(origin + "/", (route) =>
    route.fulfill({ path: "dist/index.html", contentType: "text/html" }),
  );
  let send;
  await page.routeWebSocket("ws://127.0.0.1:8787/live", (socket) => {
    send = (data) => socket.send(JSON.stringify(data));
    send({ text: "Great,", revision: 1 });
  });
  await page.goto(origin + "/");
  await page.getByRole("button", { name: "Start dictation" }).click();
  const speech = page.locator("#speech");
  const pending = speech.locator("[data-pending]");
  await expect(speech).toHaveText("Great,");
  await expect(pending).toHaveText("Great,", { timeout: 1500 });
  await expect(pending).toHaveCSS("color", "rgb(170, 170, 170)");
  const score = (revision, state, joy) => {
    const reading = {
      state,
      model: "test",
      latency_ms: 12,
      probabilities: {
        joy,
        annoyance: 0.6,
        relief: 0.1,
        fear: 0.1,
        sadness: 0.1,
        surprise: 0.1,
      },
    };
    send({ revision, short: reading, long: reading });
  };
  const joy = page.getByRole("button", { name: "joy", exact: true }).first();
  score(1, "Great,", 0.9);
  await expect(joy).toContainText("90%");
  await expect(pending).toHaveCount(0);
  await expect(speech).toHaveCSS("color", "rgb(23, 23, 23)");
  send({ text: "Great, another", revision: 2 });
  await expect(pending).toHaveText("another");
  send({ text: "Great, another delay.", revision: 3 });
  score(2, "Great, another", 0.4);
  await expect(pending).toHaveText("another delay.");
  await expect(joy).toContainText("90%");
  score(3, "Great, another delay.", 0.05);
  await expect(joy).toContainText("5%");
  await expect(pending).toHaveCount(0);
  send({ text: "Great, another day.", revision: 4 });
  await expect(pending).toHaveText("day");
  await expect(speech).toHaveText("Great, another day.");
  score(4, "Great, another day.", 0.7);
  await expect(joy).toContainText("70%");
  await expect(pending).toHaveCount(0);
});
