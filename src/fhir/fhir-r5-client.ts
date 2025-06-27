/**
 * FHIR R5 Client for NestaWallet
 * Implements full FHIR R5 specification for healthcare interoperability
 */

import { FhirApi, R5 } from '@types/fhir';

export interface FHIRConfig {
  serverUrl: string;
  clientId: string;
  clientSecret: string;
  scopes: string[];
  tokenEndpoint: string;
  authEndpoint: string;
}

export interface BulkDataRequest {
  resourceType: string;
  since?: Date;
  type?: string[];
  patient?: string[];
  group?: string;
}

export interface QHINQueryRequest {
  patientId: string;
  requestingProvider: {
    npi: string;
    organization: string;
    purposeOfUse: string;
  };
  resourceTypes?: string[];
  dateRange?: {
    start: Date;
    end: Date;
  };
}

/**
 * FHIR R5 Client with full interoperability support
 */
export class FHIRR5Client {
  private config: FHIRConfig;
  private accessToken?: string;
  private tokenExpiry?: Date;

  constructor(config: FHIRConfig) {
    this.config = config;
  }

  /**
   * Authenticate with FHIR server using OAuth 2.0
   */
  async authenticate(): Promise<void> {
    const tokenRequest = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      scope: this.config.scopes.join(' ')
    });

    const response = await fetch(this.config.tokenEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json'
      },
      body: tokenRequest
    });

    if (!response.ok) {
      throw new Error(`Authentication failed: ${response.statusText}`);
    }

    const tokenData = await response.json();
    this.accessToken = tokenData.access_token;
    this.tokenExpiry = new Date(Date.now() + (tokenData.expires_in * 1000));
  }

  /**
   * Check if token is valid and refresh if needed
   */
  private async ensureAuthenticated(): Promise<void> {
    if (!this.accessToken || !this.tokenExpiry || this.tokenExpiry <= new Date()) {
      await this.authenticate();
    }
  }

  /**
   * Make authenticated FHIR API request
   */
  private async makeRequest<T>(
    method: string,
    path: string,
    body?: any,
    headers: Record<string, string> = {}
  ): Promise<T> {
    await this.ensureAuthenticated();

    const url = new URL(path, this.config.serverUrl);
    
    const requestHeaders = {
      'Authorization': `Bearer ${this.accessToken}`,
      'Accept': 'application/fhir+json',
      'Content-Type': 'application/fhir+json',
      ...headers
    };

    const response = await fetch(url.toString(), {
      method,
      headers: requestHeaders,
      body: body ? JSON.stringify(body) : undefined
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`FHIR request failed: ${response.status} ${response.statusText} - ${errorText}`);
    }

    return response.json();
  }

  /**
   * Search for resources using FHIR search parameters
   */
  async search<T extends R5.Resource>(
    resourceType: string,
    searchParams: Record<string, string | string[]> = {}
  ): Promise<R5.Bundle<T>> {
    const params = new URLSearchParams();
    
    Object.entries(searchParams).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        value.forEach(v => params.append(key, v));
      } else {
        params.set(key, value);
      }
    });

    const path = `/${resourceType}?${params.toString()}`;
    return this.makeRequest<R5.Bundle<T>>('GET', path);
  }

  /**
   * Read a specific resource by ID
   */
  async read<T extends R5.Resource>(
    resourceType: string,
    id: string,
    versionId?: string
  ): Promise<T> {
    const path = versionId 
      ? `/${resourceType}/${id}/_history/${versionId}`
      : `/${resourceType}/${id}`;
    
    return this.makeRequest<T>('GET', path);
  }

  /**
   * Create a new resource
   */
  async create<T extends R5.Resource>(
    resource: T
  ): Promise<T> {
    const resourceType = resource.resourceType;
    return this.makeRequest<T>('POST', `/${resourceType}`, resource);
  }

  /**
   * Update an existing resource
   */
  async update<T extends R5.Resource>(
    resource: T
  ): Promise<T> {
    const resourceType = resource.resourceType;
    const id = resource.id;
    
    if (!id) {
      throw new Error('Resource must have an ID for update');
    }

    return this.makeRequest<T>('PUT', `/${resourceType}/${id}`, resource);
  }

  /**
   * Delete a resource
   */
  async delete(resourceType: string, id: string): Promise<void> {
    await this.makeRequest('DELETE', `/${resourceType}/${id}`);
  }

  /**
   * Execute FHIR operations
   */
  async operation<T>(
    operation: string,
    resourceType?: string,
    id?: string,
    parameters?: R5.Parameters
  ): Promise<T> {
    let path = '';
    
    if (resourceType && id) {
      path = `/${resourceType}/${id}/$${operation}`;
    } else if (resourceType) {
      path = `/${resourceType}/$${operation}`;
    } else {
      path = `/$${operation}`;
    }

    const method = parameters ? 'POST' : 'GET';
    return this.makeRequest<T>(method, path, parameters);
  }

  /**
   * Bulk Data Export (FHIR Bulk Data Access IG)
   */
  async initiateExport(request: BulkDataRequest): Promise<string> {
    const params = new URLSearchParams();
    
    if (request.since) {
      params.set('_since', request.since.toISOString());
    }
    
    if (request.type) {
      params.set('_type', request.type.join(','));
    }

    if (request.patient) {
      params.set('patient', request.patient.join(','));
    }

    let path = '';
    if (request.group) {
      path = `/Group/${request.group}/$export`;
    } else if (request.patient) {
      path = `/Patient/$export`;
    } else {
      path = `/$export`;
    }

    if (params.toString()) {
      path += `?${params.toString()}`;
    }

    const response = await fetch(new URL(path, this.config.serverUrl), {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${this.accessToken}`,
        'Accept': 'application/fhir+json',
        'Prefer': 'respond-async'
      }
    });

    if (response.status !== 202) {
      throw new Error(`Export initiation failed: ${response.statusText}`);
    }

    const contentLocation = response.headers.get('Content-Location');
    if (!contentLocation) {
      throw new Error('Export response missing Content-Location header');
    }

    return contentLocation;
  }

  /**
   * Check bulk export status
   */
  async checkExportStatus(statusUrl: string): Promise<{
    status: 'in-progress' | 'completed' | 'error';
    output?: Array<{
      type: string;
      url: string;
      count?: number;
    }>;
    error?: Array<{
      type: string;
      url: string;
    }>;
    message?: string;
  }> {
    const response = await fetch(statusUrl, {
      headers: {
        'Authorization': `Bearer ${this.accessToken}`,
        'Accept': 'application/json'
      }
    });

    if (response.status === 202) {
      // Still in progress
      return { status: 'in-progress' };
    } else if (response.status === 200) {
      // Completed
      const result = await response.json();
      return {
        status: 'completed',
        output: result.output,
        error: result.error
      };
    } else {
      // Error
      const errorMessage = await response.text();
      return {
        status: 'error',
        message: errorMessage
      };
    }
  }

  /**
   * Query QHIN (Qualified Health Information Network) for patient data
   */
  async queryQHIN(request: QHINQueryRequest): Promise<R5.Bundle> {
    // Construct QHIN-compliant query parameters
    const queryParams = {
      'patient': request.patientId,
      'requester.identifier': request.requestingProvider.npi,
      'requester.organization': request.requestingProvider.organization,
      'purpose-of-use': request.requestingProvider.purposeOfUse
    };

    if (request.resourceTypes) {
      queryParams['_type'] = request.resourceTypes.join(',');
    }

    if (request.dateRange) {
      queryParams['date'] = `ge${request.dateRange.start.toISOString().split('T')[0]}`;
      if (request.dateRange.end) {
        queryParams['date'] += `&date=le${request.dateRange.end.toISOString().split('T')[0]}`;
      }
    }

    // Execute QHIN query through FHIR operation
    return this.operation<R5.Bundle>('qhin-query', undefined, undefined, {
      resourceType: 'Parameters',
      parameter: Object.entries(queryParams).map(([name, value]) => ({
        name,
        valueString: value
      }))
    });
  }

  /**
   * ePrescribe integration - create and submit prescription
   */
  async createPrescription(prescription: {
    patient: R5.Patient;
    medication: R5.Medication;
    prescriber: R5.Practitioner;
    pharmacy: R5.Organization;
    dosageInstruction: R5.Dosage[];
    dispenseRequest: R5.MedicationRequest['dispenseRequest'];
  }): Promise<R5.MedicationRequest> {
    const medicationRequest: R5.MedicationRequest = {
      resourceType: 'MedicationRequest',
      status: 'active',
      intent: 'order',
      medicationReference: {
        reference: `Medication/${prescription.medication.id}`
      },
      subject: {
        reference: `Patient/${prescription.patient.id}`
      },
      requester: {
        reference: `Practitioner/${prescription.prescriber.id}`
      },
      performer: [{
        reference: `Organization/${prescription.pharmacy.id}`
      }],
      dosageInstruction: prescription.dosageInstruction,
      dispenseRequest: prescription.dispenseRequest
    };

    // Create the prescription
    const createdRequest = await this.create(medicationRequest);

    // Submit to ePrescribe network
    await this.operation('eprescribe-submit', 'MedicationRequest', createdRequest.id, {
      resourceType: 'Parameters',
      parameter: [{
        name: 'prescription',
        resource: createdRequest
      }]
    });

    return createdRequest;
  }

  /**
   * Electronic Prior Authorization (ePA)
   */
  async submitPriorAuthorization(request: {
    patient: R5.Patient;
    practitioner: R5.Practitioner;
    organization: R5.Organization;
    coverage: R5.Coverage;
    serviceRequest: R5.ServiceRequest | R5.MedicationRequest;
    supportingInfo: R5.DocumentReference[];
  }): Promise<R5.CoverageEligibilityRequest> {
    const priorAuthRequest: R5.CoverageEligibilityRequest = {
      resourceType: 'CoverageEligibilityRequest',
      status: 'active',
      purpose: ['prior-auth'],
      patient: {
        reference: `Patient/${request.patient.id}`
      },
      created: new Date().toISOString(),
      provider: {
        reference: `Practitioner/${request.practitioner.id}`
      },
      organization: {
        reference: `Organization/${request.organization.id}`
      },
      insurance: [{
        focal: true,
        coverage: {
          reference: `Coverage/${request.coverage.id}`
        }
      }],
      item: [{
        category: {
          coding: [{
            system: 'http://terminology.hl7.org/CodeSystem/ex-benefitcategory',
            code: 'medical'
          }]
        },
        productOrService: {
          coding: [{
            system: 'http://snomed.info/sct',
            code: 'procedure'
          }]
        }
      }],
      supportingInfo: request.supportingInfo.map((doc, index) => ({
        sequence: index + 1,
        information: {
          reference: `DocumentReference/${doc.id}`
        }
      }))
    };

    // Submit prior authorization request
    const response = await this.create(priorAuthRequest);

    // Poll for authorization response
    await this.operation('epa-submit', 'CoverageEligibilityRequest', response.id);

    return response;
  }

  /**
   * Convert NestaWallet medical record to FHIR resources
   */
  convertToFHIR(medicalRecord: any): R5.Bundle {
    const bundle: R5.Bundle = {
      resourceType: 'Bundle',
      type: 'document',
      timestamp: new Date().toISOString(),
      entry: []
    };

    // Create Patient resource
    const patient: R5.Patient = {
      resourceType: 'Patient',
      id: medicalRecord.userId,
      active: true,
      name: [{
        use: 'official',
        family: medicalRecord.user?.lastName,
        given: [medicalRecord.user?.firstName]
      }],
      telecom: medicalRecord.user?.email ? [{
        system: 'email',
        value: medicalRecord.user.email
      }] : undefined
    };

    bundle.entry.push({
      resource: patient
    });

    // Create DocumentReference for the medical record
    const documentRef: R5.DocumentReference = {
      resourceType: 'DocumentReference',
      status: 'current',
      subject: {
        reference: `Patient/${patient.id}`
      },
      type: {
        coding: [{
          system: 'http://loinc.org',
          code: '34133-9',
          display: 'Summary of episode note'
        }]
      },
      category: [{
        coding: [{
          system: 'http://hl7.org/fhir/us/core/CodeSystem/us-core-documentreference-category',
          code: this.mapCategoryToFHIR(medicalRecord.category)
        }]
      }],
      date: medicalRecord.recordDate || medicalRecord.createdAt,
      content: [{
        attachment: {
          contentType: medicalRecord.mimeType,
          url: medicalRecord.filePath,
          title: medicalRecord.title,
          creation: medicalRecord.createdAt
        }
      }],
      description: medicalRecord.aiAnalysis
    };

    bundle.entry.push({
      resource: documentRef
    });

    return bundle;
  }

  /**
   * Map NestaWallet categories to FHIR document categories
   */
  private mapCategoryToFHIR(category: string): string {
    const categoryMap: Record<string, string> = {
      'lab-results': 'laboratory',
      'imaging': 'radiology',
      'prescriptions': 'clinical-note',
      'discharge-summary': 'discharge-summary',
      'progress-notes': 'clinical-note',
      'care-plan': 'care-plan'
    };

    return categoryMap[category] || 'clinical-note';
  }

  /**
   * Validate FHIR resource against R5 specification
   */
  async validateResource<T extends R5.Resource>(resource: T): Promise<{
    valid: boolean;
    issues: Array<{
      severity: 'error' | 'warning' | 'information';
      code: string;
      details: string;
      location?: string;
    }>;
  }> {
    const validationParams: R5.Parameters = {
      resourceType: 'Parameters',
      parameter: [{
        name: 'resource',
        resource: resource
      }]
    };

    try {
      const result = await this.operation<R5.OperationOutcome>(
        'validate',
        resource.resourceType,
        undefined,
        validationParams
      );

      return {
        valid: !result.issue?.some(issue => issue.severity === 'error'),
        issues: result.issue?.map(issue => ({
          severity: issue.severity as 'error' | 'warning' | 'information',
          code: issue.code,
          details: issue.details?.text || issue.diagnostics || 'Validation issue',
          location: issue.location?.[0]
        })) || []
      };
    } catch (error) {
      return {
        valid: false,
        issues: [{
          severity: 'error',
          code: 'validation-failed',
          details: error instanceof Error ? error.message : 'Validation failed'
        }]
      };
    }
  }
}

// Export types for use in other modules
export type { R5 };