// Adapted from DialKit's source writer, MIT © 2026 Josh Puckett.
// See LICENSE-dialkit.
import { randomBytes, timingSafeEqual } from "node:crypto"
import fs from "node:fs"
import http, { type IncomingMessage, type ServerResponse } from "node:http"
import type { AddressInfo } from "node:net"
import path from "node:path"
import { findImport } from "./find-import.ts"
import {
  FileError,
  listCode,
  readProjectFile,
  saveProjectFile,
} from "./project-files.ts"
import {
  CHANGES_PATH,
  type DiskFile,
  FILE_PATH,
  type FoundImport,
  isLoopbackHost,
  type PlanRequest,
  type SaveRequest,
  TOKEN_HEADER,
} from "./protocol.ts"

type Address = { port: number; token: string }

const MAX_BODY = 5_000_000
const RETRIES = 10
const RETRY_MS = 150

/**
 * Reads and writes the project's source files for the page. Every request has
 * to pass all of these, so no other computer or website can use it:
 * it only listens on this computer, `Host` has to name it, `Origin` has to be
 * a local page, and the page has to know the token.
 */
async function listen(root: string, { port, token }: Address): Promise<number> {
  const server = http.createServer((request, response) => {
    void answer(request, response).catch((error: unknown) => {
      const isExpected = error instanceof FileError
      if (!isExpected) console.error("[react-puppet]", error)
      send(response, isExpected ? error.status : 500, {
        error: isExpected ? error.message : "The file couldn't be saved.",
      })
    })
  })

  const answer = async (request: IncomingMessage, response: ServerResponse) => {
    const { port: ownPort } = server.address() as AddressInfo
    const url = new URL(request.url ?? "/", `http://127.0.0.1:${ownPort}`)
    const origin = localOrigin(request.headers.origin)
    // Another website could point its own domain at this address.
    if (request.headers.host !== url.host || !origin) {
      throw new FileError(403, "Not allowed.")
    }
    response.setHeader("access-control-allow-origin", origin)
    response.setHeader("vary", "origin")
    const isPlan = url.pathname === CHANGES_PATH
    if (!isPlan && url.pathname !== FILE_PATH) {
      throw new FileError(404, "Not found.")
    }

    if (request.method === "OPTIONS") {
      response.setHeader("access-control-allow-methods", "GET, POST")
      response.setHeader(
        "access-control-allow-headers",
        `content-type, ${TOKEN_HEADER}`
      )
      // Chrome asks before a page may reach a server on the local network.
      response.setHeader("access-control-allow-private-network", "true")
      response.writeHead(204).end()
      return
    }
    if (!isSame(request.headers[TOKEN_HEADER], token)) {
      throw new FileError(403, "Reload the page to edit files again.")
    }

    if (isPlan && request.method === "POST") {
      // Load the parser on the first preview or save.
      const { planChanges } = await import("./changes/plan.ts")
      const plan = planChanges(parsePlan(await readBody(request)), {
        read: (file) => readProjectFile(root, file),
        find: (importer, specifier) => findImport(root, importer, specifier),
        list: () => listCode(root),
      })
      send(response, 200, plan)
    } else if (isPlan) {
      throw new FileError(405, "Not allowed.")
    } else if (request.method === "GET") {
      const file = url.searchParams.get("file") ?? ""
      const name = url.searchParams.get("import")
      const found: DiskFile | FoundImport = name
        ? { file: findImport(root, file, name) }
        : readProjectFile(root, file)
      send(response, 200, found)
    } else if (request.method === "POST") {
      const body = parseSave(await readBody(request))
      send(response, 200, saveProjectFile(root, body))
      console.log(`[react-puppet] saved ${body.file}`)
    } else {
      throw new FileError(405, "Not allowed.")
    }
  }

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject)
    server.listen(port, "127.0.0.1", resolve)
  })
  // It lives as long as the dev server, and never keeps that alive itself.
  server.unref()
  return (server.address() as AddressInfo).port
}

function send(response: ServerResponse, status: number, body: object) {
  response.writeHead(status, {
    "cache-control": "no-store",
    "content-type": "application/json",
  })
  response.end(JSON.stringify(body))
}

function localOrigin(origin: string | undefined) {
  if (!origin || !URL.canParse(origin)) return null
  const url = new URL(origin)
  return url.origin === origin && isLoopbackHost(url.hostname) ? origin : null
}

function isSame(sent: string | string[] | undefined, token: string) {
  if (typeof sent !== "string") return false
  const [a, b] = [Buffer.from(sent), Buffer.from(token)]
  return a.length === b.length && timingSafeEqual(a, b)
}

async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > MAX_BODY) throw new FileError(413, "This file is too large.")
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString("utf8")
}

/** Anything that isn't JSON is reported like any other wrong shape. */
function parse<T>(body: string): Partial<T> {
  try {
    return (JSON.parse(body) as Partial<T> | null) ?? {}
  } catch {
    return {}
  }
}

function parsePlan(body: string): PlanRequest {
  const { changes, locked, confirmed, preview } = parse<PlanRequest>(body)
  if (
    !Array.isArray(changes) ||
    typeof locked !== "object" ||
    !Array.isArray(confirmed) ||
    (preview !== undefined && !Array.isArray(preview))
  ) {
    throw new FileError(400, "Not a valid list of changes.")
  }
  return { changes, locked, confirmed, preview }
}

function parseSave(body: string): SaveRequest {
  const { file, text, version } = parse<SaveRequest>(body)
  if (
    typeof file !== "string" ||
    typeof text !== "string" ||
    typeof version !== "string"
  ) {
    throw new FileError(400, "Not a valid save.")
  }
  return { file, text, version }
}

/**
 * Comes back on the same port with the same token after a restart, so a page
 * that's still open keeps working.
 */
export async function startFileServer({
  app,
  root,
}: {
  app: string
  root: string
}): Promise<Address> {
  const saved = readAddress(app)
  const token = saved?.token ?? randomBytes(24).toString("base64url")
  // A dev server that restarts can overlap with the old one for a moment.
  for (let i = 0; saved && i < RETRIES; i++) {
    try {
      await listen(root, saved)
      return saved
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE") throw error
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
    }
  }
  const address = { port: await listen(root, { port: 0, token }), token }
  saveAddress(app, address)
  return address
}

/** Kept per app, since a monorepo can run several at once. */
const addressFile = (app: string) =>
  path.join(app, "node_modules/.cache/react-puppet/address.json")

function readAddress(app: string): Address | null {
  try {
    const saved = JSON.parse(
      fs.readFileSync(addressFile(app), "utf8")
    ) as Partial<Address> | null
    if (
      Number.isInteger(saved?.port) &&
      /^[\w-]{32}$/.test(saved?.token ?? "")
    ) {
      return saved as Address
    }
  } catch {
    // The first start, or the cache was cleared.
  }
  return null
}

function saveAddress(app: string, address: Address) {
  try {
    fs.mkdirSync(path.dirname(addressFile(app)), { recursive: true })
    fs.writeFileSync(addressFile(app), JSON.stringify(address), {
      mode: 0o600,
    })
  } catch {
    // It only means a new address after the next restart.
  }
}
