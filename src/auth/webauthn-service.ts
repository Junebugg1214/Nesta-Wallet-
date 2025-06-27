/**
 * WebAuthn Hardware Key Authentication Service
 * Implements FIDO2/WebAuthn for passwordless authentication with hardware security keys
 */

import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type GenerateRegistrationOptionsOpts,
  type GenerateAuthenticationOptionsOpts,
  type VerifyRegistrationResponseOpts,
  type VerifyAuthenticationResponseOpts,
} from '@simplewebauthn/server';
import {
  type RegistrationResponseJSON,
  type AuthenticationResponseJSON,
} from '@simplewebauthn/typescript-types';

export interface WebAuthnCredential {
  id: string;
  credentialID: Uint8Array;
  credentialPublicKey: Uint8Array;
  counter: number;
  credentialDeviceType: 'singleDevice' | 'multiDevice';
  credentialBackedUp: boolean;
  transports?: AuthenticatorTransport[];
  userId: string;
  friendlyName?: string;
  createdAt: Date;
  lastUsed?: Date;
}

export interface RegistrationChallenge {
  challenge: string;
  userId: string;
  expiresAt: Date;
}

export interface AuthenticationChallenge {
  challenge: string;
  allowCredentials?: Array<{
    id: string;
    type: 'public-key';
    transports?: AuthenticatorTransport[];
  }>;
  expiresAt: Date;
}

export class WebAuthnService {
  private readonly rpName = 'NestaWallet';
  private readonly rpID: string;
  private readonly origin: string;
  private readonly expectedOrigin: string[];

  constructor(config: {
    rpID: string;
    origin: string;
    expectedOrigins?: string[];
  }) {
    this.rpID = config.rpID;
    this.origin = config.origin;
    this.expectedOrigin = config.expectedOrigins || [config.origin];
  }

  /**
   * Generate registration options for new hardware key
   */
  async generateRegistrationOptions(user: {
    id: string;
    name: string;
    displayName: string;
    email?: string;
  }, existingCredentials: WebAuthnCredential[] = []): Promise<{
    options: any;
    challenge: string;
  }> {
    const excludeCredentials = existingCredentials.map(cred => ({
      id: cred.credentialID,
      type: 'public-key' as const,
      transports: cred.transports,
    }));

    const opts: GenerateRegistrationOptionsOpts = {
      rpName: this.rpName,
      rpID: this.rpID,
      userID: user.id,
      userName: user.name,
      userDisplayName: user.displayName,
      // Exclude already registered credentials
      excludeCredentials,
      // Require user verification for HIPAA compliance
      authenticatorSelection: {
        userVerification: 'required',
        requireResidentKey: false,
        residentKey: 'discouraged',
      },
      // Support multiple authenticator types
      supportedAlgorithmIDs: [-7, -35, -36, -257, -258, -259],
      // Request attestation for security verification
      attestationType: 'direct',
      // Timeout for registration (5 minutes)
      timeout: 300000,
    };

    const options = await generateRegistrationOptions(opts);
    
    return {
      options,
      challenge: options.challenge,
    };
  }

  /**
   * Verify registration response from hardware key
   */
  async verifyRegistration(
    response: RegistrationResponseJSON,
    expectedChallenge: string
  ): Promise<{
    verified: boolean;
    registrationInfo?: {
      credentialID: Uint8Array;
      credentialPublicKey: Uint8Array;
      counter: number;
      credentialDeviceType: 'singleDevice' | 'multiDevice';
      credentialBackedUp: boolean;
      aaguid: string;
      attestationObject: Uint8Array;
      userVerified: boolean;
    };
    error?: string;
  }> {
    try {
      const opts: VerifyRegistrationResponseOpts = {
        response,
        expectedChallenge,
        expectedOrigin: this.expectedOrigin,
        expectedRPID: this.rpID,
        requireUserVerification: true,
      };

      const verification = await verifyRegistrationResponse(opts);

      if (verification.verified && verification.registrationInfo) {
        return {
          verified: true,
          registrationInfo: verification.registrationInfo,
        };
      } else {
        return {
          verified: false,
          error: 'Registration verification failed',
        };
      }
    } catch (error) {
      return {
        verified: false,
        error: error instanceof Error ? error.message : 'Registration verification error',
      };
    }
  }

  /**
   * Generate authentication options for existing hardware key
   */
  async generateAuthenticationOptions(
    userCredentials: WebAuthnCredential[] = []
  ): Promise<{
    options: any;
    challenge: string;
  }> {
    const allowCredentials = userCredentials.map(cred => ({
      id: cred.credentialID,
      type: 'public-key' as const,
      transports: cred.transports,
    }));

    const opts: GenerateAuthenticationOptionsOpts = {
      rpID: this.rpID,
      allowCredentials,
      userVerification: 'required',
      timeout: 300000, // 5 minutes
    };

    const options = await generateAuthenticationOptions(opts);

    return {
      options,
      challenge: options.challenge,
    };
  }

  /**
   * Verify authentication response from hardware key
   */
  async verifyAuthentication(
    response: AuthenticationResponseJSON,
    expectedChallenge: string,
    credential: WebAuthnCredential
  ): Promise<{
    verified: boolean;
    authenticationInfo?: {
      newCounter: number;
      userVerified: boolean;
    };
    error?: string;
  }> {
    try {
      const opts: VerifyAuthenticationResponseOpts = {
        response,
        expectedChallenge,
        expectedOrigin: this.expectedOrigin,
        expectedRPID: this.rpID,
        authenticator: {
          credentialID: credential.credentialID,
          credentialPublicKey: credential.credentialPublicKey,
          counter: credential.counter,
          transports: credential.transports,
        },
        requireUserVerification: true,
      };

      const verification = await verifyAuthenticationResponse(opts);

      if (verification.verified && verification.authenticationInfo) {
        return {
          verified: true,
          authenticationInfo: verification.authenticationInfo,
        };
      } else {
        return {
          verified: false,
          error: 'Authentication verification failed',
        };
      }
    } catch (error) {
      return {
        verified: false,
        error: error instanceof Error ? error.message : 'Authentication verification error',
      };
    }
  }

  /**
   * Parse authenticator data for security analysis
   */
  parseAuthenticatorData(authData: Uint8Array): {
    rpIdHash: Uint8Array;
    flags: {
      userPresent: boolean;
      userVerified: boolean;
      attestedCredentialData: boolean;
      extensionDataIncluded: boolean;
    };
    signCount: number;
    attestedCredentialData?: {
      aaguid: string;
      credentialId: Uint8Array;
      credentialPublicKey: Uint8Array;
    };
  } {
    const rpIdHash = authData.slice(0, 32);
    const flagsByte = authData[32];
    const signCount = new DataView(authData.buffer, 33, 4).getUint32(0, false);

    const flags = {
      userPresent: !!(flagsByte & 0x01),
      userVerified: !!(flagsByte & 0x04),
      attestedCredentialData: !!(flagsByte & 0x40),
      extensionDataIncluded: !!(flagsByte & 0x80),
    };

    let attestedCredentialData;
    if (flags.attestedCredentialData && authData.length > 37) {
      const aaguid = Array.from(authData.slice(37, 53))
        .map(byte => byte.toString(16).padStart(2, '0'))
        .join('');
      
      const credentialIdLength = new DataView(authData.buffer, 53, 2).getUint16(0, false);
      const credentialId = authData.slice(55, 55 + credentialIdLength);
      const credentialPublicKey = authData.slice(55 + credentialIdLength);

      attestedCredentialData = {
        aaguid,
        credentialId,
        credentialPublicKey,
      };
    }

    return {
      rpIdHash,
      flags,
      signCount,
      attestedCredentialData,
    };
  }

  /**
   * Validate hardware key security requirements
   */
  validateSecurityRequirements(credential: WebAuthnCredential): {
    compliant: boolean;
    issues: string[];
    recommendations: string[];
  } {
    const issues: string[] = [];
    const recommendations: string[] = [];

    // Check if user verification is supported
    if (!credential.credentialDeviceType) {
      issues.push('Device type not specified');
    }

    // Check backup state for compliance
    if (!credential.credentialBackedUp) {
      recommendations.push('Consider using a hardware key with backup capabilities');
    }

    // Check transport methods
    if (!credential.transports || credential.transports.length === 0) {
      issues.push('No transport methods specified');
    } else {
      const hasSecureTransport = credential.transports.some(transport =>
        ['usb', 'nfc', 'ble', 'smart-card', 'hybrid'].includes(transport)
      );
      if (!hasSecureTransport) {
        issues.push('No secure transport methods available');
      }
    }

    // Check age of credential
    const daysSinceCreation = Math.floor(
      (Date.now() - credential.createdAt.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (daysSinceCreation > 730) { // 2 years
      recommendations.push('Consider updating hardware key (older than 2 years)');
    }

    // Check usage patterns
    if (credential.lastUsed) {
      const daysSinceLastUse = Math.floor(
        (Date.now() - credential.lastUsed.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (daysSinceLastUse > 90) {
        recommendations.push('Hardware key not used recently, verify it still works');
      }
    }

    return {
      compliant: issues.length === 0,
      issues,
      recommendations,
    };
  }

  /**
   * Generate backup codes for hardware key recovery
   */
  generateBackupCodes(count: number = 10): string[] {
    const codes: string[] = [];
    const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    
    for (let i = 0; i < count; i++) {
      let code = '';
      for (let j = 0; j < 8; j++) {
        code += charset.charAt(Math.floor(Math.random() * charset.length));
      }
      // Format as XXXX-XXXX for readability
      codes.push(`${code.slice(0, 4)}-${code.slice(4)}`);
    }
    
    return codes;
  }

  /**
   * Check if browser supports WebAuthn
   */
  static isWebAuthnSupported(): boolean {
    return typeof window !== 'undefined' && 
           'credentials' in navigator && 
           'create' in navigator.credentials &&
           'get' in navigator.credentials;
  }

  /**
   * Get platform authenticator availability
   */
  static async isPlatformAuthenticatorAvailable(): Promise<boolean> {
    if (!this.isWebAuthnSupported()) {
      return false;
    }

    try {
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch {
      return false;
    }
  }

  /**
   * Detect hardware key capabilities
   */
  static async detectAuthenticatorCapabilities(): Promise<{
    platformAuthenticator: boolean;
    crossPlatformAuthenticator: boolean;
    userVerification: boolean;
    residentKey: boolean;
  }> {
    const capabilities = {
      platformAuthenticator: false,
      crossPlatformAuthenticator: false,
      userVerification: false,
      residentKey: false,
    };

    if (!this.isWebAuthnSupported()) {
      return capabilities;
    }

    try {
      capabilities.platformAuthenticator = await this.isPlatformAuthenticatorAvailable();
      
      // Test for cross-platform authenticator support
      // This is a simplified detection - in practice, you'd need more sophisticated testing
      capabilities.crossPlatformAuthenticator = true; // Most modern browsers support this
      
      // User verification is generally supported if WebAuthn is available
      capabilities.userVerification = true;
      
      // Resident key support varies by authenticator
      capabilities.residentKey = true; // Assume support, verify during registration
    } catch (error) {
      console.warn('Error detecting authenticator capabilities:', error);
    }

    return capabilities;
  }
}

/**
 * WebAuthn client-side utilities
 */
export class WebAuthnClient {
  private service: WebAuthnService;

  constructor(service: WebAuthnService) {
    this.service = service;
  }

  /**
   * Register a new hardware key
   */
  async registerHardwareKey(
    user: { id: string; name: string; displayName: string; email?: string },
    existingCredentials: WebAuthnCredential[] = []
  ): Promise<{
    success: boolean;
    credential?: {
      id: string;
      rawId: ArrayBuffer;
      response: AuthenticatorAttestationResponse;
      type: 'public-key';
    };
    error?: string;
  }> {
    try {
      if (!WebAuthnService.isWebAuthnSupported()) {
        return {
          success: false,
          error: 'WebAuthn not supported in this browser',
        };
      }

      const { options } = await this.service.generateRegistrationOptions(user, existingCredentials);
      
      const credential = await navigator.credentials.create({
        publicKey: options,
      }) as PublicKeyCredential | null;

      if (!credential) {
        return {
          success: false,
          error: 'Hardware key registration was cancelled',
        };
      }

      return {
        success: true,
        credential: {
          id: credential.id,
          rawId: credential.rawId,
          response: credential.response as AuthenticatorAttestationResponse,
          type: credential.type as 'public-key',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Hardware key registration failed',
      };
    }
  }

  /**
   * Authenticate with hardware key
   */
  async authenticateWithHardwareKey(
    userCredentials: WebAuthnCredential[] = []
  ): Promise<{
    success: boolean;
    credential?: {
      id: string;
      rawId: ArrayBuffer;
      response: AuthenticatorAssertionResponse;
      type: 'public-key';
    };
    error?: string;
  }> {
    try {
      if (!WebAuthnService.isWebAuthnSupported()) {
        return {
          success: false,
          error: 'WebAuthn not supported in this browser',
        };
      }

      const { options } = await this.service.generateAuthenticationOptions(userCredentials);
      
      const credential = await navigator.credentials.get({
        publicKey: options,
      }) as PublicKeyCredential | null;

      if (!credential) {
        return {
          success: false,
          error: 'Hardware key authentication was cancelled',
        };
      }

      return {
        success: true,
        credential: {
          id: credential.id,
          rawId: credential.rawId,
          response: credential.response as AuthenticatorAssertionResponse,
          type: credential.type as 'public-key',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Hardware key authentication failed',
      };
    }
  }
}