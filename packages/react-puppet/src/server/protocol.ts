// What the file server and the page agree on. Imports nothing, so both can use it.

/**
 * Holds "<port>:<token>:<root>". `withReactPuppet` has Next inline it into the
 * page. The root is what every file's path is relative to. In a monorepo that's
 * the folder around all the packages.
 */
export const ENV_NAME = "REACT_PUPPET_FILES"
export const TOKEN_HEADER = "x-react-puppet-token"
export const FILE_PATH = "/file"

export type DiskFile = { text: string; version: string }
/** Without a file, the import leads to a library. */
export type FoundImport = { file: string | null }
export type SaveRequest = { file: string; text: string; version: string }

export function isLoopbackHost(hostname: string) {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "[::1]" ||
    /^127(?:\.\d{1,3}){3}$/.test(hostname)
  )
}
