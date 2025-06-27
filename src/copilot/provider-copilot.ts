/**
 * Provider Copilot Service for NestaWallet
 * AI-powered assistant for healthcare providers with read-only chart queries
 */

import { FHIRR5Client } from '../fhir/fhir-r5-client';
import { generateScreeningReminders } from '../server/openai';
import OpenAI from 'openai';

export interface ProviderCopilotConfig {
  openaiApiKey: string;
  fhirClient: FHIRR5Client;
  providerNPI: string;
  organizationId: string;
  specialtyCode?: string;
}

export interface PatientContext {
  patientId: string;
  demographics: {
    name: string;
    dateOfBirth: string;
    gender: string;
    address?: string;
    phone?: string;
    email?: string;
  };
  allergies: Array<{
    substance: string;
    reaction: string;
    severity: 'mild' | 'moderate' | 'severe';
    verificationStatus: string;
  }>;
  medications: Array<{
    name: string;
    dosage: string;
    frequency: string;
    prescribedDate: string;
    status: 'active' | 'inactive' | 'discontinued';
  }>;
  conditions: Array<{
    name: string;
    icd10Code: string;
    onsetDate: string;
    status: 'active' | 'resolved' | 'inactive';
    severity?: string;
  }>;
  vitalSigns: Array<{
    type: string;
    value: string;
    unit: string;
    date: string;
    interpretation?: string;
  }>;
  labResults: Array<{
    test: string;
    value: string;
    unit: string;
    referenceRange: string;
    date: string;
    status: 'normal' | 'abnormal' | 'critical';
  }>;
  encounters: Array<{
    id: string;
    type: string;
    date: string;
    provider: string;
    diagnosis: string[];
    notes?: string;
  }>;
}

export interface CopilotQuery {
  query: string;
  context: {
    patientId: string;
    encounterType?: string;
    clinicalFocus?: string[];
    timeframe?: {
      start: Date;
      end: Date;
    };
  };
  provider: {
    npi: string;
    name: string;
    specialty: string;
  };
}

export interface CopilotResponse {
  answer: string;
  confidence: number;
  sources: Array<{
    type: 'medication' | 'condition' | 'lab' | 'vital' | 'allergy' | 'encounter';
    id: string;
    relevantData: string;
    date: string;
  }>;
  recommendations?: Array<{
    type: 'screening' | 'medication_review' | 'follow_up' | 'referral';
    description: string;
    priority: 'low' | 'medium' | 'high' | 'urgent';
    evidence: string;
  }>;
  clinicalDecisionSupport?: Array<{
    alert: string;
    severity: 'info' | 'warning' | 'critical';
    source: string;
    action: string;
  }>;
  differentialDiagnosis?: Array<{
    condition: string;
    icd10Code: string;
    probability: number;
    supportingEvidence: string[];
    contradictingEvidence: string[];
  }>;
}

export class ProviderCopilotService {
  private openai: OpenAI;
  private fhirClient: FHIRR5Client;
  private providerNPI: string;
  private organizationId: string;
  private specialtyCode?: string;

  constructor(config: ProviderCopilotConfig) {
    this.openai = new OpenAI({ apiKey: config.openaiApiKey });
    this.fhirClient = config.fhirClient;
    this.providerNPI = config.providerNPI;
    this.organizationId = config.organizationId;
    this.specialtyCode = config.specialtyCode;
  }

  /**
   * Load comprehensive patient context from FHIR server
   */
  async loadPatientContext(patientId: string): Promise<PatientContext> {
    try {
      // Fetch patient demographics
      const patient = await this.fhirClient.read('Patient', patientId);
      
      // Fetch all relevant resources in parallel
      const [
        allergies,
        medications,
        conditions,
        observations,
        encounters
      ] = await Promise.all([
        this.fhirClient.search('AllergyIntolerance', { patient: patientId }),
        this.fhirClient.search('MedicationStatement', { patient: patientId }),
        this.fhirClient.search('Condition', { patient: patientId }),
        this.fhirClient.search('Observation', { 
          patient: patientId,
          category: 'vital-signs,laboratory'
        }),
        this.fhirClient.search('Encounter', { 
          patient: patientId,
          _sort: '-date',
          _count: '50'
        })
      ]);

      // Transform FHIR resources to simplified context
      const context: PatientContext = {
        patientId,
        demographics: this.extractDemographics(patient),
        allergies: this.extractAllergies(allergies.entry || []),
        medications: this.extractMedications(medications.entry || []),
        conditions: this.extractConditions(conditions.entry || []),
        vitalSigns: this.extractVitalSigns(observations.entry || []),
        labResults: this.extractLabResults(observations.entry || []),
        encounters: this.extractEncounters(encounters.entry || [])
      };

      return context;
    } catch (error) {
      throw new Error(`Failed to load patient context: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Process provider query with AI assistance
   */
  async processQuery(query: CopilotQuery): Promise<CopilotResponse> {
    try {
      // Load patient context
      const patientContext = await this.loadPatientContext(query.context.patientId);

      // Build comprehensive prompt with clinical context
      const systemPrompt = this.buildSystemPrompt(query.provider);
      const userPrompt = this.buildUserPrompt(query, patientContext);

      // Query OpenAI with clinical context
      const response = await this.openai.chat.completions.create({
        model: "gpt-4o", // Latest model for medical reasoning
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        response_format: { type: "json_object" },
        temperature: 0.1, // Low temperature for medical accuracy
        max_tokens: 2000
      });

      const aiResponse = JSON.parse(response.choices[0].message.content || '{}');

      // Enhance response with clinical decision support
      const enhancedResponse = await this.enhanceWithClinicalSupport(
        aiResponse,
        patientContext,
        query
      );

      // Add audit trail for compliance
      await this.logCopilotInteraction(query, enhancedResponse);

      return enhancedResponse;
    } catch (error) {
      throw new Error(`Failed to process query: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get clinical decision support alerts
   */
  async getClinicalDecisionSupport(patientContext: PatientContext): Promise<Array<{
    alert: string;
    severity: 'info' | 'warning' | 'critical';
    source: string;
    action: string;
    evidence: string[];
  }>> {
    const alerts: Array<{
      alert: string;
      severity: 'info' | 'warning' | 'critical';
      source: string;
      action: string;
      evidence: string[];
    }> = [];

    // Drug-drug interactions
    const drugInteractions = await this.checkDrugInteractions(patientContext.medications);
    alerts.push(...drugInteractions);

    // Drug-allergy interactions
    const allergyInteractions = await this.checkDrugAllergyInteractions(
      patientContext.medications,
      patientContext.allergies
    );
    alerts.push(...allergyInteractions);

    // Abnormal lab values
    const labAlerts = this.checkAbnormalLabValues(patientContext.labResults);
    alerts.push(...labAlerts);

    // Clinical guidelines adherence
    const guidelineAlerts = await this.checkClinicalGuidelines(patientContext);
    alerts.push(...guidelineAlerts);

    // Age-appropriate screenings
    const screeningAlerts = await this.checkScreeningRecommendations(patientContext);
    alerts.push(...screeningAlerts);

    return alerts.sort((a, b) => {
      const severityOrder = { critical: 3, warning: 2, info: 1 };
      return severityOrder[b.severity] - severityOrder[a.severity];
    });
  }

  /**
   * Generate differential diagnosis based on symptoms and findings
   */
  async generateDifferentialDiagnosis(
    symptoms: string[],
    findings: string[],
    patientContext: PatientContext
  ): Promise<Array<{
    condition: string;
    icd10Code: string;
    probability: number;
    supportingEvidence: string[];
    contradictingEvidence: string[];
    workupRecommendations: string[];
  }>> {
    const prompt = `
As a clinical AI assistant, generate a differential diagnosis based on:

Symptoms: ${symptoms.join(', ')}
Clinical Findings: ${findings.join(', ')}

Patient Context:
- Age: ${this.calculateAge(patientContext.demographics.dateOfBirth)}
- Gender: ${patientContext.demographics.gender}
- Current Medications: ${patientContext.medications.map(m => m.name).join(', ')}
- Known Conditions: ${patientContext.conditions.map(c => c.name).join(', ')}
- Allergies: ${patientContext.allergies.map(a => a.substance).join(', ')}

Please provide a differential diagnosis with:
1. Condition name and ICD-10 code
2. Probability percentage (0-100)
3. Supporting evidence from the patient data
4. Contradicting evidence
5. Recommended workup/tests

Format as JSON array with the specified structure.
`;

    const response = await this.openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { 
          role: "system", 
          content: "You are a clinical decision support AI. Provide evidence-based differential diagnoses with appropriate medical reasoning."
        },
        { role: "user", content: prompt }
      ],
      response_format: { type: "json_object" },
      temperature: 0.2
    });

    const result = JSON.parse(response.choices[0].message.content || '{"diagnoses": []}');
    return result.diagnoses || [];
  }

  /**
   * Build system prompt for clinical context
   */
  private buildSystemPrompt(provider: { npi: string; name: string; specialty: string }): string {
    return `You are a clinical AI assistant integrated into the NestaWallet EHR system, providing decision support to ${provider.name} (NPI: ${provider.npi}), a ${provider.specialty} specialist.

Your role is to:
1. Answer clinical questions based on patient data
2. Provide evidence-based recommendations
3. Identify potential safety concerns
4. Support clinical decision-making
5. Maintain HIPAA compliance and patient confidentiality

Guidelines:
- Base all responses on evidence-based medicine
- Always indicate when information is insufficient
- Highlight safety concerns and contraindications
- Reference relevant guidelines (AHA, AMA, specialty-specific)
- Maintain patient confidentiality
- Never provide definitive diagnoses - only support clinical reasoning
- Include confidence levels and source citations
- Format responses as structured JSON

Response format:
{
  "answer": "Direct answer to the query",
  "confidence": 0.85,
  "sources": [Array of relevant data sources],
  "recommendations": [Array of clinical recommendations],
  "clinicalDecisionSupport": [Array of alerts/warnings],
  "differentialDiagnosis": [Array if applicable]
}`;
  }

  /**
   * Build user prompt with patient context
   */
  private buildUserPrompt(query: CopilotQuery, context: PatientContext): string {
    return `Clinical Query: ${query.query}

Patient Context:
- Patient ID: ${context.patientId}
- Demographics: ${JSON.stringify(context.demographics, null, 2)}
- Allergies: ${JSON.stringify(context.allergies, null, 2)}
- Current Medications: ${JSON.stringify(context.medications, null, 2)}
- Active Conditions: ${JSON.stringify(context.conditions.filter(c => c.status === 'active'), null, 2)}
- Recent Vital Signs: ${JSON.stringify(context.vitalSigns.slice(0, 5), null, 2)}
- Recent Lab Results: ${JSON.stringify(context.labResults.slice(0, 10), null, 2)}
- Recent Encounters: ${JSON.stringify(context.encounters.slice(0, 3), null, 2)}

${query.context.timeframe ? `Time Frame: ${query.context.timeframe.start.toISOString()} to ${query.context.timeframe.end.toISOString()}` : ''}
${query.context.clinicalFocus ? `Clinical Focus: ${query.context.clinicalFocus.join(', ')}` : ''}

Please analyze this information and provide a comprehensive clinical response.`;
  }

  /**
   * Enhance AI response with additional clinical decision support
   */
  private async enhanceWithClinicalSupport(
    aiResponse: any,
    context: PatientContext,
    query: CopilotQuery
  ): Promise<CopilotResponse> {
    // Get clinical decision support alerts
    const cdsAlerts = await this.getClinicalDecisionSupport(context);

    // Add safety checks and contraindications
    const safetyChecks = await this.performSafetyChecks(context, aiResponse);

    // Validate medication recommendations
    const medicationValidation = await this.validateMedicationRecommendations(
      aiResponse.recommendations || [],
      context
    );

    return {
      answer: aiResponse.answer || '',
      confidence: aiResponse.confidence || 0.5,
      sources: aiResponse.sources || [],
      recommendations: medicationValidation.validatedRecommendations,
      clinicalDecisionSupport: [
        ...(aiResponse.clinicalDecisionSupport || []),
        ...cdsAlerts,
        ...safetyChecks
      ],
      differentialDiagnosis: aiResponse.differentialDiagnosis || []
    };
  }

  /**
   * Check for drug-drug interactions
   */
  private async checkDrugInteractions(medications: PatientContext['medications']): Promise<Array<{
    alert: string;
    severity: 'info' | 'warning' | 'critical';
    source: string;
    action: string;
    evidence: string[];
  }>> {
    const alerts: Array<{
      alert: string;
      severity: 'info' | 'warning' | 'critical';
      source: string;
      action: string;
      evidence: string[];
    }> = [];

    const activeMeds = medications.filter(m => m.status === 'active');

    // Check common drug interactions
    const interactions = [
      {
        drugs: ['warfarin', 'aspirin'],
        severity: 'critical' as const,
        interaction: 'Increased bleeding risk',
        action: 'Monitor INR closely, consider dose adjustment'
      },
      {
        drugs: ['lisinopril', 'spironolactone'],
        severity: 'warning' as const,
        interaction: 'Hyperkalemia risk',
        action: 'Monitor potassium levels'
      },
      // Add more interactions as needed
    ];

    for (const interaction of interactions) {
      const foundDrugs = interaction.drugs.filter(drug =>
        activeMeds.some(med => 
          med.name.toLowerCase().includes(drug.toLowerCase())
        )
      );

      if (foundDrugs.length >= 2) {
        alerts.push({
          alert: `Drug-drug interaction: ${interaction.interaction}`,
          severity: interaction.severity,
          source: 'Drug Interaction Database',
          action: interaction.action,
          evidence: foundDrugs.map(drug => `Patient taking ${drug}`)
        });
      }
    }

    return alerts;
  }

  /**
   * Extract patient demographics from FHIR Patient resource
   */
  private extractDemographics(patient: any): PatientContext['demographics'] {
    const name = patient.name?.[0];
    return {
      name: name ? `${name.given?.join(' ')} ${name.family}` : 'Unknown',
      dateOfBirth: patient.birthDate || '',
      gender: patient.gender || 'unknown',
      address: patient.address?.[0]?.text,
      phone: patient.telecom?.find((t: any) => t.system === 'phone')?.value,
      email: patient.telecom?.find((t: any) => t.system === 'email')?.value
    };
  }

  /**
   * Calculate age from date of birth
   */
  private calculateAge(birthDate: string): number {
    const today = new Date();
    const birth = new Date(birthDate);
    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    
    return age;
  }

  /**
   * Extract allergies from FHIR resources
   */
  private extractAllergies(entries: any[]): PatientContext['allergies'] {
    return entries.map(entry => {
      const allergy = entry.resource;
      return {
        substance: allergy.code?.text || allergy.code?.coding?.[0]?.display || 'Unknown',
        reaction: allergy.reaction?.[0]?.manifestation?.[0]?.text || 'Unknown reaction',
        severity: allergy.reaction?.[0]?.severity || 'mild',
        verificationStatus: allergy.verificationStatus?.coding?.[0]?.code || 'unconfirmed'
      };
    });
  }

  /**
   * Extract medications from FHIR resources
   */
  private extractMedications(entries: any[]): PatientContext['medications'] {
    return entries.map(entry => {
      const medication = entry.resource;
      return {
        name: medication.medicationCodeableConcept?.text || 
              medication.medicationReference?.display || 'Unknown medication',
        dosage: medication.dosage?.[0]?.text || 'Unknown dosage',
        frequency: medication.dosage?.[0]?.timing?.repeat?.frequency || 'Unknown frequency',
        prescribedDate: medication.effectiveDateTime || medication.effectivePeriod?.start || '',
        status: medication.status || 'unknown'
      };
    });
  }

  /**
   * Extract conditions from FHIR resources
   */
  private extractConditions(entries: any[]): PatientContext['conditions'] {
    return entries.map(entry => {
      const condition = entry.resource;
      return {
        name: condition.code?.text || condition.code?.coding?.[0]?.display || 'Unknown condition',
        icd10Code: condition.code?.coding?.find((c: any) => c.system?.includes('icd'))?.code || '',
        onsetDate: condition.onsetDateTime || condition.onsetPeriod?.start || '',
        status: condition.clinicalStatus?.coding?.[0]?.code || 'active',
        severity: condition.severity?.coding?.[0]?.display
      };
    });
  }

  /**
   * Extract vital signs from observations
   */
  private extractVitalSigns(entries: any[]): PatientContext['vitalSigns'] {
    return entries
      .filter(entry => entry.resource.category?.some((cat: any) => 
        cat.coding?.some((c: any) => c.code === 'vital-signs')
      ))
      .map(entry => {
        const obs = entry.resource;
        return {
          type: obs.code?.text || obs.code?.coding?.[0]?.display || 'Unknown vital',
          value: obs.valueQuantity?.value?.toString() || obs.valueString || 'Unknown',
          unit: obs.valueQuantity?.unit || '',
          date: obs.effectiveDateTime || obs.effectivePeriod?.start || '',
          interpretation: obs.interpretation?.[0]?.coding?.[0]?.display
        };
      });
  }

  /**
   * Extract lab results from observations
   */
  private extractLabResults(entries: any[]): PatientContext['labResults'] {
    return entries
      .filter(entry => entry.resource.category?.some((cat: any) => 
        cat.coding?.some((c: any) => c.code === 'laboratory')
      ))
      .map(entry => {
        const obs = entry.resource;
        return {
          test: obs.code?.text || obs.code?.coding?.[0]?.display || 'Unknown test',
          value: obs.valueQuantity?.value?.toString() || obs.valueString || 'Unknown',
          unit: obs.valueQuantity?.unit || '',
          referenceRange: obs.referenceRange?.[0]?.text || 'Unknown',
          date: obs.effectiveDateTime || obs.effectivePeriod?.start || '',
          status: obs.interpretation?.[0]?.coding?.[0]?.code === 'N' ? 'normal' : 
                  obs.interpretation?.[0]?.coding?.[0]?.code === 'H' ? 'abnormal' : 'normal'
        };
      });
  }

  /**
   * Extract encounters from FHIR resources
   */
  private extractEncounters(entries: any[]): PatientContext['encounters'] {
    return entries.map(entry => {
      const encounter = entry.resource;
      return {
        id: encounter.id,
        type: encounter.type?.[0]?.text || encounter.class?.display || 'Unknown',
        date: encounter.period?.start || '',
        provider: encounter.participant?.[0]?.individual?.display || 'Unknown provider',
        diagnosis: encounter.diagnosis?.map((d: any) => d.condition?.display) || [],
        notes: encounter.reasonCode?.[0]?.text
      };
    });
  }

  /**
   * Perform safety checks on recommendations
   */
  private async performSafetyChecks(context: PatientContext, aiResponse: any): Promise<Array<{
    alert: string;
    severity: 'info' | 'warning' | 'critical';
    source: string;
    action: string;
    evidence: string[];
  }>> {
    // Implement comprehensive safety checks
    return [];
  }

  /**
   * Validate medication recommendations
   */
  private async validateMedicationRecommendations(
    recommendations: any[],
    context: PatientContext
  ): Promise<{ validatedRecommendations: any[] }> {
    // Implement medication validation logic
    return { validatedRecommendations: recommendations };
  }

  /**
   * Check for abnormal lab values
   */
  private checkAbnormalLabValues(labResults: PatientContext['labResults']): Array<{
    alert: string;
    severity: 'info' | 'warning' | 'critical';
    source: string;
    action: string;
    evidence: string[];
  }> {
    return labResults
      .filter(lab => lab.status === 'critical' || lab.status === 'abnormal')
      .map(lab => ({
        alert: `Abnormal lab value: ${lab.test}`,
        severity: lab.status === 'critical' ? 'critical' as const : 'warning' as const,
        source: 'Laboratory Results',
        action: 'Review and follow up as clinically indicated',
        evidence: [`${lab.test}: ${lab.value} ${lab.unit} (Reference: ${lab.referenceRange})`]
      }));
  }

  /**
   * Check drug-allergy interactions
   */
  private async checkDrugAllergyInteractions(
    medications: PatientContext['medications'],
    allergies: PatientContext['allergies']
  ): Promise<Array<{
    alert: string;
    severity: 'info' | 'warning' | 'critical';
    source: string;
    action: string;
    evidence: string[];
  }>> {
    // Implement drug-allergy checking logic
    return [];
  }

  /**
   * Check clinical guidelines adherence
   */
  private async checkClinicalGuidelines(context: PatientContext): Promise<Array<{
    alert: string;
    severity: 'info' | 'warning' | 'critical';
    source: string;
    action: string;
    evidence: string[];
  }>> {
    // Implement clinical guidelines checking
    return [];
  }

  /**
   * Check screening recommendations
   */
  private async checkScreeningRecommendations(context: PatientContext): Promise<Array<{
    alert: string;
    severity: 'info' | 'warning' | 'critical';
    source: string;
    action: string;
    evidence: string[];
  }>> {
    // Implement screening recommendations
    return [];
  }

  /**
   * Log copilot interaction for audit trail
   */
  private async logCopilotInteraction(query: CopilotQuery, response: CopilotResponse): Promise<void> {
    const auditLog = {
      timestamp: new Date().toISOString(),
      providerNPI: query.provider.npi,
      patientId: query.context.patientId,
      query: query.query,
      confidence: response.confidence,
      recommendationsCount: response.recommendations?.length || 0,
      alertsCount: response.clinicalDecisionSupport?.length || 0,
      sessionId: crypto.randomUUID()
    };

    // Log to audit system for compliance
    await fetch('/api/audit/copilot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(auditLog)
    });
  }
}