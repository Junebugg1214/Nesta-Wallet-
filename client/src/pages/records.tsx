import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/authUtils";
import { apiRequest, queryClient } from "@/lib/queryClient";
import Navbar from "@/components/navbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  Upload, 
  Search, 
  Filter,
  Eye,
  Share2,
  Trash2,
  Download,
  Calendar
} from "lucide-react";
import UploadModal from "@/components/upload-modal";

export default function Records() {
  const { toast } = useToast();
  const { isAuthenticated, isLoading } = useAuth();
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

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

  const { data: records, isLoading: recordsLoading } = useQuery({
    queryKey: ["/api/records"],
    enabled: isAuthenticated,
  });

  const deleteMutation = useMutation({
    mutationFn: async (recordId: number) => {
      await apiRequest("DELETE", `/api/records/${recordId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/records"] });
      toast({
        title: "Success",
        description: "Record deleted successfully",
      });
    },
    onError: (error) => {
      if (isUnauthorizedError(error)) {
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
      toast({
        title: "Error",
        description: "Failed to delete record",
        variant: "destructive",
      });
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-trust-gray flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-medical-blue mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  const getRecordIcon = (category: string) => {
    switch (category) {
      case 'lab-results':
        return '🧪';
      case 'imaging':
        return '🔬';
      case 'prescriptions':
        return '💊';
      case 'consultation-notes':
        return '📋';
      case 'insurance':
        return '📄';
      default:
        return '📄';
    }
  };

  const getCategoryLabel = (category: string) => {
    switch (category) {
      case 'lab-results':
        return 'Lab Results';
      case 'imaging':
        return 'Imaging Reports';
      case 'prescriptions':
        return 'Prescriptions';
      case 'consultation-notes':
        return 'Consultation Notes';
      case 'insurance':
        return 'Insurance Documents';
      default:
        return 'Other';
    }
  };

  const filteredRecords = records?.filter((record: any) => {
    const matchesSearch = record.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         record.provider?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = categoryFilter === "all" || record.category === categoryFilter;
    return matchesSearch && matchesCategory;
  }) || [];

  const handleDelete = (recordId: number) => {
    if (confirm("Are you sure you want to delete this record? This action cannot be undone.")) {
      deleteMutation.mutate(recordId);
    }
  };

  return (
    <div className="min-h-screen bg-trust-gray">
      <Navbar />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="md:flex md:items-center md:justify-between">
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-bold leading-7 text-gray-900 sm:text-3xl sm:truncate">
                Medical Records
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Manage and organize your health documents
              </p>
            </div>
            <div className="mt-4 flex md:mt-0 md:ml-4">
              <Button 
                onClick={() => setUploadModalOpen(true)}
                className="bg-medical-blue hover:bg-blue-700"
              >
                <Upload className="mr-2 h-4 w-4" />
                Upload Record
              </Button>
            </div>
          </div>
        </div>

        {/* Filters */}
        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                  <Input
                    placeholder="Search records by title or provider..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              <div className="w-full md:w-48">
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger>
                    <Filter className="mr-2 h-4 w-4" />
                    <SelectValue placeholder="Filter by category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    <SelectItem value="lab-results">Lab Results</SelectItem>
                    <SelectItem value="imaging">Imaging Reports</SelectItem>
                    <SelectItem value="prescriptions">Prescriptions</SelectItem>
                    <SelectItem value="consultation-notes">Consultation Notes</SelectItem>
                    <SelectItem value="insurance">Insurance Documents</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Records Grid */}
        {recordsLoading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-medical-blue mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading records...</p>
          </div>
        ) : filteredRecords.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredRecords.map((record: any) => (
              <Card key={record.id} className="hover:shadow-lg transition-shadow">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center">
                      <span className="text-2xl mr-3">{getRecordIcon(record.category)}</span>
                      <div>
                        <CardTitle className="text-lg">{record.title}</CardTitle>
                        <p className="text-sm text-gray-500">{getCategoryLabel(record.category)}</p>
                      </div>
                    </div>
                    <Badge 
                      variant={record.status === 'verified' ? 'default' : 'secondary'}
                      className={record.status === 'verified' ? 'bg-healthcare-green' : ''}
                    >
                      {record.status === 'verified' ? 'Verified' : 'Processing'}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {record.provider && (
                    <div className="flex items-center text-sm text-gray-600">
                      <span className="font-medium">Provider:</span>
                      <span className="ml-2">{record.provider}</span>
                    </div>
                  )}
                  
                  {record.recordDate && (
                    <div className="flex items-center text-sm text-gray-600">
                      <Calendar className="mr-2 h-4 w-4" />
                      <span>{new Date(record.recordDate).toLocaleDateString()}</span>
                    </div>
                  )}

                  <div className="flex items-center text-sm text-gray-600">
                    <span>Uploaded: {new Date(record.createdAt).toLocaleDateString()}</span>
                  </div>

                  {record.aiSummary && (
                    <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                      <p className="text-xs text-gray-600 font-medium mb-1">AI Summary:</p>
                      <p className="text-xs text-gray-700 line-clamp-3">{record.aiSummary}</p>
                    </div>
                  )}

                  <div className="flex justify-between pt-3 border-t">
                    <div className="flex space-x-2">
                      <Button variant="ghost" size="sm">
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm">
                        <Download className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm">
                        <Share2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <Button 
                      variant="ghost" 
                      size="sm"
                      onClick={() => handleDelete(record.id)}
                      className="text-red-600 hover:text-red-800"
                      disabled={deleteMutation.isPending}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <div className="w-24 h-24 mx-auto mb-4 text-6xl">📄</div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              {searchTerm || categoryFilter !== "all" ? "No matching records" : "No records found"}
            </h3>
            <p className="text-gray-500 mb-6">
              {searchTerm || categoryFilter !== "all" 
                ? "Try adjusting your search or filter criteria" 
                : "Upload your first medical record to get started"}
            </p>
            {(!searchTerm && categoryFilter === "all") && (
              <Button 
                onClick={() => setUploadModalOpen(true)}
                className="bg-medical-blue hover:bg-blue-700"
              >
                <Upload className="mr-2 h-4 w-4" />
                Upload Your First Record
              </Button>
            )}
          </div>
        )}
      </div>

      <UploadModal open={uploadModalOpen} onOpenChange={setUploadModalOpen} />
    </div>
  );
}
