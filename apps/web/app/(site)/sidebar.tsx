"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { groups, sections } from "./sections"

/** The section being read: the last one to pass the top third of the window. */
function useCurrentSection(reading: boolean) {
  const [current, setCurrent] = useState(sections[0].id)
  useEffect(() => {
    if (!reading) return
    const ids = sections.map(({ id }) => id)
    function update() {
      const { scrollHeight } = document.documentElement
      // The last sections are too short to ever get that far up.
      const atEnd = innerHeight + scrollY >= scrollHeight - 2
      const passed = ids.findLast((id) => {
        const section = document.getElementById(id)
        return section && section.getBoundingClientRect().top < innerHeight / 3
      })
      setCurrent((atEnd ? ids.at(-1) : passed) ?? ids[0])
    }
    update()
    addEventListener("scroll", update, { passive: true })
    addEventListener("resize", update)
    return () => {
      removeEventListener("scroll", update)
      removeEventListener("resize", update)
    }
  }, [reading])
  return reading ? current : undefined
}

const item =
  "block py-1 text-sm leading-normal text-subtle-foreground outline-offset-2 transition-colors duration-150 hover:text-foreground focus-visible:outline-2 aria-[current]:font-medium aria-[current]:text-foreground max-[1119px]:py-2"

function Links({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const current = useCurrentSection(pathname === "/docs")
  return (
    <>
      <Link
        href="/"
        aria-current={pathname === "/" ? "page" : undefined}
        onClick={onNavigate}
        className={item}
      >
        Home
      </Link>
      {groups.map(({ label, sections }) => (
        <ul key={label} aria-label={label} className="mt-4">
          {sections.map(({ id, title }) => (
            <li key={id}>
              <Link
                href={`/docs#${id}`}
                aria-current={id === current ? "location" : undefined}
                onClick={onNavigate}
                className={item}
              >
                {title}
              </Link>
            </li>
          ))}
        </ul>
      ))}
    </>
  )
}

/** Links to everything: beside the column, or folded away above it. */
export function Sidebar() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <nav
        aria-label="Pages"
        className="fixed top-28 bottom-4 left-[max(4rem,50%-39rem)] w-44 overflow-y-auto max-[1119px]:hidden"
      >
        <Links />
      </nav>
      <nav
        aria-label="Pages"
        className="relative z-10 mx-auto w-full max-w-[623px] px-6 pt-3 min-[1120px]:hidden"
      >
        <button
          type="button"
          aria-expanded={open}
          aria-controls="folded-pages"
          onClick={() => setOpen(!open)}
          className="group flex w-full items-center justify-between border-b-[0.5px] py-3 font-medium text-foreground outline-offset-2 focus-visible:outline-2"
        >
          Menu
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="size-5 fill-none stroke-subtle-foreground stroke-[1.5] duration-200 ease-out group-aria-expanded:rotate-180 motion-safe:transition-transform"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m5 8 5 5 5-5" />
          </svg>
        </button>
        <div
          id="folded-pages"
          inert={!open}
          // Over the page, so closing it doesn't move what you jump to.
          className="absolute inset-x-6 top-full grid grid-rows-[0fr] bg-background transition-[grid-template-rows] duration-200 ease-out data-open:grid-rows-[1fr] motion-reduce:transition-none"
          data-open={open || undefined}
        >
          <div className="overflow-hidden">
            <div className="border-b-[0.5px] py-3">
              <Links onNavigate={() => setOpen(false)} />
            </div>
          </div>
        </div>
      </nav>
    </>
  )
}
