import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Link } from "wouter";
import { 
  Watch, 
  Smartphone, 
  Activity, 
  Heart, 
  Moon, 
  TrendingUp,
  Zap, 
  CheckCircle, 
  AlertCircle, 
  Clock, 
  RefreshCw,
  Plus,
  Settings,
  Link as LinkIcon,
  Calendar,
  BarChart3,
  Footprints,
  Target,
  ArrowLeft,
  Home
} from "lucide-react";

interface WearableConnection {
  id: number;
  deviceType: string;
  deviceModel?: string;
  accountEmail?: string;
  connectionStatus: 'pending' | 'active' | 'expired' | 'error';
  lastSync?: string;
  syncEnabled: boolean;
  dataTypes: string[];
  syncFrequency: string;
  errorMessage?: string;
  createdAt: string;
}

interface WearableSyncLog {
  id: number;
  syncType: 'full' | 'incremental' | 'realtime';
  dataType: string;
  status: 'success' | 'error' | 'partial';
  recordsProcessed: number;
  recordsAdded: number;
  recordsUpdated: number;
  startTime: string;
  endTime?: string;
  duration?: number;
  errors?: string[];
}

interface WearableData {
  id: number;
  dataType: string;
  value: string;
  unit: string;
  recordedAt: string;
  sourceDevice?: string;
}

const WEARABLE_DEVICES = {
  fitbit: { name: 'Fitbit', icon: Watch, color: 'bg-blue-500' },
  apple_health: { name: 'Apple Health', icon: Smartphone, color: 'bg-gray-800' },
  garmin: { name: 'Garmin', icon: Watch, color: 'bg-blue-600' },
  samsung_health: { name: 'Samsung Health', icon: Smartphone, color: 'bg-blue-700' },
  google_fit: { name: 'Google Fit', icon: Activity, color: 'bg-green-500' },
  polar: { name: 'Polar', icon: Watch, color: 'bg-red-500' },
  withings: { name: 'Withings', icon: Watch, color: 'bg-indigo-500' },
  oura: { name: 'Oura Ring', icon: Target, color: 'bg-purple-500' },
  whoop: { name: 'WHOOP', icon: Activity, color: 'bg-yellow-500' }
};

const DATA_TYPE_ICONS = {
  steps: Footprints,
  heart_rate: Heart,
  sleep_duration: Moon,
  calories_burned: Zap,
  distance: TrendingUp,
  weight: BarChart3,
  blood_pressure: Heart,
  blood_oxygen: Activity
};

export default function Wearables() {
  const { toast } = useToast();
  const [selectedConnection, setSelectedConnection] = useState<number | null>(null);
  const [showConnectionForm, setShowConnectionForm] = useState(false);
  const [selectedTab, setSelectedTab] = useState("connections");
  const [newConnection, setNewConnection] = useState({
    deviceType: '',
    deviceModel: '',
    accountEmail: '',
    dataTypes: [] as string[],
    syncFrequency: 'hourly'
  });

  const { data: connections, isLoading } = useQuery<WearableConnection[]>({
    queryKey: ["/api/wearables/connections"],
    retry: false,
  });

  const { data: syncLogs } = useQuery<WearableSyncLog[]>({
    queryKey: ["/api/wearables/sync-logs", selectedConnection],
    enabled: !!selectedConnection,
    retry: false,
  });

  const { data: wearableData } = useQuery<WearableData[]>({
    queryKey: ["/api/wearables/data", selectedConnection],
    enabled: !!selectedConnection,
    retry: false,
  });

  const connectionMutation = useMutation({
    mutationFn: async (data: typeof newConnection) => {
      const response = await apiRequest("POST", "/api/wearables/connect", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/wearables/connections"] });
      setShowConnectionForm(false);
      setNewConnection({
        deviceType: '',
        deviceModel: '',
        accountEmail: '',
        dataTypes: [],
        syncFrequency: 'hourly'
      });
      toast({
        title: "Wearable Connection Initiated",
        description: "Please complete the authorization process in the new window",
      });
    },
    onError: (error) => {
      toast({
        title: "Connection Failed",
        description: error.message || "Failed to connect wearable device",
        variant: "destructive",
      });
    },
  });

  const syncMutation = useMutation({
    mutationFn: async (connectionId: number) => {
      const response = await apiRequest("POST", `/api/wearables/sync/${connectionId}`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/wearables/connections"] });
      queryClient.invalidateQueries({ queryKey: ["/api/wearables/sync-logs"] });
      toast({
        title: "Sync Started",
        description: "Wearable data synchronization has been initiated",
      });
    },
    onError: (error) => {
      toast({
        title: "Sync Failed",
        description: error.message || "Failed to start synchronization",
        variant: "destructive",
      });
    },
  });

  const toggleSyncMutation = useMutation({
    mutationFn: async ({ connectionId, enabled }: { connectionId: number; enabled: boolean }) => {
      const response = await apiRequest("PATCH", `/api/wearables/connections/${connectionId}`, { syncEnabled: enabled });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/wearables/connections"] });
      toast({
        title: "Sync Settings Updated",
        description: "Auto-sync preferences have been saved",
      });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async (connectionId: number) => {
      const response = await apiRequest("DELETE", `/api/wearables/connections/${connectionId}`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/wearables/connections"] });
      setSelectedConnection(null);
      toast({
        title: "Device Disconnected",
        description: "Wearable device has been disconnected",
      });
    },
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'text-green-600 bg-green-50';
      case 'pending': return 'text-yellow-600 bg-yellow-50';
      case 'expired': return 'text-orange-600 bg-orange-50';
      case 'error': return 'text-red-600 bg-red-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'active': return <CheckCircle className="w-4 h-4 text-green-600" />;
      case 'pending': return <Clock className="w-4 h-4 text-yellow-600" />;
      case 'expired': return <AlertCircle className="w-4 h-4 text-orange-600" />;
      case 'error': return <AlertCircle className="w-4 h-4 text-red-600" />;
      default: return <Clock className="w-4 h-4 text-gray-600" />;
    }
  };

  const handleDataTypeToggle = (dataType: string) => {
    const currentTypes = newConnection.dataTypes;
    if (currentTypes.includes(dataType)) {
      setNewConnection({
        ...newConnection,
        dataTypes: currentTypes.filter(t => t !== dataType)
      });
    } else {
      setNewConnection({
        ...newConnection,
        dataTypes: [...currentTypes, dataType]
      });
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-blue-600" />
          <p className="text-gray-600">Loading wearable connections...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Navigation */}
        <div className="mb-6">
          <div className="flex items-center gap-4">
            <Link href="/">
              <Button variant="ghost" className="flex items-center gap-2">
                <ArrowLeft className="w-4 h-4" />
                Back to Dashboard
              </Button>
            </Link>
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Link href="/" className="hover:text-gray-700">
                <Home className="w-4 h-4" />
              </Link>
              <span>/</span>
              <span className="text-gray-900">Wearables</span>
            </div>
          </div>
        </div>

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Wearable Devices</h1>
              <p className="text-gray-600">
                Connect your fitness trackers and smartwatches to enhance your digital twin
              </p>
            </div>
            <Button 
              onClick={() => setShowConnectionForm(true)}
              className="flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Connect Device
            </Button>
          </div>
        </div>

        {/* Overview Cards */}
        {connections && connections.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Connected Devices</p>
                    <p className="text-2xl font-bold text-gray-900">{connections.length}</p>
                  </div>
                  <Watch className="w-8 h-8 text-blue-600" />
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Active Syncs</p>
                    <p className="text-2xl font-bold text-green-600">
                      {connections.filter(c => c.connectionStatus === 'active' && c.syncEnabled).length}
                    </p>
                  </div>
                  <RefreshCw className="w-8 h-8 text-green-600" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Data Types</p>
                    <p className="text-2xl font-bold text-purple-600">
                      {[...new Set(connections.flatMap(c => c.dataTypes))].length}
                    </p>
                  </div>
                  <BarChart3 className="w-8 h-8 text-purple-600" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Last Sync</p>
                    <p className="text-sm font-medium text-gray-900">
                      {connections.find(c => c.lastSync)?.lastSync
                        ? new Date(connections.find(c => c.lastSync)!.lastSync!).toLocaleTimeString()
                        : 'Never'
                      }
                    </p>
                  </div>
                  <Clock className="w-8 h-8 text-orange-600" />
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Connection Form */}
        {showConnectionForm && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <LinkIcon className="w-5 h-5" />
                Connect Wearable Device
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="deviceType">Device Type</Label>
                  <Select 
                    value={newConnection.deviceType} 
                    onValueChange={(value) => setNewConnection({...newConnection, deviceType: value})}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select device type" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(WEARABLE_DEVICES).map(([key, device]) => (
                        <SelectItem key={key} value={key}>
                          <div className="flex items-center gap-2">
                            <device.icon className="w-4 h-4" />
                            {device.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="deviceModel">Device Model (Optional)</Label>
                  <Input
                    id="deviceModel"
                    value={newConnection.deviceModel}
                    onChange={(e) => setNewConnection({...newConnection, deviceModel: e.target.value})}
                    placeholder="e.g., Apple Watch Series 9"
                  />
                </div>

                <div>
                  <Label htmlFor="accountEmail">Account Email</Label>
                  <Input
                    id="accountEmail"
                    type="email"
                    value={newConnection.accountEmail}
                    onChange={(e) => setNewConnection({...newConnection, accountEmail: e.target.value})}
                    placeholder="your.email@example.com"
                  />
                </div>

                <div>
                  <Label htmlFor="syncFrequency">Sync Frequency</Label>
                  <Select 
                    value={newConnection.syncFrequency} 
                    onValueChange={(value) => setNewConnection({...newConnection, syncFrequency: value})}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="realtime">Real-time</SelectItem>
                      <SelectItem value="hourly">Hourly</SelectItem>
                      <SelectItem value="daily">Daily</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label>Data Types to Sync</Label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-2">
                  {Object.entries(DATA_TYPE_ICONS).map(([type, Icon]) => (
                    <div 
                      key={type}
                      onClick={() => handleDataTypeToggle(type)}
                      className={`p-3 border rounded-lg cursor-pointer transition-all ${
                        newConnection.dataTypes.includes(type)
                          ? 'border-blue-500 bg-blue-50' 
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4" />
                        <span className="text-sm font-medium">
                          {type.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <Button 
                  onClick={() => connectionMutation.mutate(newConnection)}
                  disabled={!newConnection.deviceType || !newConnection.accountEmail || connectionMutation.isPending}
                  className="flex items-center gap-2"
                >
                  <Zap className="w-4 h-4" />
                  {connectionMutation.isPending ? 'Connecting...' : 'Connect Device'}
                </Button>
                <Button 
                  variant="outline" 
                  onClick={() => setShowConnectionForm(false)}
                >
                  Cancel
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Device List */}
          <div className="lg:col-span-1 space-y-4">
            <h2 className="text-xl font-semibold text-gray-900">Connected Devices</h2>
            
            {connections?.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Watch className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Devices Connected</h3>
                  <p className="text-gray-600 mb-4">
                    Connect your wearable devices to track health metrics automatically
                  </p>
                  <Button onClick={() => setShowConnectionForm(true)}>
                    Connect Your First Device
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {connections?.map((connection) => {
                  const device = WEARABLE_DEVICES[connection.deviceType];
                  const DeviceIcon = device?.icon || Watch;
                  
                  return (
                    <Card 
                      key={connection.id} 
                      className={`cursor-pointer transition-all ${selectedConnection === connection.id ? 'ring-2 ring-blue-500' : ''}`}
                      onClick={() => setSelectedConnection(connection.id)}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-3">
                            <div className={`p-2 ${device?.color || 'bg-gray-500'} rounded-lg`}>
                              <DeviceIcon className="w-5 h-5 text-white" />
                            </div>
                            <div>
                              <h3 className="font-medium text-gray-900">
                                {device?.name || connection.deviceType}
                              </h3>
                              {connection.deviceModel && (
                                <p className="text-sm text-gray-600">{connection.deviceModel}</p>
                              )}
                            </div>
                          </div>
                          
                          <Badge className={getStatusColor(connection.connectionStatus)}>
                            <div className="flex items-center gap-1">
                              {getStatusIcon(connection.connectionStatus)}
                              {connection.connectionStatus}
                            </div>
                          </Badge>
                        </div>

                        <div className="flex items-center justify-between text-sm">
                          <span className="text-gray-500">
                            {connection.dataTypes.length} data types
                          </span>
                          <Switch
                            checked={connection.syncEnabled}
                            onCheckedChange={(enabled) => 
                              toggleSyncMutation.mutate({ connectionId: connection.id, enabled })
                            }
                            className="scale-75"
                          />
                        </div>

                        {connection.lastSync && (
                          <div className="mt-2 text-xs text-gray-500">
                            Last sync: {new Date(connection.lastSync).toLocaleString()}
                          </div>
                        )}

                        {connection.errorMessage && (
                          <div className="mt-2 text-xs text-red-600 bg-red-50 p-2 rounded">
                            {connection.errorMessage}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Details Panel */}
          {selectedConnection && (
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-gray-900">Device Details</h2>
                <div className="flex gap-2">
                  <Button 
                    size="sm"
                    onClick={() => syncMutation.mutate(selectedConnection)}
                    disabled={syncMutation.isPending}
                    className="flex items-center gap-2"
                  >
                    <RefreshCw className={`w-4 h-4 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
                    Sync Now
                  </Button>
                  <Button 
                    size="sm"
                    variant="destructive"
                    onClick={() => disconnectMutation.mutate(selectedConnection)}
                  >
                    Disconnect
                  </Button>
                </div>
              </div>

              <Tabs value={selectedTab} onValueChange={setSelectedTab} className="space-y-4">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="data">Health Data</TabsTrigger>
                  <TabsTrigger value="sync-logs">Sync History</TabsTrigger>
                  <TabsTrigger value="settings">Settings</TabsTrigger>
                </TabsList>

                <TabsContent value="data">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <BarChart3 className="w-5 h-5" />
                        Recent Health Data
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ScrollArea className="h-96">
                        {wearableData?.length === 0 ? (
                          <div className="text-center py-8 text-gray-500">
                            <Activity className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                            <p>No health data available</p>
                            <Button 
                              size="sm" 
                              className="mt-3"
                              onClick={() => syncMutation.mutate(selectedConnection)}
                            >
                              Sync Data
                            </Button>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {wearableData?.slice(0, 20).map((data) => {
                              const Icon = DATA_TYPE_ICONS[data.dataType] || Activity;
                              return (
                                <div key={data.id} className="border rounded-lg p-3">
                                  <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                      <Icon className="w-4 h-4 text-blue-600" />
                                      <span className="font-medium">
                                        {data.dataType.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                                      </span>
                                    </div>
                                    <div className="text-sm text-gray-500">
                                      {new Date(data.recordedAt).toLocaleString()}
                                    </div>
                                  </div>
                                  
                                  <div className="text-lg font-bold text-gray-900">
                                    {data.value} {data.unit}
                                  </div>

                                  {data.sourceDevice && (
                                    <div className="text-xs text-gray-500 mt-1">
                                      Source: {data.sourceDevice}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </ScrollArea>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="sync-logs">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Activity className="w-5 h-5" />
                        Synchronization History
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ScrollArea className="h-96">
                        {syncLogs?.length === 0 ? (
                          <div className="text-center py-8 text-gray-500">
                            <Calendar className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                            <p>No sync history available</p>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {syncLogs?.map((log) => (
                              <div key={log.id} className="border rounded-lg p-3">
                                <div className="flex items-center justify-between mb-2">
                                  <div className="flex items-center gap-2">
                                    <Badge className={getStatusColor(log.status)}>
                                      {log.status}
                                    </Badge>
                                    <span className="text-sm font-medium">
                                      {log.dataType} - {log.syncType}
                                    </span>
                                  </div>
                                  <div className="text-xs text-gray-500">
                                    {new Date(log.startTime).toLocaleString()}
                                  </div>
                                </div>
                                
                                <div className="grid grid-cols-3 gap-4 text-sm">
                                  <div className="text-center">
                                    <div className="font-medium text-blue-600">{log.recordsProcessed}</div>
                                    <div className="text-gray-500">Processed</div>
                                  </div>
                                  <div className="text-center">
                                    <div className="font-medium text-green-600">{log.recordsAdded}</div>
                                    <div className="text-gray-500">Added</div>
                                  </div>
                                  <div className="text-center">
                                    <div className="font-medium text-orange-600">{log.recordsUpdated}</div>
                                    <div className="text-gray-500">Updated</div>
                                  </div>
                                </div>

                                {log.duration && (
                                  <div className="mt-2 text-xs text-gray-500">
                                    Duration: {Math.round(log.duration / 1000)}s
                                  </div>
                                )}

                                {log.errors && log.errors.length > 0 && (
                                  <div className="mt-2 text-xs text-red-600 bg-red-50 p-2 rounded">
                                    {log.errors.join(', ')}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </ScrollArea>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="settings">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Settings className="w-5 h-5" />
                        Device Settings
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <label className="text-sm font-medium">Automatic Synchronization</label>
                            <p className="text-xs text-gray-500">Automatically sync new data from device</p>
                          </div>
                          <Switch
                            checked={connections?.find(c => c.id === selectedConnection)?.syncEnabled}
                            onCheckedChange={(enabled) => 
                              toggleSyncMutation.mutate({ connectionId: selectedConnection, enabled })
                            }
                          />
                        </div>

                        <div className="pt-4 border-t">
                          <h4 className="text-sm font-medium mb-3">Data Types</h4>
                          <div className="grid grid-cols-2 gap-3">
                            {connections?.find(c => c.id === selectedConnection)?.dataTypes.map((dataType) => {
                              const Icon = DATA_TYPE_ICONS[dataType] || Activity;
                              return (
                                <div key={dataType} className="flex items-center gap-2 p-2 bg-gray-50 rounded">
                                  <Icon className="w-4 h-4 text-blue-600" />
                                  <span className="text-sm">
                                    {dataType.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="pt-4 border-t">
                          <h4 className="text-sm font-medium mb-2">Connection Information</h4>
                          <div className="space-y-2 text-sm">
                            {(() => {
                              const connection = connections?.find(c => c.id === selectedConnection);
                              return connection ? (
                                <>
                                  <div><span className="text-gray-500">Device:</span> {WEARABLE_DEVICES[connection.deviceType]?.name}</div>
                                  <div><span className="text-gray-500">Model:</span> {connection.deviceModel || 'Not specified'}</div>
                                  <div><span className="text-gray-500">Account:</span> {connection.accountEmail}</div>
                                  <div><span className="text-gray-500">Connected:</span> {new Date(connection.createdAt).toLocaleDateString()}</div>
                                  <div><span className="text-gray-500">Sync Frequency:</span> {connection.syncFrequency}</div>
                                </>
                              ) : null;
                            })()}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}