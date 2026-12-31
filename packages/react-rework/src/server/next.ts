// Adapted from dialkit/next, MIT © 2026 Josh Puckett. See LICENSE-dialkit.
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"
import type { NextConfig } from "next"
import { startFileServer } from "./file-server.ts"
import { ENV_NAME } from "./protocol.ts"

type ConfigFunction = (
  phase: string,
  context: { defaultConfig: NextConfig }
) => NextConfig | Promise<NextConfig>

const STARTED = Symbol.for("react-rework.files")

/** Next also loads the config in its CLI and in short-lived helpers. */
const isDevServer = () =>
  process.env.NEXT_PRIVATE_WORKER === "1" ||
  /[\\/]start-server\.js$/.test(process.argv[1] ?? "")

/** Lets the file windows save, but only while `next dev` is running. */
export function withReactRework(
  config: NextConfig | ConfigFunction
): ConfigFunction {
  return async (phase, context) => {
    const base =
      typeof config === "function" ? await config(phase, context) : config
    if (phase !== "phase-development-server" || !isDevServer()) return base
    const files = await startOnce(base)
    return files ? { ...base, env: { ...base.env, [ENV_NAME]: files } } : base
  }
}

/** The config is loaded more than once in the same process. */
function startOnce(config: NextConfig) {
  const shared = globalThis as {
    [STARTED]?: Promise<string | null>
  }
  const app = process.cwd()
  const root = findRoot(app, config)
  shared[STARTED] ??= startFileServer({ app, root }).then(
    ({ port, token }) => {
      console.log(`[react-rework] file windows can save to ${root}`)
      return `${port}:${token}:${root}`
    },
    (error: unknown) => {
      console.warn("[react-rework] file windows are read-only:", error)
      return null
    }
  )
  return shared[STARTED]
}

/** The folder Next's source maps are relative to, found the way Next does. */
function findRoot(app: string, config: NextConfig) {
  const chosen = config.outputFileTracingRoot ?? config.turbopack?.root
  if (chosen) return path.resolve(app, chosen)
  let root = app
  try {
    const require = createRequire(path.join(app, "package.json"))
    const next = require("next/dist/lib/find-root") as {
      findRootDirAndLockFiles: (from: string) => { rootDir: string }
    }
    root = next.findRootDirAndLockFiles(app).rootDir
  } catch {
    // It's internal to Next, so it can move. Only monorepos need it.
  }
  // A lockfile left in the home folder shouldn't open up everything in it.
  const home = path.relative(root, os.homedir())
  return home.startsWith("..") || path.isAbsolute(home) ? root : app
}
