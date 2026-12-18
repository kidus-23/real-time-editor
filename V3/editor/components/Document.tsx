"use client";

import {
  FormEvent,
  useEffect,
  useState,
  useTransition,
  useCallback,
  useRef,
} from "react";
import { Input } from "@/components/ui/input";
import { Button } from "./ui/button";
import {
  doc,
  updateDoc,
  collection,
  Timestamp,
  getDocs,
  deleteDoc,
  arrayUnion,
  arrayRemove,
} from "firebase/firestore";
import { db } from "@/firebase";
import { useDocumentData } from "react-firebase-hooks/firestore";
import useOwner from "@/lib/useOwner";
import Editor from "./Editor";
import DeleteDocument from "./DeleteDocument";
import InviteUser from "./InviteUser";
import ManageUsers from "./ManageUsers";
import Avatars from "./Avatars";
import {
  Crown,
  MoreHorizontal,
  User,
  X,
  Plus,
  Wand2,
  MessageSquare,
  Tags,
  Clock,
  FileText,
  Users2,
  UserPlus,
  Users,
  Trash2, Maximize2, Minimize2, Expand, List,
  Undo,
  Redo,
} from "lucide-react";
import { generateTags } from "@/actions/actions";
import { getUserAPIKeysSync } from "@/lib/useUserAPIKeys";
import { updateLastOpened } from "@/actions/actions";
import { useTheme } from "next-themes";
import CommentsSidebar from "./CommentsSidebar";
import AddCommentDialog from "./AddCommentDialog";
import InlineTableOfContents from "./InlineTableOfContents";
import { query, where, onSnapshot } from "firebase/firestore";
import { toast } from "sonner";
import { useUser } from "@clerk/nextjs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import ImportExportMenu from "./ImportExportMenu";
import { useTranslation } from "@/hooks/useTranslation";
import { BlockNoteEditor } from "@blocknote/core";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./ui/tooltip";
import { useZenMode } from "@/contexts/ZenModeContext";
import VersionHistory from "./VersionHistory";
import { saveCheckpoint } from "@/lib/checkpoint";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "./ui/sheet";
import * as Y from "yjs";

type FirestoreDocument = {
  title?: string;
  content?: string;
  tags?: string[];
  [key: string]: unknown;
};

function Document({
  id,
  initialData,
}: {
  id: string;
  initialData?: FirestoreDocument | null;
}) {
  const [liveData, loading, error] = useDocumentData(doc(db, "documents", id));
  const [input, setInput] = useState("");
  const [isUpdating, startTransition] = useTransition();
  const [newTag, setNewTag] = useState("");
  const [isGeneratingTags, setIsGeneratingTags] = useState(false);
  const [isCommentsSidebarOpen, setIsCommentsSidebarOpen] = useState(false);
  const [isAddCommentDialogOpen, setIsAddCommentDialogOpen] = useState(false);
  const [selectedText, setSelectedText] = useState("");
  const [activeCommentsCount, setActiveCommentsCount] = useState(0);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const [highlightedText, setHighlightedText] = useState<
    string | null
  >(null);
  const latestTitle = useRef("");
  const isOwner = useOwner();
  const { resolvedTheme } = useTheme();
  const { user } = useUser();
  const { t } = useTranslation();
  const [blockEditor, setBlockEditor] = useState<BlockNoteEditor | null>(null);
    const { zenMode, setZenMode } = useZenMode();
    const [fullWidth, setFullWidth] = useState(false);
    const [isTocOpen, setIsTocOpen] = useState(false);
    const titleFormRef = useRef<HTMLFormElement>(null);

  // Memoize fullWidth toggle to prevent lag
  const toggleFullWidth = useCallback(() => {
    setFullWidth(prev => !prev);
  }, []);

  // Memoize TOC toggle to prevent lag
  const toggleToc = useCallback(() => {
    setIsTocOpen(prev => !prev);
  }, []);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // ============================================
  // UNDO/REDO STATE - USING YJS UNDOMANAGER ONLY
  // ============================================
  const [undoManager, setUndoManager] = useState<Y.UndoManager | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const data = liveData ?? initialData ?? null;

  const handleCommentClick = useCallback((text: string) => {
    setSelectedText(text);
    setIsAddCommentDialogOpen(true);
  }, []);

  useEffect(() => {
    if (typeof data?.title === "string") {
      setInput(data.title);
    }
  }, [data?.title]);

  // ============================================
  // CORRECT IMPLEMENTATION: Listen to Yjs UndoManager events
  // ============================================
  // This is the ONLY way to track undo/redo state in collaborative mode
  // DO NOT try to access _tiptapEditor - it will cause errors
  useEffect(() => {
    if (!undoManager) return;

    const updateUndoRedoState = () => {
      setCanUndo(undoManager.canUndo());
      setCanRedo(undoManager.canRedo());
    };

    // Set initial state
    updateUndoRedoState();

    // Listen for stack changes
    undoManager.on("stack-item-added", updateUndoRedoState);
    undoManager.on("stack-item-popped", updateUndoRedoState);

    return () => {
      undoManager.off("stack-item-added", updateUndoRedoState);
      undoManager.off("stack-item-popped", updateUndoRedoState);
    };
  }, [undoManager]);

  // ============================================
  // REMOVED: Incorrect useEffect that caused the error
  // ============================================
  // THIS CODE WAS DELETED (DO NOT ADD IT BACK):
  //
  // useEffect(() => {
  //   if (!blockEditor) return;
  //
  //   const tipTapEditor = (blockEditor as any)._tiptapEditor;
  //   if (!tipTapEditor) return;
  //
  //   const updateState = () => {
  //     setCanUndo(tipTapEditor.can().undo());  // ❌ ERROR: This doesn't exist in collaborative mode
  //     setCanRedo(tipTapEditor.can().redo());  // ❌ ERROR: This doesn't exist in collaborative mode
  //   };
  //
  //   updateState();
  //   tipTapEditor.on('transaction', updateState);
  //
  //   return () => {
  //     tipTapEditor.off('transaction', updateState);
  //   };
  // }, [blockEditor]);

  // ============================================
  // REMOVED: Incorrect handler functions
  // ============================================
  // THESE FUNCTIONS WERE DELETED (DO NOT ADD THEM BACK):
  //
  // const handleUndo = () => {
  //   if (!blockEditor) return;
  //   const tipTapEditor = (blockEditor as any)._tiptapEditor;
  //   if (tipTapEditor && tipTapEditor.can().undo()) {  // ❌ ERROR: Doesn't exist
  //     tipTapEditor.commands.undo();
  //   }
  // };
  //
  // const handleRedo = () => {
  //   if (!blockEditor) return;
  //   const tipTapEditor = (blockEditor as any)._tiptapEditor;
  //   if (tipTapEditor && tipTapEditor.can().redo()) {  // ❌ ERROR: Doesn't exist
  //     tipTapEditor.commands.redo();
  //   }
  // };

  useEffect(() => {
    if (!id) return;

    const commentsRef = collection(db, "documents", id, "comments");
    const q = query(commentsRef, where("resolved", "==", false));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setActiveCommentsCount(snapshot.size);

      },
      (error) => {
        console.error("Error fetching comments:", error);
        setActiveCommentsCount(0);
      }
    );

    return () => unsubscribe();
  }, [id]);

  useEffect(() => {
    if (id) {
      startTransition(async () => {
        await updateLastOpened(id);
      });
    }
  }, [id]);

  useEffect(() => {
    latestTitle.current = data?.title || "Untitled";
  }, [data?.title]);

  useEffect(() => {
    if (!blockEditor) return;
    let dirty = false;
    const unsubscribe = blockEditor.onChange(() => { dirty = true; }, false);
    const timer = setInterval(async () => {
      if (!dirty) return;
      dirty = false;
      try {
        const result = await saveCheckpoint(id, latestTitle.current, blockEditor);
        if (!result.success) throw new Error(result.error);
      } catch {
        dirty = true;
        toast.error("Automatic snapshot failed. Will retry in five minutes.");
      }
    }, 5 * 60 * 1000);
    return () => { clearInterval(timer); unsubscribe(); };
  }, [id, blockEditor]);

  useEffect(() => {
    const cleanupOldVersions = async () => {
      if (!id) return;

      try {
        const versionsRef = collection(db, "documents", id, "versions");
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

        const q = query(
          versionsRef,
          where("timestamp", "<", Timestamp.fromDate(sevenDaysAgo))
        );
        const snapshot = await getDocs(q);

        await Promise.all(snapshot.docs.map(version => deleteDoc(version.ref)));

        console.log(`Cleaned up ${snapshot.size} old versions`);
      } catch (error) {
        console.error("Error cleaning up old versions:", error);
      }
    };

    cleanupOldVersions();
  }, [id]);

  useEffect(() => {
    if (!highlightedText) return;
    const quote = highlightedText.split("\n").find(line => line.trim());
    const block = Array.from(document.querySelectorAll("main .bn-editor .bn-block-content"))
      .find(el => quote && el.textContent?.includes(quote));
    if (block) {
      block.scrollIntoView({ behavior: "smooth", block: "center" });
      block.classList.add("comment-highlight-active");
    } else toast.info("The quoted text has changed or was removed.");
    const timer = setTimeout(() => setHighlightedText(null), 3000);
    return () => {
      clearTimeout(timer);
      block?.classList.remove("comment-highlight-active");
    };
  }, [highlightedText]);

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4">
        <div className="relative w-16 h-16">
          <div className="absolute inset-0 border-4 border-primary/20 rounded-full"></div>
          <div className="absolute inset-0 border-4 border-transparent border-t-primary border-r-primary rounded-full animate-spin"></div>
        </div>
        <div className="text-muted-foreground text-sm font-medium">
          {t("document.status.loading")}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-red-500 dark:text-red-400 text-lg">
          {t("document.status.errorWithMessage", { message: error.message })}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-gray-500 dark:text-gray-400 text-lg">
          {t("document.status.notFound")}
        </div>
      </div>
    );
  }

  const updateTitle = (e: FormEvent) => {
    e.preventDefault();

    if (input.trim()) {
      startTransition(async () => {
        await updateDoc(doc(db, "documents", id), {
          title: input.trim(),
        }).catch(() => toast.error("Could not save the title."));
      });
    }
  };

  const handleAddTag = async (e: FormEvent) => {
    e.preventDefault();
    const tag = newTag.trim();
    if (tag) {
      // Atomic array ops: a whole-array write here overwrites tags another
      // collaborator added between their read and our write.
      startTransition(async () => {
        try {
          await updateDoc(doc(db, "documents", id), { tags: arrayUnion(tag) });
          setNewTag(current => current.trim() === tag ? "" : current);
        } catch {
          toast.error("Could not add tag.");
        }
      });
    }
  };

  const handleRemoveTag = async (index: number) => {
    const tag = (data.tags || [])[index];
    if (!tag) return;
    startTransition(async () => {
      await updateDoc(doc(db, "documents", id), { tags: arrayRemove(tag) })
        .catch(() => toast.error("Could not remove tag."));
    });
  };

  const handleGenerateTags = async () => {
    const contentToAnalyze = blockEditor?.prosemirrorState.doc.textContent ?? data.content;
    if (!contentToAnalyze?.trim()) {
      toast.info("Add content first.");
      return;
    }

    setIsGeneratingTags(true);
    try {
      const result = await generateTags(id, contentToAnalyze, getUserAPIKeysSync(user?.id).gemini);
      if (!result.success) {
        throw new Error(result.error || "Failed to generate tags");
      }
      toast.success("Tags generated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate tags.");
    } finally {
      setIsGeneratingTags(false);
    }
  };

  return (
    <div className="min-h-[calc(100dvh-69px)] w-full bg-background">
      {/* Header with document controls */}
      <header className={`sticky ${zenMode ? "top-0" : "top-[69px]"} z-10 border-b bg-card px-3 py-2 sm:px-6`}>
        <div className="w-full">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Document title form */}
            <form
              ref={titleFormRef}
              className="min-w-0 flex-[1_1_20rem] flex items-center gap-2 group relative"
              onSubmit={updateTitle}
            >
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                aria-label={t("document.placeholders.title")}
                maxLength={1000}
                className="min-h-11 min-w-0 border-0 bg-transparent px-2 font-serif text-2xl tracking-tight shadow-none hover:bg-secondary md:text-3xl dark:bg-transparent"
                placeholder={t("document.placeholders.title")}
              />
              <Button
                disabled={isUpdating}
                type="submit"
                variant="ghost"
                size="sm"
                className="min-h-11 font-medium"
              >
                {isUpdating ? t("document.actions.saving") : t("document.actions.save")}
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              {/* ============================================
                  UNDO/REDO BUTTONS - CORRECT IMPLEMENTATION
                  ============================================
                  These buttons now call undoManager directly
                  No need for intermediate handler functions
              */}
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => undoManager?.undo()}
                  disabled={!canUndo}
                  title="Undo (Ctrl+Z)"
                  className="size-11"
                >
                  <Undo className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => undoManager?.redo()}
                  disabled={!canRedo}
                  title="Redo (Ctrl+Y)"
                  className="size-11"
                >
                  <Redo className="h-4 w-4" />
                </Button>
              </div>

              <div className="hidden items-center rounded-md border bg-secondary px-3 py-1.5 text-sm text-muted-foreground sm:flex">
                {isOwner ? (
                  <div className="flex items-center gap-2">
                    <Crown size={15} className="text-ring" />
                    <span className="font-semibold">
                      {t("document.roles.owner")}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <User size={15} />
                    <span className="font-semibold">
                      {t("document.roles.editor")}
                    </span>
                  </div>
                )}
              </div>

              <Button aria-label={t("document.actions.viewComments")} variant="ghost" size="icon" className="relative size-11"
                onClick={() => setIsCommentsSidebarOpen(true)}>
                <MessageSquare size={17} />
                {activeCommentsCount > 0 && <span className="absolute end-1 top-0.5 rounded bg-accent px-1 text-xs text-accent-foreground">{activeCommentsCount}</span>}
              </Button>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      onClick={() => setZenMode(!zenMode)}
                      variant="ghost"
                      size="icon"
                      className="size-11"
                    >
                      {zenMode ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 border-0">
                    <p className="font-semibold text-sm">{zenMode ? t("zenMode.exit") : t("zenMode.enter")}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>

              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button aria-label="Document actions" variant="ghost" size="icon" className="size-11">
                    <MoreHorizontal className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem onSelect={() => setMembersOpen(true)}>
                    <div className="flex items-center gap-2 w-full">
                      <Users2 className="h-4 w-4" />
                      {t("manageUsers.button")}
                    </div>
                  </DropdownMenuItem>

                  {isOwner && <DropdownMenuItem onSelect={() => setInviteOpen(true)}>
                    <UserPlus className="h-4 w-4" />
                    {t("inviteUser.button")}
                  </DropdownMenuItem>}

                  <DropdownMenuItem>
                    <div className="flex items-center gap-2 w-full">
                      <Users className="h-4 w-4" />
                      <Avatars />
                    </div>
                  </DropdownMenuItem>

                  {/* Delete Document (Destructive Action) */}
                  {isOwner && <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                    <div className="flex items-center gap-2 w-full">
                      <Trash2 className="h-4 w-4" />
                      {t("deleteDocument.button")}
                    </div>
                  </DropdownMenuItem>}

                  <DropdownMenuItem
                    onSelect={() => setIsCommentsSidebarOpen(true)}
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="h-4 w-4" />
                        {t("document.actions.viewComments")}
                      </div>
                      {activeCommentsCount > 0 && (
                        <span className="px-1.5 py-0.5 text-xs bg-primary text-primary-foreground rounded-full">
                          {activeCommentsCount}
                        </span>
                      )}
                    </div>
                  </DropdownMenuItem>

                  <DropdownMenuItem disabled={!blockEditor} onSelect={() => setIsHistoryOpen(true)}>
                    <div className="flex items-center gap-2 w-full">
                      <Clock className="h-4 w-4" />
                      {t("document.menu.versionHistory")}
                    </div>
                  </DropdownMenuItem>

                  {/* Import/Export - Direct to Dialog */}
                  <DropdownMenuItem disabled={!blockEditor} onSelect={() => setFilesOpen(true)}>
                    <div className="flex items-center gap-2 w-full">
                      <FileText className="h-4 w-4" />
                      {t("importExport.trigger")}
                    </div>
                  </DropdownMenuItem>
                  {/* Full Width Toggle */}
                  <DropdownMenuItem onSelect={toggleFullWidth}>
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-2">
                        <Expand className="h-4 w-4" />
                        <span>Full Width</span>
                      </div>
                      <div className={`w-9 h-5 rounded-full transition-colors ${fullWidth ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'} relative`}>
                        <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${fullWidth ? 'translate-x-4' : 'translate-x-0'}`} />
                      </div>
                    </div>
                  </DropdownMenuItem>

                  {/* Table of Contents Toggle */}
                  <DropdownMenuItem onSelect={toggleToc}>
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-2">
                        <List className="h-4 w-4" />
                        <span>Table of Contents</span>
                      </div>
                      <div className={`w-9 h-5 rounded-full transition-colors ${isTocOpen ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'} relative`}>
                        <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${isTocOpen ? 'translate-x-4' : 'translate-x-0'}`} />
                      </div>
                    </div>
                  </DropdownMenuItem>

                  <DropdownMenuItem onSelect={() => setTagsOpen(true)}>
                    <Tags className="size-4" /> Document Tags
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      {membersOpen && <ManageUsers isOwner={isOwner} onClose={() => setMembersOpen(false)} />}
      {deleteOpen && isOwner && <DeleteDocument roomId={id} onClose={() => setDeleteOpen(false)} />}
      <Dialog open={tagsOpen} onOpenChange={setTagsOpen}>
        <DialogContent className="max-h-[85dvh] overflow-auto">
          <DialogTitle>Document Tags</DialogTitle>
                      {data.tags && data.tags.length > 0 ? (
                        data.tags.map((tag: string, index: number) => (
                            <div key={index} className="flex items-center justify-between w-full">
                              <span className="break-all">{tag}</span>
                              <Button
                                aria-label={`Remove tag ${tag}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveTag(index);
                                }}
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 hover:text-red-500"
                              >
                                <X size={14} />
                              </Button>
                            </div>
                        ))
                      ) : (
                          <span className="text-muted-foreground">
                            No tags yet
                          </span>
                      )}
                        <form
                          onSubmit={handleAddTag}
                          className="flex items-center gap-2 w-full"
                        >
                          <Input
                            value={newTag}
                            onChange={(e) => setNewTag(e.target.value)}
                            placeholder="Add new tag"
                            aria-label="New tag"
                            maxLength={100}
                          />
                          <Button
                            type="submit"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            aria-label="Add tag"
                            disabled={!newTag.trim() || isUpdating}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Plus size={14} />
                          </Button>
                        </form>
                      <Button variant="outline" onClick={handleGenerateTags}
                        disabled={isGeneratingTags || !blockEditor}
                      >
                        <div className="flex items-center gap-2">
                          <Wand2
                            size={14}
                            className={isGeneratingTags ? "animate-pulse" : ""}
                          />
                          <span>
                            {isGeneratingTags
                              ? "Generating tags..."
                              : "Generate Tags with AI"}
                          </span>
                        </div>
                      </Button>
        </DialogContent>
      </Dialog>

      <main className={`editor-desk mx-auto grid w-full gap-4 px-2 py-4 sm:px-6 sm:py-7 ${fullWidth ? "" : "max-w-5xl"} ${isTocOpen ? "xl:grid-cols-[minmax(0,1fr)_14rem]" : ""}`}>
        {isTocOpen && blockEditor && <InlineTableOfContents containerSelector="main .bn-editor" />}
        <div className="isolate min-h-[76dvh] min-w-0 rounded-lg border bg-card py-5 sm:py-8 xl:col-start-1 xl:row-start-1">
          <Editor
            key={id}
            savedText={typeof data.content === "string" ? data.content : ""}
            darkMode={resolvedTheme === "dark"}
            onEditorReady={setBlockEditor}
            onCommentClick={handleCommentClick}
            onUndoManagerReady={setUndoManager}
          />
        </div>
      </main>

      {isOwner && <InviteUser roomId={id} isOpen={inviteOpen} setIsOpen={setInviteOpen} />}
      {blockEditor && <ImportExportMenu key={id} editor={blockEditor} isOpen={filesOpen} setIsOpen={setFilesOpen} />}

      <CommentsSidebar
        isOpen={isCommentsSidebarOpen}
        onClose={() => setIsCommentsSidebarOpen(false)}
        roomId={id}
        isRoomOwner={isOwner}
        onCommentClick={(text) => {
          setHighlightedText(text);
          setIsCommentsSidebarOpen(false);
        }}
      />

      <AddCommentDialog
        isOpen={isAddCommentDialogOpen}
        onClose={() => {
          setIsAddCommentDialogOpen(false);
          setSelectedText("");
        }}
        roomId={id}
        selectedText={selectedText}
      />

      <Sheet open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 bg-card p-0 sm:max-w-4xl">
          <SheetHeader className="border-b pe-12">
            <SheetTitle className="font-serif text-2xl">Version history</SheetTitle>
          </SheetHeader>

          {blockEditor && (
            <VersionHistory
              documentId={id}
              editor={blockEditor}
              isOpen={isHistoryOpen}
              onClose={() => setIsHistoryOpen(false)}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default Document;
