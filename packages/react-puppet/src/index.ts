import { instrument } from "bippy"

if (typeof window !== "undefined") {
  // A page can have several copies of React, and only seeing a root render
  // tells which one it belongs to. An edit needs that one. The first render can
  // be the only one, so listen before React starts, and load the rest after.
  instrument({ name: "react-puppet-early", onCommitFiberRoot() {} })
  void import("./start.tsx").then(({ start }) => start())
}
