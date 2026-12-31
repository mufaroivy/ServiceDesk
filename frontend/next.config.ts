import type { NextConfig } from "next";

const hosted = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
const configuredBackend = process.env.BACKEND_API_URL?.trim();

if (hosted && !configuredBackend) {
    throw new Error("Set BACKEND_API_URL in Vercel to the HTTPS backend origin.");
}

const backend = new URL(configuredBackend || "http://127.0.0.1:5000");

if (
    backend.username ||
    backend.password ||
    backend.search ||
    backend.hash ||
    backend.pathname !== "/"
) {
    throw new Error("BACKEND_API_URL must be a bare origin, without /api, credentials, query or fragment.");
}

const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(backend.hostname);
if (backend.protocol !== "https:" &&
    !(backend.protocol === "http:" && isLocal && !hosted)) {
    throw new Error("BACKEND_API_URL must use HTTPS for online deployment.");
}
if (hosted && isLocal) {
    throw new Error("BACKEND_API_URL must point to the deployed backend, not localhost.");
}

const nextConfig: NextConfig = {
    cacheComponents: false,
    turbopack: {
        root: process.cwd(),
    },
    // Preserve browser-side /api requests so no cross-origin browser calls are needed.
    async rewrites() {
        return [
            {
                source: "/api/:path*",
                destination: `${backend.origin}/api/:path*`,
            },
        ];
    },
};

export default nextConfig;
