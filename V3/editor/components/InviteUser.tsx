"use client";

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { FormEvent, useState, useTransition } from "react";
import { Button } from "./ui/button";
import { sendRoomInviteNotification } from "@/actions/actions";
import { toast } from "sonner";
import { Input } from "./ui/input";
import { useTranslation } from "@/hooks/useTranslation";

function InviteUser({roomId, isOpen, setIsOpen}: {
    roomId: string; isOpen: boolean; setIsOpen: (open: boolean) => void;
}) {
    const { t } = useTranslation();
    const [isPending, startTransition] = useTransition();
    const [email, setEmail] = useState("");

    const handleInvite = async (e: FormEvent) => {
        e.preventDefault();

        startTransition(async () => {
            const { success, error } = await sendRoomInviteNotification(roomId, email.trim())
                .catch(() => ({ success: false, error: t("notifications.inviteError") }));
            if (success) {
                setIsOpen(false);
                setEmail('');
                toast.success(t("notifications.inviteSent"));
            } else {
                toast.error(error || t("notifications.inviteError"));
            }
        });
    };

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogContent onClick={e => e.stopPropagation()} className="bg-white dark:bg-[#0f0f0f] border border-gray-200 dark:border-gray-800 rounded-lg">
                <DialogHeader>
                    <DialogTitle className="text-2xl font-bold tracking-tight">{t("inviteUser.title")}</DialogTitle>
                    <DialogDescription className="text-base text-gray-600 dark:text-gray-400">
                        {t("inviteUser.description")}
                    </DialogDescription>
                </DialogHeader>
                <form className="flex flex-col sm:flex-row gap-3 mt-4" onSubmit={handleInvite}>
                    <Input
                        type="email"
                        required
                        maxLength={128}
                        aria-label={t("inviteUser.placeholder")}
                        placeholder={t("inviteUser.placeholder")}
                        className="w-full h-12 rounded-xl"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                    <Button type="submit" disabled={!email || isPending} size="lg" className="hover-scale">
                        {isPending ? t("inviteUser.inviting") : t("inviteUser.button")}
                    </Button>
                </form>
            </DialogContent>
        </Dialog>
    )
}
export default InviteUser
