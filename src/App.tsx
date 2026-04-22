/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Plus, 
  MessageSquare, 
  SendHorizonal, 
  Image as ImageIcon, 
  Video, 
  Volume2, 
  Trash2, 
  Menu, 
  X,
  Sparkles,
  Bot,
  User,
  MoreVertical,
  History,
  Terminal,
  Eraser,
  Copy,
  Check,
  Mic,
  MicOff,
  Type,
  Calculator
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format } from "date-fns";
import { geminiService, type ChatSession, type Message } from "./services/geminiService";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [mode, setMode] = useState<"text" | "image" | "video" | "audio" | "math">("text");
  const [videoSettings, setVideoSettings] = useState<{
    numberOfVideos: number;
    resolution: "720p" | "1080p";
    aspectRatio: "16:9" | "9:16" | "1:1";
  }>({
    numberOfVideos: 1,
    resolution: "720p",
    aspectRatio: "16:9"
  });
  const [imageSettings, setImageSettings] = useState<{
    aspectRatio: "1:1" | "3:4" | "4:3" | "9:16" | "16:9";
    imageSize: "512px" | "1K" | "2K" | "4K";
    style: string;
  }>({
    aspectRatio: "1:1",
    imageSize: "1K",
    style: ""
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  const currentSession = sessions.find(s => s.id === currentSessionId);

  // Speech Recognition Setup
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;

      recognitionRef.current.onresult = (event: any) => {
        const transcript = Array.from(event.results)
          .map((result: any) => result[0])
          .map((result: any) => result.transcript)
          .join("");
        setInputValue(transcript);
      };

      recognitionRef.current.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error("Speech recognition error:", event.error);
        setIsRecording(false);
      };
    }
  }, []);

  const toggleRecording = () => {
    if (!recognitionRef.current) {
      alert("Speech recognition is not supported in this browser.");
      return;
    }

    if (isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsRecording(true);
      } catch (e) {
        console.error("Start recording error:", e);
      }
    }
  };

  // Initialize and load sessions
  useEffect(() => {
    const saved = localStorage.getItem("lumina-sessions");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setSessions(parsed);
        if (parsed.length > 0) setCurrentSessionId(parsed[0].id);
      } catch (e) {
        console.error("Failed to load sessions", e);
      }
    }
  }, []);

  // Save sessions on change
  useEffect(() => {
    localStorage.setItem("lumina-sessions", JSON.stringify(sessions));
  }, [sessions]);

  // Scroll to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [currentSession?.messages, isLoading]);

  const createNewSession = () => {
    const newSession: ChatSession = {
      id: crypto.randomUUID(),
      title: "New Conversation",
      messages: [],
      updatedAt: Date.now()
    };
    setSessions(prev => [newSession, ...prev]);
    setCurrentSessionId(newSession.id);
    setInputValue("");
    setIsMobileMenuOpen(false);
  };

  const deleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSessions(prev => {
      const filtered = prev.filter(s => s.id !== id);
      if (currentSessionId === id) {
        setCurrentSessionId(filtered[0]?.id || null);
      }
      return filtered;
    });
  };

  const handleSendMessage = async (textOverride?: string) => {
    const text = textOverride || inputValue.trim();
    if (!text || isLoading) return;

    let sessionId = currentSessionId;
    if (!sessionId) {
      const newSess = {
        id: crypto.randomUUID(),
        title: text.slice(0, 30) + (text.length > 30 ? "..." : ""),
        messages: [],
        updatedAt: Date.now()
      };
      setSessions(p => [newSess, ...p]);
      setCurrentSessionId(newSess.id);
      sessionId = newSess.id;
    }

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      parts: [{ text }],
      timestamp: Date.now()
    };

    setSessions(prev => prev.map(s => 
      s.id === sessionId 
        ? { ...s, messages: [...s.messages, userMessage], title: s.messages.length === 0 ? text.slice(0, 30) : s.title, updatedAt: Date.now() }
        : s
    ));
    setInputValue("");
    setIsLoading(true);

    try {
      if (mode === "image") {
        const imageUrl = await geminiService.generateImage(text, imageSettings);
        const imageMessage: Message = {
          id: crypto.randomUUID(),
          role: "model",
          parts: [{ text: `Generated ${imageSettings.style ? imageSettings.style + " style " : ""}image for: "${text}" (${imageSettings.imageSize}, ${imageSettings.aspectRatio})` }, { inlineData: { data: imageUrl.split(',')[1], mimeType: "image/png" } }],
          timestamp: Date.now()
        };
        setSessions(prev => prev.map(s => 
          s.id === sessionId ? { ...s, messages: [...s.messages, imageMessage], updatedAt: Date.now() } : s
        ));
      } else if (mode === "video") {
        const videoUrls = await geminiService.generateVideo(text, videoSettings);
        const videoMessage: Message = {
          id: crypto.randomUUID(),
          role: "model",
          parts: [
            { text: `Generated ${videoUrls.length} video(s) for: "${text}" (${videoSettings.resolution}, ${videoSettings.aspectRatio})` },
            ...videoUrls.map(url => ({ inlineData: { data: url.split(',')[1], mimeType: "video/mp4" } }))
          ],
          timestamp: Date.now()
        };
        setSessions(prev => prev.map(s => 
          s.id === sessionId ? { ...s, messages: [...s.messages, videoMessage], updatedAt: Date.now() } : s
        ));
      } else if (mode === "audio") {
        const audioUrl = await geminiService.textToSpeech(text);
        const audioMessage: Message = {
          id: crypto.randomUUID(),
          role: "model",
          parts: [{ text: `Synthesized speech for: "${text}"` }, { inlineData: { data: audioUrl.split(',')[1], mimeType: "audio/wav" } }],
          timestamp: Date.now()
        };
        setSessions(prev => prev.map(s => 
          s.id === sessionId ? { ...s, messages: [...s.messages, audioMessage], updatedAt: Date.now() } : s
        ));
      } else {
        const modelMessageId = crypto.randomUUID();
        const initialModelMessage: Message = {
          id: modelMessageId,
          role: "model",
          parts: [{ text: "" }],
          timestamp: Date.now()
        };

        setSessions(prev => prev.map(s => 
          s.id === sessionId ? { ...s, messages: [...s.messages, initialModelMessage] } : s
        ));

        await geminiService.chatStream(
          [...currentSession?.messages || [], userMessage],
          (chunk) => {
            setSessions(prev => prev.map(s => {
              if (s.id !== sessionId) return s;
              const messages = [...s.messages];
              const lastMsgIndex = messages.findIndex(m => m.id === modelMessageId);
              if (lastMsgIndex !== -1) {
                messages[lastMsgIndex] = { ...messages[lastMsgIndex], parts: [{ text: chunk }] };
              }
              return { ...s, messages };
            }));
          },
          mode === "math"
        );
      }
    } catch (error: any) {
      console.error(error);
      const errorMessage: Message = {
        id: crypto.randomUUID(),
        role: "system",
        parts: [{ text: `Error: ${error.message || "Failed to get response. Please check your connection."}` }],
        timestamp: Date.now()
      };
      setSessions(prev => prev.map(s => 
        s.id === sessionId ? { ...s, messages: [...s.messages, errorMessage] } : s
      ));
    } finally {
      setIsLoading(false);
    }
  };

  const revertToMessage = (messageId: string) => {
    if (!currentSessionId || isLoading) return;
    
    setSessions(prev => prev.map(s => {
      if (s.id !== currentSessionId) return s;
      
      const messageIndex = s.messages.findIndex(m => m.id === messageId);
      if (messageIndex === -1) return s;
      
      // Keep everything up to the selected message
      const truncatedMessages = s.messages.slice(0, messageIndex + 1);
      
      return { 
        ...s, 
        messages: truncatedMessages,
        updatedAt: Date.now() 
      };
    }));
  };

  return (
    <div className="flex h-screen w-full font-sans overflow-hidden bg-[#09090b]">
      <div className="atmosphere" />
      
      {/* Sidebar - Desktop */}
      <motion.aside 
        initial={false}
        animate={{ width: isSidebarOpen ? 260 : 0, opacity: isSidebarOpen ? 1 : 0 }}
        className="hidden md:flex flex-col h-full bg-[#0d0d10] border-r border-zinc-800/50 overflow-hidden shrink-0"
      >
        <SidebarContent 
          sessions={sessions} 
          currentId={currentSessionId} 
          onSelect={setCurrentSessionId} 
          onNew={createNewSession}
          onDelete={deleteSession}
        />
      </motion.aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative h-full overflow-hidden bg-[#09090b]">
        {/* Header */}
        <header className="h-16 flex items-center justify-between px-8 border-b border-zinc-800/40 z-20">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)} 
              className="p-2 hover:bg-zinc-800/50 rounded-lg transition-colors hidden md:block text-zinc-500"
              id="desktop-toggle"
            >
              <Menu size={20} />
            </button>
            <button 
              onClick={() => setIsMobileMenuOpen(true)} 
              className="p-2 hover:bg-zinc-800/50 rounded-lg transition-colors md:hidden text-zinc-500"
              id="mobile-toggle"
            >
              <Menu size={20} />
            </button>
            <div className="flex items-center space-x-2 bg-zinc-900/80 p-1 rounded-full border border-zinc-800">
              <button className="px-4 py-1 rounded-full text-[10px] font-bold bg-zinc-800 text-white shadow-lg">GEMINI-FLASH</button>
              <button className="px-4 py-1 rounded-full text-[10px] font-semibold text-zinc-500 hover:text-zinc-300">PRO</button>
            </div>
          </div>

          <div className="flex items-center gap-4">
             <button className="text-[10px] font-semibold text-zinc-400 border border-zinc-800 px-3 py-1.5 rounded-md hover:bg-zinc-800 transition-colors uppercase tracking-wider">Upgrade</button>
             <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-500 to-teal-500 flex-shrink-0 border border-white/10" />
          </div>
        </header>

        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto scrollbar-hide px-8 py-6 space-y-8">
          {!currentSession || currentSession.messages.length === 0 ? (
            <WelcomeHero onAction={(text) => handleSendMessage(text)} />
          ) : (
            <AnimatePresence mode="popLayout">
              {currentSession.messages.map((msg) => (
                <ChatMessage 
                  key={msg.id} 
                  message={msg} 
                  onRevert={revertToMessage}
                  isLast={currentSession.messages[currentSession.messages.length - 1].id === msg.id}
                />
              ))}
            </AnimatePresence>
          )}
          {isLoading && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="max-w-3xl mx-auto flex space-x-4 w-full"
            >
              <div className="w-8 h-8 rounded bg-emerald-600 flex-shrink-0 flex items-center justify-center border border-emerald-500/30 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
                <Sparkles size={16} className="text-white animate-pulse" />
              </div>
              <div className="space-y-2 pt-1 flex-1">
                <div className="h-4 bg-zinc-800/50 rounded w-12 animate-pulse" />
                <div className="h-24 bg-zinc-800/50 rounded-xl w-full animate-pulse" />
              </div>
            </motion.div>
          )}
          <div ref={chatEndRef} className="h-4" />
        </div>

        {/* Input Bar */}
        <div className="px-8 pb-8">
          <div className="max-w-3xl mx-auto flex flex-col justify-end">
            <div className="relative group">
              <AnimatePresence>
                {mode === "math" && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute bottom-full left-0 right-0 mb-4 p-4 glass border border-emerald-500/20 rounded-2xl flex items-center justify-between z-10 bg-emerald-500/5"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="p-2 bg-emerald-500/20 rounded-lg">
                        <Calculator size={18} className="text-emerald-400" />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-emerald-400 uppercase tracking-widest">Precision Math Active</p>
                        <p className="text-[9px] text-zinc-500 font-medium">Gemini 3.1 Pro + Step-by-Step Verification Engaged</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2 text-emerald-500/60">
                      <Terminal size={14} />
                      <span className="text-[9px] font-bold uppercase tracking-tighter">Chain-of-Thought Proofing</span>
                    </div>
                  </motion.div>
                )}
                {mode === "image" && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute bottom-full left-0 right-0 mb-4 p-4 glass border border-zinc-800/80 rounded-2xl flex flex-col space-y-4 z-10"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-6">
                        <div className="space-y-1.5">
                          <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest pl-1">Aspect Ratio</p>
                          <div className="flex bg-zinc-950/50 p-1 rounded-lg border border-zinc-800/50">
                            {(["1:1", "3:4", "4:3", "9:16", "16:9"] as const).map((r) => (
                              <button
                                key={r}
                                onClick={() => setImageSettings(prev => ({ ...prev, aspectRatio: r }))}
                                className={cn(
                                  "px-2.5 py-1 rounded-md text-[10px] font-bold transition-all",
                                  imageSettings.aspectRatio === r ? "bg-zinc-800 text-emerald-400 shadow-sm" : "text-zinc-600 hover:text-zinc-400"
                                )}
                              >
                                {r}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest pl-1">Resolution</p>
                          <div className="flex bg-zinc-950/50 p-1 rounded-lg border border-zinc-800/50">
                            {(["512px", "1K", "2K", "4K"] as const).map((r) => (
                              <button
                                key={r}
                                onClick={() => setImageSettings(prev => ({ ...prev, imageSize: r }))}
                                className={cn(
                                  "px-2.5 py-1 rounded-md text-[10px] font-bold transition-all",
                                  imageSettings.imageSize === r ? "bg-zinc-800 text-emerald-400 shadow-sm" : "text-zinc-600 hover:text-zinc-400"
                                )}
                              >
                                {r}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="hidden lg:flex items-center space-x-2 text-zinc-600">
                        <Sparkles size={14} className="animate-pulse" />
                        <span className="text-[9px] font-bold uppercase tracking-tighter">GenAI 3.1 HQ Vision</span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest pl-1">Style Presets</p>
                      <div className="flex flex-wrap gap-2 overflow-x-auto scrollbar-hide pb-1">
                        {[
                          { label: "None", value: "" },
                          { label: "Cinematic", value: "cinematic, 8k, highly detailed" },
                          { label: "Digital Art", value: "digital art, clean lines, vibrant" },
                          { label: "Oil Painting", value: "oil painting, textured, masterpiece" },
                          { label: "Cyberpunk", value: "cyberpunk, neon, dark moody" },
                          { label: "Anime", value: "anime style, high quality, cel shaded" },
                          { label: "Minimalist", value: "minimalist, clean, simple, flat" },
                        ].map((s) => (
                          <button
                            key={s.label}
                            onClick={() => setImageSettings(prev => ({ ...prev, style: s.value }))}
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all border whitespace-nowrap",
                              imageSettings.style === s.value 
                                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30 shadow-sm" 
                                : "text-zinc-500 border-zinc-800/50 hover:border-zinc-700 hover:text-zinc-300 bg-zinc-950/20"
                            )}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}
                {mode === "video" && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute bottom-full left-0 right-0 mb-4 p-4 glass border border-zinc-800/80 rounded-2xl flex items-center justify-between z-10"
                  >
                    <div className="flex items-center space-x-6">
                      <div className="space-y-1.5">
                        <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest pl-1">Aspect Ratio</p>
                        <div className="flex bg-zinc-950/50 p-1 rounded-lg border border-zinc-800/50">
                          {(["16:9", "9:16", "1:1"] as const).map((r) => (
                            <button
                              key={r}
                              onClick={() => setVideoSettings(prev => ({ ...prev, aspectRatio: r }))}
                              className={cn(
                                "px-3 py-1 rounded-md text-[10px] font-bold transition-all",
                                videoSettings.aspectRatio === r ? "bg-zinc-800 text-emerald-400 shadow-sm" : "text-zinc-600 hover:text-zinc-400"
                              )}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest pl-1">Resolution</p>
                        <div className="flex bg-zinc-950/50 p-1 rounded-lg border border-zinc-800/50">
                          {(["720p", "1080p"] as const).map((r) => (
                            <button
                              key={r}
                              onClick={() => setVideoSettings(prev => ({ ...prev, resolution: r }))}
                              className={cn(
                                "px-3 py-1 rounded-md text-[10px] font-bold transition-all",
                                videoSettings.resolution === r ? "bg-zinc-800 text-emerald-400 shadow-sm" : "text-zinc-600 hover:text-zinc-400"
                              )}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest pl-1">Count</p>
                        <div className="flex bg-zinc-950/50 p-1 rounded-lg border border-zinc-800/50">
                          {[1, 2].map((n) => (
                            <button
                              key={n}
                              onClick={() => setVideoSettings(prev => ({ ...prev, numberOfVideos: n }))}
                              className={cn(
                                "px-3 py-1 rounded-md text-[10px] font-bold transition-all",
                                videoSettings.numberOfVideos === n ? "bg-zinc-800 text-emerald-400 shadow-sm" : "text-zinc-600 hover:text-zinc-400"
                              )}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="hidden lg:flex items-center space-x-2 text-zinc-600">
                      <Sparkles size={14} className="animate-pulse" />
                      <span className="text-[9px] font-bold uppercase tracking-tighter">Veo 3.1 Advanced Engine</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/5 to-teal-500/5 blur-xl group-focus-within:opacity-100 opacity-0 transition-opacity pointer-events-none" />
              <div className="relative bg-zinc-900 border border-zinc-800/60 rounded-2xl p-4 shadow-2xl focus-within:border-zinc-700 transition-all">
                <textarea
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder="Message Lumina..."
                  className="w-full bg-transparent border-none focus:ring-0 text-zinc-200 resize-none text-sm placeholder-zinc-600 h-12 scrollbar-hide"
                  rows={1}
                />
                <div className="flex items-center justify-between mt-2">
                  <div className="flex items-center space-x-1">
                    <button 
                      onClick={() => setMode("text")}
                      className={cn(
                        "p-2 rounded-lg transition-all",
                        mode === "text" ? "bg-zinc-800 text-emerald-500" : "text-zinc-500 hover:text-zinc-300"
                      )}
                      title="Text Mode"
                    >
                      <Type size={18} />
                    </button>
                    <button 
                      onClick={() => setMode("image")}
                      className={cn(
                        "p-2 rounded-lg transition-all",
                        mode === "image" ? "bg-zinc-800 text-emerald-500" : "text-zinc-500 hover:text-zinc-300"
                      )}
                      title="Image Generation"
                    >
                      <ImageIcon size={18} />
                    </button>
                    <button 
                      onClick={() => setMode("video")}
                      className={cn(
                        "p-2 rounded-lg transition-all",
                        mode === "video" ? "bg-zinc-800 text-emerald-500" : "text-zinc-500 hover:text-zinc-300"
                      )}
                      title="Video Generation"
                    >
                      <Video size={18} />
                    </button>
                    <button 
                      onClick={() => setMode("audio")}
                      className={cn(
                        "p-2 rounded-lg transition-all",
                        mode === "audio" ? "bg-zinc-800 text-emerald-500" : "text-zinc-500 hover:text-zinc-300"
                      )}
                      title="Voice Synthesis"
                    >
                      <Volume2 size={18} />
                    </button>
                    <button 
                      onClick={() => setMode("math")}
                      className={cn(
                        "p-2 rounded-lg transition-all",
                        mode === "math" ? "bg-zinc-800 text-emerald-500" : "text-zinc-500 hover:text-zinc-300"
                      )}
                      title="Advanced Math & Science"
                    >
                      <Calculator size={18} />
                    </button>
                    <div className="w-[1px] h-4 bg-zinc-800 mx-1" />
                    <button 
                      onClick={toggleRecording}
                      className={cn(
                        "p-2 hover:bg-zinc-800 rounded-lg transition-colors",
                        isRecording ? "text-emerald-500 bg-emerald-500/10 animate-pulse" : "text-zinc-500 hover:text-zinc-300"
                      )}
                      title={isRecording ? "Stop Listening" : "Start Listening"}
                    >
                      {isRecording ? <MicOff size={18} /> : <Mic size={18} />}
                    </button>
                  </div>
                  <button 
                    onClick={() => handleSendMessage()}
                    disabled={!inputValue.trim() || isLoading}
                    className={cn(
                      "p-2 rounded-xl transition-all shadow-[0_0_15px_rgba(255,255,255,0.05)]",
                      inputValue.trim() ? "bg-zinc-100 text-zinc-900 hover:bg-white" : "text-zinc-600 bg-zinc-800/50"
                    )}
                  >
                    <SendHorizonal size={18} />
                  </button>
                </div>
              </div>
              <p className="text-[10px] text-zinc-600 text-center mt-3 uppercase tracking-[0.2em] font-semibold">
                Intelligence can produce inaccuracies. Check key info.
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm z-40 md:hidden"
            />
            <motion.div 
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="fixed inset-y-0 left-0 w-[280px] bg-[#0d0d10] z-50 md:hidden flex flex-col border-r border-zinc-800"
            >
              <div className="flex items-center justify-between p-4 border-b border-zinc-800">
                <span className="font-bold text-sm tracking-tight">LUMINA AI</span>
                <button 
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-2 text-zinc-500"
                >
                  <X size={20} />
                </button>
              </div>
              <SidebarContent 
                sessions={sessions} 
                currentId={currentSessionId} 
                onSelect={(id) => { setCurrentSessionId(id); setIsMobileMenuOpen(false); }} 
                onNew={createNewSession}
                onDelete={deleteSession}
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function SidebarContent({ sessions, currentId, onSelect, onNew, onDelete }: { 
  sessions: ChatSession[], 
  currentId: string | null, 
  onSelect: (id: string) => void,
  onNew: () => void,
  onDelete: (id: string, e: React.MouseEvent) => void
}) {
  return (
    <>
      <div className="p-4">
        <button 
          onClick={onNew}
          className="w-full flex items-center justify-between px-4 py-3 bg-zinc-800/50 hover:bg-zinc-800 rounded-xl border border-zinc-800/80 transition-all text-sm font-medium text-zinc-200"
        >
          <span>New Chat</span>
          <Plus size={18} className="opacity-70" />
        </button>
      </div>
      
      <nav className="flex-1 overflow-y-auto px-3 space-y-1 scrollbar-hide">
        <div className="px-3 py-2 text-[10px] font-bold text-zinc-600 uppercase tracking-widest">Recent Activity</div>
        {sessions.map((s) => (
          <button
            key={s.id}
            onClick={() => onSelect(s.id)}
            className={cn(
              "w-full flex flex-col p-3 rounded-lg text-sm transition-all group border",
              currentId === s.id ? "bg-zinc-800/40 border-zinc-700/50 text-zinc-100" : "border-transparent text-zinc-400 hover:bg-zinc-800/20"
            )}
          >
            <div className="flex items-center justify-between w-full gap-2">
              <span className="truncate font-medium flex-1 text-left">{s.title}</span>
              <span 
                onClick={(e) => onDelete(s.id, e)}
                className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 transition-all shrink-0"
              >
                <Trash2 size={12} />
              </span>
            </div>
            <span className="text-[10px] text-zinc-600 mt-1 uppercase tracking-tight font-semibold">
              {format(s.updatedAt, "MMM dd")}
            </span>
          </button>
        ))}
      </nav>

      <div className="p-4 border-t border-zinc-800/50">
        <div className="flex items-center space-x-3 p-2 rounded-lg hover:bg-zinc-800/30 transition-colors">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-500 to-blue-500 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold truncate text-zinc-200">Alex Rivera</p>
            <p className="text-[10px] text-zinc-500 truncate uppercase tracking-tighter">Plus Plan Active</p>
          </div>
          <MoreVertical size={14} className="text-zinc-600" />
        </div>
      </div>
    </>
  );
}

function WelcomeHero({ onAction }: { onAction: (text: string) => void }) {
  const suggestions = [
    { text: "Luxury travel app color pairings", action: "How can I use the Elegant Dark UX recipe for a luxury travel app interface? Focus on color pairings." },
    { text: "Python API Integration best practices", action: "What are the common best practices for Python API integration in 2026?" },
    { text: "Creative writing: Cyberpunk cityscape", action: "Write a 200-word creative description of a neon-drenched cyberpunk cityscape." },
    { text: "Solve high-school physics: Kinematics", action: "A ball is thrown upward with a velocity of 20 m/s. Calculate the maximum height and time to reach it. Show step-by-step logic." },
  ];

  return (
    <div className="flex flex-col items-center justify-center py-20 px-4 max-w-2xl mx-auto text-center space-y-12">
      <div className="w-12 h-12 rounded-xl bg-zinc-100 flex items-center justify-center shadow-xl shadow-white/5">
        <Sparkles size={24} className="text-zinc-900" />
      </div>
      <div className="space-y-4">
        <h2 className="text-3xl font-bold tracking-tight text-white">How can I assist you?</h2>
        <p className="text-zinc-500 text-sm max-w-sm mx-auto font-medium">
          Lumina Elegant Dark is a high-performance workspace for your thoughts and creative flows.
        </p>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
        {suggestions.map((item, idx) => (
          <button
            key={idx}
            onClick={() => onAction(item.action)}
            className="p-4 glass rounded-xl border border-zinc-800/60 hover:bg-zinc-800/40 hover:border-zinc-700 transition-all text-left group"
          >
            <span className="text-xs font-semibold text-zinc-400 group-hover:text-zinc-200 transition-colors uppercase tracking-tight">{item.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ChatMessage({ message, onRevert, isLast }: { message: Message, onRevert: (id: string) => void, isLast: boolean }) {
  const isUser = message.role === "user";
  const [copied, setCopied] = useState(false);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "max-w-3xl mx-auto flex space-x-4 w-full group transition-all",
        !isLast && "opacity-80 hover:opacity-100"
      )}
    >
      <div className={cn(
        "w-8 h-8 rounded flex-shrink-0 flex items-center justify-center text-[10px] font-bold border",
        isUser ? "bg-zinc-800 border-zinc-700 text-zinc-100" : "bg-emerald-600 border-emerald-500/30 text-white shadow-[0_0_15px_rgba(16,185,129,0.1)]"
      )}>
        {isUser ? "AR" : <Sparkles size={14} />}
      </div>

      <div className="flex-1 space-y-4">
        {message.parts.map((p, i) => (
          <div key={i} className="space-y-4">
            {p.text && (
              <div className="markdown-body">
                <ReactMarkdown>{p.text}</ReactMarkdown>
              </div>
            )}
            {p.inlineData && (
              <div className="mt-4 rounded-xl overflow-hidden shadow-2xl border border-zinc-800 bg-zinc-950/50">
                {p.inlineData.mimeType.startsWith("image/") ? (
                  <img 
                    src={`data:${p.inlineData.mimeType};base64,${p.inlineData.data}`} 
                    alt="AI Generated" 
                    className="max-w-full h-auto"
                    referrerPolicy="no-referrer"
                  />
                ) : p.inlineData.mimeType.startsWith("video/") ? (
                  <video 
                    src={`data:${p.inlineData.mimeType};base64,${p.inlineData.data}`} 
                    controls 
                    className="max-w-full h-auto"
                  />
                ) : p.inlineData.mimeType.startsWith("audio/") ? (
                  <audio 
                    src={`data:${p.inlineData.mimeType};base64,${p.inlineData.data}`} 
                    controls 
                    className="w-full h-12"
                  />
                ) : null}
              </div>
            )}
          </div>
        ))}
        
        <div className="flex items-center space-x-4 mt-4 opacity-0 group-hover:opacity-100 transition-opacity">
          {!isUser && message.parts[0]?.text && (
            <button 
              onClick={() => copyToClipboard(message.parts[0].text!)}
              className="flex items-center space-x-2 text-[10px] font-bold text-zinc-500 hover:text-zinc-300 transition-colors bg-zinc-800/20 px-2.5 py-1 rounded border border-zinc-700/30 hover:border-zinc-700 uppercase tracking-tighter"
            >
              {copied ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          )}
          {!isLast && (
            <button 
              onClick={() => onRevert(message.id)}
              className="flex items-center space-x-2 text-[10px] font-bold text-zinc-500 hover:text-orange-400 transition-colors bg-zinc-800/20 px-2.5 py-1 rounded border border-zinc-700/30 hover:border-orange-500/30 uppercase tracking-tighter"
              title="Revert history to this point"
            >
              <History size={10} />
              <span>Rollback</span>
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
