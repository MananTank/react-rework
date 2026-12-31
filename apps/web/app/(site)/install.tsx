"use client"

import { useState } from "react"
import { Tabs } from "../tabs"
import { Code } from "./code"

const commands: Record<string, string> = {
  npm: "npm i -D react-rework",
  pnpm: "pnpm add -D react-rework",
  Yarn: "yarn add -D react-rework",
  Bun: "bun add -d react-rework",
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
