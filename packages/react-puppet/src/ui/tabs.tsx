import type { KeyboardEvent, ReactNode } from "react"
import { showTab, type Tab } from "../store.ts"

export const tabId = (tab: Tab) => `tab-${tab}`
export const TAB_PANEL_ID = "tab-panel"

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 }

/** Arrows, Home and End move through a row of tabs. */
export function stepThroughTabs<T>(
  event: KeyboardEvent<HTMLElement>,
  tabs: T[],
  active: T,
  show: (tab: T) => void
) {
  const last = tabs.length - 1
  const step = STEPS[event.key]
  let index = tabs.indexOf(active)
  if (step) index = (index + step + tabs.length) % tabs.length
  else if (event.key === "Home") index = 0
  else if (event.key === "End") index = last
  else return
  event.preventDefault()
  event.currentTarget
    .querySelectorAll<HTMLElement>("[role=tab]")
    [index]?.focus()
  show(tabs[index])
}

export function Tabs({
  tabs,
  active,
  badges,
}: {
  tabs: Tab[]
  active: Tab
  badges: Partial<Record<Tab, ReactNode>>
}) {
  return (
    <div
      className="tabs"
      role="tablist"
      aria-label="Component details"
      onKeyDown={(event) => stepThroughTabs(event, tabs, active, showTab)}
    >
      {tabs.map((tab) => (
        <button
          key={tab}
          id={tabId(tab)}
          type="button"
          role="tab"
          aria-selected={tab === active}
          aria-controls={TAB_PANEL_ID}
          tabIndex={tab === active ? 0 : -1}
          onClick={() => showTab(tab)}
        >
          {tab}
          {badges[tab]}
        </button>
      ))}
    </div>
  )
}
