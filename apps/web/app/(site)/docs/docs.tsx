import type { ReactNode } from "react"
import { InlineCode } from "../code"
import { sections } from "../sections"

export function Section({
  id,
  text,
  children,
}: {
  id: string
  text: ReactNode
  children: ReactNode
}) {
  return (
    <section id={id}>
      <h2 className="text-xl leading-6 font-medium tracking-[-0.01em] text-balance text-foreground">
        <a
          href={`#${id}`}
          className="rounded-sm outline-offset-4 focus-visible:outline-2"
        >
          {sections.find((section) => section.id === id)!.title}
        </a>
      </h2>
      <p className="mt-3 mb-4 max-w-[33rem] text-pretty">{text}</p>
      {children}
    </section>
  )
}

/** A smaller title inside a section. */
export function Subheading({ children }: { children: ReactNode }) {
  return (
    <h3 className="mt-9 mb-3 text-base leading-6 font-medium tracking-[-0.01em] text-foreground">
      {children}
    </h3>
  )
}

export function Text({ children }: { children: ReactNode }) {
  return <p className="my-4 max-w-[33rem] text-pretty">{children}</p>
}

/** Something to do with a mouse, left out on devices that can't hover. */
export function MouseOnly({ children }: { children: ReactNode }) {
  return <span className="[@media(hover:none)]:hidden"> {children}</span>
}

/** What something is called, what it can be, and what it does. */
export function Table({
  head,
  rows,
}: {
  head: [string, string, string]
  rows: [name: string, value: ReactNode, use: ReactNode][]
}) {
  const cell = "border-b-[0.5px] py-2 pr-3 text-left align-top last:pr-0"
  return (
    <table className="w-full text-[13px] leading-[1.6]">
      <thead>
        <tr>
          {head.map((title) => (
            <th
              key={title}
              scope="col"
              className={`${cell} font-medium text-foreground`}
            >
              {title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, value, use]) => (
          <tr key={name}>
            <th scope="row" className={`${cell} font-normal whitespace-nowrap`}>
              <InlineCode>{name}</InlineCode>
            </th>
            <td className={cell}>{value}</td>
            <td className={cell}>{use}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Good things to know, each starting with what it's about. */
export function Notes({
  notes,
}: {
  notes: [about: string, note: ReactNode][]
}) {
  return (
    <ul className="flex max-w-[33rem] list-disc flex-col gap-1.5 pl-4 marker:text-subtle-foreground">
      {notes.map(([about, note]) => (
        <li key={about} className="text-pretty">
          <strong className="font-medium text-foreground">{about}:</strong>{" "}
          {note}
        </li>
      ))}
    </ul>
  )
}

/** A problem that opens to show its fix. */
export function Problem({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <details className="group border-b-[0.5px]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-3.5 font-medium text-foreground outline-offset-2 focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
        {title}
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="size-4 shrink-0 stroke-subtle-foreground stroke-[1.4] duration-200 ease-out group-open:rotate-45 motion-safe:transition-transform"
          strokeLinecap="round"
        >
          <path d="M8 3v10M3 8h10" />
        </svg>
      </summary>
      <p className="max-w-[33rem] pb-4 text-pretty">{children}</p>
    </details>
  )
}
