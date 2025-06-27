import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  BookOpen, 
  CheckCircle, 
  ArrowRight, 
  Upload,
  MessageCircle,
  Share2,
  Shield,
  X
} from "lucide-react";

interface DemoGuideProps {
  isVisible: boolean;
  onClose: () => void;
  currentStep?: number;
}

export default function DemoGuide({ isVisible, onClose, currentStep = 0 }: DemoGuideProps) {
  const [activeStep, setActiveStep] = useState(currentStep);

  const demoSteps = [
    {
      title: "Welcome to NestaWallet Demo",
      description: "Experience the complete medical records platform with sample data.",
      icon: BookOpen,
      actions: ["Explore the dashboard with 5 sample medical records", "View AI-generated summaries and insights"]
    },
    {
      title: "AI Assistant",
      description: "Ask intelligent questions about your medical data.",
      icon: MessageCircle,
      actions: ["Try asking 'What medications am I taking?'", "Use quick query buttons for common questions", "Chat with AI about your health records"]
    },
    {
      title: "Secure Sharing",
      description: "Share records with healthcare providers securely.",
      icon: Share2,
      actions: ["Generate access codes for providers", "Set expiration dates for shared access", "Track who accessed your records"]
    },
    {
      title: "Provider Portal",
      description: "Experience the healthcare provider view.",
      icon: Shield,
      actions: ["Use access code: DEMO01", "License: MD123456", "Facility: Demo Medical Center", "View AI analysis tools for providers"]
    }
  ];

  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <Card className="max-w-2xl w-full max-h-[90vh] overflow-auto">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <BookOpen className="mr-2 h-5 w-5 text-blue-600" />
              <CardTitle>Interactive Demo Guide</CardTitle>
            </div>
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Progress Indicator */}
          <div className="flex items-center justify-between mb-6">
            {demoSteps.map((_, index) => (
              <div key={index} className="flex items-center">
                <div 
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                    index <= activeStep 
                      ? 'bg-blue-600 text-white' 
                      : 'bg-gray-200 text-gray-600'
                  }`}
                >
                  {index < activeStep ? (
                    <CheckCircle className="h-4 w-4" />
                  ) : (
                    index + 1
                  )}
                </div>
                {index < demoSteps.length - 1 && (
                  <div className={`w-16 h-1 mx-2 ${index < activeStep ? 'bg-blue-600' : 'bg-gray-200'}`} />
                )}
              </div>
            ))}
          </div>

          {/* Current Step Content */}
          <div className="text-center space-y-4">
            <div className="flex justify-center">
              {(() => {
                const IconComponent = demoSteps[activeStep].icon;
                return <IconComponent className="h-12 w-12 text-blue-600" />;
              })()}
            </div>
            <h3 className="text-xl font-semibold">{demoSteps[activeStep].title}</h3>
            <p className="text-gray-600">{demoSteps[activeStep].description}</p>
          </div>

          {/* Action Items */}
          <div className="space-y-3">
            <h4 className="font-medium text-gray-900">Try these features:</h4>
            <div className="space-y-2">
              {demoSteps[activeStep].actions.map((action, index) => (
                <div key={index} className="flex items-center text-sm text-gray-700">
                  <ArrowRight className="mr-2 h-3 w-3 text-blue-600" />
                  {action}
                </div>
              ))}
            </div>
          </div>

          {/* Demo Credentials for Provider Portal */}
          {activeStep === 3 && (
            <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
              <h5 className="font-medium text-blue-900 mb-2">Demo Credentials:</h5>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                <div>
                  <span className="font-medium">Access Code:</span>
                  <div className="font-mono bg-white px-2 py-1 rounded mt-1">DEMO01</div>
                </div>
                <div>
                  <span className="font-medium">License #:</span>
                  <div className="font-mono bg-white px-2 py-1 rounded mt-1">MD123456</div>
                </div>
                <div>
                  <span className="font-medium">Facility:</span>
                  <div className="bg-white px-2 py-1 rounded mt-1">Demo Medical Center</div>
                </div>
              </div>
            </div>
          )}

          {/* Navigation Buttons */}
          <div className="flex justify-between pt-6">
            <Button 
              variant="outline" 
              onClick={() => setActiveStep(Math.max(0, activeStep - 1))}
              disabled={activeStep === 0}
            >
              Previous
            </Button>
            <Badge variant="secondary">
              Step {activeStep + 1} of {demoSteps.length}
            </Badge>
            {activeStep < demoSteps.length - 1 ? (
              <Button onClick={() => setActiveStep(activeStep + 1)}>
                Next
              </Button>
            ) : (
              <Button onClick={onClose} className="bg-green-600 hover:bg-green-700">
                Start Exploring
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}