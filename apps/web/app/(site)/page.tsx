import { Install } from "./install"
import { Setup } from "./setup"

const heading = "mb-3 leading-normal font-medium text-foreground"

const abilities = [
  ["Pick", "Point at anything on the page to find its component."],
  ["Change", "Edit props and state, and see the result right away."],
  ["Force", "Hold a loading or error state open while you style it."],
  ["Edit", "Open the component’s file on the page, and save it to disk."],
]

export default function Page() {
  return (
    <>
      <div className="pt-14 min-[1120px]:pt-28">
        <h1 className="text-3xl font-medium tracking-[-0.02em] text-foreground">
          React Puppet
        </h1>
        <p className="mt-2 max-w-[33rem] text-pretty">
          Pick anything on your page and change its props, state and code while
          you look at it. It runs inside your Next.js app, only during
          development.
        </p>
      </div>

      <dl className="mt-10 grid gap-x-8 gap-y-6 sm:grid-cols-2">
        {abilities.map(([name, text]) => (
          <div key={name}>
            <dt className="font-medium text-foreground">{name}</dt>
            <dd className="mt-0.5 text-pretty">{text}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-12">
        <h2 className={heading}>Install</h2>
        <Install />
      </section>

      <section className="mt-12">
        <h2 className={heading}>Set up</h2>
        <Setup />
      </section>
    </>
  )
}
