import { Fragment } from "react"
import { codeToTokens } from "shiki"
import type { Snippet } from "./snippets"

// The theme is made for white. These keep its hues, but are dark enough to read
// on the gray behind the code.
const darker = {
  "#999999": "#6b6b6b",
  "#b07d48": "#8a5d2c",
  "#b56959": "#a35343",
  "#b5695977": "#a35343",
  "#ab5959": "#a65252",
  "#59873a": "#48702d",
  "#998418": "#776610",
}

/** Code with its colors. */
export async function Highlighted({ code, lang }: Snippet) {
  const { tokens, fg } = await codeToTokens(code, {
    lang,
    theme: "vitesse-light",
    colorReplacements: darker,
  })
  return tokens.map((line, row) => (
    <Fragment key={row}>
      {row > 0 && "\n"}
      {line.map(({ content, color }, index) =>
        color === fg || !content.trim() ? (
          <Fragment key={index}>{content}</Fragment>
        ) : (
          <span key={index} style={{ color }}>
            {content}
          </span>
        )
      )}
    </Fragment>
  ))
}
