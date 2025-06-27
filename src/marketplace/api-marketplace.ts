/**
 * NestaWallet API Marketplace
 * Revenue flywheel through open API ecosystem and developer partnerships
 */

export interface APIProduct {
  id: string;
  name: string;
  description: string;
  category: 'fhir' | 'analytics' | 'ai' | 'interoperability' | 'compliance' | 'custom';
  provider: {
    id: string;
    name: string;
    verified: boolean;
    rating: number;
  };
  pricing: {
    model: 'free' | 'freemium' | 'subscription' | 'pay-per-use' | 'enterprise';
    tiers: Array<{
      name: string;
      price: number;
      currency: string;
      period: 'month' | 'year' | 'usage';
      features: string[];
      limits: {
        requests: number;
        data: string;
        users?: number;
      };
    }>;
  };
  endpoints: Array<{
    path: string;
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
    description: string;
    parameters: Array<{
      name: string;
      type: string;
      required: boolean;
      description: string;
    }>;
    responseSchema: object;
    authentication: 'api-key' | 'oauth2' | 'jwt' | 'mtls';
  }>;
  compliance: {
    hipaa: boolean;
    soc2: boolean;
    gdpr: boolean;
    hitech: boolean;
    certifications: string[];
  };
  sla: {
    uptime: number;
    responseTime: number;
    support: 'community' | 'email' | '24x7';
  };
  documentation: {
    openapi: string;
    guides: string[];
    examples: string[];
    sdks: string[];
  };
  metrics: {
    totalCalls: number;
    averageRating: number;
    responseTime: number;
    errorRate: number;
  };
  featured: boolean;
  verified: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface APISubscription {
  id: string;
  userId: string;
  productId: string;
  tierId: string;
  status: 'active' | 'cancelled' | 'suspended' | 'trial';
  billing: {
    amount: number;
    currency: string;
    period: string;
    nextBilling: Date;
  };
  usage: {
    currentPeriod: {
      requests: number;
      dataTransfer: number;
      startDate: Date;
      endDate: Date;
    };
    limits: {
      requests: number;
      dataTransfer: number;
    };
  };
  apiKey: string;
  webhooks?: Array<{
    url: string;
    events: string[];
    secret: string;
  }>;
  createdAt: Date;
}

export interface APIUsageMetrics {
  subscriptionId: string;
  endpoint: string;
  method: string;
  statusCode: number;
  responseTime: number;
  requestSize: number;
  responseSize: number;
  timestamp: Date;
  userId?: string;
  ipAddress: string;
  userAgent: string;
}

export class APIMarketplaceService {
  private products: Map<string, APIProduct> = new Map();
  private subscriptions: Map<string, APISubscription> = new Map();
  private usageMetrics: APIUsageMetrics[] = [];

  constructor(private config: {
    stripeSecretKey: string;
    webhookSecret: string;
    rateLimitRedis: any;
  }) {}

  /**
   * List available API products with filtering and pagination
   */
  async listProducts(filters: {
    category?: string;
    provider?: string;
    priceModel?: string;
    compliance?: string[];
    verified?: boolean;
    featured?: boolean;
    search?: string;
  }, pagination: {
    page: number;
    limit: number;
    sortBy?: 'name' | 'rating' | 'price' | 'popularity';
    sortOrder?: 'asc' | 'desc';
  }): Promise<{
    products: APIProduct[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    let filteredProducts = Array.from(this.products.values());

    // Apply filters
    if (filters.category) {
      filteredProducts = filteredProducts.filter(p => p.category === filters.category);
    }

    if (filters.provider) {
      filteredProducts = filteredProducts.filter(p => p.provider.id === filters.provider);
    }

    if (filters.priceModel) {
      filteredProducts = filteredProducts.filter(p => p.pricing.model === filters.priceModel);
    }

    if (filters.compliance) {
      filteredProducts = filteredProducts.filter(p => 
        filters.compliance!.every(c => p.compliance[c as keyof typeof p.compliance])
      );
    }

    if (filters.verified !== undefined) {
      filteredProducts = filteredProducts.filter(p => p.verified === filters.verified);
    }

    if (filters.featured !== undefined) {
      filteredProducts = filteredProducts.filter(p => p.featured === filters.featured);
    }

    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      filteredProducts = filteredProducts.filter(p => 
        p.name.toLowerCase().includes(searchLower) ||
        p.description.toLowerCase().includes(searchLower) ||
        p.provider.name.toLowerCase().includes(searchLower)
      );
    }

    // Apply sorting
    if (pagination.sortBy) {
      filteredProducts.sort((a, b) => {
        let aValue: any, bValue: any;
        
        switch (pagination.sortBy) {
          case 'name':
            aValue = a.name;
            bValue = b.name;
            break;
          case 'rating':
            aValue = a.provider.rating;
            bValue = b.provider.rating;
            break;
          case 'price':
            aValue = Math.min(...a.pricing.tiers.map(t => t.price));
            bValue = Math.min(...b.pricing.tiers.map(t => t.price));
            break;
          case 'popularity':
            aValue = a.metrics.totalCalls;
            bValue = b.metrics.totalCalls;
            break;
          default:
            aValue = a.name;
            bValue = b.name;
        }

        if (pagination.sortOrder === 'desc') {
          return bValue > aValue ? 1 : -1;
        }
        return aValue > bValue ? 1 : -1;
      });
    }

    // Apply pagination
    const total = filteredProducts.length;
    const totalPages = Math.ceil(total / pagination.limit);
    const startIndex = (pagination.page - 1) * pagination.limit;
    const paginatedProducts = filteredProducts.slice(startIndex, startIndex + pagination.limit);

    return {
      products: paginatedProducts,
      total,
      page: pagination.page,
      totalPages
    };
  }

  /**
   * Get detailed information about a specific API product
   */
  async getProduct(productId: string): Promise<APIProduct | null> {
    return this.products.get(productId) || null;
  }

  /**
   * Subscribe to an API product
   */
  async subscribeToProduct(request: {
    userId: string;
    productId: string;
    tierId: string;
    paymentMethod?: string;
    trialDays?: number;
    webhooks?: Array<{
      url: string;
      events: string[];
    }>;
  }): Promise<{
    subscription: APISubscription;
    apiKey: string;
    billingUrl?: string;
  }> {
    const product = this.products.get(request.productId);
    if (!product) {
      throw new Error('Product not found');
    }

    const tier = product.pricing.tiers.find(t => t.name === request.tierId);
    if (!tier) {
      throw new Error('Pricing tier not found');
    }

    // Generate API key
    const apiKey = this.generateAPIKey(request.userId, request.productId);

    // Create subscription
    const subscription: APISubscription = {
      id: crypto.randomUUID(),
      userId: request.userId,
      productId: request.productId,
      tierId: request.tierId,
      status: request.trialDays ? 'trial' : 'active',
      billing: {
        amount: tier.price,
        currency: tier.currency,
        period: tier.period,
        nextBilling: new Date(Date.now() + (request.trialDays ? request.trialDays * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000))
      },
      usage: {
        currentPeriod: {
          requests: 0,
          dataTransfer: 0,
          startDate: new Date(),
          endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        },
        limits: {
          requests: tier.limits.requests,
          dataTransfer: parseInt(tier.limits.data.replace(/\D/g, '')) || 0
        }
      },
      apiKey,
      webhooks: request.webhooks?.map(wh => ({
        ...wh,
        secret: this.generateWebhookSecret()
      })),
      createdAt: new Date()
    };

    this.subscriptions.set(subscription.id, subscription);

    // Set up billing with Stripe (if paid tier)
    let billingUrl;
    if (tier.price > 0 && !request.trialDays) {
      billingUrl = await this.createStripeSubscription(subscription, tier);
    }

    // Log subscription for revenue tracking
    await this.logRevenueEvent({
      type: 'subscription_created',
      userId: request.userId,
      productId: request.productId,
      amount: tier.price,
      currency: tier.currency
    });

    return {
      subscription,
      apiKey,
      billingUrl
    };
  }

  /**
   * Process API request and track usage
   */
  async processAPIRequest(request: {
    apiKey: string;
    endpoint: string;
    method: string;
    requestSize: number;
    userId?: string;
    ipAddress: string;
    userAgent: string;
  }): Promise<{
    allowed: boolean;
    subscription?: APISubscription;
    remainingQuota?: {
      requests: number;
      dataTransfer: number;
    };
    error?: string;
  }> {
    // Find subscription by API key
    const subscription = Array.from(this.subscriptions.values())
      .find(s => s.apiKey === request.apiKey);

    if (!subscription) {
      return { allowed: false, error: 'Invalid API key' };
    }

    if (subscription.status !== 'active' && subscription.status !== 'trial') {
      return { allowed: false, error: 'Subscription not active' };
    }

    // Check rate limits
    const rateLimitKey = `rate_limit:${subscription.id}`;
    const currentRequests = await this.config.rateLimitRedis.get(rateLimitKey) || 0;
    
    if (currentRequests >= subscription.usage.limits.requests) {
      return { 
        allowed: false, 
        error: 'Rate limit exceeded',
        remainingQuota: {
          requests: 0,
          dataTransfer: subscription.usage.limits.dataTransfer - subscription.usage.currentPeriod.dataTransfer
        }
      };
    }

    // Check data transfer limits
    if (subscription.usage.currentPeriod.dataTransfer + request.requestSize > subscription.usage.limits.dataTransfer) {
      return { 
        allowed: false, 
        error: 'Data transfer limit exceeded',
        remainingQuota: {
          requests: subscription.usage.limits.requests - subscription.usage.currentPeriod.requests,
          dataTransfer: 0
        }
      };
    }

    // Update usage counters
    await this.config.rateLimitRedis.incr(rateLimitKey);
    await this.config.rateLimitRedis.expire(rateLimitKey, 3600); // 1 hour window

    subscription.usage.currentPeriod.requests++;
    subscription.usage.currentPeriod.dataTransfer += request.requestSize;

    return {
      allowed: true,
      subscription,
      remainingQuota: {
        requests: subscription.usage.limits.requests - subscription.usage.currentPeriod.requests,
        dataTransfer: subscription.usage.limits.dataTransfer - subscription.usage.currentPeriod.dataTransfer
      }
    };
  }

  /**
   * Track API usage metrics
   */
  async trackUsage(metrics: Omit<APIUsageMetrics, 'timestamp'>): Promise<void> {
    const usage: APIUsageMetrics = {
      ...metrics,
      timestamp: new Date()
    };

    this.usageMetrics.push(usage);

    // Send to analytics service
    await this.sendToAnalytics(usage);

    // Update product metrics
    const subscription = this.subscriptions.get(metrics.subscriptionId);
    if (subscription) {
      const product = this.products.get(subscription.productId);
      if (product) {
        product.metrics.totalCalls++;
        product.metrics.responseTime = (product.metrics.responseTime + metrics.responseTime) / 2;
        
        if (metrics.statusCode >= 400) {
          product.metrics.errorRate = (product.metrics.errorRate + 1) / product.metrics.totalCalls;
        }
      }
    }
  }

  /**
   * Get usage analytics for a subscription
   */
  async getUsageAnalytics(subscriptionId: string, timeframe: {
    start: Date;
    end: Date;
  }): Promise<{
    summary: {
      totalRequests: number;
      averageResponseTime: number;
      errorRate: number;
      topEndpoints: Array<{ endpoint: string; requests: number }>;
    };
    timeSeries: Array<{
      timestamp: Date;
      requests: number;
      responseTime: number;
      errors: number;
    }>;
  }> {
    const relevantMetrics = this.usageMetrics.filter(m => 
      m.subscriptionId === subscriptionId &&
      m.timestamp >= timeframe.start &&
      m.timestamp <= timeframe.end
    );

    const totalRequests = relevantMetrics.length;
    const averageResponseTime = relevantMetrics.reduce((sum, m) => sum + m.responseTime, 0) / totalRequests;
    const errors = relevantMetrics.filter(m => m.statusCode >= 400).length;
    const errorRate = errors / totalRequests;

    // Group by endpoint
    const endpointCounts = relevantMetrics.reduce((acc, m) => {
      const key = `${m.method} ${m.endpoint}`;
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const topEndpoints = Object.entries(endpointCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([endpoint, requests]) => ({ endpoint, requests }));

    // Generate time series (hourly buckets)
    const timeSeries = this.generateTimeSeries(relevantMetrics, timeframe);

    return {
      summary: {
        totalRequests,
        averageResponseTime,
        errorRate,
        topEndpoints
      },
      timeSeries
    };
  }

  /**
   * Revenue dashboard for marketplace providers
   */
  async getRevenueDashboard(providerId: string, period: {
    start: Date;
    end: Date;
  }): Promise<{
    revenue: {
      total: number;
      byProduct: Array<{
        productId: string;
        productName: string;
        revenue: number;
        subscriptions: number;
      }>;
      growth: number; // percentage
    };
    usage: {
      totalCalls: number;
      uniqueUsers: number;
      averageResponseTime: number;
    };
    subscriptions: {
      active: number;
      new: number;
      churned: number;
      churnRate: number;
    };
  }> {
    // Calculate revenue metrics
    const providerProducts = Array.from(this.products.values())
      .filter(p => p.provider.id === providerId);

    const revenue = await this.calculateRevenue(providerProducts, period);
    const usage = await this.calculateUsageMetrics(providerProducts, period);
    const subscriptions = await this.calculateSubscriptionMetrics(providerProducts, period);

    return {
      revenue,
      usage,
      subscriptions
    };
  }

  /**
   * Developer onboarding and API key management
   */
  async onboardDeveloper(developer: {
    userId: string;
    companyName: string;
    website: string;
    useCase: string;
    expectedVolume: string;
  }): Promise<{
    developerId: string;
    apiKey: string;
    sandboxAccess: boolean;
  }> {
    const developerId = crypto.randomUUID();
    const apiKey = this.generateAPIKey(developer.userId, 'developer');

    // Create developer profile
    const developerProfile = {
      id: developerId,
      userId: developer.userId,
      companyName: developer.companyName,
      website: developer.website,
      useCase: developer.useCase,
      expectedVolume: developer.expectedVolume,
      verified: false,
      sandboxAccess: true,
      createdAt: new Date()
    };

    // Grant sandbox access to core APIs
    await this.grantSandboxAccess(developerId, apiKey);

    return {
      developerId,
      apiKey,
      sandboxAccess: true
    };
  }

  /**
   * Private helper methods
   */
  private generateAPIKey(userId: string, productId: string): string {
    const prefix = 'nb_';
    const timestamp = Date.now().toString(36);
    const random = crypto.randomUUID().replace(/-/g, '').substring(0, 16);
    return `${prefix}${timestamp}_${random}`;
  }

  private generateWebhookSecret(): string {
    return crypto.randomUUID().replace(/-/g, '');
  }

  private async createStripeSubscription(subscription: APISubscription, tier: any): Promise<string> {
    // Implement Stripe subscription creation
    return 'https://billing.stripe.com/session/stripe_session_id';
  }

  private async logRevenueEvent(event: {
    type: string;
    userId: string;
    productId: string;
    amount: number;
    currency: string;
  }): Promise<void> {
    // Log to revenue analytics system
    console.log('Revenue event:', event);
  }

  private async sendToAnalytics(usage: APIUsageMetrics): Promise<void> {
    // Send to analytics platform (e.g., Datadog, New Relic)
    console.log('Usage metrics:', usage);
  }

  private generateTimeSeries(metrics: APIUsageMetrics[], timeframe: {
    start: Date;
    end: Date;
  }): Array<{
    timestamp: Date;
    requests: number;
    responseTime: number;
    errors: number;
  }> {
    // Group metrics by hour
    const hourlyBuckets = new Map<string, {
      requests: number;
      responseTime: number;
      errors: number;
    }>();

    metrics.forEach(metric => {
      const hour = new Date(metric.timestamp);
      hour.setMinutes(0, 0, 0);
      const key = hour.toISOString();

      const bucket = hourlyBuckets.get(key) || { requests: 0, responseTime: 0, errors: 0 };
      bucket.requests++;
      bucket.responseTime += metric.responseTime;
      if (metric.statusCode >= 400) bucket.errors++;

      hourlyBuckets.set(key, bucket);
    });

    // Convert to array and sort by timestamp
    return Array.from(hourlyBuckets.entries())
      .map(([timestamp, data]) => ({
        timestamp: new Date(timestamp),
        requests: data.requests,
        responseTime: data.responseTime / data.requests,
        errors: data.errors
      }))
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  private async calculateRevenue(products: APIProduct[], period: {
    start: Date;
    end: Date;
  }): Promise<{
    total: number;
    byProduct: Array<{
      productId: string;
      productName: string;
      revenue: number;
      subscriptions: number;
    }>;
    growth: number;
  }> {
    // Implement revenue calculation logic
    return {
      total: 0,
      byProduct: [],
      growth: 0
    };
  }

  private async calculateUsageMetrics(products: APIProduct[], period: {
    start: Date;
    end: Date;
  }): Promise<{
    totalCalls: number;
    uniqueUsers: number;
    averageResponseTime: number;
  }> {
    // Implement usage metrics calculation
    return {
      totalCalls: 0,
      uniqueUsers: 0,
      averageResponseTime: 0
    };
  }

  private async calculateSubscriptionMetrics(products: APIProduct[], period: {
    start: Date;
    end: Date;
  }): Promise<{
    active: number;
    new: number;
    churned: number;
    churnRate: number;
  }> {
    // Implement subscription metrics calculation
    return {
      active: 0,
      new: 0,
      churned: 0,
      churnRate: 0
    };
  }

  private async grantSandboxAccess(developerId: string, apiKey: string): Promise<void> {
    // Grant access to sandbox APIs
    console.log(`Granted sandbox access to developer ${developerId} with API key ${apiKey}`);
  }
}