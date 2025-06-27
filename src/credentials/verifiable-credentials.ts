/**
 * Verifiable Credentials Service for NestaWallet
 * Implements W3C Verifiable Credentials and Decentralized Identifiers (DIDs)
 */

import { JWK, SignJWT, importJWK, jwtVerify } from 'jose';
import { webcrypto } from 'crypto';

export interface VerifiableCredential {
  '@context': string[];
  id: string;
  type: string[];
  issuer: string | {
    id: string;
    name?: string;
    type?: string[];
  };
  issuanceDate: string;
  expirationDate?: string;
  credentialSubject: {
    id: string;
    [key: string]: any;
  };
  proof?: {
    type: string;
    created: string;
    verificationMethod: string;
    proofPurpose: string;
    jws?: string;
  };
}

export interface VerifiablePresentation {
  '@context': string[];
  id: string;
  type: string[];
  holder: string;
  verifiableCredential: VerifiableCredential[];
  proof?: {
    type: string;
    created: string;
    verificationMethod: string;
    proofPurpose: string;
    challenge?: string;
    domain?: string;
    jws?: string;
  };
}

export interface DIDDocument {
  '@context': string[];
  id: string;
  verificationMethod: Array<{
    id: string;
    type: string;
    controller: string;
    publicKeyJwk?: JWK;
    publicKeyMultibase?: string;
  }>;
  authentication?: string[];
  assertionMethod?: string[];
  keyAgreement?: string[];
  capabilityInvocation?: string[];
  capabilityDelegation?: string[];
  service?: Array<{
    id: string;
    type: string;
    serviceEndpoint: string;
  }>;
}

export interface MedicalCredential extends VerifiableCredential {
  credentialSubject: {
    id: string;
    patient: {
      name: string;
      dateOfBirth: string;
      identifier: Array<{
        system: string;
        value: string;
      }>;
    };
    medicalRecord: {
      id: string;
      type: string;
      date: string;
      provider: {
        name: string;
        identifier: string;
      };
      summary: string;
      category: string;
      confidentiality: 'normal' | 'restricted' | 'very-restricted';
    };
    consent: {
      purpose: string[];
      actor: string[];
      dateTime: string;
      policyRule: string;
    };
  };
}

export interface ConsentCredential extends VerifiableCredential {
  credentialSubject: {
    id: string;
    consentGiven: boolean;
    purpose: string[];
    dataCategory: string[];
    processingBasis: string;
    retention: {
      period: string;
      unit: 'days' | 'months' | 'years';
    };
    recipient: string[];
    dateTime: string;
    location?: string;
    witnessedBy?: string;
  };
}

export class VerifiableCredentialsService {
  private readonly contextUrls = [
    'https://www.w3.org/2018/credentials/v1',
    'https://w3id.org/security/suites/jws-2020/v1',
    'https://nestawallet.com/contexts/medical/v1'
  ];

  private keyPair?: CryptoKeyPair;
  private did?: string;
  private verificationMethod?: string;

  constructor(private config: {
    issuerDID: string;
    issuerName: string;
    keyPair?: CryptoKeyPair;
    verificationMethodId?: string;
  }) {
    this.did = config.issuerDID;
    this.keyPair = config.keyPair;
    this.verificationMethod = config.verificationMethodId;
  }

  /**
   * Generate a new DID and key pair
   */
  async generateDID(method: 'key' | 'web' | 'nestabox' = 'key'): Promise<{
    did: string;
    didDocument: DIDDocument;
    keyPair: CryptoKeyPair;
  }> {
    // Generate Ed25519 key pair for signing
    const keyPair = await webcrypto.subtle.generateKey(
      {
        name: 'Ed25519',
        namedCurve: 'Ed25519',
      },
      true,
      ['sign', 'verify']
    );

    // Export public key for DID document
    const publicKeyJwk = await webcrypto.subtle.exportKey('jwk', keyPair.publicKey) as JWK;

    let did: string;
    let didDocument: DIDDocument;

    switch (method) {
      case 'key':
        // did:key method - encode public key directly in DID
        const publicKeyBytes = await webcrypto.subtle.exportKey('raw', keyPair.publicKey);
        const publicKeyMultibase = this.encodeMultibase(publicKeyBytes);
        did = `did:key:${publicKeyMultibase}`;
        
        didDocument = {
          '@context': ['https://www.w3.org/ns/did/v1'],
          id: did,
          verificationMethod: [{
            id: `${did}#${publicKeyMultibase}`,
            type: 'Ed25519VerificationKey2020',
            controller: did,
            publicKeyMultibase: publicKeyMultibase,
          }],
          authentication: [`${did}#${publicKeyMultibase}`],
          assertionMethod: [`${did}#${publicKeyMultibase}`],
        };
        break;

      case 'web':
        // did:web method - resolve via HTTPS
        const domain = 'nestabox.com';
        did = `did:web:${domain}`;
        
        didDocument = {
          '@context': ['https://www.w3.org/ns/did/v1'],
          id: did,
          verificationMethod: [{
            id: `${did}#key-1`,
            type: 'JsonWebKey2020',
            controller: did,
            publicKeyJwk: publicKeyJwk,
          }],
          authentication: [`${did}#key-1`],
          assertionMethod: [`${did}#key-1`],
          service: [{
            id: `${did}#nestabox-service`,
            type: 'NestaWalletMedicalService',
            serviceEndpoint: 'https://api.nestabox.com/credentials',
          }],
        };
        break;

      case 'nestabox':
        // Custom NestaWallet DID method
        const identifier = this.generateRandomIdentifier();
        did = `did:nestawallet:${identifier}`;
        
        didDocument = {
          '@context': [
            'https://www.w3.org/ns/did/v1',
            'https://nestawallet.com/contexts/did/v1'
          ],
          id: did,
          verificationMethod: [{
            id: `${did}#primary`,
            type: 'Ed25519VerificationKey2020',
            controller: did,
            publicKeyJwk: publicKeyJwk,
          }],
          authentication: [`${did}#primary`],
          assertionMethod: [`${did}#primary`],
          service: [{
            id: `${did}#medical-records`,
            type: 'MedicalRecordService',
            serviceEndpoint: 'https://api.nestawallet.com/fhir/R5',
          }],
        };
        break;

      default:
        throw new Error(`Unsupported DID method: ${method}`);
    }

    this.did = did;
    this.keyPair = keyPair;
    this.verificationMethod = didDocument.verificationMethod[0].id;

    return { did, didDocument, keyPair };
  }

  /**
   * Issue a medical record credential
   */
  async issueMedicalCredential(data: {
    patientDID: string;
    patientName: string;
    dateOfBirth: string;
    patientIdentifiers: Array<{ system: string; value: string }>;
    medicalRecord: {
      id: string;
      type: string;
      date: string;
      provider: { name: string; identifier: string };
      summary: string;
      category: string;
      confidentiality: 'normal' | 'restricted' | 'very-restricted';
    };
    consent: {
      purpose: string[];
      actor: string[];
      dateTime: string;
      policyRule: string;
    };
  }): Promise<MedicalCredential> {
    if (!this.keyPair || !this.did || !this.verificationMethod) {
      throw new Error('Service not initialized with valid keys and DID');
    }

    const credentialId = `urn:uuid:${crypto.randomUUID()}`;
    const issuanceDate = new Date().toISOString();

    const credential: MedicalCredential = {
      '@context': this.contextUrls,
      id: credentialId,
      type: ['VerifiableCredential', 'MedicalRecordCredential'],
      issuer: {
        id: this.did,
        name: this.config.issuerName,
        type: ['Organization', 'HealthcareProvider'],
      },
      issuanceDate,
      credentialSubject: {
        id: data.patientDID,
        patient: {
          name: data.patientName,
          dateOfBirth: data.dateOfBirth,
          identifier: data.patientIdentifiers,
        },
        medicalRecord: data.medicalRecord,
        consent: data.consent,
      },
    };

    // Sign the credential
    const signedCredential = await this.signCredential(credential);
    return signedCredential;
  }

  /**
   * Issue a consent credential
   */
  async issueConsentCredential(data: {
    subjectDID: string;
    consentGiven: boolean;
    purpose: string[];
    dataCategory: string[];
    processingBasis: string;
    retention: { period: string; unit: 'days' | 'months' | 'years' };
    recipient: string[];
    dateTime: string;
    location?: string;
    witnessedBy?: string;
  }): Promise<ConsentCredential> {
    if (!this.keyPair || !this.did || !this.verificationMethod) {
      throw new Error('Service not initialized with valid keys and DID');
    }

    const credentialId = `urn:uuid:${crypto.randomUUID()}`;
    const issuanceDate = new Date().toISOString();

    const credential: ConsentCredential = {
      '@context': [
        ...this.contextUrls,
        'https://nestawallet.com/contexts/consent/v1'
      ],
      id: credentialId,
      type: ['VerifiableCredential', 'ConsentCredential'],
      issuer: this.did,
      issuanceDate,
      credentialSubject: {
        id: data.subjectDID,
        ...data,
      },
    };

    const signedCredential = await this.signCredential(credential);
    return signedCredential;
  }

  /**
   * Sign a verifiable credential
   */
  private async signCredential<T extends VerifiableCredential>(credential: T): Promise<T> {
    if (!this.keyPair || !this.verificationMethod) {
      throw new Error('No signing key available');
    }

    const privateKey = await importJWK(
      await webcrypto.subtle.exportKey('jwk', this.keyPair.privateKey),
      'EdDSA'
    );

    const jwt = await new SignJWT({ vc: credential })
      .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT' })
      .setIssuedAt()
      .setIssuer(this.did!)
      .setSubject(credential.credentialSubject.id)
      .setExpirationTime(credential.expirationDate || '2h')
      .sign(privateKey);

    const proof = {
      type: 'Ed25519Signature2020',
      created: new Date().toISOString(),
      verificationMethod: this.verificationMethod,
      proofPurpose: 'assertionMethod',
      jws: jwt,
    };

    return {
      ...credential,
      proof,
    };
  }

  /**
   * Create a verifiable presentation
   */
  async createPresentation(data: {
    holderDID: string;
    credentials: VerifiableCredential[];
    challenge?: string;
    domain?: string;
  }): Promise<VerifiablePresentation> {
    const presentationId = `urn:uuid:${crypto.randomUUID()}`;

    const presentation: VerifiablePresentation = {
      '@context': this.contextUrls,
      id: presentationId,
      type: ['VerifiablePresentation'],
      holder: data.holderDID,
      verifiableCredential: data.credentials,
    };

    // Sign the presentation if we have the holder's key
    if (this.keyPair && this.did === data.holderDID) {
      const privateKey = await importJWK(
        await webcrypto.subtle.exportKey('jwk', this.keyPair.privateKey),
        'EdDSA'
      );

      const payload: any = { vp: presentation };
      if (data.challenge) payload.challenge = data.challenge;
      if (data.domain) payload.domain = data.domain;

      const jwt = await new SignJWT(payload)
        .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT' })
        .setIssuedAt()
        .setIssuer(data.holderDID)
        .setAudience(data.domain || 'https://nestawallet.com')
        .sign(privateKey);

      presentation.proof = {
        type: 'Ed25519Signature2020',
        created: new Date().toISOString(),
        verificationMethod: this.verificationMethod!,
        proofPurpose: 'authentication',
        challenge: data.challenge,
        domain: data.domain,
        jws: jwt,
      };
    }

    return presentation;
  }

  /**
   * Verify a verifiable credential
   */
  async verifyCredential(credential: VerifiableCredential, options: {
    trustedIssuers?: string[];
    checkExpiration?: boolean;
    currentTime?: Date;
  } = {}): Promise<{
    verified: boolean;
    error?: string;
    warnings?: string[];
    issuer?: string;
    subject?: string;
  }> {
    try {
      const warnings: string[] = [];

      // Check if credential has proof
      if (!credential.proof || !credential.proof.jws) {
        return { verified: false, error: 'Credential has no proof' };
      }

      // Extract issuer DID
      const issuerDID = typeof credential.issuer === 'string' 
        ? credential.issuer 
        : credential.issuer.id;

      // Check if issuer is trusted
      if (options.trustedIssuers && !options.trustedIssuers.includes(issuerDID)) {
        return { verified: false, error: 'Issuer not trusted' };
      }

      // Resolve issuer's DID document to get verification method
      const didDocument = await this.resolveDID(issuerDID);
      if (!didDocument) {
        return { verified: false, error: 'Could not resolve issuer DID' };
      }

      // Find the verification method used for signing
      const verificationMethod = didDocument.verificationMethod.find(
        vm => vm.id === credential.proof!.verificationMethod
      );

      if (!verificationMethod || !verificationMethod.publicKeyJwk) {
        return { verified: false, error: 'Verification method not found' };
      }

      // Verify the JWT signature
      const publicKey = await importJWK(verificationMethod.publicKeyJwk, 'EdDSA');
      
      const { payload } = await jwtVerify(credential.proof.jws, publicKey, {
        issuer: issuerDID,
        subject: credential.credentialSubject.id,
      });

      // Check expiration
      if (options.checkExpiration !== false) {
        const currentTime = options.currentTime || new Date();
        
        if (credential.expirationDate) {
          const expirationDate = new Date(credential.expirationDate);
          if (currentTime > expirationDate) {
            return { verified: false, error: 'Credential has expired' };
          }
        }

        // Check JWT expiration
        if (payload.exp) {
          const jwtExpiration = new Date(payload.exp * 1000);
          if (currentTime > jwtExpiration) {
            return { verified: false, error: 'JWT signature has expired' };
          }
        }
      }

      // Additional validation for medical credentials
      if (credential.type.includes('MedicalRecordCredential')) {
        const medicalCred = credential as MedicalCredential;
        
        // Check consent validity
        if (!medicalCred.credentialSubject.consent) {
          warnings.push('Medical credential lacks consent information');
        }

        // Check confidentiality level
        if (medicalCred.credentialSubject.medicalRecord.confidentiality === 'very-restricted') {
          warnings.push('Credential contains very restricted medical information');
        }
      }

      return {
        verified: true,
        warnings: warnings.length > 0 ? warnings : undefined,
        issuer: issuerDID,
        subject: credential.credentialSubject.id,
      };

    } catch (error) {
      return {
        verified: false,
        error: error instanceof Error ? error.message : 'Verification failed',
      };
    }
  }

  /**
   * Verify a verifiable presentation
   */
  async verifyPresentation(presentation: VerifiablePresentation, options: {
    expectedChallenge?: string;
    expectedDomain?: string;
    trustedIssuers?: string[];
  } = {}): Promise<{
    verified: boolean;
    error?: string;
    credentialResults?: Array<{ verified: boolean; error?: string }>;
  }> {
    try {
      // Verify presentation proof if present
      if (presentation.proof) {
        if (options.expectedChallenge && presentation.proof.challenge !== options.expectedChallenge) {
          return { verified: false, error: 'Challenge mismatch' };
        }

        if (options.expectedDomain && presentation.proof.domain !== options.expectedDomain) {
          return { verified: false, error: 'Domain mismatch' };
        }

        // Verify presentation signature
        if (presentation.proof.jws) {
          const holderDidDocument = await this.resolveDID(presentation.holder);
          if (!holderDidDocument) {
            return { verified: false, error: 'Could not resolve holder DID' };
          }

          const verificationMethod = holderDidDocument.verificationMethod.find(
            vm => vm.id === presentation.proof!.verificationMethod
          );

          if (!verificationMethod || !verificationMethod.publicKeyJwk) {
            return { verified: false, error: 'Holder verification method not found' };
          }

          const publicKey = await importJWK(verificationMethod.publicKeyJwk, 'EdDSA');
          
          await jwtVerify(presentation.proof.jws, publicKey, {
            issuer: presentation.holder,
            audience: options.expectedDomain,
          });
        }
      }

      // Verify each credential in the presentation
      const credentialResults = await Promise.all(
        presentation.verifiableCredential.map(credential =>
          this.verifyCredential(credential, { trustedIssuers: options.trustedIssuers })
        )
      );

      const allCredentialsValid = credentialResults.every(result => result.verified);

      return {
        verified: allCredentialsValid,
        credentialResults,
        error: allCredentialsValid ? undefined : 'One or more credentials failed verification',
      };

    } catch (error) {
      return {
        verified: false,
        error: error instanceof Error ? error.message : 'Presentation verification failed',
      };
    }
  }

  /**
   * Resolve a DID to its DID document
   */
  private async resolveDID(did: string): Promise<DIDDocument | null> {
    try {
      if (did.startsWith('did:web:')) {
        // Resolve did:web by fetching from HTTPS endpoint
        const domain = did.replace('did:web:', '');
        const response = await fetch(`https://${domain}/.well-known/did.json`);
        if (response.ok) {
          return await response.json();
        }
      } else if (did.startsWith('did:key:')) {
        // For did:key, reconstruct the document from the key
        const keyId = did.split(':')[2];
        // Simplified - in practice, you'd decode the multibase key
        return {
          '@context': ['https://www.w3.org/ns/did/v1'],
          id: did,
          verificationMethod: [{
            id: `${did}#${keyId}`,
            type: 'Ed25519VerificationKey2020',
            controller: did,
            publicKeyMultibase: keyId,
          }],
          authentication: [`${did}#${keyId}`],
          assertionMethod: [`${did}#${keyId}`],
        };
      } else if (did.startsWith('did:nestawallet:')) {
        // Resolve from NestaWallet registry
        const response = await fetch(`https://api.nestawallet.com/dids/${did}`);
        if (response.ok) {
          return await response.json();
        }
      }

      return null;
    } catch (error) {
      console.error('Error resolving DID:', error);
      return null;
    }
  }

  /**
   * Revoke a credential
   */
  async revokeCredential(credentialId: string, reason?: string): Promise<void> {
    // Implement credential revocation
    // This could involve adding to a revocation list, updating a status registry, etc.
    const revocationEntry = {
      id: credentialId,
      revokedAt: new Date().toISOString(),
      reason: reason || 'Not specified',
      revokedBy: this.did,
    };

    // In practice, you'd update a revocation registry
    await fetch('https://api.nestawallet.com/credentials/revocations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(revocationEntry),
    });
  }

  /**
   * Utility methods
   */
  private encodeMultibase(data: ArrayBuffer): string {
    // Simplified multibase encoding (base58btc)
    // In practice, use a proper multibase library
    const bytes = new Uint8Array(data);
    return 'z' + this.base58Encode(bytes);
  }

  private base58Encode(bytes: Uint8Array): string {
    // Simplified base58 encoding
    // In practice, use a proper base58 library
    const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    // Implementation would go here
    return 'simplified_base58_encoding';
  }

  private generateRandomIdentifier(): string {
    return crypto.randomUUID().replace(/-/g, '');
  }
}