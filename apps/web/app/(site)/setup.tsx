import { Code } from "./code"
import { Highlighted } from "./highlight"
import { snippets } from "./snippets"

/** Which file some code goes in, above that code. */
function File({ name }: { name: string }) {
  return (
    <p className="px-2 py-0.5 font-mono text-[13px] leading-5 text-muted-foreground">
      {name}
    </p>
  )
}

/** The two files to change. */
export function Setup() {
  return (
    <div className="flex flex-col gap-3">
      <Code tabs={<File name="instrumentation-client.ts" />}>
        <Highlighted {...snippets.client} />
      </Code>
      <Code tabs={<File name="next.config.ts" />}>
        <Highlighted {...snippets.config} />
      </Code>
    </div>
  )
}
