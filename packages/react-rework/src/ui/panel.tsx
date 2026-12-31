import { useRef } from "react"
import { referenceTo } from "../engine/reference.ts"
import {
  close,
  closeSettings,
  openSettings,
  startPicking,
  useRework,
} from "../store.ts"
import { ChangesView } from "./changes-view.tsx"
import { CopyIconButton } from "./copy-button.tsx"
import { DetailsView } from "./details-view.tsx"
import { useFitSections } from "./fit-sections.ts"
import { HeaderButton } from "./header-button.tsx"
import { Section } from "./section.tsx"
import { SettingsView } from "./settings-view.tsx"
import { TreeView } from "./tree-view.tsx"

export function Panel() {
  return useRework().settings ? <SettingsPanel /> : <MainPanel />
}

function MainPanel() {
  const { selected, changes, outcomes } = useRework()
  const room = useRef<HTMLDivElement>(null)
  useFitSections(room)
  return (
    <>
      <div ref={room} className="panel-room" />
      <header>
        <HeaderButton
          icon="pick"
          label="Pick an element or spacing"
          onClick={startPicking}
        />
        <h2>{selected?.name ?? "React Rework"}</h2>
        {selected && (
          <CopyIconButton
            // The next element isn't copied yet.
            key={selected.id}
            label="Copy for your agent"
            text={() => referenceTo(selected)}
          />
        )}
        <HeaderButton
          icon="settings"
          label="Settings"
          onClick={() => openSettings()}
        />
        <HeaderButton icon="close" label="Collapse" onClick={close} />
      </header>
      <Section name="Tree">
        <TreeView />
      </Section>
      {selected && <DetailsView />}
      {(changes.length > 0 || outcomes.size > 0) && (
        <Section
          name="Changes"
          badge={
            changes.length > 0 && (
              <span className="section-count">{changes.length}</span>
            )
          }
        >
          <ChangesView />
        </Section>
      )}
    </>
  )
}

function SettingsPanel() {
  return (
    <>
      <header>
        <HeaderButton icon="back" label="Back" onClick={closeSettings} />
        <h2>Settings</h2>
        <HeaderButton icon="close" label="Collapse" onClick={close} />
      </header>
      <SettingsView />
    </>
  )
}
