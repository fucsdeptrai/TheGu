import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  devIndicators: false,
  compress: true,
  outputFileTracingIncludes: {
    '/api/thu-guoc{,/**}': ['./public/got-moc/*.webp', './public/got-moc/kham-pha/re-play-net-ve-go.webp'],
  },
};

export default nextConfig;
