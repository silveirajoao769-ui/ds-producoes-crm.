import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: {
    "/api/setup/schema": ["./database/schema.sql"]
  }
};

export default nextConfig;
