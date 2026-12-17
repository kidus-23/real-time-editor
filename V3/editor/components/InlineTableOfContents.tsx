'use client';

import { useEffect, useState, useCallback } from 'react';
import { ChevronRight } from 'lucide-react';

interface Heading {
  id: string;
  text: string;
  level: number;
  element: HTMLElement;
}

interface InlineTableOfContentsProps {
  containerSelector?: string;
}

export default function InlineTableOfContents({
  containerSelector = '.bn-container'
}: InlineTableOfContentsProps) {
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [open, setOpen] = useState(true);
  const [activeId, setActiveId] = useState<string>('');
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());

  // Extract headings from the editor
  const extractHeadings = useCallback(() => {
    const container = document.querySelector(containerSelector);
    if (!container) return;

    const headingElements = container.querySelectorAll('h1, h2, h3, h4, h5, h6');
    const newHeadings: Heading[] = [];

    headingElements.forEach((element, index) => {
      const htmlElement = element as HTMLElement;
      const level = parseInt(element.tagName.charAt(1));
      const text = htmlElement.textContent?.trim() || '';

      // Generate or use existing ID
      let id = htmlElement.id;
      if (!id) {
        id = `heading-${text.toLowerCase().replace(/\s+/g, '-').replace(/[^\w-]/g, '')}-${index}`;
        htmlElement.id = id;
        // Add scroll offset for smooth navigation
        htmlElement.style.scrollMarginTop = '80px';
      }

      newHeadings.push({
        id,
        text,
        level,
        element: htmlElement
      });
    });

    setHeadings(previous => previous.length === newHeadings.length &&
      previous.every((heading, i) => heading.element === newHeadings[i].element &&
        heading.text === newHeadings[i].text) ? previous : newHeadings);
  }, [containerSelector]);

  // Setup IntersectionObserver for active section tracking
  useEffect(() => {
    const container = document.querySelector(containerSelector);
    if (!container || headings.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            setActiveId(entry.target.id);
          }
        });
      },
      {
        rootMargin: '-80px 0px -50% 0px',
        threshold: [0, 0.5, 1]
      }
    );

    headings.forEach((heading) => {
      if (heading.element) {
        observer.observe(heading.element);
      }
    });

    return () => observer.disconnect();
  }, [headings, containerSelector]);

  // Re-extract headings when content changes (with debouncing)
  useEffect(() => {
    const container = document.querySelector(containerSelector);
    if (!container) {
      // Retry after a delay if container not found yet
      const retryTimeout = setTimeout(() => extractHeadings(), 500);
      return () => clearTimeout(retryTimeout);
    }

    extractHeadings();

    let debounceTimeout: NodeJS.Timeout;
    const observer = new MutationObserver(records => {
      if (!records.some(record => record.type === 'childList' ||
          record.target.parentElement?.closest('h1,h2,h3,h4,h5,h6'))) return;
      clearTimeout(debounceTimeout);
      debounceTimeout = setTimeout(() => {
        extractHeadings();
      }, 120);
    });

    observer.observe(container, {
      childList: true,
      subtree: true,
      characterData: true
    });

    return () => {
      clearTimeout(debounceTimeout);
      observer.disconnect();
    };
  }, [containerSelector, extractHeadings]);

  // Smooth scroll to heading
  const scrollToHeading = useCallback((heading: Heading, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    heading.element.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" });
  }, []);

  // Toggle collapse for nested sections
  const toggleCollapse = useCallback((id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCollapsedSections(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  // Check if heading has children
  const hasChildren = (index: number): boolean => {
    if (index >= headings.length - 1) return false;
    return headings[index + 1].level > headings[index].level;
  };

  let collapsedLevel = Infinity;

  return (
    <div className="min-w-0 self-start rounded-lg border bg-card xl:sticky xl:top-52 xl:col-start-2 xl:row-start-1">
      <button aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-3 text-start text-sm font-medium hover:bg-secondary">
        Table of Contents <ChevronRight className={`size-4 ${open ? 'rotate-90' : ''}`} />
      </button>

      {/* Table of Contents panel */}
      <nav
        hidden={!open}
        className="max-h-[30dvh] overflow-y-auto break-words border-t p-2 xl:max-h-[55dvh]"
        aria-label="Table of Contents"
        role="navigation"
        style={{
          scrollbarWidth: 'thin',
          scrollbarColor: 'rgba(156, 163, 175, 0.3) transparent'
        }}
      >
        {headings.length === 0 ? (
          <p className="p-2 text-sm text-muted-foreground">
            Add a heading to see it here.
          </p>
        ) : (
          <ul className="space-y-0.5" role="list">
            {headings.map((heading, index) => {
              if (heading.level > collapsedLevel) return null;
              collapsedLevel = collapsedSections.has(heading.id) ? heading.level : Infinity;

              const isActive = activeId === heading.id;
              const hasChild = hasChildren(index);
              const isCollapsed = collapsedSections.has(heading.id);
              const indent = (heading.level - 1) * 7;

              return (
                <li
                  key={heading.id}
                  className="relative"
                  style={{ paddingInlineStart: `${indent}px` }}
                >
                  <div className="flex items-center gap-1 group">
                    {/* Collapse/expand chevron for nested items */}
                    {hasChild && (
                      <button
                        onClick={(e) => toggleCollapse(heading.id, e)}
                        className="flex size-8 shrink-0 items-center justify-center rounded hover:bg-secondary max-md:size-11"
                        aria-label={isCollapsed ? 'Expand' : 'Collapse'}
                      >
                        <ChevronRight
                          className={`w-3 h-3 text-gray-400 transition-transform ${isCollapsed ? '' : 'rotate-90'
                            }`}
                        />
                      </button>
                    )}

                    {/* Heading link */}
                    <a
                      href={`#${heading.id}`}
                      onClick={(e) => scrollToHeading(heading, e)}
                      aria-current={isActive ? "location" : undefined}
                      className={`flex min-h-11 min-w-0 flex-1 items-center break-all rounded px-2 text-sm ${isActive
                          ? 'bg-accent font-medium text-accent-foreground'
                          : 'hover:bg-secondary hover:underline'
                        }`}
                    >
                      {heading.text}
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </nav>
    </div>
  );
}
