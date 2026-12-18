'use client'

import { useRouter } from "next/navigation";
import { Button } from "./ui/button";
import { useTransition } from "react";
import { createNewDocument } from "@/actions/actions";
import { useTranslation } from "@/hooks/useTranslation";
import { Plus, LoaderCircle } from "lucide-react";
import { toast } from "sonner";

function NewDocumentButton({ compact = false }: { compact?: boolean }) {
    const [isPending, startTransition] = useTransition();
    const router = useRouter();
    const { t } = useTranslation();

    const handleCreateNewDocument = () => {
        startTransition(async () => {
            try {
                const { docId } = await createNewDocument();
                router.push(`/doc/${docId}`)
            } catch {
                toast.error(t("newDocumentButton.failed"));
            }
        });
    }
    const label = t(isPending ? "newDocumentButton.creating" : "newDocumentButton.button");
    return <Button onClick={handleCreateNewDocument} disabled={isPending} aria-label={label} title={label} className="bg-stone-900 text-stone-50 hover:bg-stone-700 dark:bg-amber-200 dark:text-stone-950 dark:hover:bg-amber-100" size={compact ? "icon" : "default"}>
        {isPending ? <LoaderCircle className="animate-spin" /> : <Plus />}
        {!compact && label}
    </Button>;
}

export default NewDocumentButton;
