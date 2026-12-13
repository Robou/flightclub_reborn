/** @type {import('next').NextConfig} */
const nextConfig = {
  // Three.js requires transpilation of certain ESM packages
  transpilePackages: ['three'],
};

module.exports = nextConfig;
