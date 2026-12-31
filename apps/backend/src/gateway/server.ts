import { serve } from "bun";
import { gateway } from "./app";

const env = process.env;
function required(name: string) {
	const value = env[name];
	if (!value) throw new Error("Missing " + name);
	return value;
}
const key = required("OPENROUTER_API_KEY");
const keys = {
	app: required("AI_APP_KEY"),
	incident: required("AI_INCIDENT_KEY"),
	eval: required("AI_EVAL_KEY"),
};
if (new Set(Object.values(keys)).size !== 3)
	throw new Error("Use distinct gateway keys");
const app = gateway({
	keys,
	marker: env.AI_ROLLBACK_FILE,
	baseline: required("PUBLIC_OPENROUTER_MODEL"),
	candidate: env.AI_CANDIDATE,
	percent: Number(env.AI_PERCENT ?? 0),
	upstream: (payload) =>
		fetch("https://openrouter.ai/api/v1/chat/completions", {
			method: "POST",
			headers: {
				Authorization: "Bearer " + key,
				"Content-Type": "application/json",
			},
			body: JSON.stringify(payload),
			signal: AbortSignal.timeout(12000),
		}),
});
serve({
	hostname: env.AI_BIND ?? "127.0.0.1",
	port: 3388,
	fetch: app.fetch,
});
