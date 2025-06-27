import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import DemoGuide from "./demo-guide";
import { 
  Sparkles, 
  Play, 
  X, 
  Loader2,
  FileText,
  Brain,
  Share2,
  Shield,
  BookOpen
} from "lucide-react";

interface DemoBannerProps {
  user: any;
  hasRecords: boolean;
}

export default function DemoBanner({ user, hasRecords }: DemoBannerProps) {
  const { toast } = useToast();
  const [isDismissed, setIsDismissed] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const setupDemoMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/demo/setup");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/records"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/chat/history"] });
      toast({
        title: "Demo Ready!",
        description: "Sample medical records and data have been loaded. Explore all features now.",
      });
      setShowGuide(true);
    },
    onError: (error) => {
      toast({
        title: "Demo Setup Failed",
        description: error.message || "Failed to set up demo data",
        variant: "destructive",
      });
    },
  });

  const cleanupDemoMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("DELETE", "/api/demo/cleanup");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/records"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/chat/history"] });
      toast({
        title: "Demo Cleaned Up",
        description: "All demo data has been removed from your account.",
      });
    },
    onError: (error) => {
      toast({
        title: "Cleanup Failed",
        description: error.message || "Failed to cleanup demo data",
        variant: "destructive",
      });
    },
  });

  if (isDismissed || (hasRecords && !user?.isDemoUser)) {
    return null;
  }

  return (
    <Card className="mb-6 bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
      <CardContent className="pt-6">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center mb-2">
              <Sparkles className="text-blue-600 mr-2 h-5 w-5" />
              <h3 className="text-lg font-semibold text-gray-900">
                {user?.isDemoUser ? "Demo Mode Active" : "Try NestaWallet Demo"}
              </h3>
              {user?.isDemoUser && (
                <Badge variant="secondary" className="ml-2 bg-blue-100 text-blue-800">
                  Demo Account
                </Badge>
              )}
            </div>
            
            {user?.isDemoUser ? (
              <div className="space-y-3">
                <p className="text-sm text-gray-600">
                  You're using demo data to explore NestaWallet features. This includes sample medical records, 
                  lab results, prescriptions, and AI chat history.
                </p>
                <div className="flex items-center space-x-4 text-xs text-gray-500">
                  <span className="flex items-center">
                    <FileText className="mr-1 h-3 w-3" />
                    5 Sample Records
                  </span>
                  <span className="flex items-center">
                    <Brain className="mr-1 h-3 w-3" />
                    AI Chat History
                  </span>
                  <span className="flex items-center">
                    <Shield className="mr-1 h-3 w-3" />
                    Full Feature Access
                  </span>
                </div>
                <div className="flex space-x-2">
                  <Button
                    onClick={() => setShowGuide(true)}
                    variant="outline"
                    size="sm"
                    className="text-blue-600 border-blue-200 hover:bg-blue-50"
                  >
                    <BookOpen className="mr-2 h-3 w-3" />
                    Show Guide
                  </Button>
                  <Button
                    onClick={() => cleanupDemoMutation.mutate()}
                    variant="outline"
                    size="sm"
                    disabled={cleanupDemoMutation.isPending}
                    className="text-red-600 border-red-200 hover:bg-red-50"
                  >
                    {cleanupDemoMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                        Cleaning up...
                      </>
                    ) : (
                      "Exit Demo Mode"
                    )}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-gray-600">
                  Experience all NestaWallet features with realistic sample data. Get instant access to:
                </p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="flex items-center text-gray-600">
                    <FileText className="mr-2 h-3 w-3 text-blue-600" />
                    Medical Records
                  </div>
                  <div className="flex items-center text-gray-600">
                    <Brain className="mr-2 h-3 w-3 text-blue-600" />
                    AI Assistant
                  </div>
                  <div className="flex items-center text-gray-600">
                    <Share2 className="mr-2 h-3 w-3 text-blue-600" />
                    Secure Sharing
                  </div>
                  <div className="flex items-center text-gray-600">
                    <Shield className="mr-2 h-3 w-3 text-blue-600" />
                    Provider Portal
                  </div>
                </div>
                <Button
                  onClick={() => setupDemoMutation.mutate()}
                  className="bg-blue-600 hover:bg-blue-700"
                  disabled={setupDemoMutation.isPending}
                >
                  {setupDemoMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Setting up demo...
                    </>
                  ) : (
                    <>
                      <Play className="mr-2 h-4 w-4" />
                      Start Interactive Demo
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>
          
          {!user?.isDemoUser && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsDismissed(true)}
              className="text-gray-400 hover:text-gray-600"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        <DemoGuide 
          isVisible={showGuide} 
          onClose={() => setShowGuide(false)} 
        />
      </CardContent>
    </Card>
  );
}