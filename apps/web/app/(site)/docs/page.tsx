import type { Metadata } from "next"
import { Code, InlineCode } from "../code"
import { Highlighted } from "../highlight"
import { Install } from "../install"
import { Setup } from "../setup"
import { snippets } from "../snippets"
import { Notes, Problem, Section, Subheading, Table, Text } from "./docs"

export const metadata: Metadata = { title: "Docs" }

export default function Page() {
  return (
    <div className="flex flex-col gap-16 pt-14 min-[1120px]:pt-28">
      <Section
        id="start"
        text="Install it, then change two files. It needs Next.js 16 and React 19.2 or later."
      >
        <Install />
        <Subheading>Set up</Subheading>
        <Setup />
        <Text>
          Restart the dev server, and a round button shows up in the corner of
          your page. The first file adds the tool. The second one lets it open
          and save your files.
        </Text>
      </Section>

      <Section
        id="pick"
        text="Press the crosshair at the top of the panel. Click a blue outline to select an element or a red one to inspect its spacing. The dashed lines along the edges show what lines up."
      >
        <Notes
          notes={[
            [
              "Open menus and dialogs",
              "they stay open while you pick inside them, since the page never hears your clicks on the tool.",
            ],
            ["Changed your mind", "press Escape to stop picking."],
          ]}
        />
      </Section>

      <Section
        id="tree"
        text="Every component and element on the page, from the root down. Point at a row to outline it on the page, and click it to see its props and state below."
      >
        <Text>
          Server components are in it too, marked <em>server</em>. The three
          dots on a row open its menu.
        </Text>
        <Text>
          The copy button in the header copies the selected element, the
          components it’s in and their lines in your code. Paste it into a
          coding assistant to point at that element.
        </Text>
        <Text>
          Click a section’s title to fold it. Fold Tree to give the selected
          element more room.
        </Text>
        <Text>
          The panel is as high as its open sections, and each one scrolls what
          doesn’t fit. Drag any edge or corner to change how wide and how high
          it can get. Double-click an edge to go back to its usual size. A
          file’s window resizes the same way.
        </Text>
      </Section>

      <Section
        id="props"
        text="Each value gets a control that fits it: a slider for numbers, a switch for booleans, a color picker for colors, and a menu when your types list the options."
      >
        <Notes
          notes={[
            [
              "It sticks",
              "your value stays when the parent renders again, until you undo it or reload.",
            ],
            [
              "Options in a menu",
              "come from the types in the component’s own file. Types imported from another file aren’t followed.",
            ],
            [
              "Class components",
              "their props can change, but not their state.",
            ],
          ]}
        />
      </Section>

      <Section
        id="spacing"
        text="Use the crosshair to pick a gap, margin, padding or spacer. The tree selects the element responsible for the space. Its Spacing section below the tree has a slider for it."
      >
        <Text>
          Fainter outlines mark other spaces the same code controls. Drag a
          slider to update all of them together. Changes shows how many
          instances share the edit. For an auto margin or a growing spacer,
          switch between Auto and Fixed to try a pixel value.
        </Text>
        <Text>
          Click the same space again or press Escape to dismiss the Spacing
          section. The element stays selected in the tree.
        </Text>
        <Text>
          Save or undo your edits in Changes. Save updates matching Tailwind
          classes or sets a local style on the JSX element. It asks for
          confirmation if an edit also affects uses outside the preview. If the
          source can’t be edited, Copy CSS gives you the overrides.
        </Text>
      </Section>

      <Section
        id="force"
        text="The Force section holds a loading or error state open, so you can style it without breaking anything on purpose."
      >
        <Table
          head={["Option", "Needs", "What it does"]}
          rows={[
            [
              "Loading",
              "Suspense",
              "Shows the fallback of the nearest Suspense above",
            ],
            [
              "Error",
              "Error boundary",
              "Shows what the nearest error boundary above renders",
            ],
            [
              "Instances",
              "",
              "Shows the component up to 20 times, to see how a list holds up",
            ],
          ]}
        />
      </Section>

      <Section
        id="structure"
        text="Duplicate or delete anything in the tree from its row’s menu. Your code doesn’t change, only what’s on the page."
      >
        <Text>
          These are real copies. They mount, run their effects and keep their
          own state.
        </Text>
      </Section>

      <Section
        id="undo"
        text="The Changes section at the bottom lists everything you changed. Undo one, or all of them at once. Reloading the page also brings everything back."
      >
        <Text>
          Choose Copy Prompt to paste your pending changes into a coding
          assistant. It includes the affected components and source locations
          when available. Copying leaves your files and preview untouched.
        </Text>
        <Text>
          Files you saved are different: those edits are in your project. Undo
          them in the file, or with Git.
        </Text>
      </Section>

      <Section
        id="files"
        text="The Code section shows the selected element’s file, with its line marked. Edit it right there, and press Cmd+S or Ctrl+S to save it to disk."
      >
        <Text>
          Point at any code to outline everything it made on the page. For more
          room, open the file in a window with the button next to the section’s
          title, or choose View file in a row’s menu. Both show the same edits.
        </Text>
        <Text>
          Changes you make with the controls show up in the code right away,
          with a mark next to the number of each changed line. The file itself
          only changes once you save them in Changes.
        </Text>
        <Notes
          notes={[
            [
              "Several files",
              "each one gets its own window. Drag them around, or minimize them to a button.",
            ],
            [
              "Unsaved edits",
              "they move to a minimized window when you select an element from another file.",
            ],
            [
              "Edited somewhere else",
              "the window picks it up when you come back to the page. With unsaved edits of your own, you choose which to keep.",
            ],
            [
              "What it can reach",
              "existing JavaScript, TypeScript, CSS and Markdown files in your project. Never hidden files, node_modules or build folders.",
            ],
            [
              "Who can reach it",
              "only pages on your own computer that were served by your dev server.",
            ],
          ]}
        />
      </Section>

      <Section
        id="editor"
        text="Open in editor goes to the exact line in Cursor, VS Code, WebStorm, Windsurf or Zed. It asks which one the first time, and you can change it in the settings."
      >
        <Text>
          For any other editor, choose Custom and enter its link. It has to
          include <InlineCode>{"{path}"}</InlineCode>.
        </Text>
        <Code>
          <Highlighted {...snippets.link} />
        </Code>
      </Section>

      <Section id="keyboard" text="These work while the tree is focused.">
        <Table
          head={["Key", "Where", "What it does"]}
          rows={[
            ["↑ ↓", "Tree", "Goes to the row above or below"],
            ["← →", "Tree", "Folds or unfolds a row"],
            ["Delete", "Tree", "Deletes the selected component from the page"],
            ["Shift+F10", "Tree", "Opens the row’s menu"],
            ["Escape, then Tab", "Code section", "Leaves the code"],
            ["Escape", "Anywhere else in the tool", "Closes or minimizes it"],
          ]}
        />
      </Section>

      <Section
        id="production"
        text="Nothing ships. In a production build the import resolves to an empty file, and the Next.js wrapper returns your config as it was."
      >
        <Text>
          You don’t need to check <InlineCode>NODE_ENV</InlineCode> yourself.
        </Text>
      </Section>

      <Section
        id="troubleshooting"
        text="If something doesn’t work, start here."
      >
        <Problem title="There’s no button on the page">
          Make sure <InlineCode>instrumentation-client.ts</InlineCode> is next
          to your <InlineCode>app</InlineCode> folder, not inside it. Then
          restart the dev server.
        </Problem>
        <Problem title="Files are read-only">
          Add <InlineCode>withReactPuppet</InlineCode> to your Next.js config
          and restart the dev server. It only works when you open the page from{" "}
          <InlineCode>localhost</InlineCode>, not from another device.
        </Problem>
        <Problem title="Open in editor does nothing">
          Your browser asks before it opens an app. If you said no, allow it in
          the site’s settings. A custom link only works if your editor registers
          that kind of link.
        </Problem>
      </Section>
    </div>
  )
}
