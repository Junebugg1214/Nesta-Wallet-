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
  Pill, 
  Plus, 
  Building2, 
  Calendar,
  Clock,
  DollarSign,
  Package,
  RotateCcw,
  AlertCircle,
  CheckCircle,
  Activity
} from "lucide-react";

export default function Medications() {
  const { isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [showAddMedication, setShowAddMedication] = useState(false);
  const [showAddPharmacy, setShowAddPharmacy] = useState(false);

  const { data: medications = [] } = useQuery({
    queryKey: ["/api/medications"],
    enabled: isAuthenticated,
  });

  const { data: pharmacies = [] } = useQuery({
    queryKey: ["/api/pharmacies"],
    enabled: isAuthenticated,
  });

  const { data: medicationFills = [] } = useQuery({
    queryKey: ["/api/medication-fills"],
    enabled: isAuthenticated,
  });

  const addMedicationMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiRequest("POST", "/api/medications", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/medications"] });
      setShowAddMedication(false);
      toast({
        title: "Medication Added",
        description: "Medication has been added to your profile.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add medication",
        variant: "destructive",
      });
    },
  });

  const addPharmacyMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiRequest("POST", "/api/pharmacies", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pharmacies"] });
      setShowAddPharmacy(false);
      toast({
        title: "Pharmacy Connected",
        description: "Pharmacy has been connected to your account.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to connect pharmacy",
        variant: "destructive",
      });
    },
  });

  const syncPharmacyMutation = useMutation({
    mutationFn: async (pharmacyId: number) => {
      const response = await apiRequest("POST", `/api/pharmacies/${pharmacyId}/sync`);
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/medication-fills"] });
      queryClient.invalidateQueries({ queryKey: ["/api/medications"] });
      toast({
        title: "Sync Complete",
        description: `Found ${data.newFills} new fills and updated ${data.updatedMedications} medications.`,
      });
    },
    onError: (error) => {
      toast({
        title: "Sync Failed",
        description: error.message || "Failed to sync pharmacy data",
        variant: "destructive",
      });
    },
  });

  const handleAddMedication = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = {
      medicationName: formData.get("medicationName"),
      genericName: formData.get("genericName"),
      strength: formData.get("strength"),
      dosageForm: formData.get("dosageForm"),
      prescribedBy: formData.get("prescribedBy"),
      prescribedDate: formData.get("prescribedDate"),
      quantity: parseInt(formData.get("quantity") as string),
      daysSupply: parseInt(formData.get("daysSupply") as string),
      refillsRemaining: parseInt(formData.get("refillsRemaining") as string),
      totalRefills: parseInt(formData.get("totalRefills") as string),
      instructions: formData.get("instructions"),
      indication: formData.get("indication"),
      status: formData.get("status"),
      isControlled: formData.get("isControlled") === "on",
    };
    addMedicationMutation.mutate(data);
  };

  const handleAddPharmacy = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = {
      pharmacyId: formData.get("pharmacyId"),
      pharmacyName: formData.get("pharmacyName"),
      pharmacyAddress: formData.get("pharmacyAddress"),
      pharmacyPhone: formData.get("pharmacyPhone"),
      pharmacyChain: formData.get("pharmacyChain"),
      connectionType: formData.get("connectionType"),
    };
    addPharmacyMutation.mutate(data);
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
                Medication Management
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Track prescriptions and pharmacy fills in real-time
              </p>
            </div>
            <div className="mt-4 flex space-x-3 md:mt-0 md:ml-4">
              <Dialog open={showAddPharmacy} onOpenChange={setShowAddPharmacy}>
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <Building2 className="mr-2 h-4 w-4" />
                    Connect Pharmacy
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl">
                  <DialogHeader>
                    <DialogTitle>Connect New Pharmacy</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleAddPharmacy} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="pharmacyName">Pharmacy Name</Label>
                        <Input id="pharmacyName" name="pharmacyName" required />
                      </div>
                      <div>
                        <Label htmlFor="pharmacyChain">Chain</Label>
                        <Select name="pharmacyChain">
                          <SelectTrigger>
                            <SelectValue placeholder="Select chain" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="cvs">CVS Pharmacy</SelectItem>
                            <SelectItem value="walgreens">Walgreens</SelectItem>
                            <SelectItem value="rite-aid">Rite Aid</SelectItem>
                            <SelectItem value="walmart">Walmart Pharmacy</SelectItem>
                            <SelectItem value="costco">Costco Pharmacy</SelectItem>
                            <SelectItem value="independent">Independent</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="pharmacyId">NCPDP ID (optional)</Label>
                        <Input id="pharmacyId" name="pharmacyId" placeholder="7-digit ID" />
                      </div>
                      <div>
                        <Label htmlFor="pharmacyPhone">Phone</Label>
                        <Input id="pharmacyPhone" name="pharmacyPhone" type="tel" />
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="pharmacyAddress">Address</Label>
                      <Textarea id="pharmacyAddress" name="pharmacyAddress" />
                    </div>
                    <div>
                      <Label htmlFor="connectionType">Connection Type</Label>
                      <Select name="connectionType">
                        <SelectTrigger>
                          <SelectValue placeholder="Select connection type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="api">API Integration</SelectItem>
                          <SelectItem value="manual">Manual Entry</SelectItem>
                          <SelectItem value="insurance">Insurance Portal</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex justify-end space-x-2">
                      <Button type="button" variant="outline" onClick={() => setShowAddPharmacy(false)}>
                        Cancel
                      </Button>
                      <Button type="submit" disabled={addPharmacyMutation.isPending}>
                        {addPharmacyMutation.isPending ? "Connecting..." : "Connect Pharmacy"}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>

              <Dialog open={showAddMedication} onOpenChange={setShowAddMedication}>
                <DialogTrigger asChild>
                  <Button className="bg-medical-blue hover:bg-blue-700">
                    <Plus className="mr-2 h-4 w-4" />
                    Add Medication
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-auto">
                  <DialogHeader>
                    <DialogTitle>Add New Medication</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleAddMedication} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="medicationName">Medication Name</Label>
                        <Input id="medicationName" name="medicationName" required />
                      </div>
                      <div>
                        <Label htmlFor="genericName">Generic Name</Label>
                        <Input id="genericName" name="genericName" />
                      </div>
                      <div>
                        <Label htmlFor="strength">Strength</Label>
                        <Input id="strength" name="strength" placeholder="e.g., 10mg" />
                      </div>
                      <div>
                        <Label htmlFor="dosageForm">Dosage Form</Label>
                        <Select name="dosageForm">
                          <SelectTrigger>
                            <SelectValue placeholder="Select form" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="tablet">Tablet</SelectItem>
                            <SelectItem value="capsule">Capsule</SelectItem>
                            <SelectItem value="liquid">Liquid</SelectItem>
                            <SelectItem value="injection">Injection</SelectItem>
                            <SelectItem value="topical">Topical</SelectItem>
                            <SelectItem value="inhaler">Inhaler</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="prescribedBy">Prescribed By</Label>
                        <Input id="prescribedBy" name="prescribedBy" />
                      </div>
                      <div>
                        <Label htmlFor="prescribedDate">Prescribed Date</Label>
                        <Input id="prescribedDate" name="prescribedDate" type="date" />
                      </div>
                      <div>
                        <Label htmlFor="quantity">Quantity</Label>
                        <Input id="quantity" name="quantity" type="number" />
                      </div>
                      <div>
                        <Label htmlFor="daysSupply">Days Supply</Label>
                        <Input id="daysSupply" name="daysSupply" type="number" />
                      </div>
                      <div>
                        <Label htmlFor="totalRefills">Total Refills</Label>
                        <Input id="totalRefills" name="totalRefills" type="number" />
                      </div>
                      <div>
                        <Label htmlFor="refillsRemaining">Refills Remaining</Label>
                        <Input id="refillsRemaining" name="refillsRemaining" type="number" />
                      </div>
                      <div>
                        <Label htmlFor="indication">Indication</Label>
                        <Input id="indication" name="indication" placeholder="What it treats" />
                      </div>
                      <div>
                        <Label htmlFor="status">Status</Label>
                        <Select name="status">
                          <SelectTrigger>
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="active">Active</SelectItem>
                            <SelectItem value="discontinued">Discontinued</SelectItem>
                            <SelectItem value="completed">Completed</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="instructions">Instructions</Label>
                      <Textarea id="instructions" name="instructions" placeholder="How to take this medication" />
                    </div>
                    <div className="flex items-center space-x-2">
                      <input type="checkbox" id="isControlled" name="isControlled" />
                      <Label htmlFor="isControlled">Controlled Substance</Label>
                    </div>
                    <div className="flex justify-end space-x-2">
                      <Button type="button" variant="outline" onClick={() => setShowAddMedication(false)}>
                        Cancel
                      </Button>
                      <Button type="submit" disabled={addMedicationMutation.isPending}>
                        {addMedicationMutation.isPending ? "Adding..." : "Add Medication"}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Connected Pharmacies */}
          <div className="lg:col-span-1">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Building2 className="mr-2 h-5 w-5" />
                  Connected Pharmacies
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {pharmacies.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-4">
                    No pharmacies connected yet
                  </p>
                ) : (
                  pharmacies.map((pharmacy: any) => (
                    <div key={pharmacy.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div>
                        <p className="font-medium">{pharmacy.pharmacyName}</p>
                        <p className="text-sm text-gray-500">{pharmacy.pharmacyChain}</p>
                        {pharmacy.lastSyncAt && (
                          <p className="text-xs text-gray-400">
                            Last sync: {new Date(pharmacy.lastSyncAt).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => syncPharmacyMutation.mutate(pharmacy.id)}
                        disabled={syncPharmacyMutation.isPending}
                      >
                        <RotateCcw className="h-3 w-3" />
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Medications List */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Pill className="mr-2 h-5 w-5" />
                  Current Medications
                </CardTitle>
              </CardHeader>
              <CardContent>
                {medications.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-8">
                    No medications added yet
                  </p>
                ) : (
                  <div className="space-y-4">
                    {medications.map((medication: any) => (
                      <div key={medication.id} className="border rounded-lg p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center space-x-2">
                              <h3 className="font-medium">{medication.medicationName}</h3>
                              {medication.strength && (
                                <Badge variant="secondary">{medication.strength}</Badge>
                              )}
                              {medication.isControlled && (
                                <Badge variant="destructive">Controlled</Badge>
                              )}
                              <Badge variant={medication.status === 'active' ? 'default' : 'secondary'}>
                                {medication.status}
                              </Badge>
                            </div>
                            {medication.genericName && (
                              <p className="text-sm text-gray-600 mt-1">
                                Generic: {medication.genericName}
                              </p>
                            )}
                            {medication.prescribedBy && (
                              <p className="text-sm text-gray-600">
                                Prescribed by: {medication.prescribedBy}
                              </p>
                            )}
                            {medication.instructions && (
                              <p className="text-sm text-gray-600 mt-2">
                                {medication.instructions}
                              </p>
                            )}
                            <div className="flex items-center space-x-4 mt-2 text-xs text-gray-500">
                              {medication.quantity && (
                                <span className="flex items-center">
                                  <Package className="mr-1 h-3 w-3" />
                                  Qty: {medication.quantity}
                                </span>
                              )}
                              {medication.daysSupply && (
                                <span className="flex items-center">
                                  <Calendar className="mr-1 h-3 w-3" />
                                  {medication.daysSupply} days
                                </span>
                              )}
                              {medication.refillsRemaining !== null && (
                                <span className="flex items-center">
                                  <Activity className="mr-1 h-3 w-3" />
                                  {medication.refillsRemaining} refills left
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Recent Fills */}
        {medicationFills.length > 0 && (
          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Clock className="mr-2 h-5 w-5" />
                Recent Pharmacy Fills
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {medicationFills.slice(0, 10).map((fill: any) => (
                  <div key={fill.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div className="flex-1">
                      <div className="flex items-center space-x-2">
                        <p className="font-medium">{fill.medicationName}</p>
                        {fill.isPartialFill && (
                          <Badge variant="outline">Partial Fill</Badge>
                        )}
                      </div>
                      <p className="text-sm text-gray-600">
                        {fill.pharmacyName} • Rx# {fill.rxNumber}
                      </p>
                      <p className="text-xs text-gray-500">
                        Filled: {new Date(fill.fillDate).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium">Qty: {fill.quantityFilled}</p>
                      {fill.copayAmount && (
                        <p className="text-xs text-gray-500">
                          Copay: ${fill.copayAmount}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}