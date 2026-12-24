import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  // Göreli yollar: statik çıktı herhangi bir alt klasörden de servis edilebilsin
  assetPrefix: process.env.RELATIVE_ASSETS ? "." : undefined,
  images: { unoptimized: true },
};

export default nextConfig;
