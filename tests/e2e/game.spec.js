import { test, expect } from "@playwright/test";
import { analyze, steps } from "../../packages/maze-engine/index.js";
const button = (page, name) => page.getByRole("button", { name, exact: true });
test("office race, mobile, recovery, stages and rematch", async ({
  page: a,
  browser,
  browserName,
}, info) => {
  const b = await browser.newPage({
    viewport: { width: 360, height: 740 },
    hasTouch: true,
    isMobile: browserName === "chromium",
  });
  const errors = [];
  let maze, self;
  for (const p of [a, b]) {
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    p.on("pageerror", (e) => errors.push(e.message));
    if (p === b)
      p.on("websocket", (ws) =>
        ws.on("framereceived", ({ payload }) => {
          if (typeof payload !== "string" || !payload.startsWith("42[")) return;
          const [event, data] = JSON.parse(payload.slice(2));
          if (event === "maze") maze = data;
          if (event === "self") self = data;
        }),
      );
    await p.goto("/");
    await p.locator("canvas").waitFor();
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({
      path: info.outputPath(p === a ? "desktop.png" : "mobile.png"),
      fullPage: true,
    });
  }
  await button(a, "Create room").click();
  await a.getByText("Office Championship").click();
  await a.getByPlaceholder("Nickname").fill("Nova");
  await button(a, "Open lobby").click();
  const code = await a.getByTestId("code").innerText();
  await button(b, "Join room").tap();
  await b.getByPlaceholder("Room code").fill(code);
  await b.getByPlaceholder("Nickname").fill("Echo");
  await button(b, "Join race").tap();
  await button(b, "Ready").tap();
  await expect(a.locator(".roster")).toContainText("Ready");
  await button(a, "Start match").click();
  await b.locator(".race canvas").waitFor();
  await b.screenshot({ path: info.outputPath("play.png") });
  await a.screenshot({ path: info.outputPath("rank.png") });
  expect(
    await b
      .locator(".pad")
      .evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight),
  ).toBe(true);
  const path = analyze(maze).path;
  let pos = 0;
  for (let i = 0; i < path.length; i++) {
    const d = path[i];
    pos += steps(maze.n)[d];
    if (
      i === 0 ||
      d !== path[i - 1] ||
      maze.cells[pos - steps(maze.n)[d]].toString(2).split("1").length > 3
    )
      await button(b, ["Up", "Right", "Down", "Left"][d]).tap();
    await expect
      .poll(() => self.level > 1 || self.pos === pos, {
        intervals: [10, 20, 30],
        timeout: 1800,
      })
      .toBe(true);
  }
  await expect(a.locator(".rankings")).toContainText("125");
  await expect(b.locator(".board-toggle")).toContainText("125 pts");
  await b.locator(".board-toggle").tap();
  await expect(b.locator(".room-board .entry")).toHaveCount(2);
  await expect(b.locator(".room-board .entry").first()).toContainText("Echo");
  await b.screenshot({ path: info.outputPath("leaderboard.png") });
  await b.locator(".board-toggle").tap();
  await b.reload();
  await expect(b.locator(".stats").getByText("125 pts")).toBeVisible();
  await expect(a.getByText("Semifinal", { exact: true }).first()).toBeVisible({
    timeout: 12000,
  });
  await expect(a.getByText("Grand final", { exact: true }).first()).toBeVisible(
    { timeout: 10000 },
  );
  await expect(b.getByText("Office podium")).toBeVisible({ timeout: 11000 });
  await button(a, "Rematch").click();
  await expect(b.locator(".stats").getByText("0 pts")).toBeVisible();
  await b.close();
  expect(errors).toEqual([]);
});
test("practice on small screen", async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await button(page, "Practice").click();
  await page.locator(".pad").waitFor();
  await page.screenshot({ path: info.outputPath("small.png") });
  expect(
    await page
      .locator(".pad")
      .evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight),
  ).toBe(true);
});
test("duel invitation and offline recovery", async ({
  page: a,
  browser,
}, info) => {
  const b = await browser.newPage();
  await a.goto("/");
  await button(a, "Create room").click();
  await a.getByText("1v1 Duel").click();
  await a.getByPlaceholder("Nickname").fill("Ivy");
  await button(a, "Open lobby").click();
  const code = await a.getByTestId("code").innerText();
  await b.goto("/?room=" + code);
  await expect(b.getByPlaceholder("Room code")).toHaveValue(code);
  await b.getByPlaceholder("Nickname").fill("Sky");
  await button(b, "Join race").click();
  await button(b, "Ready").click();
  await expect(a.locator(".roster")).toContainText("Ready");
  await button(a, "Start match").click();
  await expect(b.locator(".race canvas")).toBeVisible();
  await b.context().setOffline(true);
  // Reload the same tab after network restoration to exercise persisted credentials
  // on engines that keep established loopback WebSockets alive in offline mode.
  await b.waitForTimeout(600);
  await b.context().setOffline(false);
  await b.reload();
  await expect(b.locator(".race .mine")).toContainText("Sky");
  await expect(a.getByText("Finish line")).toBeVisible({ timeout: 18000 });
  await a.screenshot({ path: info.outputPath("podium.png") });
  await b.close();
});

test("mobile leaderboard includes all 128 room seats", async ({
  page,
  baseURL,
}, info) => {
  const { io } = await import("socket.io-client");
  const guests = [];
  try {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/");
    await button(page, "Create room").click();
    await page.getByText("Office Championship").click();
    await page.getByPlaceholder("Nickname").fill("Host");
    await button(page, "Open lobby").click();
    const code = await page.getByTestId("code").innerText();
    await Promise.all(
      Array.from({ length: 127 }, async (_, i) => {
        const socket = io(baseURL, {
          forceNew: true,
          transports: ["websocket"],
        });
        guests.push(socket);
        const seat = await socket.timeout(8000).emitWithAck("cmd", {
          op: "join",
          request: "1",
          code,
          name: "Guest " + i,
          avatar: i % 8,
        });
        expect(seat.watch).toBe(false);
        await socket
          .timeout(8000)
          .emitWithAck("cmd", { op: "ready", request: "2", value: true });
      }),
    );
    await button(page, "Start match").click();
    const toggle = page.locator(".board-toggle");
    await expect(toggle).toBeInViewport();
    await toggle.click();
    const list = page.locator(".room-board .entry");
    await expect(list).toHaveCount(128);
    await list.last().scrollIntoViewIfNeeded();
    await expect(list.last()).toBeInViewport();
    await page.screenshot({ path: info.outputPath("full-room.png") });
    await toggle.click();
    await expect(page.locator(".pad")).toBeInViewport();
  } finally {
    guests.forEach((s) => s.close());
  }
});

test("mobile D-pad, sound output, mute and star collection", async ({
  browser,
  browserName,
}, info) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: browserName === "chromium",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.signals = 0;
    const connect = GainNode.prototype.connect;
    GainNode.prototype.connect = function (out, ...rest) {
      if (out === this.context.destination) {
        const meter = this.context.createAnalyser();
        connect.call(this, meter);
        meter.connect(out);
        const samples = new Float32Array(meter.fftSize);
        let checks = 0;
        function measure() {
          meter.getFloatTimeDomainData(samples);
          if (samples.some((v) => Math.abs(v) > 0.001)) window.signals++;
          else if (++checks < 30) setTimeout(measure, 15);
        }
        measure();
        return out;
      }
      return connect.call(this, out, ...rest);
    };
  });
  let m, self;
  page.on("websocket", (ws) =>
    ws.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string" || !payload.startsWith("42[")) return;
      const [event, data] = JSON.parse(payload.slice(2));
      if (event === "maze") m = data;
      if (event === "self") self = data;
    }),
  );
  await page.goto("/");
  await button(page, "Mute").tap();
  await button(page, "Practice").tap();
  await page.locator(".pad").waitFor();
  expect(await page.evaluate(() => window.signals)).toBe(0);
  await button(page, "Enable sound").tap();
  await expect
    .poll(() => page.evaluate(() => window.signals))
    .toBeGreaterThan(0);
  for (let k = 0; k < 5 && !m.stars.length; k++) {
    await button(page, "Leave").tap();
    await button(page, "Practice").tap();
    await page.locator(".pad").waitFor();
  }
  expect(m.stars.length).toBeGreaterThan(0);
  await expect(page.locator(".board-toggle")).toBeInViewport();
  const up = await button(page, "Up").boundingBox(),
    down = await button(page, "Down").boundingBox();
  expect(up.x).toBe(down.x);
  expect(up.y).toBeLessThan(down.y);
  await page.screenshot({ path: info.outputPath("pad.png") });
  const find = (i, last) => {
    if (i === m.stars[0]) return [];
    for (let d = 0; d < 4; d++) {
      const j = i + steps(m.n)[d];
      if (j === last || !(m.cells[i] & (1 << d))) continue;
      const tail = find(j, i);
      if (tail) return [d, ...tail];
    }
  };
  const path = find(0, -1);
  let pos = 0;
  for (let i = 0; i < path.length; i++) {
    const d = path[i];
    if (
      i === 0 ||
      d !== path[i - 1] ||
      m.cells[pos].toString(2).split("1").length > 3
    )
      await button(page, ["Up", "Right", "Down", "Left"][d]).tap();
    pos += steps(m.n)[d];
    await expect
      .poll(() => self.pos, { intervals: [10, 20], timeout: 1500 })
      .toBe(pos);
  }
  await expect(page.locator(".stats h2")).toHaveText("8 pts");
  await expect(page.locator(".board-toggle")).toContainText("8 pts");
  await expect(page.getByRole("status")).toContainText("Gold star");
  await page.screenshot({ path: info.outputPath("pickup.png") });
  expect(errors).toEqual([]);
  await page.close();
});
