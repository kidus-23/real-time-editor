"use client";

import { useRoom, useSelf } from "@liveblocks/react/suspense";
import { useState, useEffect, useCallback, useMemo, memo } from "react";
import * as Y from "yjs";
import { LiveblocksYjsProvider } from "@liveblocks/yjs";
import { withCollaboration, type CollaborationOptions } from "@blocknote/core/yjs";
import { yUndoPluginKey } from "y-prosemirror";
import { BlockNoteView } from "@blocknote/shadcn";
import "@blocknote/shadcn/style.css";
import "@blocknote/core/fonts/inter.css";
import stringToColor from "@/lib/stringToColor";
import {
  BlockNoteEditor,
  BlockNoteSchema,
  defaultBlockSpecs,
  filterSuggestionItems,
  insertOrUpdateBlockForSlashMenu,
  PartialBlock,
} from "@blocknote/core";
import TranslateDocument from "./TranslateDocument";
import Summarize from "./Summarize";
import Composer from "./Composer";
import QuestionGenerator from "./QuestionGenerator";
import { saveDocumentContent } from "@/actions/actions";
import { LinkPreview } from "./embed/LinkPreview";
import { useLinkPreviewDetection } from "./embed/useLinkPreviewDetection";
import { VideoEmbed } from "./embed/VideoEmbed";
import { ImageEmbed } from "./embed/ImageEmbed";
import { MermaidEmbed } from "./embed/MermaidEmbed";
import { MessageSquare, BrainCircuit, ChevronDown, ImageIcon, Link2, Video, Wand2 } from "lucide-react";
import { useAutoSave } from "@/hooks/useAutoSave";
import { toast } from "sonner";
import {
  FormattingToolbar,
  FormattingToolbarController,
  BlockTypeSelect,
  BasicTextStyleButton,
  TextAlignButton,
  ColorStyleButton,
  NestBlockButton,
  UnnestBlockButton,
  CreateLinkButton,
  SuggestionMenuController,
  getDefaultReactSlashMenuItems,
} from "@blocknote/react";

type EditorProps = {
  doc: Y.Doc;
  provider: LiveblocksYjsProvider;
  darkMode: boolean;
  editor: BlockNoteEditor;
  onCommentClick?: (selectedText: string) => void;
};

const insertMermaid = (editor: BlockNoteEditor) => ({
  title: "Mermaid Diagram",
  onItemClick: () => {
    editor.insertBlocks(
      [
        {
          type: "mermaid" as any, // eslint-disable-line @typescript-eslint/no-explicit-any
          props: {
            code: "graph TD;\n    A-->B;\n    A-->C;\n    B-->D;\n    C-->D;",
          },
        } as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      ],
      editor.getTextCursorPosition().block,
      "after"
    );
  },
  aliases: ["mermaid", "diagram", "graph", "flowchart", "chart"],
  group: "Diagrams",
  icon: <BrainCircuit size={18} />,
});

const embedCommands = [
  { type: "linkPreview", title: "Link preview", aliases: ["url", "bookmark", "link card"], icon: Link2 },
  { type: "videoEmbed", title: "Video embed", aliases: ["youtube", "vimeo", "embed"], icon: Video },
  { type: "imageEmbed", title: "Image embed", aliases: ["photo", "picture", "image URL"], icon: ImageIcon },
] as const;

const BlockNote = memo(function BlockNote({
  doc,
  provider,
  darkMode,
  editor,
  roomId,
  onCommentClick,
}: EditorProps & { roomId: string }) {
  void doc;
  void provider;
  useSelf((me) => me.info);

  useLinkPreviewDetection(editor);

  const saveContent = useCallback(async (editorContent: string) => {
    const result = await saveDocumentContent(roomId, editorContent);
    if (!result.success) {
      toast.error("Changes could not be saved; retrying automatically.");
      throw new Error(result.error || "Failed to save document content");
    }
  }, [roomId]);

  const triggerSave = useAutoSave(roomId);

  useEffect(() => {
    if (!editor) return;

    const unsubscribe = editor.onChange((instance, { getChanges }) => {
      // ProseMirror nodes are immutable. Serialize only when the queued write runs.
      const snapshot = instance.prosemirrorState.doc;
      triggerSave(() => saveContent(snapshot.textBetween(0, snapshot.content.size, "\n")));

      // Auto-convert code blocks with language="mermaid" to mermaid diagram blocks
      getChanges().forEach(({ type, block }) => {
        if (type === "delete") return;
        if (
          block.type === "codeBlock" &&
          block.props?.language === "mermaid" &&
          block.content
        ) {
          // Extract the code from the content
          const code = block.content.map((c: any) => c.text || "").join(""); // eslint-disable-line @typescript-eslint/no-explicit-any
          if (code.trim()) {
            // Replace the code block with a mermaid diagram block
            editor.updateBlock(block, {
              type: "mermaid" as any, // eslint-disable-line @typescript-eslint/no-explicit-any
              props: { code },
            } as any); // eslint-disable-line @typescript-eslint/no-explicit-any
          }
        }
      });
    }, false); // Loading the room and other users' edits aren't local saves.

    return unsubscribe;
  }, [editor, triggerSave, saveContent]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || !editor.isFocused()) return;
      if (e.ctrlKey && e.shiftKey && e.key === "C") {
        e.preventDefault();
        const composerDialog = document.querySelector<HTMLButtonElement>('#editor-writing-tools [data-writing-action="compose"]');
        if (composerDialog) {
          composerDialog.click();
        }
      }
      if (e.ctrlKey && e.shiftKey && e.key === "Q") {
        e.preventDefault();
        const questionDialog = document.querySelector<HTMLButtonElement>('#editor-writing-tools [data-writing-action="questions"]');
        if (questionDialog) {
          questionDialog.click();
        }
      }

      // Markdown shortcut: '---' + Enter creates horizontal divider
      if (e.key === "Enter" && editor) {
        const currentBlock = editor.getTextCursorPosition().block;
        const blockContent = Array.isArray(currentBlock?.content)
          ? currentBlock.content.map((c: any) => c.text || "").join("") // eslint-disable-line @typescript-eslint/no-explicit-any
          : "";
        if (blockContent.trim() === "---") {
          e.preventDefault();
          // Replace current block with a divider (using a paragraph with special styling)
          editor.updateBlock(currentBlock, {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "─".repeat(50),
                styles: { textColor: "gray" },
              },
            ],
          });
          // Insert a new paragraph below for continued typing
          editor.insertBlocks(
            [{ type: "paragraph" }],
            editor.getTextCursorPosition().block,
            "after"
          );
        }
      }

    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [editor]);


  const commands = useMemo(() => [
    ...getDefaultReactSlashMenuItems(editor),
    ...embedCommands.filter(({ type }) => Object.hasOwn(editor.schema.blockSchema, type)).map(({ type, title, aliases, icon: Icon }) => ({
      title,
      aliases: [...aliases],
      group: "Embeds",
      icon: <Icon size={17} />,
      // The editor carries these runtime schema extensions alongside the default blocks.
      onItemClick: () => insertOrUpdateBlockForSlashMenu(editor, { type } as unknown as PartialBlock),
    })),
    insertMermaid(editor),
  ], [editor]);

  return (
    <div className={`relative mx-auto ${darkMode ? "dark" : ""}`}>
      <BlockNoteView
        className="min-h-[60vh] notion-editor"
        editor={editor}
        theme={darkMode ? "dark" : "light"}
        formattingToolbar={false}
        slashMenu={false}
      >
        <FormattingToolbarController
          formattingToolbar={() => (
            <FormattingToolbar>
              <BlockTypeSelect key="blockTypeSelect" />
              <BasicTextStyleButton
                basicTextStyle="bold"
                key="boldStyleButton"
              />
              <BasicTextStyleButton
                basicTextStyle="italic"
                key="italicStyleButton"
              />
              <BasicTextStyleButton
                basicTextStyle="underline"
                key="underlineStyleButton"
              />
              <BasicTextStyleButton
                basicTextStyle="strike"
                key="strikeStyleButton"
              />
              <BasicTextStyleButton
                basicTextStyle="code"
                key="codeStyleButton"
              />
              <TextAlignButton textAlignment="left" key="textAlignLeftButton" />
              <TextAlignButton
                textAlignment="center"
                key="textAlignCenterButton"
              />
              <TextAlignButton
                textAlignment="right"
                key="textAlignRightButton"
              />
              <ColorStyleButton key="colorStyleButton" />
              <NestBlockButton key="nestBlockButton" />
              <UnnestBlockButton key="unnestBlockButton" />
              <CreateLinkButton key="createLinkButton" />
              <button
                 type="button"
                 className="bn-button bn-toolbar-button grid size-9 place-items-center rounded-md text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                data-test="comment-button"
                aria-label="Add Comment"
                onClick={() => {
                  const selectedText = editor?.getSelectedText() || "";
                  if (selectedText && onCommentClick) {
                    onCommentClick(selectedText);
                  }
                }}
                key="commentButton"
              >
                <MessageSquare size={18} strokeWidth={2} />
              </button>
            </FormattingToolbar>
          )}
        />
        <SuggestionMenuController
          triggerCharacter={"/"}
          getItems={async query => filterSuggestionItems(commands, query.trim())}
        />
      </BlockNoteView>
    </div>
  );
});

type EditorComponentProps = {
  savedText: string;
  darkMode?: boolean;
  onEditorReady?: (editor: BlockNoteEditor | null) => void;
  onCommentClick?: (selectedText: string) => void;
  onUndoManagerReady?: (undoManager: Y.UndoManager | null) => void;
};

function Editor({
  savedText,
  darkMode = false,
  onEditorReady,
  onCommentClick,
  onUndoManagerReady,
}: EditorComponentProps) {
  const room = useRoom();
  const [doc, setDoc] = useState<Y.Doc | null>(null);
  const [provider, setProvider] = useState<LiveblocksYjsProvider | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [editor, setEditor] = useState<BlockNoteEditor<any> | null>(null);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [initialText] = useState(savedText);
  const [toolsPinned, setToolsPinned] = useState(false);
  const [toolsHovered, setToolsHovered] = useState(false);
  const toolsOpen = toolsPinned || toolsHovered;

  useEffect(() => {
    if (!room) {
      return;
    }

    const yDoc = new Y.Doc();
    const yProvider = new LiveblocksYjsProvider(room, yDoc);
    const yFragment = yDoc.getXmlFragment("root");

    const timeout = setTimeout(() => setFailed(true), 15000);
    const initializeEditor = (synced: boolean) => {
      if (!synced) return;
      yProvider.off("sync", initializeEditor);
      clearTimeout(timeout);
      setFailed(false);
      try {
        const customPasteHandler = async (context: {
          event: ClipboardEvent;
          editor: BlockNoteEditor;
          defaultPasteHandler: () => boolean;
        }) => {
          const { event, editor, defaultPasteHandler } = context;
          const clipboardData = event.clipboardData;

          if (!clipboardData) {
            return defaultPasteHandler(); // Fallback for no data
          }

          const items = Array.from(clipboardData.items);
          let imageUrl: string | null = null;

          // Case 1: Local image from clipboard/files (e.g., Ctrl+V copied image)
          const imageItem = items.find((item) => item.type.startsWith("image/"));
          if (imageItem) {
            event.preventDefault(); // Stop default paste
            const file = imageItem.getAsFile();
            if (file && file.type.startsWith("image/")) {
              if (file.size > 5 * 1024 * 1024) {
                toast.error("Image too large (max 5MB)");
                return true;
              }
              // Convert to data URL
              const reader = new FileReader();
              imageUrl = await new Promise<string>((resolve, reject) => {
                reader.onload = () => resolve(reader.result as string);
                reader.onerror = reject;
                reader.readAsDataURL(file);
              });
            }
          }

          // Case 2: Pasted HTML with <img> tag (e.g., from Google)
          if (!imageUrl) {
            const html = clipboardData.getData("text/html");
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, "text/html");
            const img = doc.querySelector("img");
            if (img && img.src && !img.src.startsWith("data:")) {
              event.preventDefault();
              imageUrl = img.src;
            }
          }

          // Case 3: Plain URL (fallback for direct URL paste)
          if (!imageUrl) {
            const text = clipboardData.getData("text/plain").trim();
            if (text.match(/\.(jpg|jpeg|png|gif|webp)$/i) || text.startsWith("http") && text.includes("images")) {
              imageUrl = text;
            }
          }

          // Insert the custom imageEmbed block if we have a URL
          if (imageUrl) {
            const newBlock: PartialBlock = {
              type: "imageEmbed" as any, // eslint-disable-line @typescript-eslint/no-explicit-any
              props: {
                url: imageUrl,
                caption: "",
              },
            };
            // Insert at the current cursor position
            const selection = editor.getSelection();
            if (selection?.blocks?.[0]) {
              // Insert after the selected block
              await editor.insertBlocks([newBlock], selection.blocks[0], "after");
            } else {
              // Insert at cursor position when no selection
              const cursorBlock = editor.getTextCursorPosition().block;
              if (cursorBlock) {
                await editor.insertBlocks([newBlock], cursorBlock, "after");
              } else {
                // Fallback: insert at the end if no cursor position
                const allBlocks = editor.document;
                const lastBlock = allBlocks[allBlocks.length - 1];
                if (lastBlock) {
                  await editor.insertBlocks([newBlock], lastBlock, "after");
                } else {
                  // If no blocks exist, insert as the first block
                  await editor.insertBlocks([newBlock], undefined as any, "after"); // eslint-disable-line @typescript-eslint/no-explicit-any
                }
              }
            }
            return true; // Handled
          }

          // Fallback to default for non-image pastes
          return defaultPasteHandler();
        };

        const schema = BlockNoteSchema.create({
          blockSpecs: {
            ...defaultBlockSpecs,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            linkPreview: LinkPreview as any,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            videoEmbed: VideoEmbed as any,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            imageEmbed: ImageEmbed as any,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            mermaid: MermaidEmbed as any,
          },
        });

        const blockNoteEditor = BlockNoteEditor.create(withCollaboration({
          schema,
          pasteHandler: customPasteHandler as any, // eslint-disable-line @typescript-eslint/no-explicit-any
          collaboration: {
            fragment: yFragment,
            user: {
              name: room.getSelf()?.info?.name || "Anonymous",
              color:
                room.getSelf()?.info?.color ||
                stringToColor(room.getSelf()?.info?.email || "1"),
            },
            // Liveblocks implements the cursor protocol with its own Awareness type.
            provider: yProvider as unknown as CollaborationOptions["provider"],
          },
          _tiptapOptions: {
            editorProps: {
              attributes: {
                spellcheck: "false",
              },
            },
          },
        }));

        if (initialText.trim()) {
          blockNoteEditor.onMount(() => {
            if (blockNoteEditor.isEmpty && !blockNoteEditor.document[0]?.children.length) {
              setRecovery(initialText);
            }
          });
        }

        blockNoteEditor.onMount(() => {
          onUndoManagerReady?.(yUndoPluginKey.getState(blockNoteEditor.prosemirrorState)?.undoManager ?? null);
        });

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setEditor(blockNoteEditor as BlockNoteEditor<any>);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (onEditorReady as any)?.(blockNoteEditor as any);
        setDoc(yDoc);
        setProvider(yProvider);
      } catch (error) {
        setFailed(true);
        console.error("Failed to create BlockNote editor:", error);
      }
    };

    yProvider.on("sync", initializeEditor);
    if (yProvider.synced) initializeEditor(true);

    return () => {
      clearTimeout(timeout);
      yProvider.off("sync", initializeEditor);
      onEditorReady?.(null);
      onUndoManagerReady?.(null); // Critical: notify parent that UndoManager is no longer available
      yProvider?.destroy();
      yDoc?.destroy();
    };
  }, [onEditorReady, onUndoManagerReady, room, initialText]);

  useEffect(() => {
    if (!editor || !recovery) return;
    return editor.onChange(() => {
      if (!editor.isEmpty) setRecovery(null);
    });
  }, [editor, recovery]);

  if (failed) {
    return (
      <section role="alert">
        <p>Could not load the live note. <button className="underline" onClick={() => window.location.reload()}>Retry</button></p>
        {savedText && <p className="mt-4 whitespace-pre-wrap break-words">{savedText}</p>}
      </section>
    );
  }

  if (!room) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted-foreground text-sm">
          Initializing workspace...
        </div>
      </div>
    );
  }

  if (!doc || !provider || !editor) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <div className="relative w-12 h-12">
          <div className="absolute inset-0 border-4 border-primary/20 rounded-full"></div>
          <div className="absolute inset-0 border-4 border-transparent border-t-primary border-r-primary rounded-full animate-spin"></div>
        </div>
        <div className="text-muted-foreground text-sm">Loading editor...</div>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="relative z-20 mx-4 mb-3 flex min-h-11 justify-center sm:mx-7"
        onPointerEnter={event => { if (event.pointerType === "mouse") setToolsHovered(true); }}
        onPointerLeave={() => setToolsHovered(false)}
        onKeyDown={event => {
          if (event.key === "Escape" && toolsOpen && !event.defaultPrevented) {
            setToolsPinned(false);
            setToolsHovered(false);
            event.currentTarget.querySelector("button")?.focus();
          }
        }}>
        <button type="button" aria-expanded={toolsOpen} aria-controls="editor-writing-tools"
          className="flex min-h-11 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring"
          onClick={() => { setToolsPinned(!toolsPinned); setToolsHovered(false); }}>
          <Wand2 size={16} aria-hidden="true" />
          AI writing tools
          <ChevronDown size={15} aria-hidden="true" className={toolsOpen ? "rotate-180" : ""} />
        </button>
        <div id="editor-writing-tools" hidden={!toolsOpen}
          className="absolute inset-x-0 top-full pt-1">
          <div className="mx-auto flex w-fit max-w-full flex-wrap justify-center gap-2 rounded-xl border bg-popover p-2 shadow-lg">
            <TranslateDocument doc={doc} editor={editor} />
            <Summarize editor={editor} />
            <Composer editor={editor} />
            <QuestionGenerator editor={editor} />
          </div>
        </div>
      </div>

      {/* Editor with top margin to create space */}
      <div className="mt-12">
        {recovery && (
          <section className="mb-6 rounded border p-4">
            <p>The live note is empty. Here’s the last saved text.</p>
            <p className="my-4 whitespace-pre-wrap break-words">{recovery}</p>
            <button className="underline" onClick={() => {
              if (!provider.synced) {
                toast.error("Wait for the note to reconnect before restoring.");
                return;
              }
              if (!editor.isEmpty || editor.document[0]?.children.length) {
                setRecovery(null);
                return;
              }
              editor.replaceBlocks(editor.document, recovery.split(/\r?\n/).map(content => ({
                type: "paragraph" as const, content,
              })));
              setRecovery(null);
            }}>Restore saved text</button>
          </section>
        )}
        <BlockNote
          doc={doc}
          provider={provider}
          editor={editor}
          darkMode={darkMode}
          roomId={room.id}
          onCommentClick={onCommentClick}
        />
      </div>
    </div>
  );
}

export default Editor;
