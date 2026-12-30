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

/* A 4px thumb, with 2px of clear space around it. */
::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

::-webkit-scrollbar-track,
::-webkit-scrollbar-corner {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 4px;
  background: var(--row-strong) padding-box;
}

::-webkit-scrollbar-thumb:hover,
::-webkit-scrollbar-thumb:active {
  background-color: var(--scroll-active);
}

/* Firefox. Elsewhere, these would turn off the ones above. */
@supports not selector(::-webkit-scrollbar) {
  * {
    scrollbar-color: var(--row-strong) transparent;
    scrollbar-width: thin;
  }
}

/* Runs only while there's something to scroll, so the padding next to the
   scrollbar can make room for it and the contents keep their margin. */
@keyframes scrolls {
  from,
  to {
    --scrollbar: 8px;
  }
}

.tree,
.details-sections,
.settings,
.section[data-section="Changes"] .section-content {
  animation: scrolls linear;
  animation-timeline: scroll(self);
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
  background: color-mix(in oklab, var(--tone) 12%, transparent);
  outline: 1.5px solid var(--tone);
  --tone: var(--accent);
}

.guides {
  position: fixed;
  inset: 0;
  z-index: 2;
  overflow: hidden;
  pointer-events: none;
  /* Shows on light and dark pages alike. */
  --guide: 1px dashed rgb(128 128 128 / 40%);
}

/* Right outside the edges, so the outline covers them there. */
.guide-row,
.guide-column {
  position: absolute;
  top: 0;
  left: 0;
}

.guide-row {
  width: 100%;
  border-top: var(--guide);
  transform: translateY(calc(var(--y1) - 1px));
}

.guide-row[data-end] {
  transform: translateY(var(--y2));
}

.guide-column {
  height: 100%;
  border-left: var(--guide);
  transform: translateX(calc(var(--x1) - 1px));
}

.guide-column[data-end] {
  transform: translateX(var(--x2));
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
  max-height: var(--panel-limit);
  border-radius: 14px;
  background: var(--surface);
  box-shadow:
    0 0 0 1px var(--line),
    0 1px 2px oklch(0 0 0 / 0.2),
    0 12px 32px oklch(0 0 0 / 0.28);
  --panel-height: var(--panel-size);
  color: var(--text);
  font: 13px/18px system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}

.panel:focus-visible {
  outline: none;
}

/* As high as its sections. The limit is also what they divide up. */
.panel[data-window="tree"] {
  --panel-space: min(var(--panel-height), var(--panel-limit));
  height: auto;
  max-height: var(--panel-space);
}

/* Resized, it keeps its height for as long as there's a section to fill it. */
.panel[data-window="tree"][data-sized]:is(
    :has(.section[data-open]),
    :not(:has(.section))
  ) {
  height: var(--panel-space);
}

/* On a phone, some of the page stays in view above it. */
@media (max-width: 640px) {
  .panel[data-window="tree"]:not([data-sized]) {
    --panel-height: min(var(--panel-size), 60dvh);
  }
}

.panel-body {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  overflow: clip;
  border-radius: inherit;
}

/* Mostly outside of the window, clear of its scrollbars. */
.resize-handle {
  position: absolute;
  touch-action: none;
  user-select: none;
  --reach: -6px;
  --corner: 14px;
}

@media (pointer: coarse) {
  .resize-handle {
    --reach: -14px;
    --corner: 26px;
  }
}

.resize-handle:is([data-handle="n"], [data-handle="s"]) {
  inset-inline: 0;
  height: calc(2px - var(--reach));
  cursor: ns-resize;
}

.resize-handle:is([data-handle="w"], [data-handle="e"]) {
  inset-block: 0;
  width: calc(2px - var(--reach));
  cursor: ew-resize;
}

.resize-handle:is(
    [data-handle="nw"],
    [data-handle="ne"],
    [data-handle="sw"],
    [data-handle="se"]
  ) {
  width: var(--corner);
  height: var(--corner);
}

.resize-handle:is([data-handle="nw"], [data-handle="se"]) {
  cursor: nwse-resize;
}

.resize-handle:is([data-handle="ne"], [data-handle="sw"]) {
  cursor: nesw-resize;
}

.resize-handle[data-handle^="n"] {
  top: var(--reach);
}

.resize-handle[data-handle^="s"] {
  bottom: var(--reach);
}

.resize-handle[data-handle$="w"] {
  left: var(--reach);
}

.resize-handle[data-handle$="e"] {
  right: var(--reach);
}

/* The contents keep their size while the surface around them changes. */
.panel[data-morphing] {
  overflow: hidden;
}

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

/* Sections */

.section {
  flex: none;
}

.details,
.section + .section,
.section[data-section="Changes"] {
  border-top: 1px solid var(--line);
}

.section-header {
  position: relative;
  display: flex;
  align-items: center;
  gap: 4px;
  height: 36px;
  padding-inline: 14px calc(12px - var(--scrollbar, 0px));
  color: var(--label);
  user-select: none;
}

.section-header h3 {
  flex: 1;
  min-width: 0;
  margin: 0;
  font: inherit;
}

.section-header > svg {
  flex: none;
  width: 16px;
  height: 16px;
}

.section:not([data-open]) > .section-header > svg {
  rotate: -90deg;
}

.section-toggle {
  display: flex;
  gap: 6px;
  padding: 0;
  font-weight: 600;
}

/* The whole header folds it. */
.section-toggle::after {
  position: absolute;
  inset: 0;
  content: "";
}

.section-toggle:focus-visible {
  outline: none;
}

.section-toggle:focus-visible::after {
  border-radius: 8px;
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}

/* Above the header's own hit area. */
.section-header > :is(.icon-button, .button) {
  position: relative;
  z-index: 1;
}

.section-count {
  color: var(--changed);
  font-variant-numeric: tabular-nums;
}

.section-body {
  display: grid;
  grid-template-rows: 0fr;
}

.section[data-open] > .section-body {
  grid-template-rows: 1fr;
}

.section-content {
  min-width: 0;
  min-height: 0;
  padding-inline: 12px calc(12px - var(--scrollbar, 0px));
  overflow: clip;
}

/* Inside, or a folded section would still be this high. */
.section-content > :last-child:not([popover]) {
  margin-bottom: 12px;
}

.section[data-section="Changes"] .section-content {
  max-height: calc(var(--panel-space) * 0.35);
  padding-inline-start: 14px;
  overflow: auto;
  overscroll-behavior: contain;
}

@media (prefers-reduced-motion: no-preference) {
  .section-body {
    transition: grid-template-rows 300ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .section-header > svg {
    transition: rotate var(--spring-chevron);
  }
}

.details {
  display: flex;
  flex: 0 1 auto;
  flex-direction: column;
  min-height: 0;
}

.details-sections {
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}

.details-empty {
  margin: 0;
  padding: 10px 14px;
  color: var(--muted);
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

.settings {
  min-height: 0;
  padding: 6px calc(12px - var(--scrollbar, 0px)) 12px 12px;
  overflow: auto;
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

  .section-header:hover {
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

/* The same block as the controls. */
.tree {
  max-height: calc(var(--panel-space) * 0.45);
  /* Also while a row's menu comes after it. */
  margin-bottom: 12px;
  padding: 4px max(0px, 4px - var(--scrollbar, 0px)) 4px 4px;
  overflow: auto;
  overscroll-behavior: contain;
  border-radius: 8px;
  background: var(--row);
}

/* Clear of the rounded corners. */
.tree::-webkit-scrollbar-track {
  margin-block: 4px;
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

/* The same block as the controls. Opaque, since code scrolls under the line
   numbers. */
.code-preview {
  --surface: #2c2c2d;
  display: flex;
  flex-direction: column;
  height: 220px;
  overflow: clip;
  border-radius: 8px;
  background: var(--surface);
}

/* In a resized panel, the code gets the room that nothing else needs. */
.panel[data-sized] .details {
  flex-grow: 1;
}

.panel[data-sized] .details-sections {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.panel[data-sized] .section[data-section="Code"][data-open] {
  display: flex;
  flex: 1 0 auto;
  flex-direction: column;
}

.panel[data-sized] [data-section="Code"][data-open] .section-body {
  flex: 1 0 auto;
}

.panel[data-sized] [data-section="Code"] .section-content {
  display: flex;
  flex-direction: column;
}

/* Its own height is that of a whole file, which shouldn't count. */
.panel[data-sized] .code-preview {
  flex: 1;
  height: auto;
  min-height: 220px;
  contain: size;
}

/* The tree gets it when it's alone. */
.panel[data-sized] .panel-body:not(:has(.details)) {
  & .section[data-section="Tree"][data-open] {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  & .section[data-section="Tree"] .section-body {
    flex: 1;
    min-height: 0;
  }

  & .section[data-section="Tree"] .section-content {
    display: flex;
    flex-direction: column;
  }

  & .tree {
    flex: 1;
    max-height: none;
    min-height: 0;
  }
}

.code-preview .code {
  border: 0;
}

.code-preview .code-bar {
  flex-wrap: wrap;
  padding: 6px 6px 6px 10px;
}

.code-preview .cm-editor .cm-scroller {
  font-size: 11px;
}

.code-preview .cm-editor .cm-lineNumbers .cm-gutterElement {
  padding: 0 6px 0 10px;
}

.code-preview .code-note {
  border: 0;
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

/* The buttons go below the message, which has little room next to them. */
.code-preview .code-bar span {
  flex-basis: 100%;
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
