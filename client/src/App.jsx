// This is the main component
// Right now it just shows a placeholder text
// Next: turn this into a chat UI step by step
import { useState, useEffect } from "react";
import {
  Routes,
  Route,
  useNavigate,
  useLocation,
  Navigate,
} from "react-router-dom";
import "./App.css"; // import the CSS file
import ChatBox from "./components/ChatBox/ChatBox";
import Title3D from "./components/Title3D/Title3D";
import { API_BASE_URL } from "./config/api";
import Sidebar from "./components/Sidebar/Sidebar";
import ConsciousnessIndicator from "./components/ConsciousnessIndicator/ConsciousnessIndicator";
import ArchitectureDiagram from "./components/ArchitectureDiagram/ArchitectureDiagram";
import CreativeBreakthrough from "./components/ArchitectureDiagram/CaseStudy/CreativeBreakthrough";
import LandingPage from "./components/LandingPage/LandingPage";
import RagLlmExplanation from "./components/RagLlmExplanation/RagLlmExplanation";
import HowPneumaWorks from "./components/HowPneumaWorks/HowPneumaWorks";
import InterviewPrep from "./components/InterviewPrep/InterviewPrep";

function App() {
  const navigate = useNavigate();
  const location = useLocation();

  // Landing page state - show landing first
  // Persist entry + honor deep links: once you've entered (or you loaded a
  // non-root URL directly), a refresh keeps you where you are instead of
  // bouncing back to the landing page.
  const [hasEntered, setHasEntered] = useState(
    () =>
      localStorage.getItem("pneuma_entered") === "true" ||
      window.location.pathname !== "/",
  );

  // Conversation history state - starts empty, fetched from backend
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);

  // which mood light (colored dot) is lit — set by ChatBox from the server's "done" event
  const [activeMoodLight, setActiveMoodLight] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Check if we're on architecture page (including sub-pages)
  const isArchitectureView = location.pathname.startsWith("/architecture");

  // Fetch conversations on mount — retry up to 5 times to handle server startup race
  useEffect(() => {
    const fetchConversations = async (attempt = 1) => {
      try {
        const res = await fetch(`${API_BASE_URL}/conversations`);
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        const data = await res.json();
        if (data.conversations?.length > 0) {
          // Sort by ID timestamp to find most recent
          const sorted = [...data.conversations].sort((a, b) => {
            const getTimestamp = (id) => {
              const match = id?.match(/conv-(\d+)/);
              return match ? parseInt(match[1], 10) : 0;
            };
            return getTimestamp(b.id) - getTimestamp(a.id);
          });
          setConversations(data.conversations);
          setActiveConversationId(sorted[0].id); // Select most recent
        }
      } catch (error) {
        if (attempt < 5) {
          setTimeout(() => fetchConversations(attempt + 1), attempt * 1000);
        } else {
          console.error("Failed to fetch conversations:", error);
        }
      }
    };
    fetchConversations();
  }, []);

  const handleNewChat = () => {
    const newId = `conv-${Date.now()}`;
    setConversations((prev) => [
      { id: newId, title: "New conversation", date: "Now" },
      ...prev,
    ]);
    setActiveConversationId(newId);
  };
  // CHANGED: After deletion, select MOST RECENT conversation
  const handleDeleteChat = async (convId) => {
    // Try to delete from backend — only touch local state if this actually succeeded,
    // otherwise the sidebar shows it as gone while it's still sitting in the file.
    try {
      const res = await fetch(`${API_BASE_URL}/conversations/${convId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        console.error(`Failed to delete from backend: HTTP ${res.status}`);
        return;
      }
    } catch (error) {
      console.error("Failed to delete from backend:", error);
      return;
    }

    // Update local state
    setConversations((prev) => {
      const remaining = prev.filter((c) => c.id !== convId);

      // If we deleted the active conversation, switch to first available
      if (activeConversationId === convId) {
        if (remaining.length > 0) {
          // Sort remaining to find most recent
          const sorted = [...remaining].sort((a, b) => {
            const getTimestamp = (id) => {
              const match = id?.match(/conv-(\d+)/);
              return match ? parseInt(match[1], 10) : 0;
            };
            return getTimestamp(b.id) - getTimestamp(a.id);
          });
          setActiveConversationId(sorted[0].id); // Select most recent
        } else {
          setActiveConversationId(null);
        }
      }

      return remaining;
    });
  };

  // Sort conversations for display (most recent first)
  const sortedConversations = [...conversations].sort((a, b) => {
    const getTimestamp = (id) => {
      const match = id?.match(/conv-(\d+)/);
      return match ? parseInt(match[1], 10) : 0;
    };
    return getTimestamp(b.id) - getTimestamp(a.id);
  });

  // Show landing page first
  if (!hasEntered) {
    return (
      <LandingPage
        onEnter={() => {
          localStorage.setItem("pneuma_entered", "true");
          setHasEntered(true);
        }}
      />
    );
  }

  return (
    <Routes>
      <Route
        path="/docs/rag-llm-explanation"
        element={<RagLlmExplanation onBack={() => navigate("/")} />}
      />
      <Route
        path="/docs/how-pneuma-works"
        element={<HowPneumaWorks onBack={() => navigate("/")} />}
      />
      <Route
        path="/docs/interview-prep"
        element={<InterviewPrep onBack={() => navigate("/")} />}
      />
      <Route
        path="*"
        element={
          <div className="app-layout">
            <Sidebar
              conversations={sortedConversations}
              activeId={activeConversationId}
              onSelect={setActiveConversationId}
              onNewChat={handleNewChat}
              onDelete={handleDeleteChat}
              onShowArchitecture={() => navigate("/architecture")}
              isArchitectureView={isArchitectureView}
              onBackToChat={() => navigate("/")}
            />
            {/* Route-based rendering: Architecture Diagram or Chat View */}
            <Routes>
              <Route
                path="/architecture"
                element={<ArchitectureDiagram onBack={() => navigate("/")} />}
              />
              <Route
                path="/architecture/case-study"
                element={
                  <CreativeBreakthrough
                    onBack={() => navigate("/architecture")}
                  />
                }
              />
              <Route
                path="/"
                element={
                  <div className="app-container">
                    <Title3D />
                    <ConsciousnessIndicator
                      activeMoodLight={activeMoodLight}
                      isProcessing={isProcessing}
                    />
                    <ChatBox
                      onProcessingChange={setIsProcessing}
                      onMoodLightChange={setActiveMoodLight}
                      conversationId={activeConversationId}
                      onNewConversation={(id) => setActiveConversationId(id)}
                    />
                  </div>
                }
              />
              {/* Catch-all: redirect unknown routes to home */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        }
      />
    </Routes>
  );
}

export default App;
