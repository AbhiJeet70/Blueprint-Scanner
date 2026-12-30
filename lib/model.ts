import { ChatOpenAI } from "@langchain/openai";
import type { AIMessage, BaseMessage } from "@langchain/core/messages";
import { retryWhenBusy } from "./retry.ts";
import { toolDefinitions } from "./tools.ts";

/** Tried in order. The backups come from other companies, so one busy service does not stop a scan. */
export const MODELS = [
  ...new Set([
    process.env.OPENROUTER_MODEL || "google/gemma-4-31b-it:free",
    "particle-ai/particle-1:free",
    "nvidia/nemotron-3.5-super-vl:free",
  ]),
];
export const isLive = () => Boolean(process.env.OPENROUTER_API_KEY);

/** The two ways the graph uses a model: plain JSON replies, and replies that may call tools. */
export type Models = {
  read: (messages: BaseMessage[]) => Promise<AIMessage>;
  think: (messages: BaseMessage[]) => Promise<AIMessage>;
};

export function openRouterModels(signal?: AbortSignal): Models {
  const model = new ChatOpenAI({
    model: MODELS[0],
    modelKwargs: { models: MODELS },
    apiKey: process.env.OPENROUTER_API_KEY,
    configuration: { baseURL: process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1" },
    temperature: 0,
    maxTokens: 12_000,
    timeout: 120_000,
    maxRetries: 0,
  });
  const withTools = model.bindTools(toolDefinitions);
  return {
    read: (messages) =>
      retryWhenBusy(
        () => model.invoke(messages, { signal, response_format: { type: "json_object" } }) as Promise<AIMessage>,
        signal,
      ),
    think: (messages) => retryWhenBusy(() => withTools.invoke(messages, { signal }) as Promise<AIMessage>, signal),
  };
}
