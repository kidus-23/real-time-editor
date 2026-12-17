'use client';

import { ChangeEvent, useCallback, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FileDown, FileUp, FileText, File, FileJson, FileCode } from 'lucide-react';
import { toast } from 'sonner';
import {
    Block,
    BlockNoteEditor,
} from '@blocknote/core';
import { useTranslation } from '@/hooks/useTranslation';
import type { Paragraph } from 'docx';
import { convertMermaidCodeBlocks } from '@/lib/mermaidMarkdownParser';
import { sanitizeBlocks } from '@/lib/blockSanitizer';

const MIME_TYPES = {
    markdown: 'text/markdown',
    html: 'text/html',
    json: 'application/json',
};

type ImportExportMenuProps = {
    editor: BlockNoteEditor;
    isOpen: boolean;
    setIsOpen: (open: boolean) => void;
};

function downloadFile(filename: string, content: string, type: string) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

function textBlocks(blocks: Block[]): Block[] {
    return blocks.flatMap(block => [block, ...textBlocks(block.children ?? [])]);
}

function blockText({ content, props }: Block) {
    if (Array.isArray(content)) {
        return content.map(item => item.type === 'text' ? item.text :
            item.content.map(span => span.text).join('')).join('');
    }
    if (content?.type === 'tableContent') {
        return content.rows.map(row => row.cells.map(cell =>
            (Array.isArray(cell) ? cell : cell.content).map(item => item.type === 'text' ? item.text : item.href).join('')
        ).join(' | ')).join('\n');
    }
    if ('code' in props && typeof props.code === 'string') return props.code;
    return 'url' in props ? String(props.url) : '';
}

function ImportExportMenu({ editor, isOpen, setIsOpen }: ImportExportMenuProps) {
    const { t } = useTranslation();
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [isExporting, setIsExporting] = useState(false);

    const handleExportPDF = useCallback(async () => {
        if (!editor) return;

        setIsExporting(true);
        toast.info(t('importExport.generatingPDF'));

        try {
            const blocks = editor.topLevelBlocks as Block[];
            if (blocks.length === 0) {
                toast.error(t('importExport.emptyEditor'));
                return;
            }

            const { jsPDF } = await import('jspdf');
            const pdf = new jsPDF();
            let yPosition = 20;
            const pageHeight = pdf.internal.pageSize.height;
            const pageWidth = pdf.internal.pageSize.width;
            const margin = 20;
            const maxWidth = pageWidth - 2 * margin;

            // Helper to add new page if needed
            const checkPageBreak = (height: number) => {
                if (yPosition + height > pageHeight - margin) {
                    pdf.addPage();
                    yPosition = margin;
                }
            };

            let number = 0;
            textBlocks(blocks).forEach(block => {
                const size = block.type === 'heading' ? Math.max(14, 20 - 2 * block.props.level) : 12;
                pdf.setFontSize(size);
                pdf.setFont('helvetica', block.type === 'heading' ? 'bold' : 'normal');
                number = block.type === 'numberedListItem' ? number + 1 : 0;
                const prefix = block.type === 'bulletListItem' ? '- ' : number ? `${number}. ` : '';
                for (const line of pdf.splitTextToSize(prefix + blockText(block), maxWidth)) {
                    checkPageBreak(size / 2);
                    pdf.text(line, margin, yPosition);
                    yPosition += size / 2;
                }
                yPosition += 4;
            });

            pdf.save('document.pdf');
            toast.success('PDF exported successfully');
        } catch (error) {
            console.error('PDF export failed', error);
            toast.error(t('importExport.exportError'));
        } finally {
            setIsExporting(false);
        }
    }, [editor, t]);

    const handleExportDOCX = useCallback(async () => {
        if (!editor) return;

        setIsExporting(true);
        toast.info(t('importExport.generatingDOCX'));

        try {
            const blocks = editor.topLevelBlocks as Block[];
            if (blocks.length === 0) {
                toast.error(t('importExport.emptyEditor'));
                return;
            }

            const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } = await import('docx');
            const docParagraphs: Paragraph[] = [];

            textBlocks(blocks).forEach(block => {
                const content = blockText(block);

                if (block.type === 'heading') {
                    const level = block.props?.level === 1 ? HeadingLevel.HEADING_1 :
                        block.props?.level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3;
                    docParagraphs.push(
                        new Paragraph({
                            text: content,
                            heading: level,
                        })
                    );
                } else if (block.type !== 'bulletListItem' && block.type !== 'numberedListItem') {
                    docParagraphs.push(
                        new Paragraph({
                            children: [new TextRun(content)],
                        })
                    );
                } else if (block.type === 'bulletListItem') {
                    docParagraphs.push(
                        new Paragraph({
                            text: content,
                            bullet: {
                                level: 0,
                            },
                        })
                    );
                } else if (block.type === 'numberedListItem') {
                    docParagraphs.push(
                        new Paragraph({
                            text: content,
                            numbering: {
                                reference: 'default-numbering',
                                level: 0,
                            },
                        })
                    );
                }
            });

            const doc = new Document({
                sections: [{
                    properties: {},
                    children: docParagraphs,
                }],
                numbering: {
                    config: [{
                        reference: 'default-numbering',
                        levels: [{
                            level: 0,
                            format: 'decimal',
                            text: '%1.',
                            alignment: AlignmentType.START,
                        }],
                    }],
                },
            });

            const blob = await Packer.toBlob(doc);
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'document.docx';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            toast.success('DOCX exported successfully');
        } catch (error) {
            console.error('DOCX export failed', error);
            toast.error(t('importExport.exportError'));
        } finally {
            setIsExporting(false);
        }
    }, [editor, t]);

    const handleExport = useCallback(
        async (format: 'markdown' | 'html' | 'json') => {
            if (!editor) return;

            try {
                const blocks = editor.topLevelBlocks as Block[];
                if (blocks.length === 0) {
                    toast.error(t('importExport.emptyEditor'));
                    return;
                }

                if (format === 'json') {
                    downloadFile('document.json', JSON.stringify(blocks, null, 2), MIME_TYPES.json);
                    return;
                }

                if (format === 'markdown') {
                    const markdown = editor.blocksToMarkdownLossy(blocks);
                    downloadFile('document.md', markdown, MIME_TYPES.markdown);
                    return;
                }

                if (format === 'html') {
                    const html = editor.blocksToHTMLLossy(blocks);
                    downloadFile('document.html', html, MIME_TYPES.html);
                }
            } catch (error) {
                console.error('Export failed', error);
                toast.error(t('importExport.exportError'));
            }
        },
        [editor, t]
    );

    const insertBlocks = useCallback(
        (blocks: Block[]) => {
            if (!editor || blocks.length === 0) {
                toast.error(t('importExport.emptyEditor'));
                return;
            }

            editor.insertBlocks(blocks, editor.getTextCursorPosition().block, "after");

            toast.success(t('importExport.mergeSuccess'));
        },
        [editor, t]
    );

    const handleFileChange = useCallback(
        async (event: ChangeEvent<HTMLInputElement>) => {
            const file = event.target.files?.[0];
            if (!file || !editor) return;

            try {
                if (file.size > 5_000_000) {
                    toast.error("Choose a file smaller than 5 MB.");
                    return;
                }
                const text = await file.text();
                const extension = file.name.split('.').pop()?.toLowerCase();
                let blocks: Block[] = [];

                if (extension === 'json') {
                    const parsed = JSON.parse(text);
                    if (Array.isArray(parsed)) {
                        // A second import must not reuse IDs already in the note.
                        const stripIds = (items: Block[]) => {
                            for (const item of items) {
                                if (!item || !Object.hasOwn(editor.schema.blockSchema, item.type)) throw new Error("Invalid block");
                                Reflect.deleteProperty(item, "id");
                                if (item.children) stripIds(item.children);
                            }
                        };
                        stripIds(parsed);
                        blocks = parsed;
                    } else {
                        throw new Error('Invalid JSON structure');
                    }
                } else if (extension === 'md' || extension === 'markdown' || file.type.includes('markdown')) {
                    blocks = editor.tryParseMarkdownToBlocks(text);
                    // Convert mermaid code blocks to mermaid diagram blocks
                    blocks = convertMermaidCodeBlocks(blocks);
                } else if (extension === 'html' || extension === 'htm' || file.type.includes('html')) {
                    blocks = editor.tryParseHTMLToBlocks(text);
                } else {
                    toast.error(t('importExport.unsupportedFile'));
                    return;
                }

                // Imported content did not come from the current user's
                // keyboard: strip any javascript:/data: URL props (block urls,
                // link hrefs) before it enters the shared document, where
                // collaborators can click them.
                sanitizeBlocks(blocks);

                insertBlocks(blocks);
            } catch (error) {
                console.error('Import failed', error);
                toast.error(t('importExport.importError'));
            } finally {
                event.target.value = '';
            }
        },
        [editor, insertBlocks, t]
    );

    const handleImportClick = (type: 'markdown' | 'html' | 'json') => {
        const input = fileInputRef.current;
        if (!input) return;
        input.accept = {markdown: '.md,.markdown', html: '.html,.htm', json: '.json'}[type];
        input.click();
    };

    return (
        <>
            <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={handleFileChange}
            />
            <Dialog open={isOpen} onOpenChange={setIsOpen}>
                <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{t('importExport.trigger')}</DialogTitle>
                        <DialogDescription>
                            Export your document to various formats or import content from existing files
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid sm:grid-cols-2 gap-6 py-4">
                        {/* Export Section */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 border-b pb-2">
                                <FileDown className="h-5 w-5 text-green-600" />
                                <h3 className="font-semibold text-lg">Export</h3>
                            </div>

                            <div className="space-y-2">
                                <Button
                                    variant="outline"
                                    className="w-full justify-start gap-3"
                                    disabled={isExporting}
                                    onClick={() => {
                                        handleExport('markdown');
                                        setIsOpen(false);
                                    }}
                                >
                                    <FileText className="h-4 w-4" />
                                    <div className="flex flex-col items-start">
                                        <span className="font-medium">Markdown</span>
                                        <span className="text-xs text-muted-foreground">Plain text with formatting</span>
                                    </div>
                                </Button>

                                <Button
                                    variant="outline"
                                    className="w-full justify-start gap-3"
                                    disabled={isExporting}
                                    onClick={() => {
                                        handleExport('html');
                                        setIsOpen(false);
                                    }}
                                >
                                    <FileCode className="h-4 w-4" />
                                    <div className="flex flex-col items-start">
                                        <span className="font-medium">HTML</span>
                                        <span className="text-xs text-muted-foreground">Web page format</span>
                                    </div>
                                </Button>

                                <Button
                                    variant="outline"
                                    className="w-full justify-start gap-3"
                                    disabled={isExporting}
                                    onClick={() => {
                                        handleExport('json');
                                        setIsOpen(false);
                                    }}
                                >
                                    <FileJson className="h-4 w-4" />
                                    <div className="flex flex-col items-start">
                                        <span className="font-medium">JSON</span>
                                        <span className="text-xs text-muted-foreground">Structured data format</span>
                                    </div>
                                </Button>

                                <Button
                                    variant="outline"
                                    className="w-full justify-start gap-3"
                                    disabled={isExporting}
                                    onClick={() => {
                                        handleExportPDF();
                                        setIsOpen(false);
                                    }}
                                >
                                    <File className="h-4 w-4 text-red-500" />
                                    <div className="flex flex-col items-start">
                                        <span className="font-medium">PDF</span>
                                        <span className="text-xs text-muted-foreground">Portable document</span>
                                    </div>
                                </Button>

                                <Button
                                    variant="outline"
                                    className="w-full justify-start gap-3"
                                    disabled={isExporting}
                                    onClick={() => {
                                        handleExportDOCX();
                                        setIsOpen(false);
                                    }}
                                >
                                    <File className="h-4 w-4 text-blue-500" />
                                    <div className="flex flex-col items-start">
                                        <span className="font-medium">DOCX</span>
                                        <span className="text-xs text-muted-foreground">Microsoft Word format</span>
                                    </div>
                                </Button>
                            </div>
                        </div>

                        {/* Import Section */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 border-b pb-2">
                                <FileUp className="h-5 w-5 text-blue-600" />
                                <h3 className="font-semibold text-lg">Import</h3>
                            </div>

                            <div className="space-y-2">
                                <Button
                                    variant="outline"
                                    className="w-full justify-start gap-3"
                                    onClick={() => {
                                        handleImportClick('markdown');
                                        setIsOpen(false);
                                    }}
                                >
                                    <FileText className="h-4 w-4" />
                                    <div className="flex flex-col items-start">
                                        <span className="font-medium">Markdown (.md)</span>
                                        <span className="text-xs text-muted-foreground">Import from Markdown file</span>
                                    </div>
                                </Button>

                                <Button
                                    variant="outline"
                                    className="w-full justify-start gap-3"
                                    onClick={() => {
                                        handleImportClick('html');
                                        setIsOpen(false);
                                    }}
                                >
                                    <FileCode className="h-4 w-4" />
                                    <div className="flex flex-col items-start">
                                        <span className="font-medium">HTML (.html)</span>
                                        <span className="text-xs text-muted-foreground">Import from HTML file</span>
                                    </div>
                                </Button>

                                <Button
                                    variant="outline"
                                    className="w-full justify-start gap-3"
                                    onClick={() => {
                                        handleImportClick('json');
                                        setIsOpen(false);
                                    }}
                                >
                                    <FileJson className="h-4 w-4" />
                                    <div className="flex flex-col items-start">
                                        <span className="font-medium">JSON (.json)</span>
                                        <span className="text-xs text-muted-foreground">Import from JSON file</span>
                                    </div>
                                </Button>
                            </div>

                            <div className="mt-4 p-3 bg-muted rounded-lg">
                                <p className="text-xs text-muted-foreground">
                                    <strong>Note:</strong> Imported content will be inserted at your current cursor position in the document.
                                </p>
                            </div>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}

export default ImportExportMenu;
