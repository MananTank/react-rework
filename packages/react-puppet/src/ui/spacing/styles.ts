export const spacingStyles = /* css */ `
/* Two panels move as a unit and fold into a single dock button. */
.panel:has(.spacing-panel) {
  height: auto;
}

.panel:has(.spacing-panel):not([data-morphing]) {
  overflow: visible;
  background: transparent;
  box-shadow: none;
}

.panel-body:has(.spacing-panel) {
  gap: 8px;
}

.panel-body:has(.spacing-panel) .panel-main {
  flex: 0 1 auto;
  height: var(--panel-height);
}

/* Leave room to watch the gap change above a bottom-docked phone panel. */
@media (max-width: 640px) {
  .panel-body:has(.spacing-panel) .panel-main {
    height: clamp(150px, 28dvh, 260px);
  }
}

.panel-body:has(.spacing-panel) .panel-main,
.spacing-panel {
  overflow: hidden;
  border-radius: 14px;
  background: var(--surface);
  box-shadow: var(--panel-shadow);
}

.spacing-panel {
  display: flex;
  flex: none;
  flex-direction: column;
  max-height: calc(var(--panel-limit) * 0.55);
  font-variant-numeric: tabular-nums;
}

.spacing-panel h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-inline: 7px;
}

.spacing-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-top: 1px solid var(--line);
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}

.spacing-body > * {
  flex: none;
}

.spacing-summary {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  font-weight: 500;
}

.spacing-panel p {
  margin: 0;
  color: var(--muted);
}

.spacing-origin {
  display: flex;
  flex-wrap: wrap;
  gap: 0 8px;
  margin: 4px 4px 0;
  color: var(--muted);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.spacing-origin span:first-child {
  color: var(--accent);
}

.spacing-overlay {
  position: fixed;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  overflow: hidden;
  --sx: 1;
  --sy: 1;
  --left: 0px;
  --top: 0px;
  --right: 0px;
  --bottom: 0px;
  --guide: 1px dashed rgb(0 0 0 / 20%);
}

.spacing-row-start,
.spacing-row-end {
  position: absolute;
  inset-inline: 0;
  border-top: var(--guide);
}

.spacing-column-start,
.spacing-column-end {
  position: absolute;
  inset-block: 0;
  border-left: var(--guide);
}

.spacing-row-start {
  transform: translateY(var(--top));
}
.spacing-row-end {
  transform: translateY(calc(var(--bottom) - 1px));
}
.spacing-column-start {
  transform: translateX(var(--left));
}
.spacing-column-end {
  transform: translateX(calc(var(--right) - 1px));
}

.spacing-highlight {
  position: absolute;
  min-height: 1px;
  min-width: 1px;
  overflow: hidden;
  transform-origin: top left;
  transform: translate(var(--left), var(--top)) scale(var(--sx), var(--sy));
}

/* Counter-scale the paint inside the moving clip so that the hatching
   and the four 1px edges keep their proportions on an axis change. */
.spacing-highlight::before,
.spacing-highlight::after {
  content: "";
  position: absolute;
  width: var(--paint-width, 100%);
  height: var(--paint-height, 100%);
  transform: scale(calc(1 / var(--sx)), calc(1 / var(--sy)));
}

/* Rasterize the pattern separately while the clipping box is scaling. */
.spacing-overlay[style] .spacing-highlight::before,
.spacing-overlay[style] .spacing-highlight::after {
  will-change: transform;
}

.spacing-highlight::before {
  top: 0;
  left: 0;
  transform-origin: top left;
  box-shadow: inset 1px 1px #ff4433;
}

.spacing-highlight::after {
  bottom: 0;
  right: 0;
  transform-origin: bottom right;
  box-shadow: inset -1px -1px #ff4433;
}

.spacing-related,
.spacing-highlight::before {
  background: repeating-linear-gradient(
    45deg,
    transparent 0 4.5px,
    rgb(255 68 51 / 25%) 4.9px 5.4px,
    transparent 5.9px
  );
}

.spacing-related {
  position: absolute;
  opacity: 0.48;
  box-shadow: inset 0 0 0 1px rgb(255 68 51 / 70%);
}

.spacing-highlight[data-pinned] {
  pointer-events: auto;
  cursor: pointer;
}

.spacing-label {
  inset: 0 auto auto 0;
  width: max-content;
  font-variant-numeric: tabular-nums;
}
`
