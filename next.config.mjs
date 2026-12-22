/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config) => {
    // pdfjs-dist tenta importar `canvas` (Node) opcionalmente; no browser não é necessário.
    config.resolve.alias.canvas = false;
    return config;
  },
};

export default nextConfig;
