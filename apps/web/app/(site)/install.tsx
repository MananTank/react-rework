"use client"

import { useState } from "react"
import { Tabs } from "../tabs"
import { Code } from "./code"

const commands: Record<string, string> = {
  npm: "npm i -D react-puppet",
  pnpm: "pnpm add -D react-puppet",
  Yarn: "yarn add -D react-puppet",
  Bun: "bun add -d react-puppet",
}

export function Install() {
  const [manager, setManager] = useState("npm")
  return (
    <Code
      tabs={
        <Tabs
          legend="Package manager"
          names={Object.keys(commands)}
          value={manager}
          onChange={setManager}
          className="flex w-fit cursor-pointer"
        />
      }
    >
      {commands[manager]}
    </Code>
  )
}
