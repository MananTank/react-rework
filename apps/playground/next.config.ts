import type { NextConfig } from "next"
import { withReactPuppet } from "react-puppet/next"

const nextConfig: NextConfig = {
  transpilePackages: ["@workspace/ui", "react-puppet"],
}

export default withReactPuppet(nextConfig)
