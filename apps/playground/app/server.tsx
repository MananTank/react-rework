import type { ReactNode } from "react"

export function Quote({
  author,
  children,
}: {
  author: string
  children: ReactNode
}) {
  return (
    <blockquote>
      <p>{children}</p>
      <footer className="text-muted-foreground">{author}</footer>
    </blockquote>
  )
}

const DELAY_MS = 2000

export async function SlowQuote() {
  await new Promise((resolve) => setTimeout(resolve, DELAY_MS))
  return <Quote author="Charles Eames">The details are the design.</Quote>
}
