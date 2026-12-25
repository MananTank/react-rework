import { Suspense } from "react"
import { CrashCase, SuspenseCase } from "./boundaries"
import { Case, Section } from "./case"
import { DialogCase, MenuCase, PortalCase, TooltipCase } from "./layers"
import { PropTypesCase, SharedButtonCase, UntypedCase } from "./props"
import { Quote, SlowQuote } from "./server"
import { CustomHookCase, FormCase, ReducerCase, StateCase } from "./state"
import { DeepCase, LongListCase, ShortcutCase, TickerCase } from "./stress"
import { ListCase, MountCase, RefCase, SvgCase } from "./structure"
import {
  ClassCase,
  ContextCase,
  FragmentCase,
  LazyCase,
  LibraryCase,
  MemoCase,
} from "./wrappers"

export default function Page() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-16 px-6 py-20 text-sm">
      <header>
        <h1 className="text-xl font-medium">React Puppet playground asasdfdsf</h1>
        <p className="mt-1 text-muted-foreground">
          Each case says what to try with the tool.
        </p>
      </header>

      <Section title="Props">
        <Case title="Every kind of value" todo="Edit each prop of Specimen.">
          <PropTypesCase />
        </Case>
        <Case
          title="Shared button"
          todo="The tree has two Buttons. The outer one has variant, size and loading."
        >
          <SharedButtonCase />
        </Case>
        <Case
          title="No types to read"
          todo="Props of Untyped are guessed from their values alone."
        >
          <UntypedCase />
        </Case>
      </Section>

      <Section title="State">
        <Case title="Plain state" todo="Edit every state of Player.">
          <StateCase />
        </Case>
        <Case
          title="State in a custom hook"
          todo="Turn on isOn of Disclosure. Its text should show."
        >
          <CustomHookCase />
        </Case>
        <Case
          title="Reducer"
          todo="Change the count of Cart, then press Add. It continues from there."
        >
          <ReducerCase />
        </Case>
        <Case
          title="Validation"
          todo="Set status of SignUp to each step, without filling in the form."
        >
          <FormCase />
        </Case>
      </Section>

      <Section title="Boundaries">
        <Case
          title="Suspense"
          todo="Force Loading. The inner boundary falls back, not the outer one."
        >
          <SuspenseCase />
        </Case>
        <Case
          title="Error boundary"
          todo="Force Error on Fragile, then take it back. Crash is a real error."
        >
          <CrashCase />
        </Case>
        <Case
          title="Async server component"
          todo="Reload, and SlowQuote joins the tree after about two seconds."
        >
          <Suspense fallback={<p>Loading the quote…</p>}>
            <SlowQuote />
          </Suspense>
        </Case>
      </Section>

      <Section title="Structure">
        <Case
          title="Keyed list"
          todo="Duplicate and delete a Track. The others keep their likes."
        >
          <ListCase />
        </Case>
        <Case
          title="Real unmount"
          todo="Delete or duplicate a Resident. The count should follow."
        >
          <MountCase />
        </Case>
        <Case
          title="Refs"
          todo="Duplicate Field, then press Focus. The first one gets it."
        >
          <RefCase />
        </Case>
        <Case title="SVG" todo="Pick a single bar, and delete it.">
          <SvgCase />
        </Case>
      </Section>

      <Section title="Component types">
        <Case
          title="Memo"
          todo="Edit both labels. NeverUpdates ignores its parent, not the tool."
        >
          <MemoCase />
        </Case>
        <Case title="Class" todo="Edit the room of Thermostat, then delete it.">
          <ClassCase />
        </Case>
        <Case
          title="Context"
          todo="Change the tone of ToneProvider. Both badges follow."
        >
          <ContextCase />
        </Case>
        <Case
          title="Fragment and null"
          todo="Pair outlines both items. Nothing renders null, so has no outline."
        >
          <FragmentCase />
        </Case>
        <Case title="Lazy" todo="Load it, then edit the text of LazyNote.">
          <LazyCase />
        </Case>
        <Case
          title="From a library"
          todo="Pick the square. Motion's own inner components stay hidden."
        >
          <LibraryCase />
        </Case>
        <Case
          title="Server component"
          todo="Quote opens in the editor, though it only ran on the server."
        >
          <Quote author="Dieter Rams">Less, but better.</Quote>
        </Case>
      </Section>

      <Section title="Layers">
        <Case
          title="Portal"
          todo="Show the toast and pick it. The tree has it under PortalCase."
        >
          <PortalCase />
        </Case>
        <Case
          title="Modal dialog"
          todo="Open it, then use the tool. The dialog should stay open."
        >
          <DialogCase />
        </Case>
        <Case
          title="Closes on an outside press"
          todo="Open the menu, then use the tool. Only a press on the page closes it."
        >
          <MenuCase />
        </Case>
        <Case
          title="Tooltip"
          todo="Turn on open of Tooltip, and it stays without a hover."
        >
          <TooltipCase />
        </Case>
      </Section>

      <Section title="Stress">
        <Case
          title="Constant rendering"
          todo="Start it, then edit label. It should hold while ticks go up."
        >
          <TickerCase />
        </Case>
        <Case
          title="Page shortcuts"
          todo="Type k in one of the tool's fields. The count shouldn't move."
        >
          <ShortcutCase />
        </Case>
        <Case
          title="Deep nesting"
          todo="Pick the center. The tree opens and scrolls all the way down."
        >
          <DeepCase />
        </Case>
        <Case
          title="500 rows"
          todo="Show them, then scroll and pick in the tree. It should stay quick."
        >
          <LongListCase />
        </Case>
      </Section>
    </main>
  )
}
