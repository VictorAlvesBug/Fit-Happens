import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O pacote compartilhado é TypeScript puro (sem build), então o Next transpila.
  transpilePackages: ["@fit-happens/shared"],
};

export default nextConfig;
