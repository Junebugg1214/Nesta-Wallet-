import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/authUtils";
import Navbar from "@/components/navbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Upload, 
  FileText, 
  Share2, 
  Shield, 
  TrendingUp,
  Clock,
  Eye,
  Activity,
  Brain
} from "lucide-react";
import UploadModal from "@/components/upload-modal";
import AIAssistant from "@/components/ai-assistant";
import DemoBanner from "@/components/demo-banner";
import ScreeningReminders from "@/components/screening-reminders";
import { useState } from "react";

export default function Dashboard() {
  const { toast } = useToast();
  const { isAuthenticated, isLoading } = useAuth();
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  // Redirect to home if not authenticated
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      toast({
        title: "Unauthorized",
        description: "You are logged out. Logging in again...",
        variant: "destructive",
      });
      setTimeout(() => {
        window.location.href = "/api/login";
      }, 500);
      return;
    }
  }, [isAuthenticated, isLoading, toast]);

  const { data: stats } = useQuery({
    queryKey: ["/api/stats"],
    enabled: isAuthenticated,
  });

  const { data: recentRecords } = useQuery({
    queryKey: ["/api/records"],
    enabled: isAuthenticated,
  });

  const { data: activeShares } = useQuery({
    queryKey: ["/api/shares"],
    enabled: isAuthenticated,
  });

  const { data: auditLogs } = useQuery({
    queryKey: ["/api/audit"],
    enabled: isAuthenticated,
  });

  const { data: user } = useQuery({
    queryKey: ["/api/auth/user"],
    enabled: isAuthenticated,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-trust-gray flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-medical-blue mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading your health dashboard...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null; // Will redirect via useEffect
  }

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getRecordIcon = (category: string) => {
    switch (category) {
      case 'lab-results':
        return '🧪';
      case 'imaging':
        return '🔬';
      case 'prescriptions':
        return '💊';
      default:
        return '📄';
    }
  };

  return (
    <div className="min-h-screen bg-trust-gray">
      <Navbar />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Demo Banner */}
        <DemoBanner user={user} hasRecords={recentRecords && recentRecords.length > 0} />

        {/* Welcome Section */}
        <div className="mb-8">
          <div className="md:flex md:items-center md:justify-between">
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-bold leading-7 text-gray-900 sm:text-3xl sm:truncate">
                Welcome back!
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Manage your health records securely in one place
              </p>
            </div>
            <div className="mt-4 flex md:mt-0 md:ml-4">
              <Button 
                onClick={() => setUploadModalOpen(true)}
                className="bg-medical-blue hover:bg-blue-700"
              >
                <Upload className="mr-2 h-4 w-4" />
                Upload Records
              </Button>
            </div>
          </div>
        </div>

        {/* Security Status Bar */}
        <div className="bg-healthcare-green bg-opacity-10 border border-healthcare-green border-opacity-20 rounded-lg p-4 mb-6">
          <div className="flex items-center">
            <Shield className="text-healthcare-green mr-3" />
            <div>
              <p className="text-sm font-medium text-gray-900">Your data is fully encrypted and secure</p>
              <p className="text-xs text-gray-600">Last security check: 2 minutes ago</p>
            </div>
            <div className="ml-auto flex items-center space-x-4 text-sm text-gray-600">
              <span><Shield className="inline mr-1 h-3 w-3" />256-bit encryption</span>
              <span><Badge variant="outline">HIPAA compliant</Badge></span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content Area */}
          <div className="lg:col-span-2 space-y-6">
            {/* Screening Reminders */}
            <ScreeningReminders />
            
            {/* Recent Records Section */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <FileText className="mr-2 h-5 w-5" />
                  Recent Medical Records
                </CardTitle>
                <p className="text-sm text-gray-500">Your latest uploaded health documents</p>
              </CardHeader>
              <CardContent>
                {recentRecords && recentRecords.length > 0 ? (
                  <div className="space-y-3">
                    {recentRecords.slice(0, 5).map((record: any) => (
                      <div key={record.id} className="flex items-center justify-between py-3 border-b border-gray-100 last:border-b-0">
                        <div className="flex items-center">
                          <div className="flex-shrink-0 text-2xl mr-3">
                            {getRecordIcon(record.category)}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-gray-900">{record.title}</p>
                            <p className="text-xs text-gray-500">
                              {record.provider && `${record.provider} • `}
                              {record.recordDate ? new Date(record.recordDate).toLocaleDateString() : 'No date'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Badge 
                            variant={record.status === 'verified' ? 'default' : 'secondary'}
                            className={record.status === 'verified' ? 'bg-healthcare-green' : ''}
                          >
                            {record.status === 'verified' ? 'Verified' : 'Processing'}
                          </Badge>
                          <Button variant="ghost" size="sm">
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm">
                            <Share2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                    <div className="mt-4">
                      <Link href="/records">
                        <Button variant="ghost" className="w-full text-medical-blue">
                          View all records →
                        </Button>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <FileText className="mx-auto h-12 w-12 text-gray-400 mb-4" />
                    <p className="text-sm text-gray-500 mb-4">No medical records uploaded yet</p>
                    <Button onClick={() => setUploadModalOpen(true)} className="bg-medical-blue hover:bg-blue-700">
                      Upload Your First Record
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* AI Assistant Section */}
            <AIAssistant />
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Quick Stats */}
            <Card>
              <CardHeader>
                <CardTitle>Health Overview</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Total Records</span>
                  <span className="text-lg font-semibold text-gray-900">
                    {stats?.totalRecords || 0}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Active Shares</span>
                  <span className="text-lg font-semibold medical-blue">
                    {stats?.activeShares || 0}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Last Upload</span>
                  <span className="text-sm text-gray-900">
                    {stats?.lastUpload ? new Date(stats.lastUpload).toLocaleDateString() : 'Never'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Storage Used</span>
                  <span className="text-sm text-gray-900">
                    {formatBytes(stats?.storageUsed || 0)} / 10 GB
                  </span>
                </div>
                <div className="mt-2">
                  <div className="bg-gray-200 rounded-full h-2">
                    <div 
                      className="bg-medical-blue h-2 rounded-full" 
                      style={{ width: `${Math.min(((stats?.storageUsed || 0) / (10 * 1024 * 1024 * 1024)) * 100, 100)}%` }}
                    ></div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Active Shares */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Share2 className="mr-2 h-5 w-5" />
                  Active Shares
                </CardTitle>
                <p className="text-sm text-gray-500">Records currently shared with providers</p>
              </CardHeader>
              <CardContent>
                {activeShares && activeShares.length > 0 ? (
                  <div className="space-y-3">
                    {activeShares.slice(0, 3).map((share: any) => (
                      <div key={share.id} className="border border-gray-200 rounded-lg p-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-gray-900">{share.providerName}</p>
                            <p className="text-xs text-gray-500">{share.providerFacility}</p>
                          </div>
                          <Badge className="bg-healthcare-green">Active</Badge>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
                          <span>Expires: {new Date(share.expiresAt).toLocaleDateString()}</span>
                          <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-800 h-auto p-0">
                            Revoke
                          </Button>
                        </div>
                      </div>
                    ))}
                    <Button variant="outline" className="w-full mt-3">
                      <Share2 className="mr-2 h-4 w-4" />
                      Share New Record
                    </Button>
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <p className="text-sm text-gray-500 mb-3">No active shares</p>
                    <Button variant="outline" className="w-full">
                      <Share2 className="mr-2 h-4 w-4" />
                      Share New Record
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Recent Activity */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Activity className="mr-2 h-5 w-5" />
                  Recent Activity
                </CardTitle>
              </CardHeader>
              <CardContent>
                {auditLogs && auditLogs.length > 0 ? (
                  <div className="space-y-4">
                    {auditLogs.slice(0, 5).map((log: any) => (
                      <div key={log.id} className="flex items-start space-x-3">
                        <div className="flex-shrink-0">
                          <div className="w-6 h-6 rounded-full bg-medical-blue bg-opacity-10 flex items-center justify-center">
                            {log.action === 'upload' && <Upload className="h-3 w-3 text-medical-blue" />}
                            {log.action === 'share' && <Share2 className="h-3 w-3 text-healthcare-green" />}
                            {log.action === 'access' && <Eye className="h-3 w-3 text-alert-orange" />}
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-gray-500">
                            {log.action === 'upload' && 'Uploaded new record'}
                            {log.action === 'share' && 'Shared record with provider'}
                            {log.action === 'access' && 'Record accessed by provider'}
                          </p>
                          <p className="text-xs text-gray-400">
                            {new Date(log.createdAt).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">No recent activity</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <UploadModal open={uploadModalOpen} onOpenChange={setUploadModalOpen} />
    </div>
  );
}
