import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/authUtils";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Brain, Send, User, Info, Trash2 } from "lucide-react";

export default function AIAssistant() {
  const { toast } = useToast();
  const [message, setMessage] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { data: chatHistory, isLoading } = useQuery({
    queryKey: ["/api/chat/history"],
  });

  const chatMutation = useMutation({
    mutationFn: async (message: string) => {
      const response = await apiRequest("POST", "/api/chat", { message });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/chat/history"] });
      setMessage("");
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
        description: "Failed to send message. Please try again.",
        variant: "destructive",
      });
    },
  });

  const clearHistoryMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", "/api/chat/history");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/chat/history"] });
      toast({
        title: "Chat Cleared",
        description: "Your chat history has been cleared.",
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
        description: "Failed to clear chat history.",
        variant: "destructive",
      });
    },
  });

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    chatMutation.mutate(message.trim());
  };

  const handleClearHistory = () => {
    if (confirm("Are you sure you want to clear your chat history? This action cannot be undone.")) {
      clearHistoryMutation.mutate();
    }
  };

  const formatTimestamp = (timestamp: string) => {
    return new Date(timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center">
              <Brain className="mr-2 h-5 w-5" />
              AI Health Assistant
            </CardTitle>
            <p className="text-sm text-gray-500 mt-1">
              Ask questions about your medical records and health data
            </p>
          </div>
          {chatHistory && chatHistory.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClearHistory}
              disabled={clearHistoryMutation.isPending}
              className="text-gray-500 hover:text-red-600"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {/* Chat Interface */}
        <div className="space-y-4 mb-4 max-h-80 overflow-y-auto">
          {isLoading ? (
            <div className="text-center py-4">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-medical-blue mx-auto"></div>
              <p className="text-sm text-gray-500 mt-2">Loading chat...</p>
            </div>
          ) : chatHistory && chatHistory.length > 0 ? (
            chatHistory.map((msg: any) => (
              <div key={msg.id} className={`flex items-start ${msg.role === 'user' ? 'justify-end' : ''}`}>
                {msg.role === 'assistant' && (
                  <div className="flex-shrink-0 mr-3">
                    <Avatar className="w-8 h-8 bg-medical-blue">
                      <AvatarFallback className="bg-medical-blue text-white">
                        <Brain className="h-4 w-4" />
                      </AvatarFallback>
                    </Avatar>
                  </div>
                )}
                
                <div className={`max-w-md ${msg.role === 'user' ? 'ml-3' : ''}`}>
                  <div className={`rounded-lg px-4 py-2 ${
                    msg.role === 'user' 
                      ? 'bg-medical-blue text-white' 
                      : 'bg-gray-100 text-gray-800'
                  }`}>
                    <p className="text-sm">{msg.content}</p>
                  </div>
                  <div className="flex items-center mt-1 space-x-2">
                    <p className={`text-xs text-gray-500 ${msg.role === 'user' ? 'text-right' : ''}`}>
                      {msg.role === 'user' ? 'You' : 'AI Assistant'} • {formatTimestamp(msg.createdAt)}
                    </p>
                  </div>
                </div>

                {msg.role === 'user' && (
                  <div className="flex-shrink-0 ml-3">
                    <Avatar className="w-8 h-8 bg-gray-300">
                      <AvatarFallback className="bg-gray-300">
                        <User className="h-4 w-4 text-gray-600" />
                      </AvatarFallback>
                    </Avatar>
                  </div>
                )}
              </div>
            ))
          ) : (
            // Welcome message with suggested queries when no chat history
            <div className="space-y-4">
              <div className="flex items-start">
                <div className="flex-shrink-0 mr-3">
                  <Avatar className="w-8 h-8 bg-medical-blue">
                    <AvatarFallback className="bg-medical-blue text-white">
                      <Brain className="h-4 w-4" />
                    </AvatarFallback>
                  </Avatar>
                </div>
                <div className="max-w-md">
                  <div className="bg-gray-100 rounded-lg px-4 py-2">
                    <p className="text-sm text-gray-800">
                      Hello! I can help you understand your medical records and answer specific questions. 
                      Here are some examples of what you can ask:
                    </p>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">AI Assistant</p>
                </div>
              </div>
              
              {/* Suggested Queries */}
              <div className="ml-11 space-y-2">
                <div className="text-xs font-medium text-gray-600 mb-2">Try asking:</div>
                {[
                  "List all my current medications",
                  "What were my latest lab results?",
                  "Show me my recent diagnoses",
                  "Are there any drug interactions?",
                  "What tests did my doctor order?"
                ].map((suggestion, index) => (
                  <button
                    key={index}
                    onClick={() => setMessage(suggestion)}
                    className="block w-full text-left text-xs text-medical-blue hover:text-blue-700 bg-blue-50 hover:bg-blue-100 rounded px-3 py-2 transition-colors"
                  >
                    "{suggestion}"
                  </button>
                ))}
              </div>
            </div>
          )}
          
          {/* Loading indicator for new messages */}
          {chatMutation.isPending && (
            <div className="flex items-start">
              <div className="flex-shrink-0 mr-3">
                <Avatar className="w-8 h-8 bg-medical-blue">
                  <AvatarFallback className="bg-medical-blue text-white">
                    <Brain className="h-4 w-4" />
                  </AvatarFallback>
                </Avatar>
              </div>
              <div className="max-w-md">
                <div className="bg-gray-100 rounded-lg px-4 py-2">
                  <div className="flex space-x-1">
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-1">AI Assistant is typing...</p>
              </div>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>

        {/* Message Input */}
        <form onSubmit={handleSubmit} className="flex items-center space-x-2">
          <div className="flex-1">
            <Input
              type="text"
              placeholder="Ask about your health records..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={chatMutation.isPending}
            />
          </div>
          <Button 
            type="submit" 
            className="bg-medical-blue hover:bg-blue-700"
            disabled={chatMutation.isPending || !message.trim()}
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
        
        {/* AI Disclaimer */}
        <div className="flex items-start space-x-2 mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
          <Info className="flex-shrink-0 h-4 w-4 text-yellow-600 mt-0.5" />
          <p className="text-xs text-yellow-700">
            AI responses are for informational purposes only and should not replace professional medical advice. 
            Always consult with your healthcare provider for medical decisions.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
