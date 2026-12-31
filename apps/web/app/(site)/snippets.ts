import type { BundledLanguage } from "shiki"

export type Snippet = { code: string; lang: BundledLanguage }

/** Every example on the site. */
export const snippets = {
  client: {
    lang: "ts",
    code: 'import "react-rework";',
  },
  config: {
    lang: "ts",
    code: `import { withReactRework } from "react-rework/next";

export default withReactRework({
  // your Next.js config
});`,
  },
  link: {
    lang: "bash",
    code: "zed://file{path}:{line}:{column}",
  },
} satisfies Record<string, Snippet>
