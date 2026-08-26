import { env } from "@mali-opd/env/backend";
import { OpenAI } from "openai";

export const client = new OpenAI({
	baseURL: "https://openrouter.ai/api/v1",
	apiKey: env.OPENROUTER_API_KEY,
});

export const MODEL = env.PUBLIC_OPENROUTER_MODEL;

// Locks every completion to the Cerebras endpoint on OpenRouter — no silent
// fallback to another provider (which could serve a different quantization
// or drop Cerebras' speed advantage).
const CEREBRAS_ONLY_ROUTING: { only: string[]; allow_fallbacks: boolean } = {
	only: ["cerebras"],
	allow_fallbacks: false,
};

type ChatCompletionParams =
	OpenAI.Chat.ChatCompletionCreateParamsNonStreaming & {
		provider?: {
			only?: string[];
			allow_fallbacks?: boolean;
		};
	};

export function createChatCompletion(
	params: OpenAI.Chat.ChatCompletionCreateParamsNonStreaming
): Promise<OpenAI.Chat.ChatCompletion> {
	const request: ChatCompletionParams = {
		...params,
		provider: CEREBRAS_ONLY_ROUTING,
	};
	return client.chat.completions.create(
		request as OpenAI.Chat.ChatCompletionCreateParamsNonStreaming
	);
}
