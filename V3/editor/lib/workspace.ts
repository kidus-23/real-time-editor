export type Draft = {
  id: string;
  title: string;
  content: string;
  tags?: string[];
  shared: boolean;
  opened: number;
};

export function findDrafts(drafts: Draft[], query: string) {
  const phrase = query.trim().toLowerCase();
  const terms = [...new Set(phrase.split(/\s+/))].slice(0, 12);
  return drafts.flatMap(draft => {
    const title = draft.title.toLowerCase();
    const body = phrase ? draft.content.toLowerCase() : "";
    let score = 0;
    let position = Infinity;
    if (phrase) {
      for (const term of terms) {
        if (title.includes(term)) score += 10;
        else if (draft.tags?.some(tag => tag.toLowerCase().includes(term))) score += 4;
        const index = body.indexOf(term);
        if (index !== -1) {
          position = Math.min(position, index);
          score++;
        }
      }
      if (!score) return [];
      if (title === phrase) score += 1000;
    }
    const start = position === Infinity ? 0 : Math.max(0, position - 45);
    const preview = (start ? "…" : "") + draft.content.slice(start, start + 170);
    return [{ ...draft, score, preview }];
  }).sort((a, b) => b.score - a.score || b.opened - a.opened || a.title.localeCompare(b.title));
}
