export type Section = { id: string; title: string }

/** Every section of the docs, in order. */
export const groups: { label: string; sections: Section[] }[] = [
  {
    label: "Basics",
    sections: [
      { id: "start", title: "Get started" },
      { id: "pick", title: "Pick an element" },
      { id: "tree", title: "Component tree" },
    ],
  },
  {
    label: "Change things",
    sections: [
      { id: "props", title: "Props and state" },
      { id: "spacing", title: "Spacing" },
      { id: "force", title: "Loading and errors" },
      { id: "structure", title: "Duplicate and delete" },
      { id: "undo", title: "Undo" },
    ],
  },
  {
    label: "Code",
    sections: [
      { id: "files", title: "Edit files" },
      { id: "editor", title: "Your own editor" },
    ],
  },
  {
    label: "Help",
    sections: [
      { id: "keyboard", title: "Keyboard" },
      { id: "production", title: "Production" },
      { id: "troubleshooting", title: "Troubleshooting" },
    ],
  },
]

export const sections = groups.flatMap(({ sections }) => sections)
