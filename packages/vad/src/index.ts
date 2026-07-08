export { baseAssetPath } from "./asset-path";
export { defaultModelFetcher } from "./default-model-fetcher";
export type { FrameProcessorOptions } from "./frame-processor";
export { FrameProcessor } from "./frame-processor";
export { Message } from "./messages";
export type { NonRealTimeVADOptions } from "./non-real-time-vad";
export { NonRealTimeVAD } from "./non-real-time-vad";

import {
	arrayBufferToBase64,
	audioFileToArray,
	encodeWAV,
	minFramesForTargetMS,
} from "./utils";

export const utils = {
	audioFileToArray,
	minFramesForTargetMS,
	arrayBufferToBase64,
	encodeWAV,
};

export type { RealTimeVADOptions } from "./real-time-vad";
export {
	DEFAULT_MODEL,
	getDefaultRealTimeVADOptions,
	MicVAD,
} from "./real-time-vad";
