import { controlStyles } from "./controls/styles.ts"
import { BUTTON_SIZE } from "./placement.ts"
import { spacingStyles } from "./spacing/styles.ts"

/** Lives in a shadow root, so the page's styles and these never meet. */
export const styles = /* css */ `
:host {
  all: initial;
  --surface: #202021;
  --raised: oklch(0.32 0 0);
  --line: oklch(1 0 0 / 0.09);
  --hover: oklch(1 0 0 / 0.06);
  --text: oklch(0.95 0 0);
  --muted: oklch(0.7 0 0);
  --accent: oklch(0.7 0.15 250);
  --changed: oklch(0.82 0.15 80);
  color-scheme: dark;
}

*, *::before, *::after {
  box-sizing: border-box;
}

[hidden] {
  display: none !important;
}

.picker {
  position: fixed;
  inset: 0;
  z-index: 1;
  cursor: crosshair;
}

.picker[data-loading] {
  cursor: progress;
}

.highlight {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 2;
  pointer-events: none;
  background: oklch(0.7 0.15 250 / 0.12);
  outline: 1.5px solid var(--accent);
}

.highlight-label {
  position: absolute;
  left: -1.5px;
  bottom: calc(100% + 5px);
  display: flex;
  gap: 6px;
  padding: 3px 7px;
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  font: 500 11px/16px system-ui, sans-serif;
  white-space: nowrap;
}

.highlight:not([data-label]) .highlight-label {
  display: none;
}

.highlight[data-label="inside"] .highlight-label {
  top: 4px;
  bottom: auto;
  left: 4px;
}

.highlight-label > span {
  color: var(--muted);
  font-weight: 400;
}

.panel {
  position: fixed;
  display: flex;
  width: var(--panel-width);
  height: var(--panel-height);
  overflow: hidden;
  border-radius: 14px;
  background: var(--surface);
  box-shadow: var(--panel-shadow);
  --panel-shadow:
    0 0 0 1px var(--line),
    0 1px 2px oklch(0 0 0 / 0.2),
    0 12px 32px oklch(0 0 0 / 0.28);
  color: var(--text);
  font: 13px/18px system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}

.panel:focus-visible {
  outline: none;
}

.panel-body,
.panel-main {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

/* The contents keep their size while the surface around them changes. */
.panel[data-morphing] .panel-body {
  flex: none;
  width: var(--open-width);
  height: var(--open-height);
}

.panel-badge {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  opacity: 0;
  pointer-events: none;
}

/* The badge and the button both show it, so one turns into the other. */
.dock-face {
  position: relative;
  display: grid;
  place-items: center;
  width: ${BUTTON_SIZE}px;
  height: ${BUTTON_SIZE}px;
}

.dock-face svg {
  width: 18px;
  height: 18px;
}

h2 {
  margin: 0;
  font: inherit;
}

header {
  display: flex;
  flex: none;
  align-items: center;
  gap: 2px;
  padding: 6px;
  cursor: grab;
  touch-action: none;
  user-select: none;
}

header:active:not(:has(button:active)) {
  cursor: grabbing;
}

h2 {
  flex: 1;
  min-width: 0;
  padding-inline: 4px;
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tabs {
  display: flex;
  flex: none;
  gap: 2px;
  padding: 0 6px 6px;
  border-bottom: 1px solid var(--line);
}

.tabs button {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 9px;
  border-radius: 8px;
  color: var(--label);
  font-weight: 500;
}

.tabs button[aria-selected="true"] {
  background: var(--row-active);
  color: var(--value);
}

.file-tabs {
  display: flex;
  flex: 0 1 auto;
  gap: 2px;
  min-width: 0;
  /* However many tabs there are, some of the header is left to drag. */
  margin-inline-end: 24px;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  border-radius: 8px;
  scrollbar-width: none;
  touch-action: pan-x;
}

.file-tabs + * {
  margin-inline-start: auto;
}

.file-tab {
  display: flex;
  flex: none;
  align-items: center;
  max-width: 200px;
  height: 28px;
  padding-inline-end: 4px;
  border-radius: 8px;
  color: var(--label);
}

.file-tab[data-active] {
  background: var(--row-active);
  color: var(--value);
}

.file-tab [role="tab"] {
  display: flex;
  align-items: center;
  min-width: 0;
  height: 100%;
  padding: 0 4px 0 9px;
  border-radius: 8px;
  font-weight: 500;
}

.file-tab :focus-visible {
  outline-offset: -2px;
}

.file-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-close {
  display: grid;
  flex: none;
  place-items: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border-radius: 5px;
  color: var(--muted);
  opacity: 0;
}

.file-tab[data-active] .file-close,
.file-close:focus-visible {
  opacity: 1;
}

.file-close svg {
  width: 12px;
  height: 12px;
}

.tab-count {
  color: var(--changed);
  font-variant-numeric: tabular-nums;
}

.tab-panel {
  flex: 1;
  min-height: 0;
  padding: 12px;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}

.tab-panel:has(> .tree) {
  padding: 0;
}

button {
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.icon-button {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: 8px;
  color: var(--muted);
}

.icon-button[aria-pressed="true"] {
  background: oklch(0.7 0.15 250 / 0.22);
  color: var(--accent);
}

.button {
  height: 24px;
  padding: 0 9px;
  border-radius: 7px;
  background: var(--raised);
  font-weight: 500;
}

/* Keep Save in place while the copy button says "Copied". */
.copy-button {
  display: grid;
  place-items: center;
}

.copy-button span {
  grid-area: 1 / 1;
}

.copy-button span:not(:last-child) {
  visibility: hidden;
}

.copy-fallback {
  width: 112px;
  height: 28px;
  padding: 4px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--raised);
  color: var(--text);
  resize: none;
}

.dock-button {
  position: fixed;
  /* Above both windows. */
  z-index: 10;
  width: ${BUTTON_SIZE}px;
  height: ${BUTTON_SIZE}px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 50%;
  background: var(--surface) padding-box;
  box-shadow:
    0 0 0 1px var(--line),
    0 1px 2px oklch(0 0 0 / 0.2),
    0 6px 16px oklch(0 0 0 / 0.2);
  color: var(--text);
  touch-action: none;
  user-select: none;
  transition: background-color 120ms ease-out;
}

/* Reaches over the border, so the button is exactly as big as its face. */
.dock-button .dock-face {
  margin: -1px;
}

.dock-button[data-active] {
  background-color: var(--accent);
  color: oklch(0.17 0 0);
}

@media (prefers-reduced-motion: no-preference) {
  .dock-button {
    transition:
      background-color 120ms ease-out,
      scale 150ms ease-out;
  }

  .dock-button:active {
    scale: 0.97;
  }
}

@media (hover: hover) {
  .dock-button:not([data-active]):hover {
    background-color: var(--raised);
  }

  .tabs button[aria-selected="false"]:hover {
    background: var(--hover);
    color: var(--text);
  }

  .file-tab:not([data-active]):hover {
    background: var(--hover);
    color: var(--text);
  }

  .file-tab:hover .file-close {
    opacity: 1;
  }

  .file-close:hover {
    background: var(--hover);
    color: var(--text);
  }

  .row:hover .row-more {
    opacity: 1;
  }

  .row-more:hover {
    background: var(--row-strong);
    color: var(--text);
  }

  .icon-button:not([aria-pressed="true"]):hover {
    background: var(--hover);
    color: var(--text);
  }

  .button:hover {
    background: oklch(0.37 0 0);
  }
}

.tree {
  min-height: 100%;
  padding: 4px;
}

.tree:focus-visible {
  outline-offset: -2px;
}

.row {
  display: flex;
  align-items: center;
  gap: 2px;
  height: 24px;
  padding-inline-end: 8px;
  border-radius: 6px;
  cursor: default;
  user-select: none;
}

@media (hover: hover) {
  .row:hover {
    background: var(--hover);
  }
}

.row[aria-selected="true"] {
  background: oklch(0.7 0.15 250 / 0.22);
}

.chevron {
  display: grid;
  flex: none;
  place-items: center;
  width: 18px;
  height: 24px;
  color: var(--muted);
}

.chevron svg {
  width: 12px;
  height: 12px;
}

.row[aria-expanded="true"] .chevron svg {
  rotate: 90deg;
}

.row-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-name:is([data-kind="suspense"], [data-kind="element"]) {
  color: var(--muted);
}

.row-note {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 96px;
  margin-inline-start: 6px;
  overflow: hidden;
  color: var(--muted);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-more {
  display: grid;
  flex: none;
  place-items: center;
  width: 22px;
  height: 22px;
  margin-inline: auto -6px;
  padding: 0;
  border-radius: 5px;
  color: var(--label);
  opacity: 0;
}

.row-more svg {
  stroke-width: 2;
}

.row:is([aria-selected="true"], [data-menu-open]) .row-more {
  opacity: 1;
}

.row[data-menu-open]:not([aria-selected="true"]) {
  background: var(--hover);
}

.select-menu.row-menu {
  padding: 3px;
  outline: none;
  transform-origin: top right;
}

.select-menu.row-menu[data-side="above"] {
  transform-origin: bottom right;
}

.select-menu.row-menu button {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 22px;
  padding: 3px 6px;
  border-radius: 5px;
  font-size: 11px;
  line-height: 16px;
}

.select-menu.row-menu button:disabled {
  background: none;
  color: var(--hint);
  cursor: default;
}

.select-menu.row-menu svg {
  flex: none;
  width: 11px;
  height: 11px;
}

.select-menu.row-menu [data-danger] {
  color: oklch(0.76 0.14 22);
}

.code-panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.code {
  flex: 1;
  min-height: 0;
  border-top: 1px solid var(--line);
}

@media (hover: hover) {
  .code[data-highlighting] .cm-line:not(.cm-target):hover {
    background: var(--hover);
  }
}

.code-bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 8px 8px 8px 14px;
  border-top: 1px solid var(--line);
  color: var(--muted);
}

.code-bar span {
  flex: 1;
  color: var(--text);
}

.code-bar .button {
  flex: none;
  color: var(--text);
}

.unsaved {
  display: inline-block;
  flex: none;
  width: 6px;
  height: 6px;
  margin-inline-start: 7px;
  border-radius: 50%;
  background: var(--changed);
  vertical-align: 2px;
}

.dock-face .unsaved {
  position: absolute;
  top: 10px;
  right: 10px;
  margin: 0;
}

.code-note {
  margin: 0;
  padding: 12px;
  border-top: 1px solid var(--line);
  color: var(--muted);
}

.setting-hint {
  margin: 0 0 10px;
  color: var(--muted);
}

.setting-hint[data-invalid] {
  color: oklch(0.76 0.14 22);
}

.custom-editor {
  margin-top: 8px;
}

.custom-editor .setting-hint {
  margin-top: 8px;
}

.change {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 32px;
}

.change-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.change-actions .copy-fallback {
  flex-basis: 100%;
  height: 80px;
}

.change-text {
  min-width: 0;
  color: var(--muted);
}

.change-text p {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.change-text .change-outcome {
  padding-bottom: 6px;
  font-size: 11px;
  line-height: 15px;
  overflow-wrap: anywhere;
  white-space: normal;
}

.change-outcome[data-problem] {
  color: var(--changed);
}

.change-outcome button {
  padding: 0;
  border-radius: 3px;
  color: var(--text);
  text-align: start;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.change-text .button {
  margin-bottom: 8px;
  color: var(--text);
}

.change-actions + .change {
  margin-top: 8px;
}

.change b {
  color: var(--text);
  font-weight: 500;
}

${controlStyles}
${spacingStyles}
`
