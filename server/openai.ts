import OpenAI from "openai";
import fs from "fs";
import path from "path";
import type { MedicalRecord } from "@shared/schema";

const openai = new OpenAI({ 
  apiKey: process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY_ENV_VAR || "default_key"
});

export async function analyzeHealthRecord(filePath: string, mimeType: string): Promise<string> {
  try {
    // the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
    if (mimeType.startsWith('image/')) {
      // For images, use vision API
      const imageBuffer = fs.readFileSync(filePath);
      const base64Image = imageBuffer.toString('base64');

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "system",
            content: "You are a medical AI assistant specialized in analyzing medical records and health documents. Analyze the provided medical document and provide a concise, professional summary of the key findings, test results, diagnoses, and recommendations. Focus on medically relevant information that would be useful for both patients and healthcare providers. Always include a disclaimer about consulting healthcare professionals."
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Please analyze this medical document and provide a comprehensive summary of the key medical information, findings, and recommendations."
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:${mimeType};base64,${base64Image}`
                }
              }
            ],
          },
        ],
        max_tokens: 1000,
      });

      return response.choices[0].message.content || "Unable to analyze document";
    } else if (mimeType === 'application/pdf') {
      // For PDFs, we would need a PDF parsing library
      // For now, return a placeholder
      return "PDF document uploaded successfully. AI analysis of PDF content is coming soon. Please consult with your healthcare provider for detailed review.";
    } else {
      throw new Error("Unsupported file type for AI analysis");
    }
  } catch (error) {
    console.error("AI analysis error:", error);
    throw new Error(`Failed to analyze health record: ${error.message}`);
  }
}

export async function chatWithAI(userMessage: string, medicalRecords: MedicalRecord[]): Promise<string> {
  try {
    // Prepare context from medical records
    const recordsContext = medicalRecords
      .slice(0, 10) // Limit to recent records to avoid token limits
      .map(record => ({
        title: record.title,
        category: record.category,
        provider: record.provider,
        date: record.recordDate,
        summary: record.aiSummary,
      }))
      .filter(record => record.summary) // Only include records with AI summaries
      .map(record => `${record.title} (${record.category}, ${record.date?.toDateString()}): ${record.summary}`)
      .join('\n\n');

    const systemPrompt = `You are a helpful medical AI assistant for patients. You can help them understand their medical records and provide general health information. 

Available medical records context:
${recordsContext || "No medical records available with summaries."}

Guidelines:
- Provide helpful, accurate information about the user's medical records
- Always include disclaimers about consulting healthcare professionals
- Never provide specific medical advice or diagnoses
- Be empathetic and patient-focused
- If asked about records not in the context, explain that you don't have access to that information
- Focus on helping patients understand their existing medical information

IMPORTANT: Always remind users that this information is for educational purposes only and they should consult their healthcare provider for medical advice.`;

    // the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: systemPrompt
        },
        {
          role: "user",
          content: userMessage
        }
      ],
      max_tokens: 800,
      temperature: 0.7,
    });

    return response.choices[0].message.content || "I'm sorry, I couldn't process your request. Please try asking a different question about your medical records.";
  } catch (error) {
    console.error("Chat AI error:", error);
    return "I apologize, but I'm currently unable to process your request. Please try again later or consult with your healthcare provider.";
  }
}

export async function analyzeForProvider(records: MedicalRecord[], analysisType: 'symptoms' | 'interactions' | 'trends'): Promise<string> {
  try {
    const recordsData = records.map(record => ({
      title: record.title,
      category: record.category,
      date: record.recordDate,
      summary: record.aiSummary,
    }));

    let prompt = "";
    switch (analysisType) {
      case 'symptoms':
        prompt = "Analyze the provided medical records for symptom patterns, recurring issues, and potential correlations. Provide a professional medical summary for healthcare providers.";
        break;
      case 'interactions':
        prompt = "Analyze the medical records for potential drug interactions, contraindications, and medication-related concerns. Focus on pharmaceutical safety for healthcare providers.";
        break;
      case 'trends':
        prompt = "Analyze the medical records for health trends over time, progression of conditions, and notable changes in health status. Provide insights for healthcare providers.";
        break;
    }

    // the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: "You are a medical AI assistant designed to help healthcare providers analyze patient medical records. Provide professional, clinical insights based on the available data."
        },
        {
          role: "user",
          content: `${prompt}\n\nMedical Records Data:\n${JSON.stringify(recordsData, null, 2)}`
        }
      ],
      max_tokens: 1200,
      temperature: 0.3, // Lower temperature for more focused medical analysis
    });

    return response.choices[0].message.content || "Unable to complete analysis at this time.";
  } catch (error) {
    console.error("Provider analysis error:", error);
    throw new Error(`Failed to complete provider analysis: ${error.message}`);
  }
}
