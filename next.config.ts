import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The floating dev badge sits on top of the phone UI; hide it for demos.
  devIndicators: false,
  // Lets a local production build run next to the dev server (NEXT_DIST_DIR=.next-build).
  distDir: process.env.NEXT_DIST_DIR || '.next',
};

export default nextConfig;
