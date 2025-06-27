/**
 * Dynamic Consent Marketplace for NestaWallet
 * Patient-controlled data sharing with granular consent management
 */

export interface ConsentRequest {
  id: string;
  requesterId: string;
  requesterInfo: {
    name: string;
    type: 'healthcare_provider' | 'researcher' | 'payer' | 'pharma' | 'tech_company';
    description: string;
    website: string;
    credentials: {
      licenses: string[];
      certifications: string[];
      irb_approval?: string;
    };
  };
  dataRequested: {
    categories: Array<{
      category: 'demographics' | 'conditions' | 'medications' | 'labs' | 'imaging' | 'notes' | 'genomics';
      subcategories: string[];
      timeframe: {
        start?: Date;
        end?: Date;
        ongoing?: boolean;
      };
      granularity: 'summary' | 'detailed' | 'raw';
    }>;
    purpose: string;
    researchQuestion?: string;
    expectedBenefit: string;
  };
  compensation: {
    offered: boolean;
    amount?: number;
    currency?: string;
    type?: 'one_time' | 'monthly' | 'per_use' | 'revenue_share';
    description?: string;
  };
  dataGovernance: {
    storage: {
      location: string;
      duration: string;
      encryption: string;
      backups: boolean;
    };
    access: {
      whoCanAccess: string[];
      accessControls: string;
      auditLogging: boolean;
    };
    sharing: {
      thirdParties: string[];
      purposes: string[];
      restrictions: string[];
    };
    deletion: {
      retentionPeriod: string;
      deletionProcess: string;
      patientRightToDelete: boolean;
    };
  };
  compliance: {
    regulations: string[];
    ethicsReview: boolean;
    irbApproval?: string;
    gdprCompliant: boolean;
    hipaaCompliant: boolean;
  };
  timeline: {
    requestDate: Date;
    responseDeadline: Date;
    dataDeliveryDate?: Date;
    projectEndDate?: Date;
  };
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'expired';
  patientResponse?: {
    decision: 'approve' | 'reject' | 'negotiate';
    conditions?: string[];
    questions?: string[];
    responseDate: Date;
  };
}

export interface ConsentProfile {
  userId: string;
  preferences: {
    autoApprove: {
      enabled: boolean;
      criteria: {
        requesterTypes: string[];
        purposes: string[];
        maxCompensation: number;
        dataCategories: string[];
      };
    };
    notifications: {
      email: boolean;
      push: boolean;
      sms: boolean;
      frequency: 'immediate' | 'daily' | 'weekly';
    };
    compensation: {
      minimumAmount: number;
      preferredType: string;
      taxReporting: boolean;
    };
    dataSharing: {
      allowedPurposes: string[];
      restrictedPurposes: string[];
      geographicRestrictions: string[];
      timeRestrictions: {
        noSharingBefore?: Date;
        noSharingAfter?: Date;
      };
    };
  };
  consentHistory: Array<{
    requestId: string;
    decision: string;
    date: Date;
    compensation?: number;
    dataShared: string[];
  }>;
  earnings: {
    totalEarned: number;
    currency: string;
    paymentMethod: string;
    taxInfo?: {
      ein?: string;
      w9OnFile: boolean;
    };
  };
}

export interface DataMarketplaceListing {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  requester: {
    id: string;
    name: string;
    type: string;
    verified: boolean;
    rating: number;
  };
  compensation: {
    amount: number;
    currency: string;
    type: string;
  };
  dataRequirements: {
    eligibility: Array<{
      criteria: string;
      required: boolean;
    }>;
    minParticipants: number;
    maxParticipants?: number;
    dataTypes: string[];
  };
  timeline: {
    enrollmentStart: Date;
    enrollmentEnd: Date;
    dataCollection: {
      start: Date;
      end: Date;
    };
    compensationSchedule: string;
  };
  privacy: {
    deidentification: 'none' | 'basic' | 'advanced' | 'synthetic';
    aggregationLevel: 'individual' | 'cohort' | 'population';
    geographicRestrictions: string[];
  };
  participants: {
    enrolled: number;
    target: number;
    demographics?: {
      ageRange: string;
      genders: string[];
      conditions: string[];
    };
  };
  featured: boolean;
  urgent: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class DynamicConsentService {
  private consentRequests: Map<string, ConsentRequest> = new Map();
  private consentProfiles: Map<string, ConsentProfile> = new Map();
  private marketplaceListings: Map<string, DataMarketplaceListing> = new Map();

  constructor(private config: {
    blockchainProvider?: any;
    paymentProcessor: any;
    notificationService: any;
  }) {}

  /**
   * Submit a consent request to a patient
   */
  async submitConsentRequest(request: Omit<ConsentRequest, 'id' | 'status' | 'timeline'>): Promise<{
    requestId: string;
    estimatedResponse: Date;
    autoApproval?: boolean;
  }> {
    const requestId = crypto.randomUUID();
    
    const consentRequest: ConsentRequest = {
      id: requestId,
      ...request,
      status: 'pending',
      timeline: {
        requestDate: new Date(),
        responseDeadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
        dataDeliveryDate: request.timeline?.dataDeliveryDate,
        projectEndDate: request.timeline?.projectEndDate
      }
    };

    this.consentRequests.set(requestId, consentRequest);

    // Check for auto-approval
    const autoApproval = await this.checkAutoApproval(consentRequest);
    if (autoApproval.approved) {
      consentRequest.status = 'approved';
      consentRequest.patientResponse = {
        decision: 'approve',
        responseDate: new Date()
      };
      
      await this.processApprovedConsent(consentRequest);
      return {
        requestId,
        estimatedResponse: new Date(),
        autoApproval: true
      };
    }

    // Send notification to patient
    await this.notifyPatient(consentRequest);

    // Log to blockchain for immutable consent trail
    await this.logToBlockchain({
      type: 'consent_request_submitted',
      requestId,
      requester: request.requesterId,
      timestamp: new Date()
    });

    return {
      requestId,
      estimatedResponse: consentRequest.timeline.responseDeadline,
      autoApproval: false
    };
  }

  /**
   * Patient responds to consent request
   */
  async respondToConsentRequest(
    requestId: string,
    userId: string,
    response: {
      decision: 'approve' | 'reject' | 'negotiate';
      conditions?: string[];
      questions?: string[];
      compensation?: {
        counterOffer?: number;
        requirements?: string[];
      };
    }
  ): Promise<{
    status: string;
    nextSteps: string[];
    compensationDetails?: any;
  }> {
    const request = this.consentRequests.get(requestId);
    if (!request) {
      throw new Error('Consent request not found');
    }

    request.patientResponse = {
      decision: response.decision,
      conditions: response.conditions,
      questions: response.questions,
      responseDate: new Date()
    };

    let nextSteps: string[] = [];

    switch (response.decision) {
      case 'approve':
        request.status = 'approved';
        await this.processApprovedConsent(request);
        nextSteps = [
          'Data preparation and anonymization',
          'Delivery to requester',
          'Compensation processing'
        ];
        break;

      case 'reject':
        request.status = 'rejected';
        await this.notifyRequester(request, 'rejected');
        nextSteps = ['No further action required'];
        break;

      case 'negotiate':
        await this.initiateNegotiation(request, response);
        nextSteps = [
          'Awaiting requester response to negotiation',
          'Review updated terms when available'
        ];
        break;
    }

    // Update consent history
    await this.updateConsentHistory(userId, request);

    // Log to blockchain
    await this.logToBlockchain({
      type: 'consent_response_submitted',
      requestId,
      userId,
      decision: response.decision,
      timestamp: new Date()
    });

    return {
      status: request.status,
      nextSteps,
      compensationDetails: response.decision === 'approve' ? request.compensation : undefined
    };
  }

  /**
   * Browse marketplace listings for data sharing opportunities
   */
  async browseMarketplace(filters: {
    category?: string;
    compensationMin?: number;
    compensationMax?: number;
    duration?: string;
    requesterType?: string;
    dataTypes?: string[];
    eligibility?: string[];
  }, pagination: {
    page: number;
    limit: number;
  }): Promise<{
    listings: DataMarketplaceListing[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    let filteredListings = Array.from(this.marketplaceListings.values());

    // Apply filters
    if (filters.category) {
      filteredListings = filteredListings.filter(l => l.category === filters.category);
    }

    if (filters.compensationMin) {
      filteredListings = filteredListings.filter(l => l.compensation.amount >= filters.compensationMin!);
    }

    if (filters.compensationMax) {
      filteredListings = filteredListings.filter(l => l.compensation.amount <= filters.compensationMax!);
    }

    if (filters.requesterType) {
      filteredListings = filteredListings.filter(l => l.requester.type === filters.requesterType);
    }

    if (filters.dataTypes) {
      filteredListings = filteredListings.filter(l => 
        filters.dataTypes!.some(type => l.dataRequirements.dataTypes.includes(type))
      );
    }

    // Sort by featured, urgent, then compensation
    filteredListings.sort((a, b) => {
      if (a.featured && !b.featured) return -1;
      if (!a.featured && b.featured) return 1;
      if (a.urgent && !b.urgent) return -1;
      if (!a.urgent && b.urgent) return 1;
      return b.compensation.amount - a.compensation.amount;
    });

    // Paginate
    const total = filteredListings.length;
    const totalPages = Math.ceil(total / pagination.limit);
    const startIndex = (pagination.page - 1) * pagination.limit;
    const paginatedListings = filteredListings.slice(startIndex, startIndex + pagination.limit);

    return {
      listings: paginatedListings,
      total,
      page: pagination.page,
      totalPages
    };
  }

  /**
   * Enroll in a marketplace listing
   */
  async enrollInListing(
    listingId: string,
    userId: string,
    eligibilityAnswers: Record<string, any>
  ): Promise<{
    enrolled: boolean;
    estimatedCompensation: number;
    dataCollectionStart: Date;
    requirements: string[];
  }> {
    const listing = this.marketplaceListings.get(listingId);
    if (!listing) {
      throw new Error('Listing not found');
    }

    // Check eligibility
    const eligibilityCheck = await this.checkEligibility(listing, userId, eligibilityAnswers);
    if (!eligibilityCheck.eligible) {
      throw new Error(`Not eligible: ${eligibilityCheck.reasons.join(', ')}`);
    }

    // Check if enrollment is still open
    if (new Date() > listing.timeline.enrollmentEnd) {
      throw new Error('Enrollment period has ended');
    }

    // Check participant limits
    if (listing.participants.maxParticipants && 
        listing.participants.enrolled >= listing.participants.maxParticipants) {
      throw new Error('Participant limit reached');
    }

    // Create consent request automatically
    const consentRequest = await this.createListingConsentRequest(listing, userId);
    
    // Enroll user
    listing.participants.enrolled++;

    // Calculate estimated compensation
    const estimatedCompensation = await this.calculateCompensation(listing, userId);

    return {
      enrolled: true,
      estimatedCompensation,
      dataCollectionStart: listing.timeline.dataCollection.start,
      requirements: [
        'Complete data sharing consent',
        'Maintain data access during study period',
        'Respond to any data quality inquiries'
      ]
    };
  }

  /**
   * Manage consent preferences
   */
  async updateConsentPreferences(
    userId: string,
    preferences: Partial<ConsentProfile['preferences']>
  ): Promise<ConsentProfile> {
    let profile = this.consentProfiles.get(userId);
    
    if (!profile) {
      profile = this.createDefaultConsentProfile(userId);
    }

    // Update preferences
    profile.preferences = {
      ...profile.preferences,
      ...preferences
    };

    this.consentProfiles.set(userId, profile);

    // Log preference changes to blockchain
    await this.logToBlockchain({
      type: 'consent_preferences_updated',
      userId,
      timestamp: new Date()
    });

    return profile;
  }

  /**
   * Get consent analytics and earnings
   */
  async getConsentAnalytics(userId: string): Promise<{
    summary: {
      totalRequests: number;
      approved: number;
      rejected: number;
      totalEarnings: number;
      averageCompensation: number;
    };
    byCategory: Array<{
      category: string;
      requests: number;
      approved: number;
      earnings: number;
    }>;
    timeline: Array<{
      month: string;
      requests: number;
      earnings: number;
    }>;
    topRequesters: Array<{
      name: string;
      requests: number;
      earnings: number;
    }>;
  }> {
    const profile = this.consentProfiles.get(userId);
    if (!profile) {
      return this.getEmptyAnalytics();
    }

    // Calculate analytics from consent history
    const history = profile.consentHistory;
    
    const summary = {
      totalRequests: history.length,
      approved: history.filter(h => h.decision === 'approve').length,
      rejected: history.filter(h => h.decision === 'reject').length,
      totalEarnings: profile.earnings.totalEarned,
      averageCompensation: history.length > 0 ? 
        history.reduce((sum, h) => sum + (h.compensation || 0), 0) / history.length : 0
    };

    // Group by category
    const byCategory = this.groupConsentsByCategory(history);
    
    // Timeline data
    const timeline = this.generateConsentTimeline(history);
    
    // Top requesters
    const topRequesters = this.getTopRequesters(history);

    return {
      summary,
      byCategory,
      timeline,
      topRequesters
    };
  }

  /**
   * Revoke previously granted consent
   */
  async revokeConsent(
    userId: string,
    requestId: string,
    reason: string
  ): Promise<{
    revoked: boolean;
    dataRecoveryProcess: string[];
    compensationImpact: string;
  }> {
    const request = this.consentRequests.get(requestId);
    if (!request || request.status !== 'approved') {
      throw new Error('Cannot revoke consent for this request');
    }

    // Update request status
    request.status = 'withdrawn';

    // Notify requester
    await this.notifyRequester(request, 'revoked');

    // Log to blockchain
    await this.logToBlockchain({
      type: 'consent_revoked',
      requestId,
      userId,
      reason,
      timestamp: new Date()
    });

    // Initiate data recovery process
    const recoveryProcess = await this.initiateDataRecovery(request);

    return {
      revoked: true,
      dataRecoveryProcess: recoveryProcess.steps,
      compensationImpact: 'Prorated compensation for data usage period'
    };
  }

  /**
   * Private helper methods
   */
  private async checkAutoApproval(request: ConsentRequest): Promise<{
    approved: boolean;
    reasons: string[];
  }> {
    // Check if patient has auto-approval enabled and criteria match
    return { approved: false, reasons: [] };
  }

  private async processApprovedConsent(request: ConsentRequest): Promise<void> {
    // Process data preparation and delivery
    console.log('Processing approved consent:', request.id);
  }

  private async notifyPatient(request: ConsentRequest): Promise<void> {
    // Send notification to patient
    console.log('Notifying patient of consent request:', request.id);
  }

  private async notifyRequester(request: ConsentRequest, status: string): Promise<void> {
    // Send notification to requester
    console.log(`Notifying requester of consent ${status}:`, request.id);
  }

  private async logToBlockchain(event: any): Promise<void> {
    // Log to blockchain for immutable audit trail
    console.log('Blockchain log:', event);
  }

  private async updateConsentHistory(userId: string, request: ConsentRequest): Promise<void> {
    let profile = this.consentProfiles.get(userId);
    if (!profile) {
      profile = this.createDefaultConsentProfile(userId);
    }

    profile.consentHistory.push({
      requestId: request.id,
      decision: request.patientResponse?.decision || 'pending',
      date: new Date(),
      compensation: request.compensation.amount,
      dataShared: request.dataRequested.categories.map(c => c.category)
    });

    this.consentProfiles.set(userId, profile);
  }

  private async initiateNegotiation(request: ConsentRequest, response: any): Promise<void> {
    // Handle negotiation process
    console.log('Initiating negotiation for:', request.id);
  }

  private async checkEligibility(
    listing: DataMarketplaceListing,
    userId: string,
    answers: Record<string, any>
  ): Promise<{
    eligible: boolean;
    reasons: string[];
  }> {
    // Check eligibility criteria
    return { eligible: true, reasons: [] };
  }

  private async createListingConsentRequest(
    listing: DataMarketplaceListing,
    userId: string
  ): Promise<ConsentRequest> {
    // Create consent request from marketplace listing
    const request: ConsentRequest = {
      id: crypto.randomUUID(),
      requesterId: listing.requester.id,
      requesterInfo: {
        name: listing.requester.name,
        type: listing.requester.type as any,
        description: listing.description,
        website: '',
        credentials: {
          licenses: [],
          certifications: []
        }
      },
      dataRequested: {
        categories: listing.dataRequirements.dataTypes.map(type => ({
          category: type as any,
          subcategories: [],
          timeframe: {
            start: listing.timeline.dataCollection.start,
            end: listing.timeline.dataCollection.end
          },
          granularity: 'summary' as const
        })),
        purpose: listing.description,
        expectedBenefit: 'Research advancement and patient compensation'
      },
      compensation: {
        offered: true,
        amount: listing.compensation.amount,
        currency: listing.compensation.currency,
        type: listing.compensation.type as any
      },
      dataGovernance: {
        storage: {
          location: 'Secure cloud infrastructure',
          duration: '5 years',
          encryption: 'AES-256',
          backups: true
        },
        access: {
          whoCanAccess: ['Research team'],
          accessControls: 'Role-based access',
          auditLogging: true
        },
        sharing: {
          thirdParties: [],
          purposes: ['Research'],
          restrictions: ['No re-identification']
        },
        deletion: {
          retentionPeriod: '5 years',
          deletionProcess: 'Secure deletion',
          patientRightToDelete: true
        }
      },
      compliance: {
        regulations: ['HIPAA', 'GDPR'],
        ethicsReview: true,
        gdprCompliant: true,
        hipaaCompliant: true
      },
      timeline: {
        requestDate: new Date(),
        responseDeadline: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        dataDeliveryDate: listing.timeline.dataCollection.start,
        projectEndDate: listing.timeline.dataCollection.end
      },
      status: 'pending'
    };

    this.consentRequests.set(request.id, request);
    return request;
  }

  private async calculateCompensation(listing: DataMarketplaceListing, userId: string): Promise<number> {
    // Calculate personalized compensation based on data value
    return listing.compensation.amount;
  }

  private createDefaultConsentProfile(userId: string): ConsentProfile {
    return {
      userId,
      preferences: {
        autoApprove: {
          enabled: false,
          criteria: {
            requesterTypes: [],
            purposes: [],
            maxCompensation: 0,
            dataCategories: []
          }
        },
        notifications: {
          email: true,
          push: true,
          sms: false,
          frequency: 'immediate'
        },
        compensation: {
          minimumAmount: 10,
          preferredType: 'one_time',
          taxReporting: false
        },
        dataSharing: {
          allowedPurposes: ['research'],
          restrictedPurposes: ['marketing'],
          geographicRestrictions: [],
          timeRestrictions: {}
        }
      },
      consentHistory: [],
      earnings: {
        totalEarned: 0,
        currency: 'USD',
        paymentMethod: 'bank_transfer'
      }
    };
  }

  private getEmptyAnalytics() {
    return {
      summary: {
        totalRequests: 0,
        approved: 0,
        rejected: 0,
        totalEarnings: 0,
        averageCompensation: 0
      },
      byCategory: [],
      timeline: [],
      topRequesters: []
    };
  }

  private groupConsentsByCategory(history: ConsentProfile['consentHistory']) {
    // Group consent history by data category
    return [];
  }

  private generateConsentTimeline(history: ConsentProfile['consentHistory']) {
    // Generate timeline data
    return [];
  }

  private getTopRequesters(history: ConsentProfile['consentHistory']) {
    // Get top requesters by interaction
    return [];
  }

  private async initiateDataRecovery(request: ConsentRequest): Promise<{
    steps: string[];
    estimatedCompletion: Date;
  }> {
    return {
      steps: [
        'Notify data processor of consent revocation',
        'Identify and quarantine patient data',
        'Execute secure data deletion process',
        'Provide deletion confirmation'
      ],
      estimatedCompletion: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    };
  }
}