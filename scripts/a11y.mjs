// Builds the site with drafts and runs axe on every page in headless Chrome, at three widths, in the light and dark schemes.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize, relative, sep } from "node:path";

const output = ".cache/a11y-site";
const WIDTHS = [[1440, 900, false], [768, 1024, false], [390, 844, true]];
const SCHEMES = [["light", "chiaro"], ["dark", "scuro"]];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml",
  ".avif": "image/avif", ".webp": "image/webp", ".jpeg": "image/jpeg", ".jpg": "image/jpeg", ".woff2": "font/woff2",
  ".ico": "image/x-icon", ".xml": "application/xml",
};
const chromePath = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((path) => path && existsSync(path));
if (!chromePath) {
  console.error("Chrome non trovato: imposta CHROME_PATH.");
  process.exit(2);
}

// axe cannot judge text placed above a drawing or photo, so this checks every text node directly:
// it must sit on an opaque color, and inside a cover that color must belong to a text block.
const TEXT_CHECK = `(() => {
  // Colors come as rgb(0-255) or, when mixed with color-mix(), as color(srgb 0-1).
  const parse = (value) => {
    const n = value.match(/[\\d.]+/g).map(Number);
    const scale = value.startsWith("color(srgb") ? 255 : 1;
    return { rgb: n.slice(0, 3).map((v) => v * scale), alpha: n.length > 3 ? n[3] : 1 };
  };
  const lum = (rgb) => {
    const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  const failures = [];
  let checked = 0;
  for (let node; (node = walker.nextNode()); ) {
    const el = node.parentElement;
    if (!node.data.trim() || seen.has(el) || el.closest("svg, script, style, noscript, .visually-hidden")) continue;
    seen.add(el);
    const style = getComputedStyle(el);
    if (style.visibility !== "visible" || !el.getClientRects().length) continue;
    checked++;
    const label = el.tagName.toLowerCase() + (el.className ? "." + el.className : "") + ' "' + node.data.trim().slice(0, 30) + '"';
    let holder = el;
    while (holder && parse(getComputedStyle(holder).backgroundColor).alpha < 1) holder = holder.parentElement;
    const cover = el.closest(".cover");
    if (!holder || (cover && holder === cover && cover.querySelector(":scope > svg, :scope > img, :scope > picture"))) {
      failures.push(label + ": testo senza fondo pieno");
      continue;
    }
    const size = parseFloat(style.fontSize);
    const need = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
    const value = ratio(parse(style.color).rgb, parse(getComputedStyle(holder).backgroundColor).rgb);
    if (value < need) failures.push(label + ": contrasto " + value.toFixed(2) + ", serve " + need);
  }
  return JSON.stringify({ checked, failures });
})()`;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const pagesIn = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return pagesIn(path);
    return entry.name === "index.html" || entry.name === "404.html" ? [path] : [];
  });

rmSync(output, { recursive: true, force: true });
execFileSync("npx", ["eleventy", `--output=${output}`, "--quiet"], {
  stdio: ["ignore", "ignore", "inherit"],
  env: { ...process.env, INCLUDE_DRAFTS: "1" },
});
const urls = pagesIn(output)
  .map((file) => `/${relative(output, file).split(sep).join("/").replace(/index\.html$/, "")}`)
  .sort();

const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://local").pathname));
  const file = join(output, path.endsWith("/") ? `${path}index.html` : path);
  if (!file.startsWith(output) || !existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  response.end(readFileSync(file));
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}`;

const profile = mkdtempSync(join(tmpdir(), "a11y-chrome-"));
const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", "--hide-scrollbars", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
let exitCode = 0;
try {
  const port = await new Promise((done, fail) => {
    let log = "";
    chrome.stderr.on("data", (chunk) => {
      log += chunk;
      const match = log.match(/ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (match) done(match[1]);
    });
    setTimeout(() => fail(new Error("Chrome non risponde.")), 15000);
  });
  let target;
  for (let attempt = 0; attempt < 40 && !target; attempt++) {
    await wait(100);
    target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((item) => item.type === "page");
  }
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done) => (socket.onopen = done));
  let id = 0;
  const pending = new Map();
  let loaded = () => {};
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Page.loadEventFired") loaded();
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  };
  const send = (method, params = {}) =>
    new Promise((done) => {
      pending.set(++id, done);
      socket.send(JSON.stringify({ id, method, params }));
    });
  const axeSource = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
  await send("Page.enable");
  await send("Runtime.enable");

  const violations = new Map();
  const review = new Map();
  const textFailures = new Set();
  let textChecked = 0;
  const note = (store, url, where, scheme, rule) => {
    const entry = store.get(rule.id) ?? { help: rule.help, impact: rule.impact, pages: new Set(), schemes: new Set(), examples: new Set(), nodes: 0 };
    entry.pages.add(url);
    entry.schemes.add(scheme);
    entry.nodes += rule.nodes.length;
    for (const node of rule.nodes.slice(0, 2)) if (entry.examples.size < 3) entry.examples.add(`${url} ${where}: ${node.target.join(" ")}`);
    store.set(rule.id, entry);
  };
  for (const [scheme, schemeName] of SCHEMES) {
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
    for (const [width, height, mobile] of WIDTHS) {
      await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
      const where = `@${width} [${schemeName}]`;
      for (const url of urls) {
        const ready = new Promise((done) => (loaded = done));
        await send("Page.navigate", { url: base + url });
        await Promise.race([ready, wait(5000)]);
        await send("Runtime.evaluate", { expression: axeSource });
        const expression = `axe.run(document, { runOnly: { type: "tag", values: ${JSON.stringify(TAGS)} }, resultTypes: ["violations", "incomplete"] }).then((r) => JSON.stringify({ violations: r.violations, incomplete: r.incomplete }))`;
        const { result } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
        if (result.exceptionDetails) throw new Error(`${url}: ${result.exceptionDetails.exception?.description}`);
        const found = JSON.parse(result.result.value);
        for (const rule of found.violations) note(violations, url, where, schemeName, rule);
        for (const rule of found.incomplete) {
          // These contrast cases are the ones TEXT_CHECK measures directly.
          // elmPartiallyObscured: text clipped by a scrolling region (a wide table); shortTextContent: a single character,
          // such as a figure in a table cell. TEXT_CHECK still measures both.
          const nodes = rule.id !== "color-contrast" ? rule.nodes : rule.nodes.filter((node) => !["bgOverlap", "nonBmp", "elmPartiallyObscured", "shortTextContent"].includes(node.any[0]?.data?.messageKey));
          if (nodes.length) note(review, url, where, schemeName, { ...rule, nodes });
        }
        const text = await send("Runtime.evaluate", { expression: TEXT_CHECK, returnByValue: true });
        if (text.result.exceptionDetails) throw new Error(`${url}: controllo del testo non riuscito`);
        const measured = JSON.parse(text.result.result.value);
        textChecked += measured.checked;
        for (const failure of measured.failures) textFailures.add(`${url} ${where}: ${failure}`);
      }
    }
  }
  socket.close();

  const print = (title, store) => {
    console.log(`\n${title}: ${store.size}`);
    for (const [rule, entry] of store) {
      console.log(`- ${rule} [${entry.impact ?? "n/d"}] ${entry.help}: ${entry.nodes} elementi, ${entry.pages.size} pagine, schema ${[...entry.schemes].join(" e ")}`);
      for (const example of entry.examples) console.log(`    ${example}`);
    }
  };
  print("Da verificare a mano", review);
  print("Errori", violations);
  console.log(`\nContrasto del testo: ${textChecked} elementi, ${textFailures.size} errori`);
  for (const failure of [...textFailures].slice(0, 20)) console.log(`- ${failure}`);
  console.log(`\naxe: ${urls.length} pagine a ${WIDTHS.length} larghezze, schema ${SCHEMES.map(([, name]) => name).join(" e ")}.`);
  if (violations.size || textFailures.size) exitCode = 1;
} finally {
  chrome.kill();
  server.close();
  await wait(200);
  rmSync(profile, { recursive: true, force: true });
}
process.exit(exitCode);
