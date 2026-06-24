const fs = require("fs");
const path = require("path");

const workspaceRoot = process.cwd();

["package-lock.json", "yarn.lock"].forEach((lockFile) => {
  const candidatePath = path.join(workspaceRoot, lockFile);
  if (fs.existsSync(candidatePath)) {
    fs.rmSync(candidatePath);
  }
});

const userAgent = process.env.npm_config_user_agent ?? "";

if (!userAgent.startsWith("pnpm/")) {
  console.error("Use pnpm instead");
  process.exit(1);
}
