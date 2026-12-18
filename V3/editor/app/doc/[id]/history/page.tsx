'use client';

import { useParams } from 'next/navigation';
import VersionHistory from '@/components/VersionHistory';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

export default function VersionHistoryPage() {
  const params = useParams();
  const documentId = params.id as string;

  return (
    <main className="desk-page">
      <header className="mb-6">
        <Link href={`/doc/${documentId}`} className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4 rtl:rotate-180" />
          Back to document
        </Link>
        <h1 className="desk-title">Version history</h1>
      </header>
      <div className="flex min-h-[28rem] overflow-hidden rounded-lg border bg-card">
        <VersionHistory documentId={documentId} />
      </div>
    </main>
  );
}
