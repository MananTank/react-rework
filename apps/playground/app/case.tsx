import type { ReactNode } from "react"

export function Section({
  id,
  title,
  children,
}: {
  id?: string
  title: string
  children: ReactNode
}) {
  return (
    <section id={id}>
      <h2 className="mb-3 text-base font-semibold">{title}</h2>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  )
}

export function Case({
  title,
  todo,
  children,
}: {
  title: string
  todo: string
  children: ReactNode
}) {
  return (
    <article className="grid gap-4 rounded-xl border p-4 sm:grid-cols-[240px_1fr] sm:gap-6">
      <div>
        <h3 className="text-lg font-medium">{title}</h3>
        <p className="mt-1 text-[13px] text-pretty text-foreground">{todo}</p>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        {children}
      </div>
    </article>
  )
}
