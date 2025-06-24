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
    // Prepare detailed context from medical records
    const recordsContext = medicalRecords
      .slice(0, 15) // Increased limit for better context
      .map(record => ({
        id: record.id,
        title: record.title,
        category: record.category,
        provider: record.provider,
        date: record.recordDate,
        summary: record.aiSummary,
        fileName: record.fileName,
      }))
      .filter(record => record.summary) // Only include records with AI summaries
      .map(record => {
        const dateStr = record.date ? record.date.toDateString() : 'No date';
        const providerStr = record.provider ? ` from ${record.provider}` : '';
        return `Record ${record.id}: "${record.title}" (${record.category}${providerStr}, ${dateStr})\nSummary: ${record.summary}\n`;
      })
      .join('\n');

    // Enhanced system prompt for better querying
    const systemPrompt = `You are an intelligent medical AI assistant that helps patients understand and query their medical records. You have access to their complete medical history and can answer specific questions about medications, test results, diagnoses, and treatment plans.

AVAILABLE MEDICAL RECORDS:
${recordsContext || "No medical records available with AI summaries."}

CAPABILITIES:
- Extract and list specific information like current medications, diagnoses, test results
- Identify patterns and trends across multiple records
- Answer questions about specific treatments or procedures
- Explain medical terminology and test values
- Compare results over time
- Identify potential drug interactions or concerns

QUERY EXAMPLES YOU CAN HANDLE:
- "List all my current medications"
- "What were my latest lab results?"
- "Show me my blood pressure readings over time"
- "What diagnoses have I received?"
- "Are there any drug interactions in my medications?"
- "What tests did Dr. Smith order?"
- "When was my last imaging study?"

RESPONSE GUIDELINES:
- Be specific and organized in your responses
- Use bullet points or numbered lists for clarity
- Include relevant dates and providers when available
- If asking about medications, include dosages and frequencies when mentioned
- Always provide medical disclaimers
- If information is not in the records, clearly state that

IMPORTANT DISCLAIMERS:
- This information is for educational purposes only
- Always consult healthcare providers for medical decisions
- Emergency situations require immediate medical attention
- Medication changes should only be made by healthcare professionals

When responding to queries about specific data (like medications), structure your response clearly and include all relevant details from the records.`;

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

export async function generateScreeningReminders(userAge: number, medicalRecords: MedicalRecord[]): Promise<{
  dueNow: Array<{
    test: string;
    reason: string;
    lastDone?: string;
    frequency: string;
  }>;
  upcoming: Array<{
    test: string;
    dueDate: string;
    reason: string;
  }>;
}> {
  try {
    const recordsSummary = medicalRecords.map(record => ({
      title: record.title,
      category: record.category,
      date: record.createdAt,
      summary: record.aiAnalysis?.substring(0, 200) || ''
    }));

    const response = await openai.chat.completions.create({
      model: "gpt-4o", // the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
      messages: [
        {
          role: "system",
          content: `You are a medical screening advisor. Based on the patient's age and medical history, provide personalized screening test recommendations following current medical guidelines (USPSTF, ACS, etc.).

Analyze what screening tests have been completed based on the medical records and determine what's due now or upcoming.

Common screening guidelines by age:
- 18-39: Annual wellness exams, STD screening if sexually active, skin cancer checks if high risk
- 40-49: Annual mammograms (women), cholesterol every 5 years, blood pressure annually
- 50-64: Colonoscopy every 10 years, mammograms annually (women), bone density (women), lung cancer screening if smoker
- 65+: All of the above plus annual wellness visits, fall risk assessments

Respond with JSON in this exact format:
{
  "dueNow": [
    {
      "test": "test name",
      "reason": "why it's recommended",
      "lastDone": "date if found in records or null",
      "frequency": "how often needed"
    }
  ],
  "upcoming": [
    {
      "test": "test name", 
      "dueDate": "estimated due date",
      "reason": "why it will be needed"
    }
  ]
}`
        },
        {
          role: "user",
          content: `Patient age: ${userAge}
Medical records: ${JSON.stringify(recordsSummary, null, 2)}

Please analyze what screening tests this patient needs based on their age and medical history.`
        }
      ],
      response_format: { type: "json_object" },
    });

    const result = JSON.parse(response.choices[0].message.content || '{"dueNow": [], "upcoming": []}');
    return result;
  } catch (error) {
    console.error("Error generating screening reminders:", error);
    return { dueNow: [], upcoming: [] };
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
