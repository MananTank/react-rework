import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"

import "@workspace/ui/globals.css"
import "./site.css"
import { cn } from "@workspace/ui/lib/utils"

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

const description =
  "Pick anything on your page and change its props, state and code while you look at it."

export const metadata: Metadata = {
  title: { default: "React Rework", template: "%s · React Rework" },
  description,
  openGraph: { type: "website", siteName: "React Rework", description },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={cn(
        "antialiased",
        "font-sans",
        geist.variable,
        fontMono.variable
      )}
    >
      <body>{children}</body>
    </html>
  )
}
