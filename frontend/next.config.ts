import type { NextConfig } from "next";

// `npm run build:mobile` sets BUILD_TARGET=mobile and produces a static
// bundle in out/ that Capacitor packages into the iOS and Android apps.
const isMobileBuild = process.env.BUILD_TARGET === "mobile";

const nextConfig: NextConfig = isMobileBuild
  ? {
      output: "export",
      trailingSlash: true,
      images: { unoptimized: true },
    }
  : {
      // Keep invite and group links shared before the move working on the web.
      async redirects() {
        return [
          {
            source: "/join/:code",
            destination: "/join?code=:code",
            permanent: true,
          },
          {
            source: "/groups/:id/:section",
            destination: "/group/:section?id=:id",
            permanent: true,
          },
          {
            source: "/groups/:id",
            destination: "/group?id=:id",
            permanent: true,
          },
        ];
      },
    };

export default nextConfig;
