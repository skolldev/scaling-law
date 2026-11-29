/**
 * Validates content files. CI runs this on every push.
 *
 *   pnpm validate-data                 base data in data/
 *   pnpm validate-data --mod path/to/mod   base data plus a mod folder
 *
 * Errors print as file:line:col so editors and CI annotate them.
 */
import { formatIssue, loadContent } from "@scaling-law/sim";
import { arg, dataDir, parseArgs, readContentDirs, userPath } from "./repo.js";

const args = parseArgs(process.argv.slice(2));
const dirs = [dataDir, ...(args.get("mod") ?? []).map(userPath)];
const files = readContentDirs(dirs);
const result = loadContent(files);

if (!result.ok) {
  for (const issue of result.issues) {
    const line = formatIssue(issue);
    console.error(line);
    if (process.env.GITHUB_ACTIONS && issue.line !== undefined) {
      console.error(`::error file=${issue.file},line=${issue.line}::${issue.field ?? ""} ${issue.message}`);
    }
  }
  console.error(`\n${result.issues.length} problem(s) in ${files.length} file(s).`);
  process.exit(1);
}

const c = result.content;
if (arg(args, "quiet") !== "true") {
  console.log(
    `Content OK: ${files.length} files, ${c.techniques.length} techniques, ${c.chips.length} chips, ` +
      `${c.capabilities.length} capabilities, ${c.dataSources.length} data sources, ${c.traits.length} traits, ` +
      `${c.rivals.length} rivals, ${c.eras.length} eras, ${c.names.first.length}+${c.names.last.length} names.`,
  );
}
