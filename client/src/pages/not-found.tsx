import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertCircle, Home } from "lucide-react";
import { Link } from "wouter";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gray-50">
      <Card className="w-full max-w-md mx-4">
        <CardContent className="pt-6">
          <div className="flex mb-4 gap-2">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <h1 className="text-2xl font-bold text-gray-900">404 Page Not Found</h1>
          </div>

          <p className="mt-4 text-sm text-gray-600">
            The page or patient record you're looking for doesn't exist or may have been moved.
          </p>
          
          <div className="mt-6 space-y-2">
            <p className="text-sm font-medium text-gray-700">Try these options:</p>
            <ul className="text-sm text-gray-600 space-y-1 ml-4">
              <li>• Check if you have the correct access code</li>
              <li>• Verify your credentials and permissions</li>
              <li>• Return to the main dashboard</li>
              <li>• Contact support if the issue persists</li>
            </ul>
          </div>

          <div className="mt-6 pt-4 border-t">
            <Link href="/">
              <Button className="w-full">
                <Home className="w-4 h-4 mr-2" />
                Return to Dashboard
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
