"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import Link from "next/link";
import { ArrowUpRight, FileText, Scan, Search, Tag, X } from "lucide-react";
import { Button } from "./ui/button";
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
  const [search, setSearch] = useState("");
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

          }
        });

        setGraphData({ nodes, links });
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
  const visibleDocuments = useMemo(() => documents.filter(node => node.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())), [documents, search]);
  // The canvas replaces link endpoint IDs with node references during layout.
  const idOf = (endpoint: string | GraphNode) => typeof endpoint === "string" ? endpoint : endpoint.id;
  const activeLinks = useMemo(() => new Set(graphData.links.filter(link => idOf(link.source) === selected || idOf(link.target) === selected)), [graphData, selected]);
  const neighborIds = useMemo(() => new Set([...activeLinks].map(link => idOf(link.source) === selected ? idOf(link.target) : idOf(link.source))), [activeLinks, selected]);
  const activeNode = graphData.nodes.find(node => node.id === selected);
  const related = graphData.nodes.filter(node => neighborIds.has(node.id));

  return (
    <main className="mx-auto w-full max-w-[110rem] px-3 py-6 sm:px-7 lg:px-9">
      <h1 className="desk-title">{t("sidebar.graph")}</h1>
      <p className="mb-6 mt-2 max-w-prose text-sm text-muted-foreground">Explore how your documents connect through tags.</p>
      <div className="grid overflow-hidden rounded-xl border bg-card lg:grid-cols-[minmax(0,1fr)_16rem]">
       <section className="min-w-0">
        <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 border-b px-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><FileText size={15} /> Documents</span>
          <span className="inline-flex items-center gap-1.5"><Tag size={15} className="text-ring" /> Tags</span>
          <Button className="ms-auto" type="button" size="sm" variant="ghost" disabled={!documents.length}
            onClick={() => graphRef.current?.zoomToFit(0, 44)}><Scan size={15} /> Fit graph</Button>
        </div>
        <div ref={container} className="h-[49dvh] min-h-64 min-w-0 overflow-hidden lg:h-[65dvh]" role="group" aria-label={t("sidebar.graph")}>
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
          linkColor={link => activeLinks.has(link) ? (isDarkMode ? "#edbf70" : "#935d15") : selected ? (isDarkMode ? "#353128" : "#e9e3d9") : (isDarkMode ? "#665a46" : "#c9bdab")}
          backgroundColor={isDarkMode ? "#25231e" : "#fffdf7"}
          nodeCanvasObject={(node, ctx, globalScale) => {
            const label = node.name as string;
            const fontSize = 12 / globalScale;
            const focused = node.id === selected;
            const adjacent = neighborIds.has(node.id);
            ctx.save();
            if (selected && !focused && !adjacent) ctx.globalAlpha = .28;
            ctx.font = `${fontSize}px Sans-Serif`;

            ctx.fillStyle = node.kind === "tag" ? (isDarkMode ? "#edbf70" : "#935d15") : (isDarkMode ? "#f4eee1" : "#27251f");
            ctx.beginPath();
            ctx.arc(node.x as number, node.y as number, node.val + (focused ? 2 : 0), 0, 2 * Math.PI);
            ctx.fill();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = isDarkMode ? 'white' : 'black';
            if (focused || adjacent || (!selected && (node.kind === "tag" || globalScale >= 1.5 || documents.length < 9))) {
              ctx.fillText(label.length > 36 ? `${label.slice(0, 35)}…` : label, node.x as number, (node.y as number) + node.val as number + fontSize);
            }
            ctx.restore();
          }}
          onBackgroundClick={() => setSelected(null)}
          onNodeClick={(node) => {
            setSelected(current => current === node.id ? null : node.id);
          }}
        />
        )}
        </div>
       </section>
       {documents.length > 0 && <aside className="flex max-h-96 min-w-0 flex-col overflow-auto border-t bg-secondary/35 lg:max-h-[calc(65dvh+3rem)] lg:border-s lg:border-t-0">
         {activeNode ? <section className="border-b p-3">
           <div className="flex items-start gap-1">
             <h2 dir="auto" className="min-w-0 flex-1 break-words pt-2 font-semibold">{activeNode.name}</h2>
             <Button size="icon" variant="ghost" type="button" aria-label="Clear graph selection" onClick={() => setSelected(null)}><X size={16} /></Button>
           </div>
           {activeNode.kind === "document" && <Link href={`/doc/${encodeURIComponent(activeNode.id)}`} className="inline-flex min-h-11 items-center gap-1 text-sm underline underline-offset-4">Open document <ArrowUpRight size={14} /></Link>}
           <p className="mb-1 text-xs text-muted-foreground">{activeNode.kind === "tag" ? "Documents with this tag" : "Connected tags"}</p>
           {related.length ? <ul className="grid gap-1">{related.map(node => <li key={node.id}>
             <button type="button" dir="auto" className="min-h-10 w-full break-words rounded bg-card px-2 text-start text-sm hover:bg-accent" onClick={() => setSelected(node.id)}>{node.name}</button>
           </li>)}</ul> : <p className="text-sm text-muted-foreground">No connected tags.</p>}
         </section> : null}
         <div className="p-3">
           <h2 className="mb-2 text-sm font-semibold">Documents ({documents.length})</h2>
           <label className="flex min-h-11 items-center gap-2 rounded-md border border-input bg-card px-2 focus-within:outline-2 focus-within:outline-ring">
             <Search size={15} aria-hidden="true" /><input type="search" aria-label="Find a graph document" placeholder="Find a document" value={search}
               onChange={event => setSearch(event.target.value)} className="min-w-0 flex-1 text-sm outline-none" />
           </label>
         </div>
         <ul className="space-y-0.5 px-3 pb-3">
           {visibleDocuments.map(node => <li key={node.id}>
             <button type="button" aria-pressed={selected === node.id} dir="auto" onClick={() => setSelected(node.id)}
               className="min-h-11 w-full break-words rounded-md px-2 text-start text-sm hover:bg-muted aria-pressed:bg-accent aria-pressed:text-accent-foreground">{node.name}</button>
           </li>)}
           {!visibleDocuments.length && <li role="status" className="px-2 py-3 text-sm text-muted-foreground">No matching documents.</li>}
         </ul>
       </aside>}
      </div>
    </main>
  );
})

export default KnowledgeGraph;
