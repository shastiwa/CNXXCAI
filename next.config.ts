import type { NextConfig } from "next";

// Dev only. The dev server answers only to localhost unless other host names are listed here, for example the
// computer's own name when you open the app as http://my-pc:3000. Comma separated, host names only (no http://, no port).
const allowedDevOrigins = (process.env.DEV_ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

const nextConfig: NextConfig = { allowedDevOrigins };
export default nextConfig;
