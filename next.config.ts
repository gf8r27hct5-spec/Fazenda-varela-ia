import type { NextConfig } from 'next';
const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: '4mb' } },
  async rewrites() {
    // Opt-in only in isolated QA until the integrated field workflow is validated.
    return process.env.OFFLINE_INTEGRATED_FEED_ENABLED === 'true'
      ? { beforeFiles: [{ source: '/painel/consumo-suplementos', destination: '/offline-fazenda.html', missing: [{ type: 'query', key: 'historico' }] }], afterFiles: [], fallback: [] }
      : [];
  },
};
export default nextConfig;
