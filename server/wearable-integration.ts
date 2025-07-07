import { storage } from "./storage";
import type { WearableConnection, InsertWearableConnection, InsertWearableData, InsertWearableSyncLog } from "@shared/schema";
import crypto from "crypto";

// Supported Wearable Devices
export const WEARABLE_DEVICES = {
  FITBIT: 'fitbit',
  APPLE_HEALTH: 'apple_health',
  GARMIN: 'garmin',
  SAMSUNG_HEALTH: 'samsung_health',
  GOOGLE_FIT: 'google_fit',
  POLAR: 'polar',
  WITHINGS: 'withings',
  OURA: 'oura',
  WHOOP: 'whoop'
} as const;

// Data Types
export const WEARABLE_DATA_TYPES = {
  // Fitness & Activity
  STEPS: 'steps',
  DISTANCE: 'distance',
  CALORIES_BURNED: 'calories_burned',
  ACTIVE_MINUTES: 'active_minutes',
  FLOORS_CLIMBED: 'floors_climbed',
  
  // Heart Rate
  HEART_RATE: 'heart_rate',
  RESTING_HEART_RATE: 'resting_heart_rate',
  HEART_RATE_VARIABILITY: 'heart_rate_variability',
  
  // Sleep
  SLEEP_DURATION: 'sleep_duration',
  SLEEP_EFFICIENCY: 'sleep_efficiency',
  DEEP_SLEEP: 'deep_sleep',
  LIGHT_SLEEP: 'light_sleep',
  REM_SLEEP: 'rem_sleep',
  SLEEP_SCORE: 'sleep_score',
  
  // Body Composition
  WEIGHT: 'weight',
  BODY_FAT: 'body_fat',
  BMI: 'bmi',
  MUSCLE_MASS: 'muscle_mass',
  
  // Vital Signs
  BLOOD_PRESSURE: 'blood_pressure',
  BLOOD_OXYGEN: 'blood_oxygen',
  TEMPERATURE: 'temperature',
  
  // Wellness
  STRESS_LEVEL: 'stress_level',
  ENERGY_LEVEL: 'energy_level',
  MOOD: 'mood',
  MENSTRUAL_CYCLE: 'menstrual_cycle'
} as const;

interface WearableConfig {
  authEndpoint: string;
  tokenEndpoint: string;
  apiEndpoint: string;
  scope: string[];
  dataTypes: string[];
  rateLimit: number; // requests per hour
}

// Device API Configurations
const WEARABLE_CONFIGS: Record<string, WearableConfig> = {
  [WEARABLE_DEVICES.FITBIT]: {
    authEndpoint: 'https://www.fitbit.com/oauth2/authorize',
    tokenEndpoint: 'https://api.fitbit.com/oauth2/token',
    apiEndpoint: 'https://api.fitbit.com/1/user',
    scope: ['activity', 'heartrate', 'location', 'nutrition', 'profile', 'settings', 'sleep', 'social', 'weight'],
    dataTypes: ['steps', 'heart_rate', 'sleep_duration', 'calories_burned', 'distance'],
    rateLimit: 150
  },
  [WEARABLE_DEVICES.GARMIN]: {
    authEndpoint: 'https://connect.garmin.com/oauthConfirm',
    tokenEndpoint: 'https://connectapi.garmin.com/oauth-service/oauth/request_token',
    apiEndpoint: 'https://healthapi.garmin.com/wellness-api/rest',
    scope: ['wellness'],
    dataTypes: ['steps', 'heart_rate', 'sleep_duration', 'stress_level'],
    rateLimit: 1000
  },
  [WEARABLE_DEVICES.OURA]: {
    authEndpoint: 'https://cloud.ouraring.com/oauth/authorize',
    tokenEndpoint: 'https://cloud.ouraring.com/oauth/token',
    apiEndpoint: 'https://api.ouraring.com/v2',
    scope: ['daily', 'heartrate', 'workout', 'sleep'],
    dataTypes: ['sleep_score', 'heart_rate_variability', 'temperature', 'energy_level'],
    rateLimit: 5000
  },
  [WEARABLE_DEVICES.WHOOP]: {
    authEndpoint: 'https://api.prod.whoop.com/oauth/oauth2/auth',
    tokenEndpoint: 'https://api.prod.whoop.com/oauth/oauth2/token',
    apiEndpoint: 'https://api.prod.whoop.com/developer/v1',
    scope: ['read:recovery', 'read:cycles', 'read:sleep', 'read:workout', 'read:profile'],
    dataTypes: ['sleep_score', 'heart_rate_variability', 'stress_level', 'energy_level'],
    rateLimit: 100
  }
};

export class WearableIntegrationService {
  private encryptionKey: string;

  constructor() {
    this.encryptionKey = process.env.WEARABLE_ENCRYPTION_KEY || 'default-wearable-key-change-in-production';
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
  async generateAuthUrl(deviceType: string, redirectUri: string): Promise<string> {
    const config = WEARABLE_CONFIGS[deviceType];
    if (!config) {
      throw new Error(`Unsupported device type: ${deviceType}`);
    }

    const clientId = process.env[`${deviceType.toUpperCase()}_CLIENT_ID`] || 'demo-client-id';
    const state = crypto.randomBytes(16).toString('hex');

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: config.scope.join(' '),
      state
    });

    return `${config.authEndpoint}?${params.toString()}`;
  }

  // Exchange authorization code for tokens
  async exchangeCodeForTokens(
    deviceType: string, 
    code: string, 
    redirectUri: string
  ): Promise<{ accessToken: string; refreshToken?: string; expiresIn: number }> {
    const config = WEARABLE_CONFIGS[deviceType];
    if (!config) {
      throw new Error(`Unsupported device type: ${deviceType}`);
    }

    const clientId = process.env[`${deviceType.toUpperCase()}_CLIENT_ID`] || 'demo-client-id';
    const clientSecret = process.env[`${deviceType.toUpperCase()}_CLIENT_SECRET`] || 'demo-client-secret';

    const params = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      client_secret: clientSecret
    });

    try {
      const response = await fetch(config.tokenEndpoint, {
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

  // Create wearable connection
  async createConnection(
    userId: string,
    connectionData: Omit<InsertWearableConnection, 'userId' | 'encryptedTokens'>,
    tokens: { accessToken: string; refreshToken?: string }
  ): Promise<WearableConnection> {
    const encryptedTokens = this.encrypt(JSON.stringify(tokens));

    const connection = await storage.createWearableConnection({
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
    const connection = await storage.getWearableConnection(connectionId);
    if (!connection || !connection.encryptedTokens) {
      throw new Error('Connection not found or no tokens available');
    }

    const tokens = JSON.parse(this.decrypt(connection.encryptedTokens));
    if (!tokens.refreshToken) {
      throw new Error('No refresh token available');
    }

    const config = WEARABLE_CONFIGS[connection.deviceType];
    const clientId = process.env[`${connection.deviceType.toUpperCase()}_CLIENT_ID`] || 'demo-client-id';
    const clientSecret = process.env[`${connection.deviceType.toUpperCase()}_CLIENT_SECRET`] || 'demo-client-secret';

    const params = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: tokens.refreshToken,
      client_id: clientId,
      client_secret: clientSecret
    });

    try {
      const response = await fetch(config.tokenEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        body: params.toString()
      });

      if (!response.ok) {
        await storage.updateWearableConnection(connectionId, {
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

      await storage.updateWearableConnection(connectionId, {
        encryptedTokens: this.encrypt(JSON.stringify(updatedTokens)),
        connectionStatus: 'active',
        errorMessage: null
      });

    } catch (error) {
      console.error('Error refreshing token:', error);
      throw error;
    }
  }

  // Fetch data from wearable API
  async fetchWearableData(
    connectionId: number,
    dataType: string,
    startDate?: Date,
    endDate?: Date
  ): Promise<any[]> {
    const connection = await storage.getWearableConnection(connectionId);
    if (!connection || !connection.encryptedTokens) {
      throw new Error('Connection not found or no tokens available');
    }

    const tokens = JSON.parse(this.decrypt(connection.encryptedTokens));
    const config = WEARABLE_CONFIGS[connection.deviceType];

    // Build API endpoint based on device type and data type
    const endpoint = this.buildApiEndpoint(connection.deviceType, dataType, startDate, endDate);
    
    try {
      const response = await fetch(`${config.apiEndpoint}${endpoint}`, {
        headers: {
          'Authorization': `Bearer ${tokens.accessToken}`,
          'Accept': 'application/json'
        }
      });

      if (response.status === 401) {
        // Token expired, try to refresh
        await this.refreshToken(connectionId);
        return this.fetchWearableData(connectionId, dataType, startDate, endDate);
      }

      if (!response.ok) {
        throw new Error(`API error: ${response.statusText}`);
      }

      const data = await response.json();
      return this.parseApiResponse(connection.deviceType, dataType, data);

    } catch (error) {
      console.error(`Error fetching ${dataType} data:`, error);
      throw error;
    }
  }

  // Perform data synchronization
  async performSync(connectionId: number, syncType: 'full' | 'incremental' | 'realtime'): Promise<void> {
    const startTime = new Date();
    let totalRecordsProcessed = 0;
    let totalRecordsAdded = 0;
    let totalRecordsUpdated = 0;
    const errors: string[] = [];

    try {
      const connection = await storage.getWearableConnection(connectionId);
      if (!connection) {
        throw new Error('Connection not found');
      }

      const dataTypes = connection.dataTypes as string[] || WEARABLE_CONFIGS[connection.deviceType]?.dataTypes || [];

      // Sync each data type
      for (const dataType of dataTypes) {
        try {
          const syncLog = await storage.createWearableSyncLog({
            connectionId,
            syncType,
            dataType,
            status: 'success',
            startTime
          });

          let startDate: Date | undefined;
          let endDate = new Date();

          if (syncType === 'incremental' && connection.lastSync) {
            startDate = connection.lastSync;
          } else if (syncType === 'full') {
            startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days
          }

          const rawData = await this.fetchWearableData(connectionId, dataType, startDate, endDate);
          
          let recordsProcessed = 0;
          let recordsAdded = 0;
          let recordsUpdated = 0;

          for (const dataPoint of rawData) {
            try {
              const processedData = await this.processWearableDataPoint(
                connectionId,
                connection.userId,
                dataType,
                dataPoint
              );

              if (processedData) {
                recordsProcessed++;
                
                // Check if data point already exists
                const existing = await storage.getWearableDataByTimestamp(
                  connectionId,
                  dataType,
                  processedData.recordedAt
                );

                if (existing) {
                  await storage.updateWearableData(existing.id, processedData);
                  recordsUpdated++;
                } else {
                  await storage.createWearableData(processedData);
                  recordsAdded++;
                }

                // Update digital twin with new data
                await this.updateDigitalTwinWithWearableData(connection.userId, dataType, processedData);
              }

            } catch (error) {
              errors.push(`Error processing ${dataType} data point: ${error.message}`);
            }
          }

          const endTime = new Date();
          const duration = endTime.getTime() - startTime.getTime();

          // Update sync log
          await storage.updateWearableSyncLog(syncLog.id, {
            status: errors.length > 0 ? 'partial' : 'success',
            recordsProcessed,
            recordsAdded,
            recordsUpdated,
            errors: JSON.stringify(errors),
            endTime,
            duration,
            dataRange: JSON.stringify({ startDate, endDate })
          });

          totalRecordsProcessed += recordsProcessed;
          totalRecordsAdded += recordsAdded;
          totalRecordsUpdated += recordsUpdated;

        } catch (error) {
          errors.push(`Error syncing ${dataType}: ${error.message}`);
        }
      }

      // Update connection last sync time
      await storage.updateWearableConnection(connectionId, {
        lastSync: new Date(),
        errorMessage: errors.length > 0 ? errors.join('; ') : null
      });

    } catch (error) {
      const endTime = new Date();
      const duration = endTime.getTime() - startTime.getTime();

      await storage.createWearableSyncLog({
        connectionId,
        syncType,
        dataType: 'all',
        status: 'error',
        recordsProcessed: totalRecordsProcessed,
        recordsAdded: totalRecordsAdded,
        recordsUpdated: totalRecordsUpdated,
        errors: JSON.stringify([error.message]),
        startTime,
        endTime,
        duration
      });

      throw error;
    }
  }

  // Helper methods for API integration
  private buildApiEndpoint(deviceType: string, dataType: string, startDate?: Date, endDate?: Date): string {
    const start = startDate ? startDate.toISOString().split('T')[0] : undefined;
    const end = endDate ? endDate.toISOString().split('T')[0] : undefined;

    switch (deviceType) {
      case WEARABLE_DEVICES.FITBIT:
        return this.buildFitbitEndpoint(dataType, start, end);
      case WEARABLE_DEVICES.GARMIN:
        return this.buildGarminEndpoint(dataType, start, end);
      case WEARABLE_DEVICES.OURA:
        return this.buildOuraEndpoint(dataType, start, end);
      default:
        throw new Error(`Endpoint builder not implemented for ${deviceType}`);
    }
  }

  private buildFitbitEndpoint(dataType: string, startDate?: string, endDate?: string): string {
    const period = startDate && endDate ? `date/${startDate}/${endDate}` : 'date/today/1m';
    
    switch (dataType) {
      case WEARABLE_DATA_TYPES.STEPS:
        return `/-/activities/steps/${period}.json`;
      case WEARABLE_DATA_TYPES.HEART_RATE:
        return `/-/activities/heart/date/today/1d.json`;
      case WEARABLE_DATA_TYPES.SLEEP_DURATION:
        return `/-/sleep/date/${endDate || 'today'}.json`;
      case WEARABLE_DATA_TYPES.CALORIES_BURNED:
        return `/-/activities/calories/${period}.json`;
      default:
        return `/-/activities/${dataType}/${period}.json`;
    }
  }

  private buildGarminEndpoint(dataType: string, startDate?: string, endDate?: string): string {
    const start = startDate || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const end = endDate || new Date().toISOString().split('T')[0];
    
    switch (dataType) {
      case WEARABLE_DATA_TYPES.STEPS:
        return `/dailies?uploadStartTimeInSeconds=${new Date(start).getTime() / 1000}&uploadEndTimeInSeconds=${new Date(end).getTime() / 1000}`;
      case WEARABLE_DATA_TYPES.HEART_RATE:
        return `/epochs?summaryStartTimeInSeconds=${new Date(start).getTime() / 1000}&summaryEndTimeInSeconds=${new Date(end).getTime() / 1000}`;
      default:
        return `/dailies?uploadStartTimeInSeconds=${new Date(start).getTime() / 1000}&uploadEndTimeInSeconds=${new Date(end).getTime() / 1000}`;
    }
  }

  private buildOuraEndpoint(dataType: string, startDate?: string, endDate?: string): string {
    const start = startDate || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const end = endDate || new Date().toISOString().split('T')[0];
    
    switch (dataType) {
      case WEARABLE_DATA_TYPES.SLEEP_SCORE:
        return `/usercollection/sleep?start_date=${start}&end_date=${end}`;
      case WEARABLE_DATA_TYPES.HEART_RATE_VARIABILITY:
        return `/usercollection/heartrate?start_datetime=${start}T00:00:00&end_datetime=${end}T23:59:59`;
      default:
        return `/usercollection/daily_activity?start_date=${start}&end_date=${end}`;
    }
  }

  private parseApiResponse(deviceType: string, dataType: string, response: any): any[] {
    // Device-specific response parsing logic
    switch (deviceType) {
      case WEARABLE_DEVICES.FITBIT:
        return this.parseFitbitResponse(dataType, response);
      case WEARABLE_DEVICES.GARMIN:
        return this.parseGarminResponse(dataType, response);
      case WEARABLE_DEVICES.OURA:
        return this.parseOuraResponse(dataType, response);
      default:
        return Array.isArray(response) ? response : [response];
    }
  }

  private parseFitbitResponse(dataType: string, response: any): any[] {
    switch (dataType) {
      case WEARABLE_DATA_TYPES.STEPS:
        return response['activities-steps'] || [];
      case WEARABLE_DATA_TYPES.HEART_RATE:
        return response['activities-heart']?.[0]?.value?.heartRateZones || [];
      case WEARABLE_DATA_TYPES.SLEEP_DURATION:
        return response.sleep || [];
      default:
        return Array.isArray(response) ? response : [response];
    }
  }

  private parseGarminResponse(dataType: string, response: any): any[] {
    return Array.isArray(response) ? response : [response];
  }

  private parseOuraResponse(dataType: string, response: any): any[] {
    return response.data || [];
  }

  // Process individual data point
  private async processWearableDataPoint(
    connectionId: number,
    userId: string,
    dataType: string,
    dataPoint: any
  ): Promise<InsertWearableData> {
    return {
      connectionId,
      userId,
      dataType,
      value: this.extractValue(dataType, dataPoint),
      unit: this.getUnit(dataType),
      recordedAt: this.extractTimestamp(dataType, dataPoint),
      sourceDevice: this.extractSourceDevice(dataPoint),
      metadata: JSON.stringify(dataPoint),
      isProcessed: false
    };
  }

  private extractValue(dataType: string, dataPoint: any): string {
    // Extract numeric value based on data type and device format
    switch (dataType) {
      case WEARABLE_DATA_TYPES.STEPS:
        return dataPoint.value || dataPoint.steps || dataPoint.totalSteps || '0';
      case WEARABLE_DATA_TYPES.HEART_RATE:
        return dataPoint.restingHeartRate || dataPoint.averageHeartRate || dataPoint.value || '0';
      case WEARABLE_DATA_TYPES.SLEEP_DURATION:
        return dataPoint.duration || dataPoint.totalSleepTime || dataPoint.minutesAsleep || '0';
      default:
        return dataPoint.value || dataPoint.count || '0';
    }
  }

  private getUnit(dataType: string): string {
    const units: Record<string, string> = {
      [WEARABLE_DATA_TYPES.STEPS]: 'steps',
      [WEARABLE_DATA_TYPES.HEART_RATE]: 'bpm',
      [WEARABLE_DATA_TYPES.SLEEP_DURATION]: 'minutes',
      [WEARABLE_DATA_TYPES.DISTANCE]: 'km',
      [WEARABLE_DATA_TYPES.CALORIES_BURNED]: 'cal',
      [WEARABLE_DATA_TYPES.WEIGHT]: 'kg'
    };
    return units[dataType] || 'count';
  }

  private extractTimestamp(dataType: string, dataPoint: any): Date {
    const timestamp = dataPoint.dateTime || dataPoint.timestamp || dataPoint.date || dataPoint.startTime;
    return timestamp ? new Date(timestamp) : new Date();
  }

  private extractSourceDevice(dataPoint: any): string | null {
    return dataPoint.source || dataPoint.device || dataPoint.deviceName || null;
  }

  // Update digital twin with wearable data
  private async updateDigitalTwinWithWearableData(userId: string, dataType: string, data: InsertWearableData): Promise<void> {
    try {
      const twin = await storage.getDigitalTwin(userId);
      if (!twin) return;

      // Convert wearable data to health metric
      const metricType = this.mapDataTypeToMetric(dataType);
      if (!metricType) return;

      await storage.createHealthMetric({
        twinId: twin.id,
        metricType,
        name: this.getMetricName(dataType),
        value: parseFloat(data.value || '0'),
        unit: data.unit || '',
        rangeMin: this.getMetricRange(dataType).min,
        rangeMax: this.getMetricRange(dataType).max,
        trend: 'stable', // This would be calculated based on historical data
        source: `wearable_${dataType}`,
        recordedAt: data.recordedAt,
        metadata: data.metadata
      });

      // Update twin last sync
      await storage.updateDigitalTwin(twin.id, { lastSync: new Date() });

    } catch (error) {
      console.error('Error updating digital twin with wearable data:', error);
    }
  }

  private mapDataTypeToMetric(dataType: string): string | null {
    const mapping: Record<string, string> = {
      [WEARABLE_DATA_TYPES.STEPS]: 'activity',
      [WEARABLE_DATA_TYPES.HEART_RATE]: 'cardiovascular',
      [WEARABLE_DATA_TYPES.SLEEP_DURATION]: 'sleep',
      [WEARABLE_DATA_TYPES.WEIGHT]: 'body_composition',
      [WEARABLE_DATA_TYPES.BLOOD_PRESSURE]: 'cardiovascular',
      [WEARABLE_DATA_TYPES.BLOOD_OXYGEN]: 'respiratory'
    };
    return mapping[dataType] || null;
  }

  private getMetricName(dataType: string): string {
    const names: Record<string, string> = {
      [WEARABLE_DATA_TYPES.STEPS]: 'Daily Steps',
      [WEARABLE_DATA_TYPES.HEART_RATE]: 'Heart Rate',
      [WEARABLE_DATA_TYPES.SLEEP_DURATION]: 'Sleep Duration',
      [WEARABLE_DATA_TYPES.WEIGHT]: 'Body Weight'
    };
    return names[dataType] || dataType;
  }

  private getMetricRange(dataType: string): { min: number; max: number } {
    const ranges: Record<string, { min: number; max: number }> = {
      [WEARABLE_DATA_TYPES.STEPS]: { min: 0, max: 50000 },
      [WEARABLE_DATA_TYPES.HEART_RATE]: { min: 40, max: 200 },
      [WEARABLE_DATA_TYPES.SLEEP_DURATION]: { min: 0, max: 720 }, // 12 hours in minutes
      [WEARABLE_DATA_TYPES.WEIGHT]: { min: 30, max: 300 }
    };
    return ranges[dataType] || { min: 0, max: 1000 };
  }
}

export const wearableService = new WearableIntegrationService();