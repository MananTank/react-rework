const paths = {
  pick: "M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3M8 8h.01",
  spacing: "M2 2h12M2 14h12M8 4.5v7M5.5 7 8 4.5 10.5 7M5.5 9 8 11.5 10.5 9",
  tree: "M2.5 3.5h5M4.5 3.5V12H8M4.5 7.75H8M10.5 7.75h3M10.5 12h3",
  more: "M3.5 8h.01M8 8h.01M12.5 8h.01",
  editor: "m5.5 4.5-3.5 3.5 3.5 3.5M10.5 4.5l3.5 3.5-3.5 3.5",
  highlight:
    "M2.5 5.5v-2a1 1 0 0 1 1-1h2M10.5 2.5h2a1 1 0 0 1 1 1v2M13.5 10.5v2a1 1 0 0 1-1 1h-2M5.5 13.5h-2a1 1 0 0 1-1-1v-2M5.5 6.5h5M5.5 9.5h3",
  duplicate:
    "M6.5 5.5h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1ZM10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2",
  check: "m3.5 8.5 3 3 6-7",
  trash:
    "M2.5 4.5h11M6.5 4.5v-2h3v2M4 4.5l.6 8.1a1 1 0 0 0 1 .9h4.8a1 1 0 0 0 1-.9l.6-8.1",
  settings:
    "M2 5h5.5M11 5h3M2 11h3M8.5 11H14M9.25 3.25a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5ZM6.75 9.25a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5Z",
  back: "m10 4-4 4 4 4",
  file: "M9 2H4.5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V5.5L9 2ZM9 2v3.5h3.5",
  window:
    "M6.5 3.5h-3a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-3M9.5 2.5h4v4M13.5 2.5 8 8",
  minimize: "M3.5 8h9",
  close: "m4 4 8 8M12 4l-8 8",
  chevron: "m6 4 4 4-4 4",
  expand: "m4.5 6.5 3.5 3.5 3.5-3.5",
  undo: "M3 6.5h6.5a3.25 3.25 0 0 1 0 6.5H6M3 6.5 5.75 3.75M3 6.5l2.75 2.75",
}

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}
