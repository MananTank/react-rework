# React Puppet

Pick anything on your page and change its props, state and code while you look at it. It runs inside your Next.js app, only during development.

## Install

> [!NOTE]
> The package isn't on npm yet, so this doesn't work until its first release.

```bash
npm i -D react-puppet
```

It needs Next.js 16 and React 19.2, or later.

## Set up

Import it in `instrumentation-client.ts`, next to your `app` folder:

```ts
import "react-puppet"
```

Then wrap your config in `next.config.ts`, which lets the tool open and save your files:

```ts
import { withReactPuppet } from "react-puppet/next"

export default withReactPuppet({
  // your Next.js config
})
```

Restart the dev server, and a round button shows up in the corner of your page. Nothing ships in a production build.

## What it does

| Tab or action   | What it's for                                                        |
| --------------- | -------------------------------------------------------------------- |
| Tree            | Every component and element on the page, server components included  |
| Spacing         | Finds and adjusts the CSS behind a gap or a line of text             |
| Props and State | A control for each value, and the page follows right away            |
| Force           | Holds a loading or error state open, or repeats a component          |
| Changes         | Undoes changes, or saves them into your code. Shared code asks first |
| View file       | Edits a component's file on the page, and saves it with Cmd+S        |
| Highlight       | In a file's tab, hovering code outlines and shows what it made       |
| Cmd+click       | In a file's tab, opens the file that defines the component           |
| Open in editor  | Goes to the exact line in Cursor, VS Code, WebStorm, Windsurf or Zed |

### Inspect spacing

Choose **Spacing** at the top of the panel. Hover over a gap or text, then click or tap to pin it. Drag a slider to try a new value. Click the same space again or press Escape to unpin it.

**Save** in Spacing writes just your spacing edits. It updates matching Tailwind utilities or writes local JSX styles, leaving shared stylesheets alone. **Changes** shows the files and asks before changing shared code. You can also save all edits there, undo them, or use **Copy CSS** to copy the overrides.

### Saving files

`withReactPuppet` starts a small server next to `next dev`. It only listens on your own computer, and only answers pages from your dev server. It reads and writes existing JavaScript, TypeScript, CSS and Markdown files in your project, and refuses hidden files, `node_modules` and build folders.

## Development

```bash
pnpm install
pnpm dev        # the website
pnpm playground # a case for everything the tool handles
```

| Folder                             | What's in it                                                   |
| ---------------------------------- | -------------------------------------------------------------- |
| `packages/react-puppet/src/engine` | Reading and changing React's tree, source files and the editor |
| `packages/react-puppet/src/ui`     | The button, the panel and the file tabs                        |
| `packages/react-puppet/src/server` | The Next.js wrapper and the server that saves files            |
| `apps/web`                         | The website                                                    |
| `apps/playground`                  | The test app. Every case says what to try                      |

The website and the playground use the package's source, so changes show up right away. `pnpm build` makes what gets published.

## Credits

[bippy](https://github.com/aidenybai/bippy) reaches into React. The controls and the way files are saved are adapted from [DialKit](https://www.dialkit.dev), MIT © 2026 Josh Puckett.
