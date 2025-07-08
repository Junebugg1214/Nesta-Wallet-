import OpenAI from "openai";
import { storage } from "./storage";
import type { MedicalRecord, User, DigitalTwinMetric } from "@shared/schema";

// the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export interface ResearchQuery {
  id: string;
  userId: string;
  question: string;
  category: string;
  status: 'pending' | 'completed' | 'failed';
  createdAt: Date;
  completedAt?: Date;
  results?: ResearchResults;
}

export interface ResearchResults {
  summary: string;
  findings: Array<{
    title: string;
    description: string;
    relevance: 'high' | 'medium' | 'low';
    evidence: string;
    recommendations?: string[];
  }>;
  riskAssessment?: {
    level: 'low' | 'medium' | 'high';
    factors: string[];
    score: number;
  };
  clinicalTrials?: Array<{
    title: string;
    phase: string;
    location: string;
    eligibility: string;
    url?: string;
  }>;
  personalizedInsights: Array<{
    insight: string;
    basedOn: string[];
    actionable: boolean;
  }>;
}

export class MedicalResearchAI {
  private researchQueries: Map<string, ResearchQuery> = new Map();

  async generatePatientProfile(userId: string): Promise<string> {
    try {
      // Get user's medical records
      const records = await storage.getMedicalRecords(userId);
      
      // Get digital twin data
      const digitalTwin = await storage.getDigitalTwin(userId);
      
      // Get wearable data (recent)
      const wearableData = await storage.getWearableData(userId, 30); // Last 30 days

      // Create comprehensive patient profile
      const profile = {
        demographics: {
          age: this.extractAge(records),
          conditions: this.extractConditions(records),
          medications: this.extractMedications(records),
          allergies: this.extractAllergies(records),
        },
        healthMetrics: digitalTwin?.metrics || [],
        vitalSigns: this.extractVitalSigns(wearableData),
        riskFactors: digitalTwin?.predictions || [],
        recentSymptoms: this.extractSymptoms(records),
        familyHistory: this.extractFamilyHistory(records),
        lifestyle: this.extractLifestyle(wearableData),
      };

      return JSON.stringify(profile, null, 2);
    } catch (error) {
      console.error("Error generating patient profile:", error);
      return "{}";
    }
  }

  async conductResearch(userId: string, question: string, category: string): Promise<string> {
    const queryId = `research_${userId}_${Date.now()}`;
    
    try {
      // Create research query record
      const researchQuery: ResearchQuery = {
        id: queryId,
        userId,
        question,
        category,
        status: 'pending',
        createdAt: new Date(),
      };
      
      this.researchQueries.set(queryId, researchQuery);

      // Generate patient profile for context
      const patientProfile = await this.generatePatientProfile(userId);

      // Create research prompt
      const researchPrompt = this.createResearchPrompt(question, category, patientProfile);

      // Get AI research results
      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "system",
            content: `You are a medical research AI assistant conducting personalized research for a specific patient. 
            Provide comprehensive, evidence-based research results in JSON format. Include:
            - summary: Brief overview of findings
            - findings: Array of specific research findings with relevance scores
            - riskAssessment: Patient-specific risk evaluation
            - clinicalTrials: Relevant ongoing trials (if applicable)
            - personalizedInsights: Actionable insights based on patient data
            
            Base your research on the patient's actual health profile and ensure all recommendations are personalized.
            Always include evidence sources and specify confidence levels.`
          },
          {
            role: "user",
            content: researchPrompt
          }
        ],
        response_format: { type: "json_object" },
        max_tokens: 2000,
      });

      const results = JSON.parse(response.choices[0].message.content || '{}') as ResearchResults;

      // Update research query with results
      researchQuery.results = results;
      researchQuery.status = 'completed';
      researchQuery.completedAt = new Date();
      
      this.researchQueries.set(queryId, researchQuery);

      // Store in database
      await storage.saveResearchQuery(researchQuery);

      return queryId;
    } catch (error) {
      console.error("Error conducting research:", error);
      
      // Update query status to failed
      const query = this.researchQueries.get(queryId);
      if (query) {
        query.status = 'failed';
        this.researchQueries.set(queryId, query);
      }
      
      throw error;
    }
  }

  async getResearchHistory(userId: string): Promise<ResearchQuery[]> {
    try {
      return await storage.getResearchQueries(userId);
    } catch (error) {
      console.error("Error getting research history:", error);
      return [];
    }
  }

  async getResearchQuery(queryId: string): Promise<ResearchQuery | null> {
    try {
      return this.researchQueries.get(queryId) || await storage.getResearchQuery(queryId);
    } catch (error) {
      console.error("Error getting research query:", error);
      return null;
    }
  }

  private createResearchPrompt(question: string, category: string, patientProfile: string): string {
    return `
Research Category: ${category}
Patient Question: ${question}

Patient Health Profile:
${patientProfile}

Please conduct comprehensive medical research based on this specific patient's health profile. Consider:

1. The patient's current conditions, medications, and health status
2. Age-appropriate recommendations and risk factors
3. Latest medical research and clinical guidelines
4. Potential drug interactions and contraindications
5. Personalized risk assessment based on their health data
6. Relevant clinical trials they might be eligible for
7. Lifestyle modifications specific to their health metrics

Provide detailed, evidence-based findings that are specifically tailored to this patient's health profile.
Include confidence levels and evidence sources for all recommendations.
`;
  }

  private extractAge(records: MedicalRecord[]): number | null {
    // Try to extract age from medical records
    const ageRecord = records.find(r => 
      r.summary?.toLowerCase().includes('age') || 
      r.summary?.toLowerCase().includes('years old')
    );
    
    if (ageRecord) {
      const ageMatch = ageRecord.summary?.match(/(\d+)\s*years?\s*old/i);
      if (ageMatch) {
        return parseInt(ageMatch[1]);
      }
    }
    
    return null;
  }

  private extractConditions(records: MedicalRecord[]): string[] {
    const conditions: string[] = [];
    
    records.forEach(record => {
      if (record.category === 'diagnosis' || record.summary?.toLowerCase().includes('diagnosis')) {
        conditions.push(record.title);
      }
    });
    
    return [...new Set(conditions)];
  }

  private extractMedications(records: MedicalRecord[]): string[] {
    const medications: string[] = [];
    
    records.forEach(record => {
      if (record.category === 'medications' || record.summary?.toLowerCase().includes('medication')) {
        medications.push(record.title);
      }
    });
    
    return [...new Set(medications)];
  }

  private extractAllergies(records: MedicalRecord[]): string[] {
    const allergies: string[] = [];
    
    records.forEach(record => {
      if (record.summary?.toLowerCase().includes('allerg')) {
        allergies.push(record.title);
      }
    });
    
    return [...new Set(allergies)];
  }

  private extractVitalSigns(wearableData: any[]): any {
    if (!wearableData || wearableData.length === 0) return {};
    
    const latest = wearableData[wearableData.length - 1];
    return {
      heartRate: latest.heartRate,
      bloodPressure: latest.bloodPressure,
      weight: latest.weight,
      steps: latest.steps,
      sleep: latest.sleep,
    };
  }

  private extractSymptoms(records: MedicalRecord[]): string[] {
    const symptoms: string[] = [];
    
    records.forEach(record => {
      if (record.summary?.toLowerCase().includes('symptom') || 
          record.summary?.toLowerCase().includes('complaint')) {
        symptoms.push(record.title);
      }
    });
    
    return [...new Set(symptoms)];
  }

  private extractFamilyHistory(records: MedicalRecord[]): string[] {
    const familyHistory: string[] = [];
    
    records.forEach(record => {
      if (record.summary?.toLowerCase().includes('family history')) {
        familyHistory.push(record.title);
      }
    });
    
    return [...new Set(familyHistory)];
  }

  private extractLifestyle(wearableData: any[]): any {
    if (!wearableData || wearableData.length === 0) return {};
    
    const avgSteps = wearableData.reduce((sum, d) => sum + (d.steps || 0), 0) / wearableData.length;
    const avgSleep = wearableData.reduce((sum, d) => sum + (d.sleep || 0), 0) / wearableData.length;
    
    return {
      activityLevel: avgSteps > 8000 ? 'high' : avgSteps > 5000 ? 'moderate' : 'low',
      sleepQuality: avgSleep > 7 ? 'good' : avgSleep > 6 ? 'fair' : 'poor',
      exerciseFrequency: this.calculateExerciseFrequency(wearableData),
    };
  }

  private calculateExerciseFrequency(wearableData: any[]): string {
    const activeDays = wearableData.filter(d => (d.steps || 0) > 5000).length;
    const percentage = (activeDays / wearableData.length) * 100;
    
    if (percentage > 80) return 'daily';
    if (percentage > 50) return 'regular';
    if (percentage > 20) return 'occasional';
    return 'sedentary';
  }
}

export const medicalResearchAI = new MedicalResearchAI();