export const spacingStyles = /* css */ `
/* Leave room to watch the gap change above a bottom-docked phone panel. */
@media (max-width: 640px) {
  .panel-body:has(.spacing-body) .tree {
    max-height: 96px;
  }
}

.spacing-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-variant-numeric: tabular-nums;
}

.spacing-body p {
  margin: 0 2px;
  color: var(--muted);
}

.spacing-overlay {
  position: fixed;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  overflow: hidden;
  /* How far each edge still is from where it's going. */
  --left: 0px;
  --top: 0px;
  --right: 0px;
  --bottom: 0px;
}

/* The outline and fill of an element, in a color of its own. */
.spacing-overlay .highlight {
  min-width: 1px;
  min-height: 1px;
  --tone: #ff4433;
}

.highlight[data-related] {
  opacity: 0.48;
}

.highlight[data-pinned] {
  pointer-events: auto;
  cursor: pointer;
}

.spacing-label {
  inset: 0 auto auto 0;
  width: max-content;
  font-variant-numeric: tabular-nums;
}
`
