import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Shield, Lock, ChevronDown, User, Settings, LogOut, Brain } from "lucide-react";

export default function Navbar() {
  const { user } = useAuth();
  const [location] = useLocation();

  const handleLogout = () => {
    window.location.href = "/api/logout";
  };

  const isActive = (path: string) => {
    return location === path;
  };

  return (
    <header className="bg-white shadow-sm border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo */}
          <div className="flex items-center">
            <Link href="/">
              <div className="flex-shrink-0 flex items-center cursor-pointer">
                <Shield className="text-medical-blue text-2xl mr-3" />
                <span className="text-xl font-bold text-gray-900">NestaWallet</span>
                <Badge className="ml-2 text-xs bg-healthcare-green text-white">
                  HIPAA Compliant
                </Badge>
              </div>
            </Link>
          </div>

          {/* Navigation */}
          <nav className="hidden md:flex space-x-8">
            <Link href="/">
              <span 
                className={`px-1 pb-4 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                  isActive("/") 
                    ? "text-medical-blue border-medical-blue" 
                    : "text-gray-500 hover:text-gray-700 border-transparent"
                }`}
              >
                Dashboard
              </span>
            </Link>
            <Link href="/records">
              <span 
                className={`px-1 pb-4 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                  isActive("/records") 
                    ? "text-medical-blue border-medical-blue" 
                    : "text-gray-500 hover:text-gray-700 border-transparent"
                }`}
              >
                Records
              </span>
            </Link>
            <Link href="/medications">
              <span 
                className={`px-1 pb-4 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                  isActive("/medications") 
                    ? "text-medical-blue border-medical-blue" 
                    : "text-gray-500 hover:text-gray-700 border-transparent"
                }`}
              >
                Medications
              </span>
            </Link>
            <Link href="/discharge">
              <span 
                className={`px-1 pb-4 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                  isActive("/discharge") 
                    ? "text-medical-blue border-medical-blue" 
                    : "text-gray-500 hover:text-gray-700 border-transparent"
                }`}
              >
                Discharge
              </span>
            </Link>
            <Link href="/digital-twin">
              <span 
                className={`px-1 pb-4 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                  isActive("/digital-twin") 
                    ? "text-medical-blue border-medical-blue" 
                    : "text-gray-500 hover:text-gray-700 border-transparent"
                }`}
              >
                Digital Twin
              </span>
            </Link>
            <Link href="/medical-research">
              <span 
                className={`px-1 pb-4 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                  isActive("/medical-research") 
                    ? "text-medical-blue border-medical-blue" 
                    : "text-gray-500 hover:text-gray-700 border-transparent"
                }`}
              >
                Research
              </span>
            </Link>
            <Link href="/ehr-integration">
              <span 
                className={`px-1 pb-4 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                  isActive("/ehr-integration") 
                    ? "text-medical-blue border-medical-blue" 
                    : "text-gray-500 hover:text-gray-700 border-transparent"
                }`}
              >
                EHR Integration
              </span>
            </Link>
            <Link href="/wearables">
              <span 
                className={`px-1 pb-4 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                  isActive("/wearables") 
                    ? "text-medical-blue border-medical-blue" 
                    : "text-gray-500 hover:text-gray-700 border-transparent"
                }`}
              >
                Wearables
              </span>
            </Link>
            <Link href="/provider">
              <span 
                className={`px-1 pb-4 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                  isActive("/provider") 
                    ? "text-medical-blue border-medical-blue" 
                    : "text-gray-500 hover:text-gray-700 border-transparent"
                }`}
              >
                Provider Portal
              </span>
            </Link>
          </nav>

          {/* User Profile & Security */}
          <div className="flex items-center space-x-4">
            <div className="flex items-center text-sm text-gray-500">
              <Lock className="text-healthcare-green mr-1 h-4 w-4" />
              <span>Encrypted</span>
            </div>
            
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="flex items-center space-x-2">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={user?.profileImageUrl} alt="Profile" />
                    <AvatarFallback>
                      {user?.firstName?.[0]}{user?.lastName?.[0]}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-gray-700">
                    {user?.firstName} {user?.lastName}
                  </span>
                  <ChevronDown className="h-4 w-4 text-gray-400" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem>
                  <User className="mr-2 h-4 w-4" />
                  <span>Profile</span>
                </DropdownMenuItem>
                <DropdownMenuItem>
                  <Settings className="mr-2 h-4 w-4" />
                  <span>Settings</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleLogout}>
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Sign out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    </header>
  );
}
