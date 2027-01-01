import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const dir = "security-audit";
mkdirSync(dir, { recursive: true });
let unavailable = false;
let severeFindings = false;

// Preserve evidence and fail on new high/critical findings in either scope.
// Never auto-upgrade a dependency from CI.
for (const [label, args] of [["production", ["--omit=dev"]], ["all", []]]) {
  const result = spawnSync("npm", ["audit", "--json", ...args], {
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
    timeout: 120_000,
  });
  let report;
  try {
    report = JSON.parse(result.stdout || "");
  } catch {
    console.error(label + ": npm audit did not return a JSON report.");
    unavailable = true;
    continue;
  }
  writeFileSync(dir + "/" + label + ".json", JSON.stringify(report, null, 2) + "\n");
  if (result.error || !report.metadata?.vulnerabilities || report.error || !report.vulnerabilities) {
    console.error(label + ": dependency audit unavailable.");
    unavailable = true;
    continue;
  }

  const counts = report.metadata.vulnerabilities;
  console.log(label + " vulnerabilities: " + JSON.stringify(counts));
  for (const [name, item] of Object.entries(report.vulnerabilities)) {
    if (!["critical", "high"].includes(item.severity)) continue;
    const advisories = item.via.filter(entry => typeof entry === "object").map(entry => ({
      title: entry.title, url: entry.url, severity: entry.severity,
    }));
    console.log(JSON.stringify({
      scope: label, name, severity: item.severity, direct: item.isDirect,
      range: item.range, fix: item.fixAvailable, advisories,
    }));
  }
  if (counts.high || counts.critical) {
    severeFindings = true;
    console.error("::error::" + label + " audit reports high/critical findings; review security-audit artifacts before release.");
  }
}
if (unavailable || severeFindings) process.exitCode = 1;
