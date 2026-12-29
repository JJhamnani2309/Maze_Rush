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
  await b.reload();
  await expect(b.getByText("125 pts")).toBeVisible();
  await expect(a.getByText("Semifinal", { exact: true }).first()).toBeVisible({
    timeout: 12000,
  });
  await expect(a.getByText("Grand final", { exact: true }).first()).toBeVisible(
    { timeout: 10000 },
  );
  await expect(b.getByText("Office podium")).toBeVisible({ timeout: 11000 });
  await button(a, "Rematch").click();
  await expect(b.getByText("0 pts")).toBeVisible();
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
