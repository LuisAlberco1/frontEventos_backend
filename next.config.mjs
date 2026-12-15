/** @type {import('next').NextConfig} */
const nextConfig = {
  // Permite abrir el front desde 127.0.0.1 además de localhost (ambos están permitidos por el contrato).
  allowedDevOrigins: ['127.0.0.1'],
};

export default nextConfig;
