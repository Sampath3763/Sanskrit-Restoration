import textToSpeech from "@google-cloud/text-to-speech";

export interface GoogleTtsConfig {
  languageCode: string;
  voiceName?: string;
}

export async function synthesizeWithGoogleTts(
  text: string,
  config: GoogleTtsConfig,
): Promise<Buffer> {
  const client = new textToSpeech.TextToSpeechClient();

  const [response] = await client.synthesizeSpeech({
    input: { text },
    voice: {
      languageCode: config.languageCode,
      name: config.voiceName,
    },
    audioConfig: { audioEncoding: "MP3" },
  });

  const audioContent = response.audioContent;
  if (!audioContent) {
    throw new Error("Google TTS returned empty audio content");
  }

  return Buffer.isBuffer(audioContent)
    ? audioContent
    : Buffer.from(audioContent as Uint8Array);
}
