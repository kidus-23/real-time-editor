// components/Chatbar.tsx
"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Image from "next/image";
import {
  MessagesSquare,
  X,
  Bot,
  Send,
  Loader2,
  Settings,
  Users,
  FileText,
  Copy,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { AI_MODELS } from "@/lib/constants";
import { usePathname } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { Badge } from "@/components/ui/badge";
import {
  collection,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  limit,
} from "firebase/firestore";
import { db } from "@/firebase";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useTranslation } from "@/hooks/useTranslation";
import APIKeySettings from "@/components/APIKeySettings";
import { getUserAPIKeysSync } from "@/lib/useUserAPIKeys";
import ReactMarkdown from "react-markdown";

// Build model categories from AI_MODELS to ensure UI only shows supported models
const MODEL_CATEGORIES: Record<
  string,
  { id: string; name: string; description?: string }[]
> = {
  OpenAI: Object.entries(AI_MODELS.OPENAI).map(([id, meta]) => ({
    id,
    name: meta.name || id,
    description: meta.type,
  })),
  Gemini: Object.entries(AI_MODELS.GEMINI).map(([id, meta]) => ({
    id,
    name: meta.name || id,
    description: meta.type,
  })),
};

interface Message {
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  status?: "loading" | "error" | "success";
  model?: string;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface TeamChatMessage {
  id?: string;
  content: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  timestamp: Timestamp | null;
}

function Chatbar({ className = "" }: { className?: string }) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [teamMessages, setTeamMessages] = useState<TeamChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [teamChatInput, setTeamChatInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  // Default to a model known in `lib/constants.ts` to avoid sending unsupported provider formats
  const [activeModel, setActiveModel] = useState("gemini-2.5-flash"); // Default model
  const [showAPIKeySettings, setShowAPIKeySettings] = useState(false);
  const [useDocumentContext, setUseDocumentContext] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeTab, setActiveTab] = useState("chat");
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const teamScrollRef = useRef<HTMLDivElement>(null);

  const pathname = usePathname();
  const { user } = useUser();
  const { t } = useTranslation();

  // Check if we're in a document page
  const isDocumentPage = pathname?.startsWith("/doc/");
  const roomId = isDocumentPage ? pathname.split("/").pop() : null;

  // localStorage utilities for tracking last read timestamp
  const getLastReadTimestamp = (roomId: string): number => {
    if (typeof window === "undefined") return Date.now();
    const stored = localStorage.getItem(`teamchat-lastread-${roomId}`);
    return stored ? parseInt(stored) : 0;
  };

  const setLastReadTimestamp = (roomId: string) => {
    if (typeof window === "undefined") return;
    localStorage.setItem(`teamchat-lastread-${roomId}`, Date.now().toString());
  };

  const scrollToBottom = (
    scrollRef: React.RefObject<HTMLDivElement | null>
  ) => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  };

  const isAtBottom = (scrollRef: React.RefObject<HTMLDivElement | null>) => {
    if (!scrollRef.current) return true; // Assume at bottom if not loaded
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    return scrollTop + clientHeight >= scrollHeight - 10; // 10px threshold
  };

  // Scroll to bottom only if user is already at bottom
  useEffect(() => {
    if (isAtBottom(chatScrollRef)) {
      setTimeout(() => scrollToBottom(chatScrollRef), 100);
    }
  }, [messages, isLoading]);

  useEffect(() => {
    if (isAtBottom(teamScrollRef)) {
      setTimeout(() => scrollToBottom(teamScrollRef), 100);
    }
  }, [teamMessages]);

  // Reset messages when document changes
  useEffect(() => {
    setMessages([]);
    setUseDocumentContext(false);
  }, [pathname]);

  // Reset to chat tab when sheet closes
  useEffect(() => {
    if (!isOpen) {
      // If user was viewing Team Chat, save the timestamp before closing
      if (activeTab === "teamchat" && roomId) {
        setLastReadTimestamp(roomId);
      }
      setActiveTab("chat");
    }
  }, [isOpen, activeTab, roomId]);

  // Clear notifications when Team Chat is opened
  useEffect(() => {
    if (isOpen && activeTab === "teamchat" && roomId) {
      setLastReadTimestamp(roomId);
      setUnreadCount(0);
    }
  }, [isOpen, activeTab, roomId]);

  // Subscribe to team chat messages for the current document
  useEffect(() => {
    if (!roomId || !user) return;

    const teamChatRef = collection(db, "teamChats", roomId, "messages");
    // Load only the newest page. Query descending so `limit` keeps the latest
    // messages, then reverse for display.
    const q = query(teamChatRef, orderBy("timestamp", "desc"), limit(100));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const messages: TeamChatMessage[] = [];
      const isViewingTeamChat = isOpen && activeTab === "teamchat";

      // Get the last read timestamp from storage
      const lastRead = getLastReadTimestamp(roomId);
      let newUnreadCount = 0;

      snapshot.forEach((doc) => {
        const data = doc.data() as Omit<TeamChatMessage, "id">;
        messages.push({
          id: doc.id,
          ...data,
        });

        // Count unread messages: not from user, newer than lastRead, and not currently viewing
        if (
          !isViewingTeamChat &&
          data.userId !== user.emailAddresses[0].emailAddress &&
          data.timestamp?.toMillis &&
          data.timestamp.toMillis() > lastRead
        ) {
          newUnreadCount++;
        }
      });

      setTeamMessages(messages.reverse());

      // If viewing Team Chat, clear badge and update timestamp
      if (isViewingTeamChat) {
        setUnreadCount(0);
        setLastReadTimestamp(roomId);
      } else {
        setUnreadCount(newUnreadCount);
      }
    });

    return () => unsubscribe();
  }, [roomId, user, isOpen, activeTab]);

  // Function to get document content
  const getDocumentContent = useCallback(async () => {
    if (!isDocumentPage || !roomId) {
      return null;
    }

    try {
      // Get the document content from the DOM
      const container = document.querySelector(".bn-container");
      if (!container) {
        console.warn("Editor container not found");
        return null;
      }

      // Get all text content, including headers and content
      const editorContent = container.textContent || "";
      if (!editorContent.trim()) {
        console.warn("Empty document content");
        return null;
      }

      return editorContent;
    } catch (error) {
      console.error("Error getting document content:", error);
      return null;
    }
  }, [isDocumentPage, roomId]);

  // Update document content when context is enabled
  useEffect(() => {
    if (useDocumentContext && isDocumentPage) {
      getDocumentContent();
    }
  }, [useDocumentContext, isDocumentPage, getDocumentContent]);

  // Toggle document context
  const toggleDocumentContext = () => {
    setUseDocumentContext(!useDocumentContext);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    const newMessage: Message = {
      role: "user",
      content: input,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, newMessage]);
    setInput("");
    setIsLoading(true);

    try {
      // If document context is enabled, ensure we have the latest content
      let context = null;
      if (useDocumentContext) {
        context = await getDocumentContent();
        if (!context) {
          throw new Error(
            "Could not get document content. Make sure a document is open."
          );
        }
      }

      // Get user's API keys from their per-user localStorage store
      const userApiKeys: Record<string, string> = { ...getUserAPIKeysSync(user?.id) };

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...messages, newMessage],
          model: activeModel,
          documentContext: context,
          userApiKeys: userApiKeys,
        }),
      });
      let data: { response: string; model?: string; usage?: unknown; error?: string } | null = null;
      if (!response.ok) {
        // Try to extract error message from body
        let bodyText = "";
        try {
          bodyText = await response.text();
          const parsed = bodyText ? JSON.parse(bodyText) : null;
          const msg = parsed?.error || parsed?.message || bodyText;
          setMessages((prev) => [
            ...prev,
            {
              role: "assistant",
              content: typeof msg === "string" ? msg : JSON.stringify(msg),
              timestamp: new Date(),
              status: "error",
            },
          ]);
        } catch {
          setMessages((prev) => [
            ...prev,
            {
              role: "assistant",
              content: "Failed to get response from server",
              timestamp: new Date(),
              status: "error",
            },
          ]);
        }
        throw new Error("Non-OK response");
      }

      try {
        data = await response.json();
        if (!data) {
          throw new Error("Empty response from server");
        }
      } catch (e) {
        const text = await response.text();
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: "Invalid JSON response from server: " + text,
            timestamp: new Date(),
            status: "error",
          },
        ]);
        throw e;
      }
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.response,
          timestamp: new Date(),
          status: "success",
          model: data.model,
          usage: data.usage as Message["usage"],
        },
      ]);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : t("chatbar.error");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: errorMessage,
          timestamp: new Date(),
          status: "error",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTeamChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamChatInput.trim() || !user || !roomId) return;

    try {
      // Add message to Firebase
      await addDoc(collection(db, "teamChats", roomId, "messages"), {
        content: teamChatInput,
        userId: user.emailAddresses[0].emailAddress,
        userName:
          user.fullName || user.username || user.emailAddresses[0].emailAddress,
        userAvatar: user.imageUrl,
        timestamp: serverTimestamp(),
      });

      setTeamChatInput("");
    } catch (error) {
      console.error("Error sending team chat message:", error);
    }
  };

  // Determine if Team Chat tab should be shown
  const showTeamChat = isDocumentPage && roomId;

  return (
    <>
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetTrigger asChild>
         <Button
          aria-label={t("chatbar.title")}
          variant="outline"
          className={cn("fixed bottom-5 end-4 z-40 size-12 rounded-full border bg-card p-0 shadow-md hover:bg-accent sm:bottom-12 sm:end-6", className)}
        >
          <MessagesSquare className="h-5 w-5" />
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center px-1"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </Badge>
          )}
         </Button>
        </SheetTrigger>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="h-[100dvh] w-full gap-0 bg-card p-0 sm:max-w-[480px]"
        >
          <Tabs
            defaultValue="chat"
            className="flex h-full min-h-0 flex-col overflow-hidden"
            onValueChange={(value) =>
              setActiveTab(value as "chat" | "teamchat")
            }
          >
            {/* Fixed Header */}
            <div className="sticky top-0 z-10 shrink-0 border-b bg-card">
              <div className="px-4 py-2 flex items-center justify-between">
                <SheetTitle className="flex items-center gap-2 text-sm">
                  <Bot className="h-4 w-4" />
                  {t("chatbar.title")}
                </SheetTitle>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon"
                     onClick={() => setShowAPIKeySettings(true)}
                     title="API Key Settings"
                     aria-label={t("apiKeys.title")}
                  >
                    <Settings className="h-4 w-4" />
                  </Button>
                  <SheetClose asChild>
                     <Button variant="ghost" size="icon" aria-label="Close chat">
                      <X className="h-4 w-4" />
                    </Button>
                  </SheetClose>
                </div>
              </div>
              <TabsList className="h-auto w-full justify-start gap-1 rounded-none border-0 bg-card px-4 pb-3">
                <TabsTrigger
                  value="chat"
                  className="min-h-11 flex-1 hover:bg-secondary data-[state=active]:bg-accent data-[state=active]:text-accent-foreground"
                >
                  <MessagesSquare className="h-4 w-4 mr-2" />
                  {t("chatbar.tabs.chat")}
                </TabsTrigger>
                {showTeamChat && (
                  <TabsTrigger
                    value="teamchat"
                    className="relative min-h-11 flex-1 hover:bg-secondary data-[state=active]:bg-accent data-[state=active]:text-accent-foreground"
                  >
                    <Users className="h-4 w-4 mr-2" />
                    {t("chatbar.tabs.teamChat")}
                    {unreadCount > 0 && (
                      <Badge
                        variant="destructive"
                        className="ml-2 h-5 min-w-5 flex items-center justify-center p-0 px-1"
                      >
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </Badge>
                    )}
                  </TabsTrigger>
                )}
              </TabsList>
            </div>

            {/* Chat Tab */}
            <TabsContent
              value="chat"
              className="mt-0 min-h-0 flex-1 flex-col overflow-hidden data-[state=active]:flex"
            >
              {/* Scrollable chat area */}
              <div ref={chatScrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background px-4">
                <div className="space-y-4 py-4">
                  {messages.map((message, i) => (
                    <div
                      key={i}
                      className={cn(
                        "flex flex-col gap-1",
                        message.role === "user" ? "items-end" : "items-start"
                      )}
                    >
                      <div className="group relative max-w-full">
                        <div
                          className={cn(
                            "w-fit max-w-full rounded-lg px-3 py-2 [overflow-wrap:anywhere]",
                            message.role === "user"
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted"
                          )}
                        >
                          {message.role === "user" ? (
                            message.content
                          ) : (
                            <>
                               <div className="relative max-w-full break-words pb-11">
                                <ReactMarkdown
                                  components={{
                                    code: ({
                                      children,
                                      className,
                                      ...props
                                    }) => {
                                      const code = String(children).replace(
                                        /\n$/,
                                        ""
                                      );
                                      const isInline =
                                        !className ||
                                        !className.startsWith("language-");
                                      // Check if the code contains HTML/XML tags or multiple lines
                                      const isCodeBlock =
                                        !isInline &&
                                        (code.includes("<") ||
                                          code.includes("\n"));

                                      if (isCodeBlock) {
                                        return (
                                          <div className="relative">
                                            <pre className="!mt-0 overflow-x-auto max-w-full">
                                              <code
                                                {...props}
                                                className="block p-4 bg-zinc-950 dark:bg-zinc-900 text-zinc-50 dark:text-zinc-50 rounded-lg whitespace-pre-wrap break-words"
                                              >
                                                {code}
                                              </code>
                                            </pre>
                                          </div>
                                        );
                                      }
                                      // For inline code or simple text, render as inline
                                      return (
                                        <code
                                          {...props}
                                          className="bg-zinc-200 dark:bg-zinc-800 px-1 rounded"
                                        >
                                          {children}
                                        </code>
                                      );
                                    },
                                  }}
                                >
                                  {message.content}
                                </ReactMarkdown>
                                <div className="absolute bottom-0 end-1">
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="bg-card"
                                    onClick={() => {
                                      navigator.clipboard.writeText(
                                        message.content
                                      );
                                      setCopiedCode("full-" + i);
                                      setTimeout(
                                        () => setCopiedCode(null),
                                        2000
                                      );
                                    }}
                                    title="Copy full response"
                                  >
                                    {copiedCode === "full-" + i ? (
                                      <Check className="h-4 w-4 text-green-500" />
                                    ) : (
                                      <Copy className="h-4 w-4" />
                                    )}
                                  </Button>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                      {message.model && (
                        <span className="text-xs text-muted-foreground px-2">
                          {message.model} •{" "}
                          {t("chatbar.tokens", {
                            count: message.usage?.total_tokens,
                          })}
                        </span>
                      )}
                    </div>
                  ))}
                  {isLoading && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {t("chatbar.loading")}
                    </div>
                  )}
                </div>
              </div>

              {/* Fixed Footer */}
              <div className="z-10 shrink-0 space-y-4 border-t bg-card p-4">
                {isDocumentPage && (
                  <div className="flex items-center space-x-2">
                    <Switch
                      id="document-context"
                      checked={useDocumentContext}
                      onCheckedChange={toggleDocumentContext}
                    />
                    <Label
                      htmlFor="document-context"
                      className="flex items-center text-sm"
                    >
                      <FileText className="h-4 w-4 mr-1" />
                      {t("chatbar.buttons.useDocumentContext")}
                    </Label>
                  </div>
                )}

                <Textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    useDocumentContext
                      ? t("chatbar.placeholders.chatWithContext")
                      : t("chatbar.placeholders.chat")
                  }
                  disabled={isLoading}
                  aria-label={t("chatbar.placeholders.chat")}
                  className="min-h-[80px] max-h-[160px] resize-none bg-background"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      handleSubmit(e);
                    }
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Select value={activeModel} onValueChange={setActiveModel}>
                    <SelectTrigger aria-label="AI model" className="min-h-11 w-full max-w-[200px] bg-background text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(MODEL_CATEGORIES).map(
                        ([category, models]) => (
                          <div key={category}>
                            <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                              {category}
                            </div>
                            {models.map((model) => (
                              <SelectItem
                                key={model.id}
                                value={model.id}
                                className="flex flex-col items-start"
                              >
                                <span className="font-medium">
                                  {model.name}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {model.description}
                                </span>
                              </SelectItem>
                            ))}
                          </div>
                        )
                      )}
                    </SelectContent>
                  </Select>

                  <Button
                     type="button"
                     onClick={handleSubmit}
                     disabled={isLoading || !input.trim()}
                     size="icon"
                     aria-label="Send message"
                  >
                    {isLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </TabsContent>

            {/* Team Chat Content */}
            {showTeamChat && (
              <TabsContent
                value="teamchat"
                 className="mt-0 min-h-0 flex-1 flex-col overflow-hidden data-[state=active]:flex"
              >
                {/* Scrollable team chat area */}
                <div
                  ref={teamScrollRef}
                   className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background px-4"
                >
                  <div className="space-y-4 py-4">
                    {teamMessages.map((message) => (
                      <div
                        key={message.id}
                        className={cn(
                          "flex flex-col gap-1",
                          message.userId ===
                            user?.emailAddresses[0].emailAddress
                            ? "items-end"
                            : "items-start"
                        )}
                      >
                        <div className="flex items-center gap-2">
                          {message.userId !==
                            user?.emailAddresses[0].emailAddress && (
                            <div className="flex items-center gap-1">
                              <div className="w-6 h-6 rounded-full bg-gray-200 overflow-hidden flex items-center justify-center text-xs font-medium">
                                {message.userAvatar ? (
                                  <Image
                                    src={message.userAvatar}
                                    alt={message.userName}
                                    width={24}
                                    height={24}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  message.userName.charAt(0).toUpperCase()
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                        <div
                           className={cn(
                            "max-w-full rounded-lg px-4 py-3 [overflow-wrap:anywhere]",
                            message.userId ===
                              user?.emailAddresses[0].emailAddress
                              ? "bg-primary text-primary-foreground"
                              : "border bg-secondary"
                          )}
                        >
                          {message.content}
                        </div>
                        <span className="text-xs text-muted-foreground px-2">
                          {message.timestamp?.toDate
                            ? message.timestamp
                              .toDate()
                              .toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : t("chatbar.justNow")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Fixed Footer for Team Chat */}
                <div className="z-10 shrink-0 border-t bg-card p-4">
                  <form
                    onSubmit={handleTeamChatSubmit}
                    className="flex items-center gap-2"
                  >
                    <Textarea
                      value={teamChatInput}
                      onChange={(e) => setTeamChatInput(e.target.value)}
                      placeholder={t("chatbar.placeholders.teamChat")}
                      aria-label={t("chatbar.placeholders.teamChat")}
                      className="min-h-[60px] max-h-[120px] resize-none bg-background"
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          handleTeamChatSubmit(e);
                        }
                      }}
                    />
                    <Button
                      type="submit"
                      size="icon"
                      disabled={!teamChatInput.trim()}
                      aria-label="Send to team chat"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </form>
                </div>
              </TabsContent>
            )}
          </Tabs>
        </SheetContent>
      </Sheet>

      {/* API Key Settings Dialog */}
      <APIKeySettings
        open={showAPIKeySettings}
        onOpenChange={setShowAPIKeySettings}
      />
    </>
  );
}

export default Chatbar;
