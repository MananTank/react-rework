import type { BundledLanguage } from "shiki"

export type Snippet = { code: string; lang: BundledLanguage }

/** Every example on the site. */
export const snippets = {
  client: {
    lang: "ts",
    code: 'import "react-puppet";',
  },
  config: {
    lang: "ts",
    code: `import { withReactPuppet } from "react-puppet/next";

export default withReactPuppet({
  // your Next.js config
});`,
  },
  link: {
    lang: "bash",
    code: "zed://file{path}:{line}:{column}",
  },
} satisfies Record<string, Snippet>
