// Builds the site with drafts into a temporary folder and validates HTML and CSS with vnu.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import vnu from "vnu-jar";

const output = ".cache/validate-site";
const candidates = [
  process.env.JAVA_HOME && join(process.env.JAVA_HOME, "bin/java"),
  "/opt/homebrew/opt/openjdk/bin/java",
  "/usr/local/opt/openjdk/bin/java",
].filter(Boolean);
const java = candidates.find(existsSync) ?? "java";

const files = (dir, extension) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path, extension);
    return entry.name.endsWith(extension) ? [path] : [];
  });

rmSync(output, { recursive: true, force: true });
execFileSync("npx", ["eleventy", `--output=${output}`, "--quiet"], {
  stdio: "inherit",
  env: { ...process.env, INCLUDE_DRAFTS: "1" },
});

// Stylesheets with rules newer than vnu, each with the only errors forgiven in it: the names vnu does not know yet.
// Every other error in them still fails. Drop a name once vnu learns it.
const newer = {
  "scroll.css": ["@property", "animation-timeline", "animation-range", "view-timeline", "timeline-scope"],
};

const html = files(output, ".html");
const css = files(output, ".css");
const strict = css.filter((path) => !(basename(path) in newer));
const lenient = css.filter((path) => basename(path) in newer);
const runs = [
  ["--errors-only", "--format", "text", ...html],
  ["--css", "--errors-only", "--format", "text", ...strict],
];

let failed = false;
for (const args of runs) {
  const result = spawnSync(java, ["-jar", vnu, ...args], { encoding: "utf8" });
  const report = `${result.stdout}${result.stderr}`.trim();
  if (result.error || result.status !== 0) {
    failed = true;
    console.error(report || result.error?.message);
  }
}

let forgiven = 0;
for (const path of lenient) {
  const result = spawnSync(java, ["-jar", vnu, "--css", "--errors-only", "--format", "json", path], { encoding: "utf8" });
  if (result.error) {
    failed = true;
    console.error(result.error.message);
    continue;
  }
  const names = newer[basename(path)];
  const unknown = (text) => names.some((name) => text.includes(`“${name}”`));
  const { messages = [] } = JSON.parse(result.stderr || result.stdout || "{}");
  for (const message of messages) {
    if (message.type === "error" && unknown(message.message)) {
      forgiven += 1;
      continue;
    }
    failed = true;
    console.error(`${path}:${message.lastLine ?? "?"}: ${message.message}`);
  }
}

if (failed) process.exit(1);
console.log(
  `vnu: ${html.length} HTML and ${css.length} CSS files without errors` +
    (forgiven ? ` (${forgiven} forgiven in ${lenient.map((path) => basename(path)).join(", ")}: rules vnu does not know yet).` : "."),
);
