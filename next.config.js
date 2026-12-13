/**
 * Static export: the game is 100% client side, so `next build` produces a
 * plain folder (out/) that GitHub Pages can serve.
 * On GitHub Pages the site lives under /<repo>/, set PAGES_BASE_PATH for that build.
 * @type {import('next').NextConfig}
 */
const basePath = process.env.PAGES_BASE_PATH || '';

const nextConfig = {
  output: 'export',
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  transpilePackages: ['three'],
};

module.exports = nextConfig;
