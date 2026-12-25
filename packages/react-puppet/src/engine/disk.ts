import {
  CHANGES_PATH,
  type DiskFile,
  FILE_PATH,
  type FoundImport,
  isLoopbackHost,
  type Plan,
  type PlanRequest,
  type SaveRequest,
  TOKEN_HEADER,
} from "../server/protocol.ts"

/** Its message comes from the file server and is meant to be shown. */
export class DiskError extends Error {
  readonly isConflict: boolean

  constructor(message: string, isConflict = false) {
    super(message)
    this.isConflict = isConflict
  }
}

function readAddress() {
  let address: string | undefined
  try {
    // Written out in full, since the bundler replaces exactly this.
    address = process.env.REACT_PUPPET_FILES
  } catch {
    // Without a bundler that does, there's no `process` either.
  }
  const [, port, token, root] = address?.match(/^(\d+):([\w-]+):(.+)$/) ?? []
  return port && isLoopbackHost(location.hostname)
    ? { url: `http://127.0.0.1:${port}`, token, root }
    : null
}

const server = readAddress()

/** False without `withReactPuppet` in the Next config. */
export const hasDisk = server !== null

/** What the paths of files are relative to, as a full path. */
export const diskRoot = server?.root ?? null

async function ask<T>(path: string, init?: RequestInit): Promise<T> {
  if (!server) throw new DiskError("There's no file server.")
  const response = await fetch(server.url + path, {
    ...init,
    headers: {
      ...(init?.body ? { "content-type": "application/json" } : {}),
      [TOKEN_HEADER]: server.token,
    },
  }).catch(() => {
    throw new DiskError("The dev server isn't answering.")
  })
  const reply = (await response.json()) as T & { error?: string }
  if (!response.ok) {
    throw new DiskError(
      reply.error ?? "The dev server refused.",
      response.status === 409
    )
  }
  return reply
}

export const readFromDisk = (file: string) =>
  ask<DiskFile>(`${FILE_PATH}?${new URLSearchParams({ file })}`)

/** The project's own file behind an import, or null when it's a library's. */
export const findOnDisk = (from: string, name: string) =>
  ask<FoundImport>(
    `${FILE_PATH}?${new URLSearchParams({ file: from, import: name })}`
  )
    .then(({ file }) => file ?? null)
    .catch(() => null)

export const saveToDisk = (save: SaveRequest) =>
  ask<Pick<DiskFile, "version">>(FILE_PATH, {
    method: "POST",
    body: JSON.stringify(save),
  })

/** Asks where changes have to go in the code. Doesn't write any. */
export const planOnDisk = (request: PlanRequest) =>
  ask<Plan>(CHANGES_PATH, { method: "POST", body: JSON.stringify(request) })
