import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import Navbar from "@/components/navbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { 
  Building2, 
  Plus, 
  FileText,
  Calendar,
  Clock,
  Stethoscope,
  Link2,
  CheckCircle,
  AlertCircle,
  Copy,
  ExternalLink,
  Clipboard
} from "lucide-react";

export default function Discharge() {
  const { isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [showAddHospital, setShowAddHospital] = useState(false);
  const [showGenerateLink, setShowGenerateLink] = useState(false);
  const [generatedLink, setGeneratedLink] = useState("");

  const { data: hospitals = [] } = useQuery({
    queryKey: ["/api/hospitals"],
    enabled: isAuthenticated,
  });

  const { data: dischargeRecords = [] } = useQuery({
    queryKey: ["/api/discharge-records"],
    enabled: isAuthenticated,
  });

  const addHospitalMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiRequest("POST", "/api/hospitals", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/hospitals"] });
      setShowAddHospital(false);
      toast({
        title: "Hospital Connected",
        description: "Hospital has been connected to your account.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to connect hospital",
        variant: "destructive",
      });
    },
  });

  const generateLinkMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiRequest("POST", "/api/generate-discharge-link", data);
      return response.json();
    },
    onSuccess: (data) => {
      setGeneratedLink(data.link);
      toast({
        title: "Discharge Link Generated",
        description: "Share this link with your healthcare provider.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to generate discharge link",
        variant: "destructive",
      });
    },
  });

  const handleAddHospital = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = {
      hospitalId: formData.get("hospitalId"),
      hospitalName: formData.get("hospitalName"),
      hospitalSystem: formData.get("hospitalSystem"),
      address: formData.get("address"),
      phone: formData.get("phone"),
      connectionType: formData.get("connectionType"),
      patientMrn: formData.get("patientMrn"),
    };
    addHospitalMutation.mutate(data);
  };

  const handleGenerateLink = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = {
      hospitalId: formData.get("hospitalId"),
      patientMrn: formData.get("patientMrn"),
    };
    generateLinkMutation.mutate(data);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: "Copied!",
      description: "Link copied to clipboard.",
    });
  };

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className="min-h-screen bg-trust-gray">
      <Navbar />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="md:flex md:items-center md:justify-between">
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-bold leading-7 text-gray-900 sm:text-3xl sm:truncate">
                Hospital Discharge Records
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Seamlessly receive digital discharge records instead of paper copies
              </p>
            </div>
            <div className="mt-4 flex space-x-3 md:mt-0 md:ml-4">
              <Dialog open={showAddHospital} onOpenChange={setShowAddHospital}>
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <Building2 className="mr-2 h-4 w-4" />
                    Connect Hospital
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl">
                  <DialogHeader>
                    <DialogTitle>Connect Hospital System</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleAddHospital} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="hospitalName">Hospital Name</Label>
                        <Input id="hospitalName" name="hospitalName" required />
                      </div>
                      <div>
                        <Label htmlFor="hospitalSystem">Hospital System</Label>
                        <Select name="hospitalSystem">
                          <SelectTrigger>
                            <SelectValue placeholder="Select system" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="kaiser">Kaiser Permanente</SelectItem>
                            <SelectItem value="cleveland-clinic">Cleveland Clinic</SelectItem>
                            <SelectItem value="mayo-clinic">Mayo Clinic</SelectItem>
                            <SelectItem value="johns-hopkins">Johns Hopkins</SelectItem>
                            <SelectItem value="mass-general">Mass General Brigham</SelectItem>
                            <SelectItem value="ucla">UCLA Health</SelectItem>
                            <SelectItem value="mount-sinai">Mount Sinai Health System</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="hospitalId">Hospital NPI/ID</Label>
                        <Input id="hospitalId" name="hospitalId" placeholder="10-digit NPI number" />
                      </div>
                      <div>
                        <Label htmlFor="patientMrn">Your Medical Record Number (MRN)</Label>
                        <Input id="patientMrn" name="patientMrn" placeholder="Your MRN at this hospital" />
                      </div>
                      <div>
                        <Label htmlFor="phone">Hospital Phone</Label>
                        <Input id="phone" name="phone" type="tel" />
                      </div>
                      <div>
                        <Label htmlFor="connectionType">Integration Type</Label>
                        <Select name="connectionType">
                          <SelectTrigger>
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="hl7_fhir">HL7 FHIR</SelectItem>
                            <SelectItem value="epic_mychart">Epic MyChart</SelectItem>
                            <SelectItem value="cerner">Cerner PowerChart</SelectItem>
                            <SelectItem value="manual">Manual Entry</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="address">Hospital Address</Label>
                      <Textarea id="address" name="address" />
                    </div>
                    <div className="flex justify-end space-x-2">
                      <Button type="button" variant="outline" onClick={() => setShowAddHospital(false)}>
                        Cancel
                      </Button>
                      <Button type="submit" disabled={addHospitalMutation.isPending}>
                        {addHospitalMutation.isPending ? "Connecting..." : "Connect Hospital"}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>

              <Dialog open={showGenerateLink} onOpenChange={setShowGenerateLink}>
                <DialogTrigger asChild>
                  <Button className="bg-medical-blue hover:bg-blue-700">
                    <Link2 className="mr-2 h-4 w-4" />
                    Generate Discharge Link
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle>Generate Discharge Link</DialogTitle>
                  </DialogHeader>
                  {!generatedLink ? (
                    <form onSubmit={handleGenerateLink} className="space-y-4">
                      <div>
                        <Label htmlFor="hospitalId">Hospital/Facility ID</Label>
                        <Input 
                          id="hospitalId" 
                          name="hospitalId" 
                          placeholder="Hospital NPI or ID" 
                          required 
                        />
                      </div>
                      <div>
                        <Label htmlFor="patientMrn">Your Medical Record Number</Label>
                        <Input 
                          id="patientMrn" 
                          name="patientMrn" 
                          placeholder="Your MRN" 
                          required 
                        />
                      </div>
                      <div className="flex justify-end space-x-2">
                        <Button type="button" variant="outline" onClick={() => setShowGenerateLink(false)}>
                          Cancel
                        </Button>
                        <Button type="submit" disabled={generateLinkMutation.isPending}>
                          {generateLinkMutation.isPending ? "Generating..." : "Generate Link"}
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div className="space-y-4">
                      <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                        <div className="flex items-center space-x-2 mb-2">
                          <CheckCircle className="h-5 w-5 text-green-600" />
                          <span className="font-medium text-green-800">Link Generated Successfully</span>
                        </div>
                        <p className="text-sm text-green-700 mb-3">
                          Share this secure link with your healthcare provider before discharge.
                        </p>
                        <div className="flex items-center space-x-2">
                          <Input value={generatedLink} readOnly className="text-xs" />
                          <Button size="sm" onClick={() => copyToClipboard(generatedLink)}>
                            <Copy className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <Button onClick={() => {
                          setGeneratedLink("");
                          setShowGenerateLink(false);
                        }}>
                          Done
                        </Button>
                      </div>
                    </div>
                  )}
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>

        {/* Instructions Card */}
        <Card className="mb-6 border-blue-200 bg-blue-50">
          <CardContent className="pt-6">
            <div className="flex items-start space-x-3">
              <AlertCircle className="h-5 w-5 text-blue-600 mt-0.5" />
              <div>
                <h3 className="font-medium text-blue-900 mb-2">How Digital Discharge Works</h3>
                <ol className="text-sm text-blue-800 space-y-1 list-decimal list-inside">
                  <li>Generate a secure discharge link before your hospital stay</li>
                  <li>Share the link with your healthcare team during admission</li>
                  <li>Upon discharge, staff submit your records digitally instead of printing</li>
                  <li>Receive instant notification and access your complete discharge summary</li>
                  <li>All records are securely stored and organized in your NestaWallet</li>
                </ol>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Connected Hospitals */}
          <div className="lg:col-span-1">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Building2 className="mr-2 h-5 w-5" />
                  Connected Hospitals
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {hospitals.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-4">
                    No hospitals connected yet
                  </p>
                ) : (
                  hospitals.map((hospital: any) => (
                    <div key={hospital.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div className="flex-1">
                        <p className="font-medium">{hospital.hospitalName}</p>
                        {hospital.hospitalSystem && (
                          <p className="text-sm text-gray-500">{hospital.hospitalSystem}</p>
                        )}
                        {hospital.patientMrn && (
                          <p className="text-xs text-gray-400">MRN: {hospital.patientMrn}</p>
                        )}
                        <Badge variant="secondary" className="mt-1">
                          {hospital.connectionType}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Discharge Records */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <FileText className="mr-2 h-5 w-5" />
                  Discharge Records
                </CardTitle>
              </CardHeader>
              <CardContent>
                {dischargeRecords.length === 0 ? (
                  <div className="text-center py-8">
                    <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <p className="text-sm text-gray-500 mb-4">
                      No discharge records yet
                    </p>
                    <p className="text-xs text-gray-400">
                      Generate a discharge link to start receiving digital records
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {dischargeRecords.map((record: any) => (
                      <div key={record.id} className="border rounded-lg p-4 hover:bg-gray-50">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center space-x-2 mb-2">
                              <h3 className="font-medium">{record.hospitalName}</h3>
                              <Badge variant={record.isProcessed ? 'default' : 'secondary'}>
                                {record.processingStatus}
                              </Badge>
                            </div>
                            {record.primaryDiagnosis && (
                              <p className="text-sm text-gray-600 mb-2">
                                <strong>Primary Diagnosis:</strong> {record.primaryDiagnosis}
                              </p>
                            )}
                            {record.attendingPhysician && (
                              <p className="text-sm text-gray-600 mb-2">
                                <strong>Attending Physician:</strong> {record.attendingPhysician}
                              </p>
                            )}
                            <div className="flex items-center space-x-4 text-xs text-gray-500">
                              <span className="flex items-center">
                                <Calendar className="mr-1 h-3 w-3" />
                                Admitted: {new Date(record.admissionDate).toLocaleDateString()}
                              </span>
                              <span className="flex items-center">
                                <Clock className="mr-1 h-3 w-3" />
                                Discharged: {new Date(record.dischargeDate).toLocaleDateString()}
                              </span>
                              {record.stayDuration && (
                                <span className="flex items-center">
                                  <Stethoscope className="mr-1 h-3 w-3" />
                                  {Math.round(record.stayDuration / 24)} days
                                </span>
                              )}
                            </div>
                          </div>
                          <Button variant="outline" size="sm">
                            <ExternalLink className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Benefits Card */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Benefits of Digital Discharge Records</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="text-center">
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mx-auto mb-3">
                  <CheckCircle className="h-6 w-6 text-green-600" />
                </div>
                <h3 className="font-medium mb-2">Instant Access</h3>
                <p className="text-sm text-gray-600">
                  Receive your discharge records immediately upon submission, no waiting for paper copies.
                </p>
              </div>
              <div className="text-center">
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mx-auto mb-3">
                  <Clipboard className="h-6 w-6 text-blue-600" />
                </div>
                <h3 className="font-medium mb-2">Complete Records</h3>
                <p className="text-sm text-gray-600">
                  Digital submission ensures all sections are complete with medication lists, follow-up instructions, and care plans.
                </p>
              </div>
              <div className="text-center">
                <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mx-auto mb-3">
                  <Link2 className="h-6 w-6 text-purple-600" />
                </div>
                <h3 className="font-medium mb-2">Easy Sharing</h3>
                <p className="text-sm text-gray-600">
                  Share your discharge records with primary care doctors, specialists, and family members instantly.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}