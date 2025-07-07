import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Link } from "wouter";
import { 
  User, 
  Heart, 
  Brain, 
  Activity, 
  TrendingUp, 
  AlertTriangle, 
  CheckCircle, 
  RefreshCw,
  Zap,
  BarChart3,
  Calendar,
  Target,
  ArrowLeft,
  Home
} from "lucide-react";

interface HealthMetric {
  id: string;
  name: string;
  value: number;
  unit: string;
  range: { min: number; max: number };
  trend: "improving" | "stable" | "declining";
  lastUpdated: string;
}

interface HealthPrediction {
  condition: string;
  riskLevel: "low" | "medium" | "high";
  probability: number;
  timeframe: string;
  factors: string[];
  recommendations: string[];
}

interface DigitalTwinData {
  id: string;
  lastSync: string;
  healthScore: number;
  metrics: HealthMetric[];
  predictions: HealthPrediction[];
  insights: string[];
  recommendations: string[];
}

export default function DigitalTwin() {
  const { toast } = useToast();
  const [selectedMetric, setSelectedMetric] = useState<string | null>(null);

  const { data: digitalTwin, isLoading, error } = useQuery<DigitalTwinData>({
    queryKey: ["/api/digital-twin"],
    retry: false,
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/digital-twin/sync");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/digital-twin"] });
      toast({
        title: "Digital Twin Updated",
        description: "Your health model has been synchronized with latest data",
      });
    },
    onError: (error) => {
      toast({
        title: "Sync Failed",
        description: error.message || "Failed to update digital twin",
        variant: "destructive",
      });
    },
  });

  const getRiskColor = (level: string) => {
    switch (level) {
      case "low": return "text-green-600 bg-green-50";
      case "medium": return "text-yellow-600 bg-yellow-50";
      case "high": return "text-red-600 bg-red-50";
      default: return "text-gray-600 bg-gray-50";
    }
  };

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case "improving": return <TrendingUp className="w-4 h-4 text-green-600" />;
      case "declining": return <AlertTriangle className="w-4 h-4 text-red-600" />;
      default: return <Activity className="w-4 h-4 text-blue-600" />;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-blue-600" />
          <p className="text-gray-600">Generating your digital twin...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center">
        <Card className="w-full max-w-md mx-4">
          <CardContent className="pt-6 text-center">
            <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">Unable to Load Digital Twin</h3>
            <p className="text-gray-600 mb-4">
              We couldn't generate your health model. Please ensure you have uploaded medical records.
            </p>
            <Button onClick={() => window.location.href = "/"}>
              Return to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Navigation */}
        <div className="mb-6">
          <div className="flex items-center gap-4">
            <Link href="/">
              <Button variant="ghost" className="flex items-center gap-2">
                <ArrowLeft className="w-4 h-4" />
                Back to Dashboard
              </Button>
            </Link>
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Link href="/" className="hover:text-gray-700">
                <Home className="w-4 h-4" />
              </Link>
              <span>/</span>
              <span className="text-gray-900">Digital Twin</span>
            </div>
          </div>
        </div>

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Digital Twin</h1>
              <p className="text-gray-600">
                AI-powered virtual representation of your health
              </p>
            </div>
            <Button 
              onClick={() => syncMutation.mutate()}
              disabled={syncMutation.isPending}
              className="flex items-center gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
              Sync Data
            </Button>
          </div>
          
          {digitalTwin && (
            <div className="flex items-center gap-4 mt-4 text-sm text-gray-500">
              <span>Last updated: {new Date(digitalTwin.lastSync).toLocaleString()}</span>
              <Separator orientation="vertical" className="h-4" />
              <span>Twin ID: {digitalTwin.id}</span>
            </div>
          )}
        </div>

        {digitalTwin && (
          <Tabs defaultValue="overview" className="space-y-6">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="metrics">Health Metrics</TabsTrigger>
              <TabsTrigger value="predictions">Risk Analysis</TabsTrigger>
              <TabsTrigger value="insights">AI Insights</TabsTrigger>
            </TabsList>

            {/* Overview Tab */}
            <TabsContent value="overview" className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Health Score */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Heart className="w-5 h-5 text-red-500" />
                      Health Score
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-center">
                      <div className="text-4xl font-bold text-gray-900 mb-2">
                        {digitalTwin.healthScore}
                      </div>
                      <div className="text-sm text-gray-600 mb-4">out of 100</div>
                      <Progress value={digitalTwin.healthScore} className="h-2" />
                    </div>
                  </CardContent>
                </Card>

                {/* Key Metrics Summary */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <BarChart3 className="w-5 h-5 text-blue-500" />
                      Key Metrics
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {digitalTwin.metrics.slice(0, 3).map((metric) => (
                        <div key={metric.id} className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">{metric.name}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">
                              {metric.value} {metric.unit}
                            </span>
                            {getTrendIcon(metric.trend)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Risk Overview */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Target className="w-5 h-5 text-orange-500" />
                      Risk Overview
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {digitalTwin.predictions.slice(0, 2).map((prediction, index) => (
                        <div key={index} className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">{prediction.condition}</span>
                          <Badge className={getRiskColor(prediction.riskLevel)}>
                            {prediction.riskLevel}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Recent Insights */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Brain className="w-5 h-5 text-purple-500" />
                    Recent AI Insights
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {digitalTwin.insights.slice(0, 3).map((insight, index) => (
                      <div key={index} className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg">
                        <Zap className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                        <p className="text-sm text-gray-700">{insight}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Health Metrics Tab */}
            <TabsContent value="metrics" className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {digitalTwin.metrics.map((metric) => (
                  <Card key={metric.id} className="cursor-pointer hover:shadow-md transition-shadow"
                        onClick={() => setSelectedMetric(metric.id)}>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-lg flex items-center justify-between">
                        <span>{metric.name}</span>
                        {getTrendIcon(metric.trend)}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-end justify-between mb-4">
                        <div>
                          <div className="text-2xl font-bold text-gray-900">
                            {metric.value} {metric.unit}
                          </div>
                          <div className="text-sm text-gray-500">
                            Normal: {metric.range.min}-{metric.range.max} {metric.unit}
                          </div>
                        </div>
                      </div>
                      <Progress 
                        value={((metric.value - metric.range.min) / (metric.range.max - metric.range.min)) * 100} 
                        className="h-2" 
                      />
                      <div className="text-xs text-gray-500 mt-2">
                        Last updated: {new Date(metric.lastUpdated).toLocaleDateString()}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>

            {/* Risk Predictions Tab */}
            <TabsContent value="predictions" className="space-y-6">
              <div className="space-y-4">
                {digitalTwin.predictions.map((prediction, index) => (
                  <Card key={index}>
                    <CardHeader>
                      <CardTitle className="flex items-center justify-between">
                        <span>{prediction.condition}</span>
                        <Badge className={getRiskColor(prediction.riskLevel)}>
                          {prediction.riskLevel} risk
                        </Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        <div className="flex items-center gap-4">
                          <div className="text-sm">
                            <span className="text-gray-600">Probability: </span>
                            <span className="font-medium">{prediction.probability}%</span>
                          </div>
                          <div className="text-sm">
                            <span className="text-gray-600">Timeframe: </span>
                            <span className="font-medium">{prediction.timeframe}</span>
                          </div>
                        </div>
                        
                        <div>
                          <h4 className="text-sm font-medium text-gray-900 mb-2">Risk Factors:</h4>
                          <div className="flex flex-wrap gap-2">
                            {prediction.factors.map((factor, idx) => (
                              <Badge key={idx} variant="outline" className="text-xs">
                                {factor}
                              </Badge>
                            ))}
                          </div>
                        </div>

                        <div>
                          <h4 className="text-sm font-medium text-gray-900 mb-2">Recommendations:</h4>
                          <ul className="space-y-1">
                            {prediction.recommendations.map((rec, idx) => (
                              <li key={idx} className="text-sm text-gray-600 flex items-start gap-2">
                                <CheckCircle className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" />
                                {rec}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>

            {/* AI Insights Tab */}
            <TabsContent value="insights" className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Insights */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Brain className="w-5 h-5 text-purple-500" />
                      AI-Generated Insights
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-96">
                      <div className="space-y-4">
                        {digitalTwin.insights.map((insight, index) => (
                          <div key={index} className="p-3 bg-purple-50 rounded-lg">
                            <p className="text-sm text-gray-700">{insight}</p>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>

                {/* Recommendations */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Target className="w-5 h-5 text-green-500" />
                      Personalized Recommendations
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-96">
                      <div className="space-y-4">
                        {digitalTwin.recommendations.map((recommendation, index) => (
                          <div key={index} className="flex items-start gap-3 p-3 bg-green-50 rounded-lg">
                            <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
                            <p className="text-sm text-gray-700">{recommendation}</p>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
}