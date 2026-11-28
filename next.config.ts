import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The floating dev badge sits on top of the phone UI; hide it for demos.
  devIndicators: false,
};

export default nextConfig;
