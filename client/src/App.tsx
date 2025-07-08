import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import Landing from "@/pages/landing";
import Dashboard from "@/pages/dashboard";
import Records from "@/pages/records";
import Medications from "@/pages/medications";
import Discharge from "@/pages/discharge";
import DigitalTwin from "@/pages/digital-twin";
import EhrIntegration from "@/pages/ehr-integration";
import Wearables from "@/pages/wearables";
import MedicalResearch from "@/pages/medical-research";
import ProviderPortal from "@/pages/provider-portal";
import NotFound from "@/pages/not-found";

function Router() {
  const { isAuthenticated, isLoading } = useAuth();

  return (
    <Switch>
      {isLoading || !isAuthenticated ? (
        <Route path="/" component={Landing} />
      ) : (
        <>
          <Route path="/" component={Dashboard} />
          <Route path="/records" component={Records} />
          <Route path="/records/:id" component={Records} />
          <Route path="/medications" component={Medications} />
          <Route path="/discharge" component={Discharge} />
          <Route path="/digital-twin" component={DigitalTwin} />
          <Route path="/ehr-integration" component={EhrIntegration} />
          <Route path="/wearables" component={Wearables} />
          <Route path="/medical-research" component={MedicalResearch} />
          <Route path="/provider" component={ProviderPortal} />
        </>
      )}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Router />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
