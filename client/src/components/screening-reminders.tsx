import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar, AlertCircle, Clock, CheckCircle } from "lucide-react";

interface ScreeningTest {
  test: string;
  reason: string;
  lastDone?: string;
  frequency: string;
}

interface UpcomingTest {
  test: string;
  dueDate: string;
  reason: string;
}

interface ScreeningReminders {
  dueNow: ScreeningTest[];
  upcoming: UpcomingTest[];
}

export default function ScreeningReminders() {
  const { data: reminders, isLoading, error } = useQuery<ScreeningReminders>({
    queryKey: ["/api/screening-reminders"],
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Calendar className="h-5 w-5" />
            <span>Health Screening Reminders</span>
          </CardTitle>
          <CardDescription>
            Loading personalized screening recommendations...
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                <div className="h-3 bg-gray-100 rounded w-1/2"></div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error || !reminders) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Calendar className="h-5 w-5" />
            <span>Health Screening Reminders</span>
          </CardTitle>
          <CardDescription>
            Unable to generate screening recommendations at this time.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const totalReminders = reminders.dueNow.length + reminders.upcoming.length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <Calendar className="h-5 w-5" />
          <span>Health Screening Reminders</span>
          {totalReminders > 0 && (
            <Badge variant="secondary">{totalReminders}</Badge>
          )}
        </CardTitle>
        <CardDescription>
          AI-powered recommendations based on your age and health history
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Due Now Section */}
        {reminders.dueNow.length > 0 && (
          <div>
            <div className="flex items-center space-x-2 mb-3">
              <AlertCircle className="h-4 w-4 text-red-600" />
              <h3 className="font-semibold text-red-600">Due Now</h3>
            </div>
            <div className="space-y-3">
              {reminders.dueNow.map((test, index) => (
                <div key={index} className="border border-red-200 rounded-lg p-4 bg-red-50">
                  <div className="flex justify-between items-start mb-2">
                    <h4 className="font-medium text-gray-900">{test.test}</h4>
                    <Badge variant="destructive" className="text-xs">
                      Due Now
                    </Badge>
                  </div>
                  <p className="text-sm text-gray-600 mb-2">{test.reason}</p>
                  <div className="flex justify-between items-center text-xs text-gray-500">
                    <span>Frequency: {test.frequency}</span>
                    {test.lastDone && (
                      <span>Last done: {test.lastDone}</span>
                    )}
                  </div>
                  <Button size="sm" className="mt-3 w-full">
                    Schedule Appointment
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Upcoming Section */}
        {reminders.upcoming.length > 0 && (
          <div>
            <div className="flex items-center space-x-2 mb-3">
              <Clock className="h-4 w-4 text-blue-600" />
              <h3 className="font-semibold text-blue-600">Upcoming</h3>
            </div>
            <div className="space-y-3">
              {reminders.upcoming.map((test, index) => (
                <div key={index} className="border border-blue-200 rounded-lg p-4 bg-blue-50">
                  <div className="flex justify-between items-start mb-2">
                    <h4 className="font-medium text-gray-900">{test.test}</h4>
                    <Badge variant="outline" className="text-xs border-blue-300 text-blue-700">
                      {test.dueDate}
                    </Badge>
                  </div>
                  <p className="text-sm text-gray-600">{test.reason}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* No reminders */}
        {totalReminders === 0 && (
          <div className="text-center py-8">
            <CheckCircle className="h-12 w-12 text-green-600 mx-auto mb-3" />
            <h3 className="font-medium text-gray-900 mb-2">All Caught Up!</h3>
            <p className="text-sm text-gray-600">
              Based on your age and health records, you're up to date with recommended screenings.
            </p>
          </div>
        )}

        <div className="text-xs text-gray-500 pt-4 border-t">
          <p>
            * Recommendations based on current medical guidelines (USPSTF, ACS, etc.).
            Always consult with your healthcare provider for personalized advice.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}