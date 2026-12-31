import type { Metadata } from "next"
import type { ReactNode } from "react"
import "@workspace/ui/globals.css"

export const metadata: Metadata = { title: "React Rework playground" }

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="font-sans antialiased [--font-sans:system-ui]">
      <body>{children}</body>
    </html>
  )
}
