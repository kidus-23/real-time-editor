"use client";

import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { useTransition } from "react";
import { Button } from "./ui/button";
import { useRouter } from "next/navigation";
import { deleteDocument } from "@/actions/actions";
import { toast } from "sonner";
import { useTranslation } from "@/hooks/useTranslation";

function DeleteDocument({ roomId, onClose }: { roomId: string; onClose: () => void }) {
    const { t } = useTranslation();
    const [isPending, startTransition] = useTransition();
    const router = useRouter();


    const handleDelete = () => {
        startTransition(async () => {
            const { success } = await deleteDocument(roomId);
            if (success) {
                onClose();
                router.push("/");
                toast.success(t("deleteDocument.success"));
            } else {
                toast.error(t("deleteDocument.error"));
            }
        });
    };

    return (
        <Dialog open onOpenChange={onClose}>
            <DialogContent onClick={e => e.stopPropagation()} className="bg-card border border-border rounded-lg">
                <DialogHeader>
                    <DialogTitle className="text-2xl font-bold tracking-tight">{t("deleteDocument.title")}</DialogTitle>
                    <DialogDescription className="text-base text-muted-foreground mt-2">
                        {t("deleteDocument.description")}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter className="sm:justify-end gap-3 mt-6">
                    <DialogClose asChild>
                        <Button type="button" variant="outline" size="lg" className="hover-scale">{t("deleteDocument.close")}</Button>
                    </DialogClose>
                    <Button type="button" variant="destructive" onClick={handleDelete} disabled={isPending} size="lg" className="hover-scale">
                        {isPending ? t("deleteDocument.deleting") : t("deleteDocument.button")}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
export default DeleteDocument
