import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O site vive dentro do workspace do boilerplate; fixa a raiz para o Turbopack.
  turbopack: { root: process.cwd() },
  // As imagens locais já são pequenas; servir os originais evita depender de
  // um serviço de otimização específico da hospedagem.
  images: { unoptimized: true },
  // Os anexos sobem direto para o Storage; as actions só recebem texto.
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
};

export default nextConfig;
