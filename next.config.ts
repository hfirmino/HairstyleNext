import type { NextConfig } from "next";

const config: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        // O browser só pode contactar este site: garante que nada na página envia a fotografia para outro lado.
        headers: [{ key: "Content-Security-Policy", value: "connect-src 'self' blob: data:" }],
      },
    ];
  },
};

export default config;
