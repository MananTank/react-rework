// Turns src into dist, file by file, so the editor stays a separate download.
import { execFileSync } from "node:child_process"
import { rmSync } from "node:fs"

const root = new URL("..", import.meta.url)
rmSync(new URL("dist", root), { recursive: true, force: true })
execFileSync("tsc", ["-p", "tsconfig.build.json"], {
  cwd: root,
  stdio: "inherit",
})
