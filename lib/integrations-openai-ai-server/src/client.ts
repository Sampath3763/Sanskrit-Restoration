import OpenAI from "openai";

type Provider = "groq" | "openai";

const groqApiKey = process.env.GROQ_API_KEY;
const groqBaseURL =
  process.env.GROQ_BASE_URL ?? "https://api.groq.com/openai/v1";

const openaiApiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
const openaiBaseURL = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;

let provider: Provider;
let apiKey: string | undefined;
let baseURL: string | undefined;

if (groqApiKey) {
  provider = "groq";
  apiKey = groqApiKey;
  baseURL = groqBaseURL;
} else {
  provider = "openai";
  apiKey = openaiApiKey;
  baseURL = openaiBaseURL;
}

if (!baseURL) {
  throw new Error(
    provider === "groq"
      ? "A Groq base URL was not provided. Set GROQ_BASE_URL or rely on the default https://api.groq.com/openai/v1."
      : "AI_INTEGRATIONS_OPENAI_BASE_URL must be set. Did you forget to provision the OpenAI AI integration?",
  );
}

if (!apiKey) {
  throw new Error(
    provider === "groq"
      ? "GROQ_API_KEY must be set before using the Groq provider."
      : "AI_INTEGRATIONS_OPENAI_API_KEY must be set. Did you forget to provision the OpenAI AI integration?",
  );
}

export const llmProvider: Provider = provider;

export const openai = new OpenAI({
  apiKey,
  baseURL,
});
