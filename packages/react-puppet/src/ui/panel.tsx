import {
  close,
  closeSettings,
  openSettings,
  startPicking,
  usePuppet,
  visibleTabs,
} from "../store.ts"
import { ChangesView } from "./changes-view.tsx"
import { DetailsView } from "./details-view.tsx"
import { HeaderButton } from "./header-button.tsx"
import { SettingsView } from "./settings-view.tsx"
import { SpacingPanel } from "./spacing/panel.tsx"
import { TAB_PANEL_ID, tabId, Tabs } from "./tabs.tsx"
import { TreeView } from "./tree-view.tsx"

export function Panel() {
  const { settings, spacing } = usePuppet()
  if (settings) return <SettingsPanel />
  return (
    <>
      <div className="panel-main">
        <ComponentPanel />
      </div>
      {spacing && <SpacingPanel reading={spacing} />}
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

function ComponentPanel() {
  const state = usePuppet()
  const { selected, changes } = state
  const { tabs, active } = visibleTabs(state)

  return (
    <>
      <header>
        <HeaderButton
          icon="pick"
          label="Pick an element or spacing"
          onClick={startPicking}
        />
        <h2>{selected?.name ?? "Components"}</h2>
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
