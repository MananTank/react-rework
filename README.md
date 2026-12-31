# React Rework

Pick anything on your page and change its props, state and code while you look at it. It runs inside your Next.js app, only during development.

## Install

```bash
npm i -D react-rework
```

It needs Next.js 16 and React 19.2, or later.

## Set up

Import it in `instrumentation-client.ts`, next to your `app` folder:

```ts
import "react-rework"
```

Then wrap your config in `next.config.ts`, which lets the tool open and save your files:

```ts
import { withReactRework } from "react-rework/next"

export default withReactRework({
  // your Next.js config
})
```

Restart the dev server, and a round button shows up in the corner of your page. Nothing ships in a production build.

## What it does

| Section or action | What it's for                                                        |
| ----------------- | -------------------------------------------------------------------- |
| Tree              | Every component and element on the page, server components included  |
| Spacing           | Finds and adjusts gaps, margins, padding and spacers                 |
| Props and State   | A control for each value, and the page follows right away            |
| Force             | Holds a loading or error state open, or repeats a component          |
| Code              | Edits the element's file next to it, and saves it with Cmd+S         |
| Changes           | Undo edits, save them to your code, or use Copy Prompt               |
| Copy              | Copies the selected element and where it is in your code             |
| View file         | Opens that file in a larger window, with the same edits              |
| Highlight         | Hovering code outlines and shows what it made on the page            |
| Cmd+click         | In code, opens the file that defines the component                   |
| Open in editor    | Goes to the exact line in Cursor, VS Code, WebStorm, Windsurf or Zed |

The panel has two levels. **Tree** and **Changes** are about the whole page. The header names the element you selected, and between those two are its own **Spacing**, **Props**, **State**, **Force** and **Code** sections. Click a title to fold its section. The panel is as high as its open sections, and each one scrolls what doesn't fit. Drag an edge or a corner to change how wide and how high it can get, and double-click it to go back.

### Inspect spacing

Use the **crosshair** to pick an element or a space. Elements are outlined in blue and spaces in red, with dashed lines along their edges to see what lines up. Click or tap a red area to select the element responsible for the space in the tree. Drag a slider in the element's **Spacing** section to try a new value. Click the same space again or press Escape to dismiss it.

Fainter outlines mark other spaces affected by the same edit. For example, changing the padding of one button in a list updates every button made by that JSX. **Changes** shows how many. One undo restores the whole group.

**Code** shows your edits right away, the way **Save** would write them, and marks each changed line next to its number. The file itself only changes once you save.

Save, undo or copy your edits in **Changes**. **Save** updates matching Tailwind utilities or writes local JSX styles, leaving shared stylesheets alone. It asks for confirmation if a spacing edit also reaches code outside the preview. **Copy CSS** copies the overrides.

### Saving files

`withReactRework` starts a small server next to `next dev`. It only listens on your own computer, and only answers pages from your dev server. It reads and writes existing JavaScript, TypeScript, CSS and Markdown files in your project, and refuses hidden files, `node_modules` and build folders.

## Development

```bash
pnpm install
pnpm dev        # the website
pnpm playground # a case for everything the tool handles
```

| Folder                             | What's in it                                                   |
| ---------------------------------- | -------------------------------------------------------------- |
| `packages/react-rework/src/engine` | Reading and changing React's tree, source files and the editor |
| `packages/react-rework/src/ui`     | The button, the panel and the file tabs                        |
| `packages/react-rework/src/server` | The Next.js wrapper and the server that saves files            |
| `apps/web`                         | The website                                                    |
| `apps/playground`                  | The test app. Every case says what to try                      |

The website and the playground use the package's source, so changes show up right away. `pnpm build` makes what gets published.

## Credits

[bippy](https://github.com/aidenybai/bippy) reaches into React. The controls and the way files are saved are adapted from [DialKit](https://www.dialkit.dev), MIT © 2026 Josh Puckett.

### Releasing

Run `pnpm changeset` in any PR that changes the package, and commit the file it adds. Once that's merged, GitHub opens a **Version Packages** PR, which collects the changesets into a new version and the changelog. Merging that one publishes to npm.
