"use client";

import React, { useState, useRef } from "react";
import { createReactBlockSpec } from "@blocknote/react";
import {
  ExternalLink,
  Copy,
} from "lucide-react";
import { toast } from "sonner";
import { isValidUrl } from "@/lib/linkPreview";

interface VideoEmbedProps {
  block: {
    props: {
      url: string;
      caption?: string;
    };
  };
}

const VideoEmbedComponent = ({ block }: VideoEmbedProps) => {
  const [error, setError] = useState(false);
  const [showContextMenu, setShowContextMenu] = useState(false);
  const [contextMenuPosition, setContextMenuPosition] = useState({
    x: 0,
    y: 0,
  });
  const [width, setWidth] = useState<number>(100);
  const containerRef = useRef<HTMLDivElement>(null);

  const url = block?.props?.url || '';
  const caption = block?.props?.caption || '';

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setContextMenuPosition({ x: e.clientX, y: e.clientY });
    setShowContextMenu(true);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(url);
    toast.success("Video URL copied to clipboard!");
    setShowContextMenu(false);
  };

  const handleOpenInBrowser = () => {
    // Scheme check at open time, not just at insert time: block props are
    // collaborator-mutable after insert (multiplayer sync, version restore,
    // JSON import), so a javascript: URL can be planted post-insert.
    if (isValidUrl(url)) {
      window.open(url, "_blank", "noopener,noreferrer");
    } else {
      toast.error("This link cannot be opened");
    }
    setShowContextMenu(false);
  };

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = containerRef.current?.offsetWidth || 0;

    const handleMouseMove = (e: MouseEvent) => {
      const deltaX = e.clientX - startX;
      const newWidth = Math.max(
        200,
        Math.min(startWidth + deltaX, window.innerWidth - 100)
      );
      if (containerRef.current) {
        const percentage =
          (newWidth / containerRef.current.parentElement!.offsetWidth) * 100;
        setWidth(Math.min(100, Math.max(20, percentage)));
      }
    };

    const handleMouseUp = () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  };

  const setPresetSize = (size: "small" | "medium" | "large" | "full") => {
    const sizes = { small: 40, medium: 60, large: 80, full: 100 };
    setWidth(sizes[size]);
    toast.success(`Size set to ${size}`);
  };

  React.useEffect(() => {
    const handleClickOutside = () => setShowContextMenu(false);
    if (showContextMenu) {
      document.addEventListener("click", handleClickOutside);
      return () => document.removeEventListener("click", handleClickOutside);
    }
  }, [showContextMenu]);

  if (!block) return null;

  // Extract YouTube video ID
  const getYouTubeId = (url: string): string | null => {
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&?\s]+)/,
      /youtube\.com\/shorts\/([^&?\s]+)/,
    ];

    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match) return match[1];
    }
    return null;
  };

  // Extract Vimeo video ID
  const getVimeoId = (url: string): string | null => {
    const match = url.match(/vimeo\.com\/(\d+)/);
    return match ? match[1] : null;
  };

  const youtubeId = getYouTubeId(url);
  const vimeoId = getVimeoId(url);

  // F12 closure: only the first-party supported providers are ever framed.
  // Arbitrary https URLs used to pass through verbatim into the iframe sink
  // (attacker co-editor frames phishing/clickjacking pages for every
  // viewer); anything else renders as a link card below.
  const embedUrl = youtubeId
    ? `https://www.youtube.com/embed/${youtubeId}`
    : vimeoId
      ? `https://player.vimeo.com/video/${vimeoId}`
      : null;

  // Only http(s) URLs may reach the iframe sink (block props are
  // collaborator-mutable, so a javascript:/data: URL can be planted
  // post-insert).
  const safeEmbedUrl =
    embedUrl !== null && isValidUrl(embedUrl) ? embedUrl : null;
  const isSafeLinkTarget = isValidUrl(url);

  if (error || !url || !isSafeLinkTarget) {
    return (
      <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 my-2 bg-gray-50 dark:bg-gray-800/50">
        <div className="text-center text-gray-500 dark:text-gray-400 text-sm">
          Failed to load video
        </div>
      </div>
    );
  }

  if (!safeEmbedUrl) {
    // Legitimate non-embeddable video link: degrade to a link card instead
    // of framing an arbitrary site.
    return (
      <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 my-2 bg-gray-50 dark:bg-gray-800/50">
        <div className="text-center text-gray-500 dark:text-gray-400 text-sm">
          <p>This video can&apos;t be embedded here (only YouTube and Vimeo links are embedded).</p>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="mt-2 inline-block text-blue-500 hover:underline"
          >
            Open video in a new tab
          </a>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden my-2 bg-white dark:bg-gray-800/50 hover:border-blue-400 dark:hover:border-blue-600 transition-colors group relative"
      onContextMenu={handleContextMenu}
      style={{ width: `${width}%`, margin: "8px auto" }}
    >
      {/* Size Control Buttons */}
      <div className="absolute top-2 right-2 z-10 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1 bg-black/50 rounded-md p-1">
        <button
          onClick={() => setPresetSize("small")}
          className="text-white text-xs px-2 py-1 hover:bg-white/20 rounded"
          title="Small (40%)"
        >
          S
        </button>
        <button
          onClick={() => setPresetSize("medium")}
          className="text-white text-xs px-2 py-1 hover:bg-white/20 rounded"
          title="Medium (60%)"
        >
          M
        </button>
        <button
          onClick={() => setPresetSize("large")}
          className="text-white text-xs px-2 py-1 hover:bg-white/20 rounded"
          title="Large (80%)"
        >
          L
        </button>
        <button
          onClick={() => setPresetSize("full")}
          className="text-white text-xs px-2 py-1 hover:bg-white/20 rounded"
          title="Full (100%)"
        >
          Full
        </button>
      </div>

      {/* Resize Handle */}
      <div
        className="absolute right-0 top-0 bottom-0 w-1 cursor-ew-resize opacity-0 group-hover:opacity-100 hover:bg-blue-500 transition-all z-10"
        onMouseDown={handleResizeStart}
        title="Drag to resize"
      />

      <div className="aspect-video w-full bg-black">
        <iframe
          src={safeEmbedUrl}
          className="w-full h-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          title="Video player"
          onError={() => setError(true)}
        />
      </div>
      {caption && (
        <div className="p-2 text-sm text-gray-600 dark:text-gray-400 border-t border-gray-200 dark:border-gray-700">
          {caption}
        </div>
      )}
      <div className="p-3 flex items-center justify-between bg-gray-50 dark:bg-gray-800">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <span className="text-xs text-gray-600 dark:text-gray-400 truncate">
            {url}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handleCopyLink}
            className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
            title="Copy link"
          >
            <Copy className="h-4 w-4 text-gray-500 dark:text-gray-400" />
          </button>
          <button
            onClick={handleOpenInBrowser}
            className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
            title="Open in browser"
          >
            <ExternalLink className="h-4 w-4 text-gray-500 dark:text-gray-400" />
          </button>
        </div>
      </div>
      {showContextMenu && (
        <ContextMenu
          x={contextMenuPosition.x}
          y={contextMenuPosition.y}
          onCopyLink={handleCopyLink}
          onOpenInBrowser={handleOpenInBrowser}
        />
      )}
    </div>
  );
};

const ContextMenu = ({
  x,
  y,
  onCopyLink,
  onOpenInBrowser,
}: {
  x: number;
  y: number;
  onCopyLink: () => void;
  onOpenInBrowser: () => void;
}) => {
  return (
    <div
      className="fixed bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg py-1 z-50 min-w-[160px]"
      style={{ top: y, left: x }}
    >
      <button
        onClick={onCopyLink}
        className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
      >
        <Copy className="h-4 w-4" />
        Copy Video URL
      </button>
      <button
        onClick={onOpenInBrowser}
        className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
      >
        <ExternalLink className="h-4 w-4" />
        Open in Browser
      </button>
    </div>
  );
};

// Define the spec separately
const videoEmbedSpec = {
  type: "videoEmbed" as const,
  propSchema: {
    url: {
      default: "" as const,
    },
    caption: {
      default: "" as const,
    },
    name: {
      default: "" as const,
    },
  },
  content: "none" as const,
  isFileBlock: false,
};

// In @blocknote 0.57, createReactBlockSpec returns a spec FACTORY that must
// be called to produce the actual block spec object — registering the
// factory itself in a schema crashes with
// "Cannot read properties of undefined (reading 'layoutOnly')".
export const VideoEmbed = createReactBlockSpec(videoEmbedSpec, {
  render: (props) => <VideoEmbedComponent block={props.block as any} />, // eslint-disable-line @typescript-eslint/no-explicit-any
})();
