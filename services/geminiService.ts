import { GoogleGenAI } from "@google/genai";
import { Document, BotConfig } from "../types";

// Initialize the client
const getClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) throw new Error("API_KEY not found in environment");
  return new GoogleGenAI({ apiKey });
};

/**
 * Simulates a RAG (Retrieval Augmented Generation) query.
 * In a real backend, this would:
 * 1. Embed the query using an embedding model.
 * 2. Query ChromaDB/Vector Store for nearest chunks.
 * 3. Construct the prompt.
 * 
 * Here, we filter in-memory documents and pass relevant text to Gemini.
 */
export const generateBotResponse = async (
  userQuery: string,
  documents: Document[],
  botConfig: BotConfig,
  history: { role: string; parts: { text: string }[] }[]
) => {
  try {
    const ai = getClient();
    
    // 1. Simple "Retrieval" Simulation: Combine text from 'Indexed' documents
    // In production, this is where vector search happens.
    const knowledgeBaseContext = documents
      .filter(d => d.status === 'indexed')
      .map(d => `Source (${d.name}):\n${d.content}`)
      .join("\n\n");

    // 2. Construct System Instruction
    const systemInstruction = `
      You are ${botConfig.name}, an AI assistant for a company.
      Your tone should be: ${botConfig.tone}.
      
      Bot Description: ${botConfig.description}
      
      Specific Instructions:
      ${botConfig.systemInstruction}
      
      KNOWLEDGE BASE:
      Use the following context to answer the user's question. If the answer is not in the context, 
      politely say you don't have that information based on the company documents provided.
      
      ${knowledgeBaseContext ? knowledgeBaseContext : "No documents available yet."}
    `;

    // 3. Generate Content
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        ...history,
        { role: 'user', parts: [{ text: userQuery }] }
      ],
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.7,
      }
    });

    return response.text || "I'm sorry, I couldn't generate a response.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Error connecting to AI service. Please check your API Key.";
  }
};