import { storage } from "./storage";

export async function createDemoEHRConnections(userId: string): Promise<void> {
  try {
    // Create demo Epic connection
    await storage.createEhrConnection({
      userId,
      ehrSystem: 'epic',
      facilityName: 'Demo Medical Center',
      facilityId: 'demo-facility-001',
      apiEndpoint: 'https://fhir.epic.com/interconnect-fhir-oauth',
      patientId: 'demo-patient-123',
      mrn: 'MRN-2024-001',
      connectionStatus: 'active',
      lastSync: new Date(),
      syncEnabled: true,
      consentGiven: true,
      consentDate: new Date(),
      encryptedTokens: 'encrypted-demo-tokens',
      metadata: JSON.stringify({
        version: 'R4',
        capabilities: ['Patient.read', 'Observation.read', 'DiagnosticReport.read']
      })
    });

    // Create demo Cerner connection
    await storage.createEhrConnection({
      userId,
      ehrSystem: 'cerner',
      facilityName: 'Demo Hospital System',
      facilityId: 'demo-hospital-002',
      apiEndpoint: 'https://fhir-open.cerner.com/r4/ec2458f2-1e24-41c8-b71b-0e701af7583d',
      patientId: 'demo-patient-456',
      mrn: 'MRN-2024-002',
      connectionStatus: 'active',
      lastSync: new Date(Date.now() - 24 * 60 * 60 * 1000), // 24 hours ago
      syncEnabled: true,
      consentGiven: true,
      consentDate: new Date(),
      encryptedTokens: 'encrypted-demo-tokens-2',
      metadata: JSON.stringify({
        version: 'R4',
        capabilities: ['Patient.read', 'Condition.read', 'MedicationRequest.read']
      })
    });

    // Create demo athenahealth connection (pending)
    await storage.createEhrConnection({
      userId,
      ehrSystem: 'athenahealth',
      facilityName: 'Demo Community Clinic',
      facilityId: 'demo-clinic-003',
      patientId: 'demo-patient-789',
      mrn: 'MRN-2024-003',
      connectionStatus: 'pending',
      syncEnabled: false,
      consentGiven: false,
      metadata: JSON.stringify({
        authUrl: 'https://api.athenahealth.com/oauth2/v1/token'
      })
    });

    console.log('Demo EHR connections created successfully');
  } catch (error) {
    console.error('Error creating demo EHR connections:', error);
  }
}

export async function createDemoSyncLogs(userId: string): Promise<void> {
  try {
    const connections = await storage.getEhrConnections(userId);
    
    for (const connection of connections) {
      if (connection.connectionStatus === 'active') {
        // Create successful sync log
        await storage.createEhrSyncLog({
          connectionId: connection.id,
          syncType: 'full',
          status: 'success',
          recordsProcessed: 45,
          recordsAdded: 32,
          recordsUpdated: 13,
          errors: JSON.stringify([]),
          startTime: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
          endTime: new Date(Date.now() - 2 * 60 * 60 * 1000 + 5 * 60 * 1000), // 5 minutes duration
          duration: 5 * 60 * 1000, // 5 minutes in ms
          metadata: JSON.stringify({
            resourceTypes: ['Observation', 'DiagnosticReport', 'Condition', 'MedicationRequest']
          })
        });

        // Create incremental sync log
        await storage.createEhrSyncLog({
          connectionId: connection.id,
          syncType: 'incremental',
          status: 'success',
          recordsProcessed: 8,
          recordsAdded: 6,
          recordsUpdated: 2,
          errors: JSON.stringify([]),
          startTime: new Date(Date.now() - 30 * 60 * 1000), // 30 minutes ago
          endTime: new Date(Date.now() - 30 * 60 * 1000 + 30 * 1000), // 30 seconds duration
          duration: 30 * 1000,
          metadata: JSON.stringify({
            resourceTypes: ['Observation', 'DiagnosticReport']
          })
        });

        // Create a partial sync with errors
        await storage.createEhrSyncLog({
          connectionId: connection.id,
          syncType: 'manual',
          status: 'partial',
          recordsProcessed: 12,
          recordsAdded: 8,
          recordsUpdated: 3,
          errors: JSON.stringify(['Failed to process Observation/12345: Invalid format', 'Timeout accessing MedicationRequest resources']),
          startTime: new Date(Date.now() - 6 * 60 * 60 * 1000), // 6 hours ago
          endTime: new Date(Date.now() - 6 * 60 * 60 * 1000 + 3 * 60 * 1000), // 3 minutes duration
          duration: 3 * 60 * 1000,
          metadata: JSON.stringify({
            resourceTypes: ['Observation', 'MedicationRequest'],
            retryCount: 2
          })
        });
      }
    }

    console.log('Demo sync logs created successfully');
  } catch (error) {
    console.error('Error creating demo sync logs:', error);
  }
}

export async function createDemoFHIRResources(userId: string): Promise<void> {
  try {
    const connections = await storage.getEhrConnections(userId);
    const activeConnection = connections.find(c => c.connectionStatus === 'active');
    
    if (!activeConnection) return;

    // Demo Observation resource
    await storage.createFhirResource({
      connectionId: activeConnection.id,
      userId,
      resourceType: 'Observation',
      resourceId: 'demo-obs-001',
      versionId: '1',
      lastUpdated: new Date(),
      resourceData: JSON.stringify({
        resourceType: 'Observation',
        id: 'demo-obs-001',
        status: 'final',
        category: [{
          coding: [{
            system: 'http://terminology.hl7.org/CodeSystem/observation-category',
            code: 'vital-signs',
            display: 'Vital Signs'
          }]
        }],
        code: {
          coding: [{
            system: 'http://loinc.org',
            code: '8480-6',
            display: 'Systolic blood pressure'
          }]
        },
        subject: {
          reference: 'Patient/demo-patient-123'
        },
        effectiveDateTime: '2024-07-07T10:30:00Z',
        valueQuantity: {
          value: 120,
          unit: 'mmHg',
          system: 'http://unitsofmeasure.org',
          code: 'mm[Hg]'
        }
      }),
      processingStatus: 'processed'
    });

    // Demo DiagnosticReport resource
    await storage.createFhirResource({
      connectionId: activeConnection.id,
      userId,
      resourceType: 'DiagnosticReport',
      resourceId: 'demo-report-001',
      versionId: '1',
      lastUpdated: new Date(),
      resourceData: JSON.stringify({
        resourceType: 'DiagnosticReport',
        id: 'demo-report-001',
        status: 'final',
        category: [{
          coding: [{
            system: 'http://terminology.hl7.org/CodeSystem/v2-0074',
            code: 'LAB',
            display: 'Laboratory'
          }]
        }],
        code: {
          coding: [{
            system: 'http://loinc.org',
            code: '24331-1',
            display: 'Lipid panel'
          }]
        },
        subject: {
          reference: 'Patient/demo-patient-123'
        },
        effectiveDateTime: '2024-07-06T09:00:00Z',
        result: [
          { reference: 'Observation/demo-cholesterol-001' },
          { reference: 'Observation/demo-hdl-001' },
          { reference: 'Observation/demo-ldl-001' }
        ]
      }),
      processingStatus: 'processed'
    });

    // Demo Condition resource
    await storage.createFhirResource({
      connectionId: activeConnection.id,
      userId,
      resourceType: 'Condition',
      resourceId: 'demo-condition-001',
      versionId: '1',
      lastUpdated: new Date(),
      resourceData: JSON.stringify({
        resourceType: 'Condition',
        id: 'demo-condition-001',
        clinicalStatus: {
          coding: [{
            system: 'http://terminology.hl7.org/CodeSystem/condition-clinical',
            code: 'active'
          }]
        },
        verificationStatus: {
          coding: [{
            system: 'http://terminology.hl7.org/CodeSystem/condition-ver-status',
            code: 'confirmed'
          }]
        },
        category: [{
          coding: [{
            system: 'http://terminology.hl7.org/CodeSystem/condition-category',
            code: 'problem-list-item',
            display: 'Problem List Item'
          }]
        }],
        code: {
          coding: [{
            system: 'http://snomed.info/sct',
            code: '59621000',
            display: 'Essential hypertension'
          }]
        },
        subject: {
          reference: 'Patient/demo-patient-123'
        },
        onsetDateTime: '2023-05-15'
      }),
      processingStatus: 'processed'
    });

    console.log('Demo FHIR resources created successfully');
  } catch (error) {
    console.error('Error creating demo FHIR resources:', error);
  }
}

export async function setupDemoEHRData(userId: string): Promise<void> {
  await createDemoEHRConnections(userId);
  await createDemoSyncLogs(userId);
  await createDemoFHIRResources(userId);
}