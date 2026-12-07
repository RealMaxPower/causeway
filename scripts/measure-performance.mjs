import { writeFile } from "node:fs/promises";
import { chromium, devices } from "@playwright/test";

const args = process.argv.slice(2);
const check = args.includes("--check");
const [target, output] = args.filter((arg) => arg !== "--check");
const origin = new URL(target ?? "http://localhost:3010").origin;

const profile = {
  width: 390,
  height: 844,
  latencyMs: 150,
  downloadBytesPerSecond: 200_000,
  uploadBytesPerSecond: 93_750,
  cpuSlowdown: 4,
  repetitions: 3,
};

// Cold JavaScript budgets use decoded bytes so the CDN's compression does
// not affect the result. Timing measurements are reported for comparison.
const budgets = {
  "/": 590_000,
  "/nodes/A3": 735_000,
  "/nodes/H9?l=2": 800_000,
  "/lab": 825_000,
};
const nodePath = "/nodes/A3";
const reply = {
  status: "grounded",
  text: "A loan creates a matching deposit. [Source: boe-money-creation-2014]",
  sources: [{
    id: "boe-money-creation-2014",
    label: "Bank of England (2014)",
    url: "https://www.bankofengland.co.uk/quarterly-bulletin/2014/q1/money-creation-in-the-modern-economy",
  }],
};

async function measureAction(page, name, action, ready) {
  await page.evaluate((name) => performance.mark(name), name);
  await action();
  await ready();
  return page.evaluate(async (name) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return Math.round(performance.measure(`${name}-ready`, name).duration);
  }, name);
}

async function paintMetrics(page) {
  return page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    // Flush queued entries that haven't reached the observer callbacks yet.
    for (const flush of window.performanceAudit.flush) flush();
    const nav = performance.getEntriesByType("navigation")[0];
    const fcp = performance.getEntriesByName("first-contentful-paint")[0];
    const resources = performance.getEntriesByType("resource")
      .map(({ name, encodedBodySize, decodedBodySize }) => ({
        path: new URL(name).pathname, encodedBodySize, decodedBodySize,
      }))
      .filter(({ path }) => path.startsWith("/_next/static/"));
    const shifts = window.performanceAudit.shifts;
    let first = -Infinity;
    let last = -Infinity;
    let current = 0;
    let cls = 0;
    for (const { startTime, value } of shifts) {
      if (startTime - last >= 1000 || startTime - first >= 5000) {
        first = startTime;
        current = 0;
      }
      last = startTime;
      current += value;
      cls = Math.max(cls, current);
    }
    return {
      ttfbMs: Math.round(nav.responseStart),
      fcpMs: fcp ? Math.round(fcp.startTime) : null,
      lcpMs: window.performanceAudit.lcp,
      cls: Number(cls.toFixed(4)),
      documentBytes: nav.encodedBodySize,
      resources,
    };
  });
}

async function collect(browser, path, inspectFonts) {
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    viewport: { width: profile.width, height: profile.height },
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  try {
    await context.route("**/*", (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/api/tutor" && request.method() === "POST") return route.fulfill({ json: reply });
      if (request.method() !== "GET" || url.pathname.startsWith("/_vercel/")) return route.abort();
      return route.continue();
    });
    await context.addInitScript(() => {
      const audit = { lcp: null, shifts: [], flush: [] };
      window.performanceAudit = audit;
      const consumers = {
        "largest-contentful-paint": (entries) => {
          for (const { startTime } of entries) audit.lcp = Math.round(startTime);
        },
        "layout-shift": (entries) => {
          for (const { hadRecentInput, startTime, value } of entries) {
            if (!hadRecentInput) audit.shifts.push({ startTime, value });
          }
        },
      };
      for (const [type, handle] of Object.entries(consumers)) {
        const observer = new PerformanceObserver((list) => handle(list.getEntries()));
        observer.observe({ type, buffered: true });
        audit.flush.push(() => handle(observer.takeRecords()));
      }
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Network.emulateNetworkConditionsByRule", {
      offline: false,
      matchedNetworkConditions: [{
        urlPattern: "",
        latency: profile.latencyMs,
        downloadThroughput: profile.downloadBytesPerSecond,
        uploadThroughput: profile.uploadBytesPerSecond,
      }],
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpuSlowdown });

    const response = await page.goto(new URL(path, origin).href, { waitUntil: "networkidle" });
    if (!response?.ok()) throw new Error(`Page failed to load (${response?.status()})`);
    const initial = await paintMetrics(page);

    let fonts;
    if (inspectFonts) {
      await cdp.send("DOM.enable");
      await cdp.send("CSS.enable");
      const { root } = await cdp.send("DOM.getDocument");
      fonts = {};
      for (const selector of ["main h1", "main p", "header button"]) {
        const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector });
        if (nodeId) {
          const { fonts: rendered } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
          fonts[selector] = rendered.map(({ familyName, isCustomFont, glyphCount }) => ({
            familyName, isCustomFont, glyphCount,
          }));
        }
      }
    }

    const phases = { initial };
    const interactions = {};
    if (path === "/") {
      const input = page.getByRole("combobox", { name: "Search nodes, tracks, pages" });
      interactions.searchOpenMs = await measureAction(page, "search-open",
        () => page.getByRole("button", { name: "Open search", exact: true }).tap(),
        () => page.waitForFunction(() => document.activeElement?.getAttribute("role") === "combobox"),
      );
      interactions.searchResultMs = await measureAction(page, "search-result",
        () => input.fill("how banks"),
        () => page.getByRole("option", { name: /How banks create money/i }).first().waitFor(),
      );
      phases.afterSearch = await paintMetrics(page);
      await input.fill("");
      interactions.searchWarmResultMs = await measureAction(page, "search-warm-result",
        () => input.fill("how banks"),
        () => page.getByRole("option", { name: /How banks create money/i }).first().waitFor(),
      );
    } else if (path === nodePath) {
      const log = page.getByRole("log", { name: "Tutor conversation" });
      interactions.tutorOpenMs = await measureAction(page, "tutor-open",
        () => page.getByRole("button", { name: "Open tutor", exact: true }).tap(),
        () => log.getByText(/Causeway's tutor/).waitFor(),
      );
      phases.afterTutorOpen = await paintMetrics(page);
      await page.getByRole("textbox", { name: "Question for the tutor" }).fill("What changes when a bank makes a loan?");
      interactions.tutorReplyMs = await measureAction(page, "tutor-reply",
        () => page.getByRole("button", { name: "Ask", exact: true }).tap(),
        async () => {
          await log.getByText(/A loan creates a matching deposit/).waitFor();
          interactions.tutorTextMs = await page.evaluate(() => Math.round(
            performance.measure("tutor-text-ready", "tutor-reply").duration,
          ));
          await log.getByRole("link", { name: "Bank of England (2014)", exact: true }).waitFor();
        },
      );
      phases.afterTutorReply = await paintMetrics(page);
    } else if (path === "/lab") {
      const slider = page.getByRole("slider", { name: "Money · Fed funds", exact: true });
      await slider.focus();
      const value = await slider.inputValue();
      interactions.labSliderMs = await measureAction(page, "lab-slider",
        () => slider.press("ArrowRight"),
        () => page.waitForFunction((previous) => (
          document.activeElement instanceof HTMLInputElement && document.activeElement.value !== previous
        ), value),
      );
    }
    return { phases, interactions, fonts };
  } finally {
    await context.close();
  }
}

function median(numbers) {
  return [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];
}

function resourceBytes({ resources }, pattern, field) {
  return resources.filter(({ path }) => pattern.test(path))
    .reduce((sum, resource) => sum + resource[field], 0);
}

function summary(runs) {
  const rows = runs.map(({ phases: { initial } }) => {
    return {
      ...Object.fromEntries(Object.entries(initial).filter(([name]) => name !== "resources")),
      jsBytes: resourceBytes(initial, /\.js$/, "decodedBodySize"),
      jsTransfer: resourceBytes(initial, /\.js$/, "encodedBodySize"),
      fontTransfer: resourceBytes(initial, /\.woff2$/, "encodedBodySize"),
      cssTransfer: resourceBytes(initial, /\.css$/, "encodedBodySize"),
    };
  });
  return Object.fromEntries(Object.keys({ ...rows[0], ...runs[0].interactions }).map((key) => {
    const values = runs.map((run, index) => rows[index][key] ?? run.interactions[key]).filter(Number.isFinite);
    return [key, values.length ? median(values) : null];
  }));
}

const browser = await chromium.launch();
try {
  const report = { origin, profile, chromium: browser.version(), routes: {} };
  const overBudget = [];
  for (const [path, budget] of Object.entries(budgets)) {
    const runs = [];
    for (let repetition = 0; repetition < profile.repetitions; repetition++) {
      runs.push(await collect(browser, path, repetition === 0));
    }
    const maxJsBytes = Math.max(...runs.map(({ phases: { initial } }) =>
      resourceBytes(initial, /\.js$/, "decodedBodySize"),
    ));
    report.routes[path] = { budget, maxJsBytes, median: summary(runs), runs };
    if (maxJsBytes > budget) overBudget.push(path);
    console.log(path, report.routes[path].median);
  }
  if (output) await writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
  if (check && overBudget.length) {
    console.error("Cold JavaScript exceeded budget for", overBudget.join(", "));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
