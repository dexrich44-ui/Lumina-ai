import { GoogleGenAI, ThinkingLevel } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface Message {
  role: "user" | "model" | "system";
  parts: { text?: string; inlineData?: { data: string; mimeType: string } }[];
  id: string;
  timestamp: number;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: number;
}

export const geminiService = {
  async chatStream(messages: Message[], onChunk: (text: string) => void, isMath = false) {
    try {
      const history = messages.slice(0, -1).map(msg => ({
        role: msg.role,
        parts: msg.parts
      }));
      
      const lastMessage = messages[messages.length - 1];

      const stream = await ai.models.generateContentStream({
        model: isMath ? "gemini-3.1-pro-preview" : "gemini-3-flash-preview",
        contents: [...history, { role: "user", parts: lastMessage.parts }],
        config: {
          systemInstruction: isMath 
            ? "You are an elite mathematics and technical science professor. Solve all problems with absolute precision, step-by-step logic, and clear LaTeX notation. For technical course problems, explain the underlying engineering principles. Always verify your final result." 
            : undefined,
          thinkingConfig: { thinkingLevel: isMath ? ThinkingLevel.HIGH : ThinkingLevel.LOW },
        }
      });

      let fullText = "";
      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) {
          fullText += text;
          onChunk(fullText);
        }
      }
      return fullText;
    } catch (error) {
      console.error("Chat Stream Error:", error);
      throw error;
    }
  },

  async generateImage(prompt: string, options: { 
    aspectRatio?: "1:1" | "3:4" | "4:3" | "9:16" | "16:9" | "1:4" | "1:8" | "4:1" | "8:1"; 
    imageSize?: "512px" | "1K" | "2K" | "4K";
    style?: string;
  } = {}) {
    try {
      const finalPrompt = options.style ? `${options.style} style, ${prompt}` : prompt;
      const isHQ = options.imageSize && options.imageSize !== "1K";
      const model = isHQ ? "gemini-3.1-flash-image-preview" : "gemini-2.5-flash-image";
      
      const imageConfig: any = {
        aspectRatio: options.aspectRatio || "1:1"
      };
      
      // imageSize is only officially supported on 3.1-flash-image and 3-pro-image
      if (model === "gemini-3.1-flash-image-preview") {
        imageConfig.imageSize = options.imageSize || "1K";
      }

      const response = await ai.models.generateContent({
        model,
        contents: [{ parts: [{ text: finalPrompt }] }],
        config: {
          imageConfig
        }
      });

      const parts = response.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        if (part.inlineData) {
          return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
        }
      }

      // If no image, but there's a text response, it might be a safety block message or refusal
      if (response.text) {
        throw new Error(`Model Refusal: ${response.text}`);
      }

      throw new Error("No image data returned from Gemini API");
    } catch (error) {
      console.error("Image Generation Error:", error);
      throw error;
    }
  },

  async generateVideo(prompt: string, options: { 
    numberOfVideos?: number; 
    resolution?: '720p' | '1080p'; 
    aspectRatio?: '16:9' | '9:16' | '1:1' 
  } = {}) {
    try {
      const operation = await ai.models.generateVideos({
        model: 'veo-3.1-lite-generate-preview',
        prompt: prompt,
        config: {
          numberOfVideos: options.numberOfVideos || 1,
          resolution: options.resolution || '720p',
          aspectRatio: options.aspectRatio || '16:9'
        }
      });

      while (!operation.done) {
        await new Promise(resolve => setTimeout(resolve, 5000));
        await (operation as any).update();
      }

      const videoDataArray = operation.response?.generatedVideos?.map(v => v.video?.videoBytes).filter(Boolean);
      if (videoDataArray && videoDataArray.length > 0) {
        return videoDataArray.map(data => `data:video/mp4;base64,${data}`);
      }
      throw new Error("No video data returned");
    } catch (error) {
      console.error("Video Generation Error:", error);
      throw error;
    }
  },

  async textToSpeech(text: string) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-tts-preview",
        contents: [{ parts: [{ text: `Say clearly and naturally: ${text}` }] }],
        config: {
          responseModalities: ["AUDIO" as any],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Puck" },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        return `data:audio/wav;base64,${base64Audio}`;
      }
      throw new Error("No audio data returned");
    } catch (error) {
      console.error("TTS Error:", error);
      throw error;
    }
  }
};
