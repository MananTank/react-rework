import { useState } from "react"
import {
  close,
  closeSettings,
  describe,
  openSettings,
  startPicking,
  usePuppet,
  visibleTabs,
} from "../store.ts"
import { ChangesView } from "./changes-view.tsx"
import { DetailsView } from "./details-view.tsx"
import { HeaderButton } from "./header-button.tsx"
import { SettingsView } from "./settings-view.tsx"
import { TAB_PANEL_ID, tabId, Tabs } from "./tabs.tsx"
import { TreeView } from "./tree-view.tsx"

export function Panel() {
  const { settings } = usePuppet()
  return settings ? <SettingsPanel /> : <ComponentPanel />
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

function ComponentPanel() {
  const state = usePuppet()
  const { selected, changes } = state
  const { tabs, active } = visibleTabs(state)

  return (
    <>
      <header>
        <HeaderButton
          icon="pick"
          label="Pick an element"
          onClick={startPicking}
        />
        <h2>{selected?.name ?? "Components"}</h2>
        {selected && (
          <CopyButton
            key={selected.id}
            text={() => describe(selected, changes)}
          />
        )}
        <HeaderButton
          icon="settings"
          label="Settings"
          onClick={() => openSettings()}
        />
        <HeaderButton icon="close" label="Collapse" onClick={close} />
      </header>
      <Tabs
        tabs={tabs}
        active={active}
        badges={{
          Changes: changes.length > 0 && (
            <span className="tab-count">{changes.length}</span>
          ),
        }}
      />
      <div
        key={active}
        id={TAB_PANEL_ID}
        className="tab-panel"
        role="tabpanel"
        aria-labelledby={tabId(active)}
      >
        {active === "Tree" ? (
          <TreeView />
        ) : active === "Changes" ? (
          <ChangesView />
        ) : (
          <DetailsView tab={active} />
        )}
      </div>
    </>
  )
}

function CopyButton({ text }: { text: () => string }) {
  const [isCopied, setIsCopied] = useState(false)
  return (
    <button
      type="button"
      className="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text())
        setIsCopied(true)
        setTimeout(() => setIsCopied(false), 1500)
      }}
    >
      {isCopied ? "Copied" : "Copy"}
    </button>
  )
}
