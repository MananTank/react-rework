import type { NextConfig } from "next"
import { withReactRework } from "react-rework/next"

const nextConfig: NextConfig = {
  transpilePackages: ["@workspace/ui", "react-rework"],
}

export default withReactRework(nextConfig)
