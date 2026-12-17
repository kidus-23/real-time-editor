"use client";

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { useTransition } from "react";
import { Button } from "./ui/button";
import { removeUserFromDocument } from "@/actions/actions";
import { toast } from "sonner";
import { useUser } from "@clerk/nextjs";
import { useRoom } from "@liveblocks/react";
import { useCollection } from "react-firebase-hooks/firestore";
import { collectionGroup, query, where } from "firebase/firestore";
import { db } from "@/firebase";
import { useTranslation } from "@/hooks/useTranslation";

function ManageUsers({ isOwner, onClose }: { isOwner: boolean; onClose: () => void }) {
    const { t } = useTranslation();
    const { user } = useUser()
    const room = useRoom();
    const [isPending, startTransition] = useTransition();

    const [userInRoom] = useCollection(
        user && query(collectionGroup(db, "rooms"), where("roomId", "==", room.id))
    );

    const handleDelete = (userId: string) => {
        startTransition(async () => {
            if (!user) return;
            const { success } = await removeUserFromDocument(room.id, userId);
            if (success) {
                toast.success(t("manageUsers.success"));
            } else {
                toast.error(t("manageUsers.error"));
            }
        });
    };

    return (
        <Dialog open onOpenChange={onClose}>
            <DialogContent className="max-h-[85dvh] overflow-auto">
                <DialogHeader>
                    <DialogTitle className="text-2xl font-bold tracking-tight">{t("manageUsers.title")}</DialogTitle>
                    <DialogDescription className="text-base text-muted-foreground">
                        {t("manageUsers.description")}
                    </DialogDescription>
                </DialogHeader>

                <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent my-4" />
                <div className="flex flex-col space-y-3">
                    {userInRoom?.docs.map((doc) => (
                        <div
                            key={doc.data().userId}
                            className="bg-muted rounded-lg p-4 flex flex-wrap gap-2 justify-between items-center border border-border">
                            <p className="break-all font-semibold text-card-foreground">
                                {doc.data().userId === user?.primaryEmailAddress?.emailAddress ?
                                    `${t("manageUsers.you")} (${doc.data().userId})` : doc.data().userId}
                            </p>

                            <div className="flex items-center gap-3">
                                <Button variant="outline" className="capitalize">{doc.data().role}</Button>
                                {isOwner &&
                                    doc.data().role === "editor" && (
                                        <Button
                                            variant="destructive"
                                            onClick={() => handleDelete(doc.data().userId)}
                                            disabled={isPending}
                                            size="sm"
                                            className="hover-scale"
                                        >
                                            {isPending ? t("manageUsers.removing") : t("manageUsers.remove")}
                                        </Button>
                                    )}
                            </div>

                        </div>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    )
}
export default ManageUsers
