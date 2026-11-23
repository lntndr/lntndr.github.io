// Builds the site with drafts into a temporary folder and validates HTML and CSS with vnu.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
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

const html = files(output, ".html");
const css = files(output, ".css");
const runs = [
  ["--errors-only", "--format", "text", ...html],
  ["--css", "--errors-only", "--format", "text", ...css],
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

if (failed) process.exit(1);
console.log(`vnu: ${html.length} HTML and ${css.length} CSS files without errors.`);
