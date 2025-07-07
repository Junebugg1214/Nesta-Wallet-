import { storage } from "./storage";
import type { EhrConnection, InsertEhrConnection, InsertFhirResource, InsertEhrSyncLog } from "@shared/schema";
import crypto from "crypto";

// Supported EHR Systems
export const EHR_SYSTEMS = {
  EPIC: 'epic',
  CERNER: 'cerner',
  ALLSCRIPTS: 'allscripts',
  ATHENAHEALTH: 'athenahealth',
  NEXTGEN: 'nextgen',
  ECLINICALWORKS: 'eclinicalworks',
  AMAZING_CHARTS: 'amazing_charts',
  GREENWAY: 'greenway',
  PRACTICE_FUSION: 'practice_fusion',
  CUSTOM_FHIR: 'custom_fhir'
} as const;

// FHIR Resource Types
export const FHIR_RESOURCE_TYPES = {
  PATIENT: 'Patient',
  OBSERVATION: 'Observation',
  DIAGNOSTIC_REPORT: 'DiagnosticReport',
  CONDITION: 'Condition',
  MEDICATION_REQUEST: 'MedicationRequest',
  IMMUNIZATION: 'Immunization',
  ALLERGY_INTOLERANCE: 'AllergyIntolerance',
  PROCEDURE: 'Procedure',
  ENCOUNTER: 'Encounter',
  DOCUMENT_REFERENCE: 'DocumentReference'
} as const;

interface FHIRResource {
  resourceType: string;
  id: string;
  meta?: {
    versionId?: string;
    lastUpdated?: string;
  };
  [key: string]: any;
}

interface EHRConfig {
  baseUrl: string;
  tokenEndpoint: string;
  authEndpoint: string;
  fhirEndpoint: string;
  clientId: string;
  clientSecret: string;
  scope: string[];
  redirectUri: string;
}

// EHR System Configurations
const EHR_CONFIGS: Record<string, Partial<EHRConfig>> = {
  [EHR_SYSTEMS.EPIC]: {
    tokenEndpoint: '/oauth2/token',
    authEndpoint: '/oauth2/authorize',
    fhirEndpoint: '/api/FHIR/R4',
    scope: ['patient/*.read', 'launch/patient', 'offline_access']
  },
  [EHR_SYSTEMS.CERNER]: {
    tokenEndpoint: '/tenants/{tenant}/protocols/oauth2/profiles/smart-v1/token',
    authEndpoint: '/tenants/{tenant}/protocols/oauth2/profiles/smart-v1/personas/provider/authorize',
    fhirEndpoint: '/tenant/{tenant}/r4',
    scope: ['patient/*.read', 'launch/patient', 'offline_access']
  },
  [EHR_SYSTEMS.ALLSCRIPTS]: {
    tokenEndpoint: '/oauth/token',
    authEndpoint: '/oauth/authorize',
    fhirEndpoint: '/fhir/r4',
    scope: ['patient/*.read', 'launch/patient']
  }
};

export class EHRIntegrationService {
  private encryptionKey: string;

  constructor() {
    this.encryptionKey = process.env.EHR_ENCRYPTION_KEY || 'default-key-change-in-production';
  }

  // Encrypt sensitive tokens
  private encrypt(text: string): string {
    const cipher = crypto.createCipher('aes-256-cbc', this.encryptionKey);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return encrypted;
  }

  // Decrypt sensitive tokens
  private decrypt(encryptedText: string): string {
    const decipher = crypto.createDecipher('aes-256-cbc', this.encryptionKey);
    let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  // Generate OAuth authorization URL
  async generateAuthUrl(ehrSystem: string, facilityId: string, redirectUri: string): Promise<string> {
    const config = EHR_CONFIGS[ehrSystem];
    if (!config) {
      throw new Error(`Unsupported EHR system: ${ehrSystem}`);
    }

    // This would be provided by the healthcare facility
    const baseUrl = process.env[`${ehrSystem.toUpperCase()}_BASE_URL`] || 'https://fhir.example.com';
    const clientId = process.env[`${ehrSystem.toUpperCase()}_CLIENT_ID`] || 'demo-client-id';

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: config.scope?.join(' ') || 'patient/*.read',
      state: crypto.randomBytes(16).toString('hex'),
      aud: `${baseUrl}${config.fhirEndpoint}`
    });

    return `${baseUrl}${config.authEndpoint}?${params.toString()}`;
  }

  // Exchange authorization code for tokens
  async exchangeCodeForTokens(
    ehrSystem: string, 
    code: string, 
    redirectUri: string
  ): Promise<{ accessToken: string; refreshToken?: string; expiresIn: number }> {
    const config = EHR_CONFIGS[ehrSystem];
    if (!config) {
      throw new Error(`Unsupported EHR system: ${ehrSystem}`);
    }

    const baseUrl = process.env[`${ehrSystem.toUpperCase()}_BASE_URL`] || 'https://fhir.example.com';
    const clientId = process.env[`${ehrSystem.toUpperCase()}_CLIENT_ID`] || 'demo-client-id';
    const clientSecret = process.env[`${ehrSystem.toUpperCase()}_CLIENT_SECRET`] || 'demo-client-secret';

    const tokenUrl = `${baseUrl}${config.tokenEndpoint}`;
    
    const params = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      client_secret: clientSecret
    });

    try {
      const response = await fetch(tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        body: params.toString()
      });

      if (!response.ok) {
        throw new Error(`Token exchange failed: ${response.statusText}`);
      }

      const tokenData = await response.json();
      return {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresIn: tokenData.expires_in || 3600
      };
    } catch (error) {
      console.error('Error exchanging code for tokens:', error);
      throw error;
    }
  }

  // Create EHR connection
  async createConnection(
    userId: string,
    connectionData: Omit<InsertEhrConnection, 'userId' | 'encryptedTokens'>,
    tokens: { accessToken: string; refreshToken?: string }
  ): Promise<EhrConnection> {
    const encryptedTokens = this.encrypt(JSON.stringify(tokens));

    const connection = await storage.createEhrConnection({
      ...connectionData,
      userId,
      encryptedTokens,
      connectionStatus: 'active',
      consentGiven: true,
      consentDate: new Date()
    });

    // Start initial sync
    await this.performSync(connection.id, 'full');

    return connection;
  }

  // Refresh access token
  async refreshToken(connectionId: number): Promise<void> {
    const connection = await storage.getEhrConnection(connectionId);
    if (!connection || !connection.encryptedTokens) {
      throw new Error('Connection not found or no tokens available');
    }

    const tokens = JSON.parse(this.decrypt(connection.encryptedTokens));
    if (!tokens.refreshToken) {
      throw new Error('No refresh token available');
    }

    const config = EHR_CONFIGS[connection.ehrSystem];
    const baseUrl = process.env[`${connection.ehrSystem.toUpperCase()}_BASE_URL`] || 'https://fhir.example.com';
    const clientId = process.env[`${connection.ehrSystem.toUpperCase()}_CLIENT_ID`] || 'demo-client-id';
    const clientSecret = process.env[`${connection.ehrSystem.toUpperCase()}_CLIENT_SECRET`] || 'demo-client-secret';

    const tokenUrl = `${baseUrl}${config?.tokenEndpoint}`;
    
    const params = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: tokens.refreshToken,
      client_id: clientId,
      client_secret: clientSecret
    });

    try {
      const response = await fetch(tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        body: params.toString()
      });

      if (!response.ok) {
        await storage.updateEhrConnection(connectionId, {
          connectionStatus: 'expired',
          errorMessage: 'Token refresh failed'
        });
        throw new Error(`Token refresh failed: ${response.statusText}`);
      }

      const newTokens = await response.json();
      const updatedTokens = {
        accessToken: newTokens.access_token,
        refreshToken: newTokens.refresh_token || tokens.refreshToken
      };

      await storage.updateEhrConnection(connectionId, {
        encryptedTokens: this.encrypt(JSON.stringify(updatedTokens)),
        connectionStatus: 'active',
        errorMessage: null
      });

    } catch (error) {
      console.error('Error refreshing token:', error);
      throw error;
    }
  }

  // Fetch FHIR resources
  async fetchFHIRResources(
    connectionId: number,
    resourceType: string,
    params?: Record<string, string>
  ): Promise<FHIRResource[]> {
    const connection = await storage.getEhrConnection(connectionId);
    if (!connection || !connection.encryptedTokens) {
      throw new Error('Connection not found or no tokens available');
    }

    const tokens = JSON.parse(this.decrypt(connection.encryptedTokens));
    const config = EHR_CONFIGS[connection.ehrSystem];
    const baseUrl = process.env[`${connection.ehrSystem.toUpperCase()}_BASE_URL`] || 'https://fhir.example.com';
    
    const fhirUrl = `${baseUrl}${config?.fhirEndpoint}/${resourceType}`;
    const queryParams = new URLSearchParams({
      patient: connection.patientId || '',
      ...params
    });

    try {
      const response = await fetch(`${fhirUrl}?${queryParams.toString()}`, {
        headers: {
          'Authorization': `Bearer ${tokens.accessToken}`,
          'Accept': 'application/fhir+json',
          'Content-Type': 'application/fhir+json'
        }
      });

      if (response.status === 401) {
        // Token expired, try to refresh
        await this.refreshToken(connectionId);
        return this.fetchFHIRResources(connectionId, resourceType, params);
      }

      if (!response.ok) {
        throw new Error(`FHIR API error: ${response.statusText}`);
      }

      const bundle = await response.json();
      return bundle.entry?.map((entry: any) => entry.resource) || [];

    } catch (error) {
      console.error(`Error fetching ${resourceType} resources:`, error);
      throw error;
    }
  }

  // Perform data synchronization
  async performSync(connectionId: number, syncType: 'full' | 'incremental' | 'manual'): Promise<void> {
    const startTime = new Date();
    let recordsProcessed = 0;
    let recordsAdded = 0;
    let recordsUpdated = 0;
    const errors: string[] = [];

    try {
      const connection = await storage.getEhrConnection(connectionId);
      if (!connection) {
        throw new Error('Connection not found');
      }

      // Create sync log
      const syncLog = await storage.createEhrSyncLog({
        connectionId,
        syncType,
        status: 'success',
        startTime
      });

      // Define resource types to sync
      const resourceTypes = [
        FHIR_RESOURCE_TYPES.OBSERVATION,
        FHIR_RESOURCE_TYPES.DIAGNOSTIC_REPORT,
        FHIR_RESOURCE_TYPES.CONDITION,
        FHIR_RESOURCE_TYPES.MEDICATION_REQUEST,
        FHIR_RESOURCE_TYPES.IMMUNIZATION,
        FHIR_RESOURCE_TYPES.ALLERGY_INTOLERANCE,
        FHIR_RESOURCE_TYPES.PROCEDURE,
        FHIR_RESOURCE_TYPES.DOCUMENT_REFERENCE
      ];

      // Sync each resource type
      for (const resourceType of resourceTypes) {
        try {
          let params: Record<string, string> = {};
          
          if (syncType === 'incremental' && connection.lastSync) {
            params._lastUpdated = `gt${connection.lastSync.toISOString()}`;
          }

          const resources = await this.fetchFHIRResources(connectionId, resourceType, params);
          
          for (const resource of resources) {
            try {
              await this.processFHIRResource(connectionId, connection.userId, resource);
              recordsProcessed++;

              // Check if resource already exists
              const existingResource = await storage.getFhirResourceByResourceId(
                connectionId, 
                resource.resourceType, 
                resource.id
              );

              if (existingResource) {
                recordsUpdated++;
              } else {
                recordsAdded++;
              }

            } catch (error) {
              errors.push(`Error processing ${resourceType} ${resource.id}: ${error.message}`);
            }
          }

        } catch (error) {
          errors.push(`Error syncing ${resourceType}: ${error.message}`);
        }
      }

      const endTime = new Date();
      const duration = endTime.getTime() - startTime.getTime();

      // Update sync log
      await storage.updateEhrSyncLog(syncLog.id, {
        status: errors.length > 0 ? 'partial' : 'success',
        recordsProcessed,
        recordsAdded,
        recordsUpdated,
        errors: JSON.stringify(errors),
        endTime,
        duration
      });

      // Update connection last sync time
      await storage.updateEhrConnection(connectionId, {
        lastSync: endTime,
        errorMessage: errors.length > 0 ? errors.join('; ') : null
      });

    } catch (error) {
      const endTime = new Date();
      const duration = endTime.getTime() - startTime.getTime();

      // Log the error
      await storage.createEhrSyncLog({
        connectionId,
        syncType,
        status: 'error',
        recordsProcessed,
        recordsAdded,
        recordsUpdated,
        errors: JSON.stringify([error.message]),
        startTime,
        endTime,
        duration
      });

      throw error;
    }
  }

  // Process individual FHIR resource
  private async processFHIRResource(
    connectionId: number,
    userId: string,
    resource: FHIRResource
  ): Promise<void> {
    // Store raw FHIR resource
    const fhirResource = await storage.upsertFhirResource({
      connectionId,
      userId,
      resourceType: resource.resourceType,
      resourceId: resource.id,
      versionId: resource.meta?.versionId,
      lastUpdated: resource.meta?.lastUpdated ? new Date(resource.meta.lastUpdated) : new Date(),
      resourceData: JSON.stringify(resource),
      processingStatus: 'pending'
    });

    try {
      // Convert FHIR resource to medical record if appropriate
      const medicalRecord = await this.convertFHIRToMedicalRecord(userId, resource);
      
      if (medicalRecord) {
        const record = await storage.createMedicalRecord(medicalRecord);
        
        // Link FHIR resource to medical record
        await storage.updateFhirResource(fhirResource.id, {
          mappedRecordId: record.id,
          processingStatus: 'processed'
        });

        // Update digital twin if exists
        const twin = await storage.getDigitalTwin(userId);
        if (twin) {
          // This would trigger twin update with new data
          await storage.updateDigitalTwin(twin.id, { lastSync: new Date() });
        }
      } else {
        await storage.updateFhirResource(fhirResource.id, {
          processingStatus: 'processed'
        });
      }

    } catch (error) {
      await storage.updateFhirResource(fhirResource.id, {
        processingStatus: 'error',
        errorMessage: error.message
      });
      throw error;
    }
  }

  // Convert FHIR resource to medical record format
  private async convertFHIRToMedicalRecord(
    userId: string,
    resource: FHIRResource
  ): Promise<any | null> {
    const resourceType = resource.resourceType;

    // Only convert certain resource types to medical records
    if (![
      FHIR_RESOURCE_TYPES.DIAGNOSTIC_REPORT,
      FHIR_RESOURCE_TYPES.DOCUMENT_REFERENCE,
      FHIR_RESOURCE_TYPES.OBSERVATION
    ].includes(resourceType)) {
      return null;
    }

    const baseRecord = {
      userId,
      category: this.mapFHIRResourceTypeToCategory(resourceType),
      provider: this.extractProvider(resource),
      recordDate: this.extractRecordDate(resource),
      status: 'processed'
    };

    switch (resourceType) {
      case FHIR_RESOURCE_TYPES.DIAGNOSTIC_REPORT:
        return {
          ...baseRecord,
          title: resource.code?.text || `Diagnostic Report ${resource.id}`,
          fileName: `diagnostic_report_${resource.id}.json`,
          filePath: '', // Would be generated
          fileSize: JSON.stringify(resource).length,
          mimeType: 'application/fhir+json',
          aiSummary: this.generateSummaryFromFHIR(resource)
        };

      case FHIR_RESOURCE_TYPES.DOCUMENT_REFERENCE:
        return {
          ...baseRecord,
          title: resource.description || `Document ${resource.id}`,
          fileName: `document_${resource.id}.json`,
          filePath: '', // Would be generated
          fileSize: JSON.stringify(resource).length,
          mimeType: 'application/fhir+json',
          aiSummary: this.generateSummaryFromFHIR(resource)
        };

      case FHIR_RESOURCE_TYPES.OBSERVATION:
        // Only convert significant observations to records
        if (this.isSignificantObservation(resource)) {
          return {
            ...baseRecord,
            title: `${resource.code?.text || 'Observation'}: ${this.extractObservationValue(resource)}`,
            fileName: `observation_${resource.id}.json`,
            filePath: '', // Would be generated
            fileSize: JSON.stringify(resource).length,
            mimeType: 'application/fhir+json',
            aiSummary: this.generateSummaryFromFHIR(resource)
          };
        }
        return null;

      default:
        return null;
    }
  }

  // Helper methods for FHIR processing
  private mapFHIRResourceTypeToCategory(resourceType: string): string {
    const mapping: Record<string, string> = {
      [FHIR_RESOURCE_TYPES.DIAGNOSTIC_REPORT]: 'lab-results',
      [FHIR_RESOURCE_TYPES.DOCUMENT_REFERENCE]: 'documents',
      [FHIR_RESOURCE_TYPES.OBSERVATION]: 'lab-results',
      [FHIR_RESOURCE_TYPES.CONDITION]: 'diagnoses',
      [FHIR_RESOURCE_TYPES.MEDICATION_REQUEST]: 'prescriptions',
      [FHIR_RESOURCE_TYPES.IMMUNIZATION]: 'immunizations',
      [FHIR_RESOURCE_TYPES.ALLERGY_INTOLERANCE]: 'allergies',
      [FHIR_RESOURCE_TYPES.PROCEDURE]: 'procedures'
    };
    return mapping[resourceType] || 'other';
  }

  private extractProvider(resource: FHIRResource): string | null {
    // Extract provider information from various FHIR resource paths
    if (resource.performer?.length > 0) {
      return resource.performer[0].display || null;
    }
    if (resource.requester?.display) {
      return resource.requester.display;
    }
    if (resource.recorder?.display) {
      return resource.recorder.display;
    }
    return null;
  }

  private extractRecordDate(resource: FHIRResource): Date | null {
    const dateFields = ['effectiveDateTime', 'date', 'authoredOn', 'occurredDateTime'];
    
    for (const field of dateFields) {
      if (resource[field]) {
        return new Date(resource[field]);
      }
    }
    
    if (resource.meta?.lastUpdated) {
      return new Date(resource.meta.lastUpdated);
    }
    
    return null;
  }

  private isSignificantObservation(resource: FHIRResource): boolean {
    // Define which observations should become medical records
    const significantCategories = [
      'vital-signs',
      'laboratory',
      'imaging',
      'procedure',
      'therapy',
      'activity'
    ];

    return resource.category?.some((cat: any) => 
      cat.coding?.some((code: any) => 
        significantCategories.includes(code.code)
      )
    ) || false;
  }

  private extractObservationValue(resource: FHIRResource): string {
    if (resource.valueQuantity) {
      return `${resource.valueQuantity.value} ${resource.valueQuantity.unit || ''}`;
    }
    if (resource.valueCodeableConcept) {
      return resource.valueCodeableConcept.text || resource.valueCodeableConcept.coding?.[0]?.display || '';
    }
    if (resource.valueString) {
      return resource.valueString;
    }
    return '';
  }

  private generateSummaryFromFHIR(resource: FHIRResource): string {
    // Generate a basic summary from FHIR resource
    const resourceType = resource.resourceType;
    const code = resource.code?.text || resource.code?.coding?.[0]?.display || '';
    const status = resource.status || '';
    
    return `${resourceType}: ${code}${status ? ` (${status})` : ''}`;
  }
}

export const ehrService = new EHRIntegrationService();