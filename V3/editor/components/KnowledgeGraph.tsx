"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import Link from "next/link";
import { FileText, Tag } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { db } from '@/firebase';
import { useUser } from '@clerk/nextjs';
import ForceGraph2D from 'react-force-graph-2d';
import { useTheme } from 'next-themes';

interface GraphNode {
  id: string;
  name: string;
  val: number; // Size of node
  kind: "document" | "tag";
}

interface GraphLink {
  source: string;
  target: string;
  value: number; // Strength of connection
}

interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

const KnowledgeGraph = memo(function KnowledgeGraph() {
  const { user, isLoaded } = useUser();
  const { t } = useTranslation();
  const email = user?.primaryEmailAddress?.emailAddress;
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({width: 0, height: 0});
  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], links: [] });
  const [loading, setLoading] = useState<boolean>(true);
  const graphRef = useRef<any>(null);
  const { resolvedTheme } = useTheme();
  const isDarkMode = resolvedTheme === 'dark';

  useEffect(() => {
    if (!email) return;
    let cancelled = false;

    const fetchDocumentsAndBuildGraph = async () => {
      setLoading(true);
      setFailed(false);
      try {
        const roomsSnapshot = await getDocs(collection(db, 'users', email, 'rooms'));
        const roomIds = roomsSnapshot.docs.map(room => room.id);

        // Fetch document data including tags
        const documents: Array<{ id: string; title: string; tags: string[] }> = [];

        for (let i = 0; i < roomIds.length; i += 12) {
          if (cancelled) return;
          const batch = await Promise.all(roomIds.slice(i, i + 12).map(id => getDoc(doc(db, 'documents', id))));
          batch.forEach(snapshot => {
            const data = snapshot.data();
            if (!data) return;
            documents.push({
              id: snapshot.id,
              title: data.title || 'Untitled',
              tags: Array.isArray(data.tags) ? data.tags : []
            });
          });
        }

        // Build graph data
        const nodes: GraphNode[] = [];
        const links: GraphLink[] = [];
        if (cancelled) return;
        const tagMap: Record<string, string[]> = Object.create(null);
        const pairs = new Map<string, GraphLink>();

        // Add document nodes
        documents.forEach(doc => {
          nodes.push({
            id: doc.id,
            name: doc.title,
            val: 5, // Document nodes are larger
            kind: "document"
          });

          // Process tags
          new Set(doc.tags).forEach(tag => {
            if (typeof tag !== "string" || !tag.trim()) return;
            if (!tagMap[tag]) {
              tagMap[tag] = [];
            }
            tagMap[tag].push(doc.id);
          });
        });

        // Add tag nodes and create links
        Object.entries(tagMap).forEach(([tag, docIds]) => {
          const tagId = `tag/${tag}`;

          if (docIds.length > 0) {
            nodes.push({
              id: tagId,
              name: tag,
              val: 3, // Tag nodes are smaller
              kind: "tag"
            });

            // Create links between tags and documents
            docIds.forEach(docId => {
              links.push({
                source: tagId,
                target: docId,
                value: 1
              });
            });

            // Create links between documents that share tags
            if (docIds.length > 1) {
              for (let i = 0; i < docIds.length; i++) {
                for (let j = i + 1; j < docIds.length; j++) {
                  const key = `${docIds[i]}/${docIds[j]}`;
                  const existingLink = pairs.get(key);

                  if (existingLink) {
                    existingLink.value += 1; // Strengthen existing link
                  } else {
                    pairs.set(key, {
                      source: docIds[i],
                      target: docIds[j],
                      value: 1
                    });
                  }
                }
              }
            }
          }
        });

        setGraphData({ nodes, links: links.concat(Array.from(pairs.values())) });
        setSelected(null);
      } catch (error) {
        if (cancelled) return;
        setFailed(true);
        console.error('Error building knowledge graph:', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchDocumentsAndBuildGraph();
    return () => { cancelled = true; };
  }, [email, retry]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({width, height});
    });
    observer.observe(container.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (graphRef.current && graphData.nodes.length > 0) {
      // Center and zoom the graph for better visibility
      const timer = setTimeout(() => graphRef.current?.zoomToFit(400, 50), 500);
      return () => clearTimeout(timer);
    }
  }, [graphData, size]);

  const documents = useMemo(() => graphData.nodes.filter(node => node.kind === "document"), [graphData]);
  const activeLinks = useMemo(() => {
    if (!selected) return new Set<GraphLink>();
    // The canvas replaces link endpoint IDs with node references during layout.
    const idOf = (endpoint: string | GraphNode) => typeof endpoint === "string" ? endpoint : endpoint.id;
    return new Set(graphData.links.filter(link => idOf(link.source) === selected || idOf(link.target) === selected));
  }, [graphData, selected]);
  const activeNode = graphData.nodes.find(node => node.id === selected);

  return (
    <main className="desk-page">
      <h1 className="desk-title">{t("sidebar.graph")}</h1>
      <p className="mb-6 mt-2 max-w-prose text-sm text-muted-foreground">Explore how your documents connect through tags.</p>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="inline-flex items-center gap-2"><FileText size={16} /> {t("sidebar.myDocuments")}</span>
        <span className="inline-flex items-center gap-2"><Tag size={16} className="text-ring" /> Tags</span>
        {activeNode && <button className="min-h-11 max-w-full break-all rounded bg-accent px-3 text-accent-foreground" onClick={() => setSelected(null)}>
          Clear selection: {activeNode.name}
        </button>}
      </div>
      <div className="grid overflow-hidden rounded-lg border bg-card lg:grid-cols-[minmax(0,1fr)_15rem]">
       <div ref={container} className="h-[44dvh] min-h-64 min-w-0 overflow-hidden lg:h-[60dvh]" role="group" aria-label={t("sidebar.graph")}>
        {failed ? <p className="p-5" role="alert">Could not load the graph. <button className="min-h-11 underline" onClick={() => setRetry(value => value + 1)}>Retry</button></p> :
          isLoaded && !email ? <p className="p-5">Sign in to see your document graph.</p> :
          loading || !size.width ? <p role="status" className="p-5 text-muted-foreground">Loading graph…</p> :
          !documents.length ? <p className="p-5 text-muted-foreground">Create and tag a document to see its connections here.</p> : (
        <ForceGraph2D
          width={size.width}
          height={size.height}
          ref={graphRef}
          graphData={graphData}
          nodeLabel={node => {
            const label = document.createElement("span");
            label.textContent = node.name;
            return label.innerHTML;
          }}
          nodeVal="val"
          linkWidth={link => activeLinks.has(link) ? 2.5 : 1}
          linkColor={link => activeLinks.has(link) ? (isDarkMode ? "#edbf70" : "#935d15") : isDarkMode ? "#514a3e" : "#c9bdab"}
          backgroundColor={isDarkMode ? "#25231e" : "#fffdf7"}
          nodeCanvasObject={(node, ctx, globalScale) => {
            const label = node.name as string;
            const fontSize = 14 / globalScale;
            ctx.font = `${fontSize}px Sans-Serif`;

            ctx.fillStyle = node.kind === "tag" ? (isDarkMode ? "#edbf70" : "#935d15") : (isDarkMode ? "#f4eee1" : "#27251f");
            ctx.beginPath();
            ctx.arc(node.x as number, node.y as number, node.val as number, 0, 2 * Math.PI);
            ctx.fill();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = isDarkMode ? 'white' : 'black';
            if (!selected || node.id === selected || globalScale > 1.3) {
              ctx.fillText(label.length > 36 ? `${label.slice(0, 35)}…` : label, node.x as number, (node.y as number) + node.val as number + fontSize);
            }
          }}
          onNodeClick={(node) => {
            setSelected(current => current === node.id ? null : node.id);
          }}
        />
        )}
       </div>
       {documents.length > 0 && <aside className="max-h-64 overflow-auto border-t bg-secondary/40 lg:max-h-[60dvh] lg:border-s lg:border-t-0">
         <h2 className="border-b px-4 py-3 text-sm font-semibold">{t("sidebar.myDocuments")} ({documents.length})</h2>
         {activeNode?.kind === "document" && (
           <Link className="block break-all border-b bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground underline" href={`/doc/${encodeURIComponent(activeNode.id)}`}>
             {activeNode.name}
           </Link>
         )}
         <ul className="divide-y">
           {documents.map(node => <li key={node.id}>
             <Link prefetch={false} href={`/doc/${encodeURIComponent(node.id)}`} dir="auto" className="flex min-h-11 items-center break-all px-4 text-sm hover:bg-muted hover:underline">{node.name}</Link>
           </li>)}
         </ul>
       </aside>}
      </div>
    </main>
  );
})

export default KnowledgeGraph;
