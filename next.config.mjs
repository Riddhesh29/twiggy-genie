import path from "node:path";
import { fileURLToPath } from "node:url";

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  reactStrictMode: true,
  devIndicators: false,
  serverExternalPackages: ["@prisma/client", "prisma"],
  outputFileTracingRoot: path.dirname(fileURLToPath(import.meta.url))
};

export default nextConfig;

