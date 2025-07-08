import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { 
  Brain,
  Search,
  Microscope,
  TrendingUp,
  FileText,
  Calendar,
  User,
  AlertCircle,
  CheckCircle,
  Sparkles,
  Clock,
  Target,
  Activity,
  Beaker,
  BookOpen,
  ArrowLeft,
  Home,
  Send,
  Loader2,
  ChevronRight,
  Download,
  Share2
} from "lucide-react";

interface ResearchQuery {
  id: string;
  question: string;
  category: string;
  status: 'pending' | 'completed' | 'failed';
  createdAt: string;
  completedAt?: string;
  results?: ResearchResults;
}

interface ResearchResults {
  summary: string;
  findings: Array<{
    title: string;
    description: string;
    relevance: 'high' | 'medium' | 'low';
    evidence: string;
    recommendations?: string[];
  }>;
  riskAssessment?: {
    level: 'low' | 'medium' | 'high';
    factors: string[];
    score: number;
  };
  clinicalTrials?: Array<{
    title: string;
    phase: string;
    location: string;
    eligibility: string;
    url?: string;
  }>;
  personalizedInsights: Array<{
    insight: string;
    basedOn: string[];
    actionable: boolean;
  }>;
}

export default function MedicalResearch() {
  const { isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [researchQuery, setResearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("general");
  const [activeTab, setActiveTab] = useState("new-research");

  // Fetch research history
  const { data: researchHistory, isLoading: historyLoading } = useQuery({
    queryKey: ['/api/medical-research/history'],
    enabled: isAuthenticated,
  });

  // Fetch digital twin data for research context
  const { data: digitalTwin, isLoading: twinLoading } = useQuery({
    queryKey: ['/api/digital-twin'],
    enabled: isAuthenticated,
  });

  // Submit research query mutation
  const researchMutation = useMutation({
    mutationFn: async (queryData: { question: string; category: string }) => {
      return await apiRequest('/api/medical-research/query', {
        method: 'POST',
        body: JSON.stringify(queryData),
      });
    },
    onSuccess: () => {
      toast({
        title: "Research Started",
        description: "Your personalized medical research query is being processed.",
      });
      setResearchQuery("");
      queryClient.invalidateQueries({ queryKey: ['/api/medical-research/history'] });
      setActiveTab("history");
    },
    onError: (error) => {
      toast({
        title: "Research Failed",
        description: "Unable to start your research query. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleSubmitResearch = () => {
    if (!researchQuery.trim()) {
      toast({
        title: "Invalid Query",
        description: "Please enter a research question.",
        variant: "destructive",
      });
      return;
    }

    researchMutation.mutate({
      question: researchQuery,
      category: selectedCategory,
    });
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen w-full bg-gray-50 p-6">
        <div className="max-w-4xl mx-auto">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Brain className="w-6 h-6 text-blue-600" />
                Medical Research
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-gray-600">Please log in to access personalized medical research.</p>
            </CardContent>
          </Card>
        </div>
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
              <span className="text-gray-900">Medical Research</span>
            </div>
          </div>
        </div>

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">AI Medical Research</h1>
              <p className="text-gray-600">
                Personalized medical research using your digital twin as the patient model
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                AI-Powered
              </Badge>
              {digitalTwin && (
                <Badge variant="secondary" className="flex items-center gap-1">
                  <User className="w-3 h-3" />
                  Twin Active
                </Badge>
              )}
            </div>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="new-research">New Research</TabsTrigger>
            <TabsTrigger value="history">Research History</TabsTrigger>
            <TabsTrigger value="insights">AI Insights</TabsTrigger>
          </TabsList>

          {/* New Research Tab */}
          <TabsContent value="new-research" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Research Query Form */}
              <div className="lg:col-span-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Microscope className="w-5 h-5 text-purple-600" />
                      Start New Research
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div>
                      <Label htmlFor="category">Research Category</Label>
                      <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select research category" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="general">General Health</SelectItem>
                          <SelectItem value="diagnosis">Diagnosis Research</SelectItem>
                          <SelectItem value="treatment">Treatment Options</SelectItem>
                          <SelectItem value="prevention">Prevention Strategies</SelectItem>
                          <SelectItem value="risk-assessment">Risk Assessment</SelectItem>
                          <SelectItem value="clinical-trials">Clinical Trials</SelectItem>
                          <SelectItem value="drug-interactions">Drug Interactions</SelectItem>
                          <SelectItem value="lifestyle">Lifestyle Medicine</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label htmlFor="question">Research Question</Label>
                      <Textarea
                        id="question"
                        placeholder="Ask a specific medical research question based on your health profile..."
                        value={researchQuery}
                        onChange={(e) => setResearchQuery(e.target.value)}
                        className="min-h-[120px]"
                      />
                      <p className="text-sm text-gray-500 mt-2">
                        Examples: "What are the latest treatments for my condition?", "Am I eligible for any clinical trials?", "What preventive measures should I consider based on my risk factors?"
                      </p>
                    </div>

                    <Button 
                      onClick={handleSubmitResearch}
                      disabled={researchMutation.isPending || !researchQuery.trim()}
                      className="w-full flex items-center gap-2"
                    >
                      {researchMutation.isPending ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Processing Research...
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          Start Research
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              </div>

              {/* Digital Twin Context */}
              <div>
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Activity className="w-5 h-5 text-blue-600" />
                      Your Digital Twin
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {twinLoading ? (
                      <div className="text-center py-4">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                        <p className="text-sm text-gray-600">Loading health profile...</p>
                      </div>
                    ) : digitalTwin ? (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">Health Score</span>
                          <Badge variant={digitalTwin.healthScore > 80 ? "default" : digitalTwin.healthScore > 60 ? "secondary" : "destructive"}>
                            {digitalTwin.healthScore}%
                          </Badge>
                        </div>
                        <div className="text-sm text-gray-600">
                          <p>Active Metrics: {digitalTwin.metrics?.length || 0}</p>
                          <p>Risk Factors: {digitalTwin.predictions?.length || 0}</p>
                          <p>Last Updated: {digitalTwin.lastSync ? new Date(digitalTwin.lastSync).toLocaleDateString() : 'Never'}</p>
                        </div>
                        <Alert>
                          <AlertCircle className="h-4 w-4" />
                          <AlertDescription className="text-sm">
                            Research will be personalized based on your digital twin data including medical records, wearable metrics, and EHR data.
                          </AlertDescription>
                        </Alert>
                      </div>
                    ) : (
                      <Alert>
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription className="text-sm">
                          No digital twin found. Please visit the Digital Twin page to create your health model first.
                        </AlertDescription>
                      </Alert>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* Research History Tab */}
          <TabsContent value="history" className="space-y-6">
            {historyLoading ? (
              <Card>
                <CardContent className="py-8">
                  <div className="text-center">
                    <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-blue-600" />
                    <p className="text-gray-600">Loading research history...</p>
                  </div>
                </CardContent>
              </Card>
            ) : researchHistory && researchHistory.length > 0 ? (
              <div className="space-y-4">
                {researchHistory.map((query: ResearchQuery) => (
                  <Card key={query.id}>
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <Badge variant="outline">{query.category}</Badge>
                            <Badge variant={
                              query.status === 'completed' ? 'default' : 
                              query.status === 'pending' ? 'secondary' : 'destructive'
                            }>
                              {query.status}
                            </Badge>
                          </div>
                          <p className="text-sm font-medium">{query.question}</p>
                          <p className="text-xs text-gray-500 mt-1">
                            Started: {new Date(query.createdAt).toLocaleString()}
                            {query.completedAt && ` • Completed: ${new Date(query.completedAt).toLocaleString()}`}
                          </p>
                        </div>
                        {query.status === 'pending' && (
                          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                        )}
                      </div>
                    </CardHeader>
                    
                    {query.results && (
                      <CardContent>
                        <div className="space-y-4">
                          {/* Summary */}
                          <div>
                            <h4 className="text-sm font-medium mb-2">Research Summary</h4>
                            <p className="text-sm text-gray-700">{query.results.summary}</p>
                          </div>

                          {/* Key Findings */}
                          {query.results.findings && query.results.findings.length > 0 && (
                            <div>
                              <h4 className="text-sm font-medium mb-2">Key Findings</h4>
                              <div className="space-y-2">
                                {query.results.findings.slice(0, 2).map((finding, idx) => (
                                  <div key={idx} className="border-l-2 border-blue-200 pl-3">
                                    <div className="flex items-center gap-2 mb-1">
                                      <span className="text-sm font-medium">{finding.title}</span>
                                      <Badge variant="outline" size="sm">
                                        {finding.relevance}
                                      </Badge>
                                    </div>
                                    <p className="text-xs text-gray-600">{finding.description}</p>
                                  </div>
                                ))}
                                {query.results.findings.length > 2 && (
                                  <p className="text-xs text-gray-500">
                                    +{query.results.findings.length - 2} more findings
                                  </p>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Personalized Insights */}
                          {query.results.personalizedInsights && query.results.personalizedInsights.length > 0 && (
                            <div>
                              <h4 className="text-sm font-medium mb-2">Personalized Insights</h4>
                              <div className="space-y-1">
                                {query.results.personalizedInsights.slice(0, 2).map((insight, idx) => (
                                  <div key={idx} className="flex items-start gap-2">
                                    <Sparkles className="w-3 h-3 text-purple-500 mt-0.5 flex-shrink-0" />
                                    <p className="text-xs text-gray-700">{insight.insight}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="flex items-center gap-2 pt-2">
                            <Button variant="outline" size="sm">
                              <FileText className="w-3 h-3 mr-1" />
                              View Full Report
                            </Button>
                            <Button variant="outline" size="sm">
                              <Share2 className="w-3 h-3 mr-1" />
                              Share with Provider
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    )}
                  </Card>
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="py-8 text-center">
                  <BookOpen className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Research History</h3>
                  <p className="text-gray-600 mb-4">Start your first personalized medical research query.</p>
                  <Button onClick={() => setActiveTab("new-research")}>
                    Start Research
                  </Button>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* AI Insights Tab */}
          <TabsContent value="insights" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Research Suggestions */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Target className="w-4 h-4 text-orange-500" />
                    Suggested Research
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="p-3 bg-orange-50 rounded-lg">
                      <p className="text-sm font-medium text-orange-900">Preventive Screening</p>
                      <p className="text-xs text-orange-700 mt-1">Based on your age and risk factors</p>
                    </div>
                    <div className="p-3 bg-blue-50 rounded-lg">
                      <p className="text-sm font-medium text-blue-900">Treatment Advances</p>
                      <p className="text-xs text-blue-700 mt-1">Latest research for your conditions</p>
                    </div>
                    <div className="p-3 bg-green-50 rounded-lg">
                      <p className="text-sm font-medium text-green-900">Lifestyle Optimization</p>
                      <p className="text-xs text-green-700 mt-1">Personalized health improvements</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Research Stats */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <TrendingUp className="w-4 h-4 text-blue-500" />
                    Research Activity
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">Total Queries</span>
                      <span className="text-sm font-medium">{researchHistory?.length || 0}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">Completed</span>
                      <span className="text-sm font-medium">
                        {researchHistory?.filter((q: ResearchQuery) => q.status === 'completed').length || 0}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">This Month</span>
                      <span className="text-sm font-medium">
                        {researchHistory?.filter((q: ResearchQuery) => 
                          new Date(q.createdAt) > new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
                        ).length || 0}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Quick Actions */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Beaker className="w-4 h-4 text-purple-500" />
                    Quick Research
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="w-full justify-start text-xs"
                      onClick={() => {
                        setResearchQuery("What clinical trials am I eligible for based on my health profile?");
                        setSelectedCategory("clinical-trials");
                        setActiveTab("new-research");
                      }}
                    >
                      <ChevronRight className="w-3 h-3 mr-1" />
                      Find Clinical Trials
                    </Button>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="w-full justify-start text-xs"
                      onClick={() => {
                        setResearchQuery("What are the latest treatment options for my conditions?");
                        setSelectedCategory("treatment");
                        setActiveTab("new-research");
                      }}
                    >
                      <ChevronRight className="w-3 h-3 mr-1" />
                      Latest Treatments
                    </Button>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="w-full justify-start text-xs"
                      onClick={() => {
                        setResearchQuery("What drug interactions should I be aware of with my current medications?");
                        setSelectedCategory("drug-interactions");
                        setActiveTab("new-research");
                      }}
                    >
                      <ChevronRight className="w-3 h-3 mr-1" />
                      Drug Interactions
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}