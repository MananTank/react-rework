import { Case, Section } from "./case"

export function SpacingCases() {
  return (
    <Section id="spacing" title="Spacing">
      <Case
        title="Flex gap and padding"
        todo="Pick a gap to change both gaps. Then pick the left padding of Day. All three buttons share that line of code, so one slider changes all three."
      >
        <div className="flex gap-4">
          {["Day", "Week", "Month"].map((label) => (
            <button
              key={label}
              type="button"
              className="rounded-lg bg-muted px-3 py-2"
            >
              {label}
            </button>
          ))}
        </div>
      </Case>
      <Case
        title="Grid gaps"
        todo="Compare the space between rows with the space between columns. Each has its own slider."
      >
        <div className="grid w-full grid-cols-3 gap-x-6 gap-y-3">
          {["A", "B", "C", "D", "E", "F"].map((label) => (
            <span key={label} className="rounded-md bg-muted py-2 text-center">
              {label}
            </span>
          ))}
        </div>
      </Case>
      <Case
        title="Collapsed margins"
        todo="Pick the space under the title. The tree selects the title because its margin is larger. Try changing the paragraph’s margin."
      >
        <div>
          <h4 className="mb-6 font-medium">Field notes</h4>
          <p className="mt-2 max-w-xs leading-7">
            The morning train runs along the coast. Take a seat by the left
            window for a view of the bay.
          </p>
        </div>
      </Case>
      <Case
        title="Automatic spacing"
        todo="The first row uses an auto margin. The second uses a growing spacer. Give either a fixed width, then switch back to Auto."
      >
        <div className="flex w-full flex-col gap-3">
          <div className="flex">
            <span>Margin</span>
            <span className="ms-auto">ms-auto</span>
          </div>
          <div className="flex">
            <span>Spacer</span>
            <div className="flex-1" />
            <span>flex-1</span>
          </div>
        </div>
      </Case>
    </Section>
  )
}
