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
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Link } from "wouter";
import { 
  Building2, 
  Zap, 
  CheckCircle, 
  AlertCircle, 
  Clock, 
  RefreshCw,
  Plus,
  Settings,
  Database,
  Link as LinkIcon,
  Activity,
  FileText,
  Calendar,
  ArrowLeft,
  Home
} from "lucide-react";

interface EhrConnection {
  id: number;
  ehrSystem: string;
  facilityName: string;
  facilityId?: string;
  connectionStatus: 'pending' | 'active' | 'expired' | 'error';
  lastSync?: string;
  syncEnabled: boolean;
  consentGiven: boolean;
  errorMessage?: string;
  createdAt: string;
}

interface SyncLog {
  id: number;
  syncType: 'full' | 'incremental' | 'manual';
  status: 'success' | 'error' | 'partial';
  recordsProcessed: number;
  recordsAdded: number;
  recordsUpdated: number;
  startTime: string;
  endTime?: string;
  duration?: number;
  errors?: string[];
}

const EHR_SYSTEMS = {
  epic: 'Epic',
  cerner: 'Cerner (Oracle Health)',
  allscripts: 'Allscripts',
  athenahealth: 'athenahealth',
  nextgen: 'NextGen Healthcare',
  eclinicalworks: 'eClinicalWorks',
  amazing_charts: 'Amazing Charts',
  greenway: 'Greenway Health',
  practice_fusion: 'Practice Fusion',
  custom_fhir: 'Custom FHIR Server'
};

export default function EhrIntegration() {
  const { toast } = useToast();
  const [selectedConnection, setSelectedConnection] = useState<number | null>(null);
  const [showConnectionForm, setShowConnectionForm] = useState(false);
  const [newConnection, setNewConnection] = useState({
    ehrSystem: '',
    facilityName: '',
    facilityId: '',
    apiEndpoint: '',
    patientId: '',
    mrn: ''
  });

  const { data: connections, isLoading } = useQuery<EhrConnection[]>({
    queryKey: ["/api/ehr/connections"],
    retry: false,
  });

  const { data: syncLogs } = useQuery<SyncLog[]>({
    queryKey: ["/api/ehr/sync-logs", selectedConnection],
    enabled: !!selectedConnection,
    retry: false,
  });

  const connectionMutation = useMutation({
    mutationFn: async (data: typeof newConnection) => {
      const response = await apiRequest("POST", "/api/ehr/connect", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ehr/connections"] });
      setShowConnectionForm(false);
      setNewConnection({
        ehrSystem: '',
        facilityName: '',
        facilityId: '',
        apiEndpoint: '',
        patientId: '',
        mrn: ''
      });
      toast({
        title: "EHR Connection Initiated",
        description: "Please complete the authorization process in the new window",
      });
    },
    onError: (error) => {
      toast({
        title: "Connection Failed",
        description: error.message || "Failed to initiate EHR connection",
        variant: "destructive",
      });
    },
  });

  const syncMutation = useMutation({
    mutationFn: async (connectionId: number) => {
      const response = await apiRequest("POST", `/api/ehr/sync/${connectionId}`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ehr/connections"] });
      queryClient.invalidateQueries({ queryKey: ["/api/ehr/sync-logs"] });
      toast({
        title: "Sync Started",
        description: "EHR data synchronization has been initiated",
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
      const response = await apiRequest("PATCH", `/api/ehr/connections/${connectionId}`, { syncEnabled: enabled });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ehr/connections"] });
      toast({
        title: "Sync Settings Updated",
        description: "Auto-sync preferences have been saved",
      });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async (connectionId: number) => {
      const response = await apiRequest("DELETE", `/api/ehr/connections/${connectionId}`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ehr/connections"] });
      setSelectedConnection(null);
      toast({
        title: "Connection Removed",
        description: "EHR connection has been disconnected",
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

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-blue-600" />
          <p className="text-gray-600">Loading EHR connections...</p>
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
              <span className="text-gray-900">EHR Integration</span>
            </div>
          </div>
        </div>

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">EHR Integration</h1>
              <p className="text-gray-600">
                Connect with your healthcare providers' Electronic Health Record systems
              </p>
            </div>
            <Button 
              onClick={() => setShowConnectionForm(true)}
              className="flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Connect EHR System
            </Button>
          </div>
        </div>

        {/* Connection Form */}
        {showConnectionForm && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <LinkIcon className="w-5 h-5" />
                Connect New EHR System
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="ehrSystem">EHR System</Label>
                  <Select 
                    value={newConnection.ehrSystem} 
                    onValueChange={(value) => setNewConnection({...newConnection, ehrSystem: value})}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select EHR system" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(EHR_SYSTEMS).map(([key, label]) => (
                        <SelectItem key={key} value={key}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="facilityName">Healthcare Facility</Label>
                  <Input
                    id="facilityName"
                    value={newConnection.facilityName}
                    onChange={(e) => setNewConnection({...newConnection, facilityName: e.target.value})}
                    placeholder="e.g., General Hospital"
                  />
                </div>

                <div>
                  <Label htmlFor="facilityId">Facility ID (Optional)</Label>
                  <Input
                    id="facilityId"
                    value={newConnection.facilityId}
                    onChange={(e) => setNewConnection({...newConnection, facilityId: e.target.value})}
                    placeholder="Facility identifier"
                  />
                </div>

                <div>
                  <Label htmlFor="apiEndpoint">API Endpoint (Optional)</Label>
                  <Input
                    id="apiEndpoint"
                    value={newConnection.apiEndpoint}
                    onChange={(e) => setNewConnection({...newConnection, apiEndpoint: e.target.value})}
                    placeholder="https://fhir.example.com"
                  />
                </div>

                <div>
                  <Label htmlFor="patientId">Patient ID</Label>
                  <Input
                    id="patientId"
                    value={newConnection.patientId}
                    onChange={(e) => setNewConnection({...newConnection, patientId: e.target.value})}
                    placeholder="Your patient ID in the EHR system"
                  />
                </div>

                <div>
                  <Label htmlFor="mrn">Medical Record Number</Label>
                  <Input
                    id="mrn"
                    value={newConnection.mrn}
                    onChange={(e) => setNewConnection({...newConnection, mrn: e.target.value})}
                    placeholder="Your MRN"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <Button 
                  onClick={() => connectionMutation.mutate(newConnection)}
                  disabled={!newConnection.ehrSystem || !newConnection.facilityName || connectionMutation.isPending}
                  className="flex items-center gap-2"
                >
                  <Zap className="w-4 h-4" />
                  {connectionMutation.isPending ? 'Connecting...' : 'Connect'}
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

        {/* Connections List */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-gray-900">Connected Systems</h2>
            
            {connections?.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Building2 className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No EHR Connections</h3>
                  <p className="text-gray-600 mb-4">
                    Connect to your healthcare provider's EHR system to automatically sync medical records
                  </p>
                  <Button onClick={() => setShowConnectionForm(true)}>
                    Get Started
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {connections?.map((connection) => (
                  <Card 
                    key={connection.id} 
                    className={`cursor-pointer transition-all ${selectedConnection === connection.id ? 'ring-2 ring-blue-500' : ''}`}
                    onClick={() => setSelectedConnection(connection.id)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-blue-50 rounded-lg">
                            <Database className="w-5 h-5 text-blue-600" />
                          </div>
                          <div>
                            <h3 className="font-medium text-gray-900">
                              {EHR_SYSTEMS[connection.ehrSystem] || connection.ehrSystem}
                            </h3>
                            <p className="text-sm text-gray-600">{connection.facilityName}</p>
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-3">
                          <Badge className={getStatusColor(connection.connectionStatus)}>
                            <div className="flex items-center gap-1">
                              {getStatusIcon(connection.connectionStatus)}
                              {connection.connectionStatus}
                            </div>
                          </Badge>
                          
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={connection.syncEnabled}
                              onCheckedChange={(enabled) => 
                                toggleSyncMutation.mutate({ connectionId: connection.id, enabled })
                              }
                              className="scale-75"
                            />
                            <span className="text-xs text-gray-500">Auto-sync</span>
                          </div>
                        </div>
                      </div>

                      {connection.lastSync && (
                        <div className="mt-3 text-xs text-gray-500">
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
                ))}
              </div>
            )}
          </div>

          {/* Connection Details */}
          {selectedConnection && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-gray-900">Connection Details</h2>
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

              <Tabs defaultValue="sync-logs" className="space-y-4">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="sync-logs">Sync History</TabsTrigger>
                  <TabsTrigger value="settings">Settings</TabsTrigger>
                </TabsList>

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
                            <FileText className="w-12 h-12 mx-auto mb-3 text-gray-300" />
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
                                    <span className="text-sm font-medium">{log.syncType} sync</span>
                                  </div>
                                  <div className="flex items-center gap-1 text-xs text-gray-500">
                                    <Calendar className="w-3 h-3" />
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
                        Connection Settings
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <label className="text-sm font-medium">Automatic Synchronization</label>
                            <p className="text-xs text-gray-500">Automatically sync new records from EHR</p>
                          </div>
                          <Switch
                            checked={connections?.find(c => c.id === selectedConnection)?.syncEnabled}
                            onCheckedChange={(enabled) => 
                              toggleSyncMutation.mutate({ connectionId: selectedConnection, enabled })
                            }
                          />
                        </div>

                        <div className="pt-4 border-t">
                          <h4 className="text-sm font-medium mb-2">Connection Information</h4>
                          <div className="space-y-2 text-sm">
                            {(() => {
                              const connection = connections?.find(c => c.id === selectedConnection);
                              return connection ? (
                                <>
                                  <div><span className="text-gray-500">System:</span> {EHR_SYSTEMS[connection.ehrSystem]}</div>
                                  <div><span className="text-gray-500">Facility:</span> {connection.facilityName}</div>
                                  <div><span className="text-gray-500">Connected:</span> {new Date(connection.createdAt).toLocaleDateString()}</div>
                                  <div><span className="text-gray-500">Status:</span> {connection.connectionStatus}</div>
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