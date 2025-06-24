import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import Navbar from "@/components/navbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { 
  UserCheck, 
  Shield, 
  FileText,
  Search,
  TrendingUp,
  Pill,
  Brain
} from "lucide-react";

export default function ProviderPortal() {
  const { toast } = useToast();
  const [accessCode, setAccessCode] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [facility, setFacility] = useState("");
  const [accessedRecord, setAccessedRecord] = useState<any>(null);

  const accessMutation = useMutation({
    mutationFn: async (data: { accessCode: string; licenseNumber: string; facility: string }) => {
      const response = await apiRequest("POST", "/api/provider/access", data);
      return response.json();
    },
    onSuccess: (data) => {
      setAccessedRecord(data);
      toast({
        title: "Access Granted",
        description: "Successfully accessed patient record",
      });
    },
    onError: (error) => {
      toast({
        title: "Access Denied",
        description: error.message || "Invalid access code or credentials",
        variant: "destructive",
      });
    },
  });

  const handleAccess = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessCode || !licenseNumber) {
      toast({
        title: "Missing Information",
        description: "Please provide both access code and license number",
        variant: "destructive",
      });
      return;
    }
    accessMutation.mutate({ accessCode, licenseNumber, facility });
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="min-h-screen bg-trust-gray">
      <Navbar />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold leading-7 text-gray-900 sm:text-3xl">
                Provider Access Portal
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Healthcare providers can securely access shared patient records
              </p>
            </div>
            <Badge className="bg-blue-100 text-blue-800">
              <UserCheck className="mr-1 h-4 w-4" />
              Provider View
            </Badge>
          </div>
        </div>

        {!accessedRecord ? (
          <Card className="max-w-2xl mx-auto">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Shield className="mr-2 h-5 w-5" />
                Secure Patient Record Access
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAccess} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Access Code Input */}
                  <div>
                    <Label htmlFor="accessCode" className="text-sm font-medium text-gray-700">
                      Patient Access Code
                    </Label>
                    <Input
                      id="accessCode"
                      type="text"
                      placeholder="Enter 6-digit code"
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                      maxLength={6}
                      className="mt-1"
                      required
                    />
                    <p className="mt-1 text-xs text-gray-500">
                      Patients provide this code to grant temporary access
                    </p>
                  </div>

                  {/* Provider Verification */}
                  <div>
                    <Label htmlFor="licenseNumber" className="text-sm font-medium text-gray-700">
                      Medical License Number
                    </Label>
                    <div className="flex items-center mt-1">
                      <Input
                        id="licenseNumber"
                        type="text"
                        placeholder="License Number"
                        value={licenseNumber}
                        onChange={(e) => setLicenseNumber(e.target.value)}
                        className="mr-2"
                        required
                      />
                      <Badge variant="outline" className="text-xs">
                        <Shield className="mr-1 h-3 w-3" />
                        Verified
                      </Badge>
                    </div>
                  </div>
                </div>

                <div>
                  <Label htmlFor="facility" className="text-sm font-medium text-gray-700">
                    Healthcare Facility
                  </Label>
                  <Input
                    id="facility"
                    type="text"
                    placeholder="Hospital or Clinic Name"
                    value={facility}
                    onChange={(e) => setFacility(e.target.value)}
                    className="mt-1"
                  />
                </div>

                <Button 
                  type="submit" 
                  className="w-full bg-medical-blue hover:bg-blue-700"
                  disabled={accessMutation.isPending}
                >
                  {accessMutation.isPending ? "Verifying..." : "Access Patient Record"}
                </Button>
              </form>

              {/* Security Notice */}
              <div className="mt-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                <div className="flex">
                  <Shield className="flex-shrink-0 h-5 w-5 text-yellow-600" />
                  <div className="ml-3">
                    <h3 className="text-sm font-medium text-yellow-800">
                      HIPAA Compliance Notice
                    </h3>
                    <div className="mt-2 text-sm text-yellow-700">
                      <p>
                        This portal complies with HIPAA regulations. All access is logged and monitored. 
                        By accessing patient records, you agree to maintain confidentiality and use 
                        information solely for treatment purposes.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {/* Patient Record Header */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center">
                      <FileText className="mr-2 h-5 w-5" />
                      Patient Medical Record
                    </CardTitle>
                    <p className="text-sm text-gray-500 mt-1">
                      Shared by patient • Access expires: {new Date(accessedRecord.share.expiresAt).toLocaleString()}
                    </p>
                  </div>
                  <Badge className="bg-healthcare-green">
                    Active Access
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Record Title</p>
                    <p className="text-sm text-gray-900">{accessedRecord.record.title}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700">Category</p>
                    <p className="text-sm text-gray-900">{accessedRecord.record.category}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-700">File Size</p>
                    <p className="text-sm text-gray-900">{formatBytes(accessedRecord.record.fileSize)}</p>
                  </div>
                  {accessedRecord.record.provider && (
                    <div>
                      <p className="text-sm font-medium text-gray-700">Original Provider</p>
                      <p className="text-sm text-gray-900">{accessedRecord.record.provider}</p>
                    </div>
                  )}
                  {accessedRecord.record.recordDate && (
                    <div>
                      <p className="text-sm font-medium text-gray-700">Record Date</p>
                      <p className="text-sm text-gray-900">
                        {new Date(accessedRecord.record.recordDate).toLocaleDateString()}
                      </p>
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-medium text-gray-700">Status</p>
                    <Badge 
                      variant={accessedRecord.record.status === 'verified' ? 'default' : 'secondary'}
                      className={accessedRecord.record.status === 'verified' ? 'bg-healthcare-green' : ''}
                    >
                      {accessedRecord.record.status === 'verified' ? 'Verified' : 'Processing'}
                    </Badge>
                  </div>
                </div>

                {accessedRecord.record.aiSummary && (
                  <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                    <h4 className="text-sm font-medium text-gray-900 mb-2">AI Analysis Summary</h4>
                    <p className="text-sm text-gray-700">{accessedRecord.record.aiSummary}</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* AI Analysis Tools for Providers */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Brain className="mr-2 h-5 w-5" />
                  AI Analysis Tools
                </CardTitle>
                <p className="text-sm text-gray-500">
                  Advanced AI-powered insights for healthcare providers
                </p>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Button 
                    variant="outline" 
                    className="flex items-center justify-center py-6"
                  >
                    <Search className="mr-2 h-5 w-5 text-medical-blue" />
                    <div className="text-left">
                      <div className="font-medium">Symptom Analysis</div>
                      <div className="text-xs text-gray-500">Identify patterns and correlations</div>
                    </div>
                  </Button>
                  
                  <Button 
                    variant="outline" 
                    className="flex items-center justify-center py-6"
                  >
                    <Pill className="mr-2 h-5 w-5 text-medical-blue" />
                    <div className="text-left">
                      <div className="font-medium">Drug Interactions</div>
                      <div className="text-xs text-gray-500">Check medication compatibility</div>
                    </div>
                  </Button>
                  
                  <Button 
                    variant="outline" 
                    className="flex items-center justify-center py-6"
                  >
                    <TrendingUp className="mr-2 h-5 w-5 text-medical-blue" />
                    <div className="text-left">
                      <div className="font-medium">Trend Analysis</div>
                      <div className="text-xs text-gray-500">Track health progression</div>
                    </div>
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Session Info */}
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center text-sm text-gray-600">
                    <Shield className="mr-2 h-4 w-4" />
                    <span>Secure session • All access logged for audit purposes</span>
                  </div>
                  <Button 
                    variant="outline" 
                    onClick={() => setAccessedRecord(null)}
                  >
                    End Session
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
