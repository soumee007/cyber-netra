import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "export",
  trailingSlash: true,
  basePath: "/cyber-netra",
  assetPrefix: "/cyber-netra",
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
