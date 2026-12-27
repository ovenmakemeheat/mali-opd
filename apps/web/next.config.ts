import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const corsOrigin = process.env.CORS_ORIGIN || "*";
const workspaceRoot = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../.."
);

const nextConfig: NextConfig = {
	output: "standalone",
	outputFileTracingRoot: workspaceRoot,
	typedRoutes: true,
	reactCompiler: true,
	async headers() {
		return [
			{
				source: "/v1/:path*",
				headers: [
					{ key: "Access-Control-Allow-Credentials", value: "true" },
					{ key: "Access-Control-Allow-Origin", value: corsOrigin },
					{
						key: "Access-Control-Allow-Methods",
						value: "GET,OPTIONS,PATCH,DELETE,POST,PUT",
					},
					{
						key: "Access-Control-Allow-Headers",
						value:
							"X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization",
					},
				],
			},
		];
	},
};

export default nextConfig;
