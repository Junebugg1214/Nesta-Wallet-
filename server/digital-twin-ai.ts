import OpenAI from "openai";
import { storage } from "./storage";
import type { MedicalRecord } from "@shared/schema";

// the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export interface DigitalTwinAnalysis {
  healthScore: number;
  metrics: Array<{
    metricType: string;
    name: string;
    value: number;
    unit: string;
    rangeMin: number;
    rangeMax: number;
    trend: "improving" | "stable" | "declining";
    source?: string;
  }>;
  predictions: Array<{
    condition: string;
    riskLevel: "low" | "medium" | "high";
    probability: number;
    timeframe: string;
    factors: string[];
    recommendations: string[];
    confidence: number;
  }>;
  insights: Array<{
    type: "insight" | "recommendation" | "alert";
    title: string;
    content: string;
    priority: "low" | "medium" | "high";
    category: string;
    isActionable: boolean;
  }>;
}

export async function generateDigitalTwinFromMedicalRecords(
  userId: string,
  records: MedicalRecord[]
): Promise<DigitalTwinAnalysis> {
  try {
    // Create summary of medical records for AI analysis
    const recordsSummary = records.map(record => ({
      title: record.title,
      category: record.category,
      recordDate: record.recordDate,
      aiSummary: record.aiSummary,
      provider: record.provider,
    }));

    const prompt = `
As a medical AI assistant, analyze the following patient's medical records and create a comprehensive digital twin profile. Provide a detailed health assessment with predictive insights.

Medical Records:
${JSON.stringify(recordsSummary, null, 2)}

Create a digital twin analysis that includes:

1. Overall health score (0-100) based on available data
2. Key health metrics extracted from the records
3. Risk predictions for potential health conditions
4. Personalized insights and recommendations

Please respond with JSON in this exact format:
{
  "healthScore": number,
  "metrics": [
    {
      "metricType": "string (e.g., blood_pressure, heart_rate, bmi)",
      "name": "string (display name)",
      "value": number,
      "unit": "string",
      "rangeMin": number,
      "rangeMax": number,
      "trend": "improving|stable|declining",
      "source": "string (which record this came from)"
    }
  ],
  "predictions": [
    {
      "condition": "string",
      "riskLevel": "low|medium|high",
      "probability": number (0-100),
      "timeframe": "string (e.g., 'next 6 months')",
      "factors": ["factor1", "factor2"],
      "recommendations": ["rec1", "rec2"],
      "confidence": number (0-100)
    }
  ],
  "insights": [
    {
      "type": "insight|recommendation|alert",
      "title": "string",
      "content": "string",
      "priority": "low|medium|high",
      "category": "string (e.g., lifestyle, medication)",
      "isActionable": boolean
    }
  ]
}

Focus on providing medically accurate, evidence-based analysis. If insufficient data is available for certain metrics, provide reasonable estimates based on general population data for the apparent age/demographics.
`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: "You are a medical AI specialist creating digital health twins. Provide accurate, evidence-based health analysis in valid JSON format."
        },
        {
          role: "user",
          content: prompt
        }
      ],
      response_format: { type: "json_object" },
      temperature: 0.3,
    });

    const analysis = JSON.parse(response.choices[0].message.content || "{}");
    return analysis;

  } catch (error) {
    console.error("Error generating digital twin:", error);
    // Return a basic fallback analysis
    return {
      healthScore: 75,
      metrics: [
        {
          metricType: "general_health",
          name: "General Health Index",
          value: 75,
          unit: "score",
          rangeMin: 0,
          rangeMax: 100,
          trend: "stable",
        }
      ],
      predictions: [
        {
          condition: "General Health Monitoring",
          riskLevel: "low",
          probability: 20,
          timeframe: "next 12 months",
          factors: ["Regular health checkups needed"],
          recommendations: ["Continue regular health monitoring", "Maintain healthy lifestyle"],
          confidence: 70,
        }
      ],
      insights: [
        {
          type: "recommendation",
          title: "Health Monitoring",
          content: "Continue regular health checkups to maintain optimal health.",
          priority: "medium",
          category: "preventive",
          isActionable: true,
        }
      ]
    };
  }
}

export async function updateDigitalTwinWithNewRecord(
  userId: string,
  newRecord: MedicalRecord
): Promise<void> {
  try {
    const twin = await storage.getDigitalTwin(userId);
    if (!twin) return;

    // Get existing metrics for comparison
    const existingMetrics = await storage.getHealthMetrics(twin.id);
    
    // Analyze the new record for additional insights
    const prompt = `
Analyze this new medical record and determine if it provides any new health metrics or insights:

Record: ${JSON.stringify({
  title: newRecord.title,
  category: newRecord.category,
  aiSummary: newRecord.aiSummary,
  recordDate: newRecord.recordDate,
})}

Existing metrics: ${JSON.stringify(existingMetrics.map(m => ({ name: m.name, value: m.value, unit: m.unit })))}

If this record contains new health data (lab values, vital signs, etc.), extract them. 
Respond with JSON:
{
  "newMetrics": [
    {
      "metricType": "string",
      "name": "string",
      "value": number,
      "unit": "string",
      "rangeMin": number,
      "rangeMax": number,
      "trend": "improving|stable|declining"
    }
  ],
  "insights": [
    {
      "type": "insight|recommendation|alert",
      "title": "string",
      "content": "string",
      "priority": "low|medium|high",
      "category": "string",
      "isActionable": boolean
    }
  ]
}
`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      temperature: 0.3,
    });

    const analysis = JSON.parse(response.choices[0].message.content || "{}");

    // Add new metrics if found
    if (analysis.newMetrics?.length > 0) {
      for (const metric of analysis.newMetrics) {
        await storage.createHealthMetric({
          twinId: twin.id,
          ...metric,
          source: newRecord.title,
          recordedAt: newRecord.recordDate || new Date(),
        });
      }
    }

    // Add new insights
    if (analysis.insights?.length > 0) {
      for (const insight of analysis.insights) {
        await storage.createTwinInsight({
          twinId: twin.id,
          ...insight,
          sourceData: { recordId: newRecord.id, recordTitle: newRecord.title },
        });
      }
    }

    // Update twin's last sync time
    await storage.updateDigitalTwin(twin.id, { lastSync: new Date() });

  } catch (error) {
    console.error("Error updating digital twin with new record:", error);
  }
}

export async function generateHealthPredictions(
  userId: string,
  records: MedicalRecord[]
): Promise<Array<{
  condition: string;
  riskLevel: "low" | "medium" | "high";
  probability: number;
  timeframe: string;
  factors: string[];
  recommendations: string[];
  confidence: number;
}>> {
  try {
    const prompt = `
Based on the following medical history, provide evidence-based health risk predictions:

Medical Records: ${JSON.stringify(records.map(r => ({
  title: r.title,
  category: r.category,
  aiSummary: r.aiSummary,
  recordDate: r.recordDate,
})))}

Analyze for potential future health risks considering:
- Existing conditions and their progression
- Risk factors present in the records
- Preventive screening recommendations
- Family history if mentioned

Respond with JSON array of predictions:
[
  {
    "condition": "specific condition name",
    "riskLevel": "low|medium|high",
    "probability": number (0-100),
    "timeframe": "specific timeframe (e.g., 'within 2 years')",
    "factors": ["risk factor 1", "risk factor 2"],
    "recommendations": ["specific recommendation 1", "specific recommendation 2"],
    "confidence": number (0-100)
  }
]

Focus on the top 3-5 most relevant predictions based on the available data.
`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: "You are a medical risk assessment specialist. Provide evidence-based predictions in valid JSON format."
        },
        {
          role: "user",
          content: prompt
        }
      ],
      response_format: { type: "json_object" },
      temperature: 0.3,
    });

    const predictions = JSON.parse(response.choices[0].message.content || "[]");
    return Array.isArray(predictions) ? predictions : predictions.predictions || [];

  } catch (error) {
    console.error("Error generating health predictions:", error);
    return [];
  }
}