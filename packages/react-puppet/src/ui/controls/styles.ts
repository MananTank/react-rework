// Adapted from DialKit, MIT © 2026 Josh Puckett. See LICENSE-dialkit.

/** The springs are DialKit's own, sampled into linear() easings. */
export const controlStyles = /* css */ `
:host {
  --row-height: 36px;
  --row: #ffffff0e;
  --row-hover: rgb(255 255 255 / 0.1);
  --row-active: rgb(255 255 255 / 0.11);
  --row-strong: rgb(255 255 255 / 0.15);
  --row-line: color-mix(in srgb, #ffffff1b 45%, transparent);
  --label: rgb(255 255 255 / 0.7);
  --value: #f7f7f7;
  --hint: rgb(255 255 255 / 0.55);
  --focus: rgb(255 255 255 / 0.6);
  --spring-click: 484ms linear(0, 0.085, 0.264, 0.459, 0.633, 0.77, 0.869, 0.935, 0.976, 0.999, 1.01, 1.014, 1.013, 1.011, 1.008, 1.006, 1.004, 1.002, 1.001, 1, 1);
  --spring-handle: 430ms linear(0, 0.078, 0.243, 0.425, 0.59, 0.723, 0.824, 0.895, 0.943, 0.973, 0.991, 1.001, 1.005, 1.006, 1.006, 1.005, 1.004, 1.003, 1.002, 1.001, 1);
  --spring-chevron: 354ms linear(0, 0.082, 0.254, 0.44, 0.607, 0.74, 0.839, 0.907, 0.952, 0.979, 0.995, 1.002, 1.006, 1.006, 1.006, 1.005, 1.003, 1.002, 1.002, 1.001, 1);
  --spring-menu: 234ms linear(0, 0.064, 0.197, 0.346, 0.485, 0.605, 0.702, 0.778, 0.837, 0.881, 0.914, 0.938, 0.956, 0.969, 0.978, 0.984, 0.989, 0.992, 0.995, 0.996, 1);
}

/* One rounded block of rows, split by hairlines. */
.controls {
  isolation: isolate;
  overflow: clip;
  border-radius: 8px;
  color: var(--label);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.controls > * {
  position: relative;
}

.controls > * + *::after {
  position: absolute;
  inset: 0 0 auto;
  height: 1px;
  background: var(--row-line);
  content: "";
  pointer-events: none;
}

.controls :focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}

.row-control {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: var(--row-height);
  padding: 2px 10px 2px 12px;
  background: var(--row);
  text-align: start;
}

.row-label {
  flex: none;
  max-width: 55%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-hint {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--hint);
  font-size: 11px;
  font-weight: 400;
  text-align: end;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Slider */

.slider {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  height: var(--row-height);
  padding: 0 12px;
  overflow: hidden;
  background: var(--row);
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.slider-mark {
  position: absolute;
  top: 50%;
  width: 1px;
  height: 8px;
  border-radius: 1px;
  background: transparent;
  pointer-events: none;
  transition: background-color 200ms;
  translate: -50% -50%;
}

.slider-fill {
  position: absolute;
  inset: 0 auto 0 0;
  width: var(--at);
  background: var(--row-active);
  pointer-events: none;
  transition: background-color 150ms;
}

.slider-handle {
  position: absolute;
  top: calc(50% - 10px);
  left: max(5px, calc(var(--at) - 9px));
  width: 3px;
  height: 20px;
  border-radius: 3px;
  background: var(--value);
  opacity: 0;
  pointer-events: none;
  scale: 0.25 1;
  transition: opacity 150ms ease-out;
}

.slider-label {
  position: relative;
  flex: 0 1 auto;
  max-width: none;
  min-width: 0;
}

.slider-value {
  position: relative;
  flex: none;
  height: 26px;
  min-width: 5ch;
  margin-inline: auto -5px;
  padding: 0 5px;
  border: 0;
  border-radius: 6px;
  line-height: 26px;
  text-align: end;
  transition:
    color 150ms,
    background-color 150ms;
}

.slider[data-unset] .slider-value {
  color: var(--hint);
}

.slider-value[data-editable] {
  background: var(--row-hover);
  cursor: text;
}

.slider-input {
  width: 9ch;
  background: var(--row);
  box-shadow: inset 0 0 0 1px var(--row-strong);
  color: white;
  font: inherit;
  line-height: 26px;
  user-select: text;
}

.controls .slider-input:focus-visible {
  outline: none;
}

.slider:is([data-pressed], :focus-visible) .slider-fill,
.slider[data-pressed] .slider-mark {
  background: var(--row-strong);
}

.slider:is([data-pressed], :focus-visible) .slider-value {
  color: white;
}

.slider[data-pressed] .slider-handle {
  opacity: 0.5;
  scale: 1;
}

@media (hover: hover) {
  .slider:hover :is(.slider-fill, .slider-mark) {
    background: var(--row-strong);
  }

  .slider:hover .slider-value {
    color: white;
  }

  .slider:hover .slider-handle {
    opacity: 0.5;
    scale: 1;
  }
}

.slider[data-dragging] .slider-handle {
  opacity: 0.9;
}

/* Under the label or the value, the handle steps back. */
.slider[data-dodging]:is([data-pressed], :hover) .slider-handle {
  opacity: 0.1;
  scale: 1 0.75;
}

/* Off / On, and any two short options */

.segmented {
  position: relative;
  display: flex;
  flex: none;
  margin-inline-end: -6px;
  padding: 2px;
}

.segmented-pill {
  position: absolute;
  inset-block: 2px;
  border-radius: 6px;
  background: var(--row-active);
  pointer-events: none;
}

.segmented button {
  position: relative;
  padding: 5px 8px;
  border-radius: 6px;
  color: var(--label);
  transition: color 150ms;
}

.segmented button[aria-checked="true"] {
  color: var(--value);
}

/* Select */

.select-trigger {
  justify-content: flex-start;
  gap: 8px;
  color: var(--label);
  transition: background-color 150ms;
}

.select-value {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-align: end;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.select-value[data-unset] {
  color: var(--hint);
}

.select-trigger svg {
  flex: none;
  width: 16px;
  height: 16px;
}

.select-trigger[aria-expanded="true"] {
  background: var(--row-active);
}

.select-trigger[aria-expanded="true"] svg {
  rotate: 180deg;
}

.select-menu {
  position: fixed;
  inset: auto;
  margin: 0;
  padding: 4px;
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 1px solid #ffffff1b;
  border-radius: 8px;
  background: var(--surface);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
  color: var(--label);
  opacity: 0;
  scrollbar-color: var(--row-strong) transparent;
  scrollbar-width: thin;
  transition:
    opacity 150ms ease-out,
    overlay 150ms allow-discrete,
    display 150ms allow-discrete;
}

.select-menu:popover-open {
  opacity: 1;
}

@starting-style {
  .select-menu:popover-open {
    opacity: 0;
  }
}

.select-menu button {
  display: block;
  width: 100%;
  min-height: 36px;
  padding: 8px 10px;
  overflow: hidden;
  border-radius: 6px;
  font-weight: 500;
  text-align: start;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Text */

.text-row {
  align-items: flex-start;
  padding: 5px 12px;
  cursor: text;
}

.text-row .row-label {
  line-height: 26px;
}

.text-row textarea {
  flex: 1;
  width: 0;
  min-width: 0;
  min-height: 26px;
  max-height: 98px;
  margin: 0 -5px 0 0;
  padding: 4px 5px;
  resize: none;
  overflow-wrap: anywhere;
  overscroll-behavior: contain;
  border: 0;
  border-radius: 6px;
  outline: none;
  background: transparent;
  color: inherit;
  field-sizing: content;
  font: inherit;
  line-height: 18px;
  scrollbar-width: thin;
  text-align: end;
}

.text-row textarea::placeholder {
  color: var(--hint);
}

.text-row textarea:focus {
  background: var(--row);
  box-shadow: inset 0 0 0 1px var(--row-strong);
  color: white;
}

.swatch {
  flex: none;
  width: 20px;
  height: 20px;
  margin: 3px 0 0;
  padding: 0;
  overflow: hidden;
  appearance: none;
  border: 1px solid var(--row-strong);
  border-radius: 5px;
  background: none;
  cursor: pointer;
}

.swatch::-webkit-color-swatch-wrapper {
  padding: 0;
}

.swatch::-webkit-color-swatch {
  border: 0;
}

.swatch::-moz-color-swatch {
  border: 0;
}

@media (hover: hover) {
  .select-trigger[aria-expanded="false"]:hover,
  .select-menu button:hover,
  .text-row textarea:not(:focus):hover {
    background: var(--row-hover);
  }
}

.select-menu button:focus-visible {
  outline: none;
  background: var(--row-hover);
  color: white;
}

.select-menu button[aria-selected="true"] {
  background: var(--row-active);
  color: var(--value);
}

.select-menu button[aria-selected="true"]:focus-visible {
  background: var(--row-strong);
}

@media (prefers-reduced-motion: no-preference) {
  .slider-handle {
    transition:
      opacity 150ms ease-out,
      scale var(--spring-handle);
  }

  /* Only a click springs. Drags and keys land at once. */
  .slider[data-springing] .slider-fill {
    transition:
      background-color 150ms,
      width var(--spring-click);
  }

  .slider[data-springing] .slider-handle {
    transition:
      opacity 150ms ease-out,
      scale var(--spring-handle),
      left var(--spring-click);
  }

  .segmented-pill {
    transition:
      left 200ms cubic-bezier(0.25, 1, 0.5, 1),
      width 200ms cubic-bezier(0.25, 1, 0.5, 1);
  }

  .select-trigger svg {
    transition: rotate var(--spring-chevron);
  }

  .select-menu {
    scale: 0.95;
    transform-origin: top;
    transition:
      opacity 150ms ease-out,
      scale var(--spring-menu),
      translate var(--spring-menu),
      overlay 150ms allow-discrete,
      display 150ms allow-discrete;
    translate: 0 -8px;
  }

  .select-menu[data-side="above"] {
    transform-origin: bottom;
    translate: 0 8px;
  }

  .select-menu:popover-open {
    scale: 1;
    translate: 0 0;
  }

  @starting-style {
    .select-menu:popover-open {
      scale: 0.95;
      translate: 0 -8px;
    }

    .select-menu[data-side="above"]:popover-open {
      translate: 0 8px;
    }
  }
}
`
