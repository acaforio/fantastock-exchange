import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cartella di build separata per l'istanza di collaudo (npm run dev:test)
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // PGlite (database locale) e yahoo-finance2 girano solo lato server
  serverExternalPackages: ["@electric-sql/pglite", "yahoo-finance2"],
};

export default nextConfig;
