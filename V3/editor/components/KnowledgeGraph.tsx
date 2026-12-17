"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */

import { memo, useEffect, useRef, useState } from "react";
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { db } from '@/firebase';
import { useUser } from '@clerk/nextjs';
import ForceGraph2D from 'react-force-graph-2d';
import { useTheme } from 'next-themes';

interface GraphNode {
  id: string;
  name: string;
  val: number; // Size of node
  color?: string;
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
  const { user } = useUser();
  const router = useRouter();
  const email = user?.primaryEmailAddress?.emailAddress;
  const [failed, setFailed] = useState(false);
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
            color: '#4f46e5' // Indigo for documents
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
          const tagId = `tag-${tag}`;

          if (docIds.length > 0) {
            nodes.push({
              id: tagId,
              name: tag,
              val: 3, // Tag nodes are smaller
              color: '#059669'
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
  }, [email]);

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

  return (
    <div ref={container} className="h-[calc(100dvh-70px)] w-full min-w-0 overflow-hidden">
      {failed ? <p role="alert">Could not load the graph. <button className="underline" onClick={() => window.location.reload()}>Retry</button></p> : loading || !size.width ? (
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500"></div>
        </div>
      ) : graphData.nodes.length === 0 ? (
        <div className="flex items-center justify-center h-full text-gray-500">
          <p>No connections found</p>
        </div>
      ) : (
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
          nodeColor="color"
          nodeVal="val"
          linkWidth={link => Math.sqrt(link.value)}
          linkColor={() => isDarkMode ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.2)"}
          backgroundColor={isDarkMode ? "#090e19" : "#ffffff"}
          nodeCanvasObject={(node, ctx, globalScale) => {
            const label = node.name as string;
            const fontSize = 14 / globalScale;
            ctx.font = `${fontSize}px Sans-Serif`;

            ctx.fillStyle = node.color as string;
            ctx.beginPath();
            ctx.arc(node.x as number, node.y as number, node.val as number, 0, 2 * Math.PI);
            ctx.fill();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = isDarkMode ? 'white' : 'black';
            ctx.fillText(label, node.x as number, (node.y as number) + node.val as number + fontSize);
          }}
          onNodeClick={(node) => {
            // Navigate to document if it's a document node
            if (!node.id.toString().startsWith('tag-')) {
              router.push(`/doc/${encodeURIComponent(node.id)}`);
            }
          }}
        />
      )}
    </div>
  );
})

export default KnowledgeGraph;
