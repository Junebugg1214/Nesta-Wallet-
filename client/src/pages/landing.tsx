import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Shield, FileText, Brain, Share2, Lock, Award } from "lucide-react";

export default function Landing() {
  const handleLogin = () => {
    window.location.href = "/api/login";
  };

  return (
    <div className="min-h-screen bg-trust-gray">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <Shield className="text-medical-blue text-2xl mr-3" />
              <span className="text-xl font-bold text-gray-900">NestaWallet</span>
              <span className="ml-2 text-xs bg-healthcare-green text-white px-2 py-1 rounded-full">
                HIPAA Compliant
              </span>
            </div>
            <Button onClick={handleLogin} className="bg-medical-blue hover:bg-blue-700">
              Sign In
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center">
          <h1 className="text-4xl md:text-6xl font-bold text-gray-900 mb-6">
            Your Health Records,
            <br />
            <span className="text-medical-blue">Your Control</span>
          </h1>
          <p className="text-xl text-gray-600 mb-8 max-w-3xl mx-auto">
            NestaWallet is a secure platform that gives you complete control over your medical records. 
            Upload, organize, and share your health data with AI assistance and cryptographic security.
          </p>
          
          {/* Security Badge */}
          <div className="inline-flex items-center bg-healthcare-green bg-opacity-10 border border-healthcare-green border-opacity-20 rounded-lg px-6 py-3 mb-8">
            <Lock className="text-healthcare-green mr-3" />
            <div className="text-left">
              <p className="text-sm font-medium text-gray-900">Bank-grade encryption</p>
              <p className="text-xs text-gray-600">256-bit AES encryption • HIPAA compliant</p>
            </div>
          </div>

          <Button 
            onClick={handleLogin} 
            size="lg" 
            className="bg-medical-blue hover:bg-blue-700 text-lg px-8 py-4"
          >
            Get Started - It's Free
          </Button>
        </div>

        {/* Features Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mt-16">
          <Card className="text-center">
            <CardContent className="pt-6">
              <FileText className="mx-auto h-12 w-12 text-medical-blue mb-4" />
              <h3 className="font-semibold text-gray-900 mb-2">Upload & Organize</h3>
              <p className="text-sm text-gray-600">
                Upload medical records from any EHR/EMR system and organize them securely
              </p>
            </CardContent>
          </Card>

          <Card className="text-center">
            <CardContent className="pt-6">
              <Brain className="mx-auto h-12 w-12 text-medical-blue mb-4" />
              <h3 className="font-semibold text-gray-900 mb-2">AI Assistant</h3>
              <p className="text-sm text-gray-600">
                Ask questions about your health records and get intelligent insights
              </p>
            </CardContent>
          </Card>

          <Card className="text-center">
            <CardContent className="pt-6">
              <Share2 className="mx-auto h-12 w-12 text-medical-blue mb-4" />
              <h3 className="font-semibold text-gray-900 mb-2">Secure Sharing</h3>
              <p className="text-sm text-gray-600">
                Share your records with healthcare providers with time-limited access
              </p>
            </CardContent>
          </Card>

          <Card className="text-center">
            <CardContent className="pt-6">
              <Award className="mx-auto h-12 w-12 text-medical-blue mb-4" />
              <h3 className="font-semibold text-gray-900 mb-2">Full Ownership</h3>
              <p className="text-sm text-gray-600">
                You own and control your data, not hospitals or clinics
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Security Features */}
        <div className="mt-16 bg-white rounded-xl shadow-lg p-8">
          <h2 className="text-2xl font-bold text-gray-900 text-center mb-8">
            Enterprise-Grade Security
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="text-center">
              <div className="w-16 h-16 bg-healthcare-green bg-opacity-10 rounded-full flex items-center justify-center mx-auto mb-4">
                <Shield className="text-healthcare-green h-8 w-8" />
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">End-to-End Encryption</h3>
              <p className="text-sm text-gray-600">
                Your data is encrypted both in transit and at rest with military-grade encryption
              </p>
            </div>
            
            <div className="text-center">
              <div className="w-16 h-16 bg-medical-blue bg-opacity-10 rounded-full flex items-center justify-center mx-auto mb-4">
                <Award className="text-medical-blue h-8 w-8" />
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">HIPAA Compliant</h3>
              <p className="text-sm text-gray-600">
                Built with healthcare compliance in mind, meeting all HIPAA requirements
              </p>
            </div>
            
            <div className="text-center">
              <div className="w-16 h-16 bg-alert-orange bg-opacity-10 rounded-full flex items-center justify-center mx-auto mb-4">
                <Lock className="text-alert-orange h-8 w-8" />
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">Zero-Knowledge</h3>
              <p className="text-sm text-gray-600">
                Even we can't access your medical data - you hold the only keys
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
