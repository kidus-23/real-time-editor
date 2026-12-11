"use server";

import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "@/firebase-admin";
import liveblocks from "@/lib/liveblocks";
import { auth } from "@clerk/nextjs/server";
import { generateTagsFromContent } from "@/lib/tagGeneration";
import { requireRoomAccess } from "./roomAuth";

export async function createNewDocument() {
  const { sessionClaims } = await auth();

  if (!sessionClaims?.email) {
    throw new Error("User email not found");
  }

  try {
    // Use batch for faster atomic operations
    const batch = adminDB.batch();
    const timestamp = new Date();

    // Create document reference
    const docRef = adminDB.collection("documents").doc();
    batch.set(docRef, {
      title: "New Doc",
      createdAt: timestamp,
      lastOpened: timestamp,
    });

    // Create user-room relationship
    const userRoomRef = adminDB
      .collection("users")
      .doc(sessionClaims.email)
      .collection("rooms")
      .doc(docRef.id);

    batch.set(userRoomRef, {
      userId: sessionClaims.email,
      role: "owner",
      createAt: timestamp,
      roomId: docRef.id,
      lastOpened: timestamp,
    });

    // Commit both operations at once
    await batch.commit();

    return { docId: docRef.id };
  } catch (error) {
    console.error("Error creating document:", error);
    throw new Error("Failed to create document");
  }
}

export async function deleteDocument(roomId: string) {
  try {
    // Only the owner may delete; inside try so the client gets a
    // {success:false} + toast instead of an unhandled rejection.
    await requireRoomAccess(roomId, "owner");

    // Delete the external room first. If that fails, no durable data has been
    // removed and the user can retry; deleting it last left an orphaned room
    // that still granted Liveblocks access after the Firestore deletes.
    try {
      await liveblocks.deleteRoom(roomId);
    } catch (error) {
      // A retry after a partial failure may find the room already gone.
      if (!/not found|404/i.test(String(error))) throw error;
    }

    // Delete all user-room relationships
    const usersQuery = await adminDB
      .collectionGroup("rooms")
      .where("roomId", "==", roomId)
      .get();

    const batch = adminDB.batch();
    usersQuery.forEach((doc: import("firebase-admin/firestore").QueryDocumentSnapshot) => {
      batch.delete(doc.ref);
    });

    await batch.commit();

    // Delete the main document last, after all relationships are gone.
    await adminDB.collection("documents").doc(roomId).delete();

    return { success: true };
  } catch (error) {
    console.error("Error deleting document:", error);
    return { success: false };
  }
}

export async function inviteUserToDocument(roomId: string, email: string) {
  try {
    // Only the owner may invite; inside try so the client gets a
    // {success:false} + toast instead of an unhandled rejection.
    await requireRoomAccess(roomId, "owner");

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
      throw new Error("Invalid email address");
    }

    await adminDB
      .collection("users")
      .doc(email)
      .collection("rooms")
      .doc(roomId)
      .set({
        userId: email,
        role: "editor",
        createAt: new Date(),
        roomId,
        lastOpened: new Date(),
      });
    return { success: true };
  } catch (error) {
    console.log("Error inviting user to document:", error);
    return { success: false };
  }
}

export async function removeUserFromDocument(roomId: string, email: string) {
  try {
    // Only the owner may remove members; inside try so the client gets a
    // {success:false} + toast instead of an unhandled rejection.
    await requireRoomAccess(roomId, "owner");

    await adminDB
      .collection("users")
      .doc(email)
      .collection("rooms")
      .doc(roomId)
      .delete();
    return { success: true };
  } catch (error) {
    console.log("Error removing user from document:", error);
    return { success: false };
  }
}

export async function updateLastOpened(roomId: string) {
  const session = await auth();
  if (!session || !session.sessionClaims?.email) {
    throw new Error("Unauthorized");
  }

  const email = session.sessionClaims.email as string;

  try {
    await adminDB
      .collection("users")
      .doc(email)
      .collection("rooms")
      .doc(roomId)
      .update({
        lastOpened: new Date(),
      });
    return { success: true };
  } catch (error) {
    console.error("Error updating last opened timestamp:", error);
    return { success: false };
  }
}

// Function to save document content
export async function saveDocumentContent(roomId: string, content: string) {
  await requireRoomAccess(roomId);

  // Size cap: Admin-SDK writes bypass the Firestore rules' limits, so the
  // action enforces its own ceiling (below the 1 MiB document limit) to
  // bound storage abuse. Autosave content is markdown, typically « 100 KB.
  if (
    typeof content !== "string" ||
    new TextEncoder().encode(content).byteLength > 800_000
  ) {
    return { success: false, error: "Document content is too large to save" };
  }

  try {
    // Update the document with content
    await adminDB.collection("documents").doc(roomId).update({
      content: content,
      lastUpdated: new Date(),
    });

    return {
      success: true,
      message: "Document content saved successfully",
    };
  } catch (error) {
    console.error("Error saving document content:", error);
    // Log details server-side only; never reflect raw error messages.
    return { success: false, error: "Failed to save document content" };
  }
}

// Function to generate tags using AI
export async function generateTags(
  roomId: string,
  content: string,
  userApiKey?: string
) {
  await requireRoomAccess(roomId);

  // Size cap: this string is forwarded verbatim into a paid AI call.
  if (typeof content !== "string" || content.length > 100_000) {
    return { success: false, error: "Content is too large for tag generation" };
  }

  // Controlled, specific guidance instead of a raw error reflection: the
  // BYOK requirement is the most common failure and the user can fix it.
  if (!userApiKey) {
    return {
      success: false,
      error: "No Gemini API key provided. Add your own key in Settings → API Keys.",
    };
  }

  try {
    if (!content.trim()) {
      throw new Error("No content provided");
    }

    // Call the shared tag-generation logic directly — the previous version
    // HTTP-fetched its own /api/generate-tags route, which was broken twice
    // over: wrong URL (/generate-tags instead of /api/generate-tags) and no
    // Clerk cookies forwarded, so the route's auth gate rejected the call.
    const tags = await generateTagsFromContent(content, userApiKey);

    // Merge generated tags instead of replacing the array: someone may have
    // added a tag while the AI call was running.
    if (tags.length > 0) {
      await adminDB.collection("documents").doc(roomId).update({
        tags: FieldValue.arrayUnion(...tags),
      });
    }

    return {
      success: true,
      tags,
      message: "Tags generated and saved successfully",
    };
  } catch (error) {
    console.error("Error generating tags:", error);
    return { success: false, error: "Failed to generate tags" };
  }
}

// Comment-related actions
export async function createComment(
  roomId: string,
  commentData: {
    content: string;
    highlightedText: string;
    blockId?: string;
    position?: { start: number; end: number };
  }
) {
  const email = await requireRoomAccess(roomId);
  const { sessionClaims } = await auth();

  try {
    const commentRef = await adminDB
      .collection("documents")
      .doc(roomId)
      .collection("comments")
      .add({
        content: typeof commentData.content === "string" ? commentData.content.slice(0, 5000) : "",
        highlightedText:
          typeof commentData.highlightedText === "string"
            ? commentData.highlightedText.slice(0, 5000)
            : "",
        blockId: typeof commentData.blockId === "string" ? commentData.blockId.slice(0, 200) : undefined,
        position:
          commentData.position &&
          typeof commentData.position.start === "number" &&
          typeof commentData.position.end === "number"
            ? { start: commentData.position.start, end: commentData.position.end }
            : undefined,
        createdBy: {
          email,
          name: sessionClaims?.fullName || email,
        },
        createdAt: new Date(),
        resolved: false,
        roomId: roomId,
      });

    return { success: true, commentId: commentRef.id };
  } catch (error) {
    console.error("Error creating comment:", error);
    return { success: false, error: "Failed to create comment" };
  }
}

export async function resolveComment(
  commentId: string,
  roomId: string,
  resolved: boolean
) {
  const email = await requireRoomAccess(roomId);

  try {
    const commentRef = adminDB
      .collection("documents")
      .doc(roomId)
      .collection("comments")
      .doc(commentId);
    const snap = await commentRef.get();
    if (!snap.exists) {
      return { success: false, error: "Comment not found" };
    }

    // Ownership check (CWE-639): the client-side Delete/Resolve button is not
    // an access control — any room member could call this action directly.
    // Only the comment's author, or the room owner, may resolve or delete.
    const authorEmail = (snap.get("createdBy") as { email?: string } | undefined)?.email;
    if (authorEmail !== email) {
      try {
        await requireRoomAccess(roomId, "owner");
      } catch {
        return { success: false, error: "You can only manage your own comments" };
      }
    }

    await commentRef.update({ resolved });

    return { success: true };
  } catch (error) {
    console.error("Error resolving comment:", error);
    return { success: false, error: "Failed to resolve comment" };
  }
}

export async function deleteComment(commentId: string, roomId: string) {
  const email = await requireRoomAccess(roomId);

  try {
    const commentRef = adminDB
      .collection("documents")
      .doc(roomId)
      .collection("comments")
      .doc(commentId);
    const snap = await commentRef.get();
    if (!snap.exists) {
      return { success: false, error: "Comment not found" };
    }

    // Ownership check (CWE-639): only the author, or the room owner.
    const authorEmail = (snap.get("createdBy") as { email?: string } | undefined)?.email;
    if (authorEmail !== email) {
      try {
        await requireRoomAccess(roomId, "owner");
      } catch {
        return { success: false, error: "You can only delete your own comments" };
      }
    }

    await commentRef.delete();

    return { success: true };
  } catch (error) {
    console.error("Error deleting comment:", error);
    return { success: false, error: "Failed to delete comment" };
  }
}

// Room invitation notifications
export async function sendRoomInviteNotification(
  roomId: string,
  inviteeEmail: string
) {
  // Only the owner may send invites for a room (spam/abuse vector otherwise).
  // Inside try so the client gets a {success:false} + toast instead of an
  // unhandled rejection.
  try {
    const inviterEmail = await requireRoomAccess(roomId, "owner");

    // Validate the invitee like inviteUserToDocument does: without this, a
    // direct action call could pass an arbitrary string as the notification
    // target userId — a spam/phishing channel with attacker-controlled text.
    if (
      !inviteeEmail ||
      typeof inviteeEmail !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteeEmail) ||
      inviteeEmail.length > 200
    ) {
      return { success: false, error: "Invalid email address" };
    }

    const { sessionClaims } = await auth();
    // Get document title
    const docSnap = await adminDB.collection("documents").doc(roomId).get();
    const docData = docSnap.data();
    const documentTitle = docData?.title || "Untitled Document";

    // Get inviter name
    const inviterName = sessionClaims?.fullName || inviterEmail;

    // Send notification via Liveblocks
    await liveblocks.triggerInboxNotification({
      userId: inviteeEmail,
      kind: "$roomInvite",
      subjectId: roomId,
      activityData: {
        roomId,
        documentTitle,
        inviterEmail: inviterEmail,
        inviterName,
        invitedAt: new Date().toISOString(),
      },
    });

    return { success: true };
  } catch (error) {
    console.error("Error sending room invite notification:", error);
    return { success: false, error: "Failed to send invite" };
  }
}

export async function acceptRoomInvite(roomId: string, inviteeEmail: string, notificationId: string) {
    const { sessionClaims } = await auth();
    if (!sessionClaims?.email || sessionClaims.email !== inviteeEmail) {
        throw new Error("Unauthorized");
    }

    try {
        // SECURITY: verify the invite actually exists before granting access.
        // Without this check any signed-in user could call this action with an
        // arbitrary roomId and self-grant editor membership (defeating
        // requireRoomAccess for every other action). getInboxNotification
        // throws when the notification does not exist.
        const notification = await liveblocks.getInboxNotification({
            userId: inviteeEmail,
            inboxNotificationId: notificationId,
        });
        if (notification.kind !== "$roomInvite" || notification.subjectId !== roomId) {
            return { success: false, error: "Invite not found" };
        }

        // Add user to room
        await adminDB
            .collection('users')
            .doc(inviteeEmail)
            .collection('rooms')
            .doc(roomId)
            .set({
                userId: inviteeEmail,
                role: "editor",
                createAt: new Date(),
                roomId: roomId,
                lastOpened: new Date(),
            });

        // Delete the notification since the invite is accepted
        await liveblocks.deleteInboxNotification({
            userId: inviteeEmail,
            inboxNotificationId: notificationId,
        });

        return { success: true };
    } catch (error) {
        console.error("Error accepting room invite:", error);
        return { success: false, error: "Failed to accept invite" };
    }
}

export async function declineRoomInvite(
  inviteeEmail: string,
  notificationId: string
) {
  const { sessionClaims } = await auth();
  if (!sessionClaims?.email || sessionClaims.email !== inviteeEmail) {
    throw new Error("Unauthorized");
  }

    try {
        // Just delete the notification since the invite is declined
        await liveblocks.deleteInboxNotification({
            userId: inviteeEmail,
            inboxNotificationId: notificationId,
        });

        return { success: true };
    } catch (error) {
        console.error("Error declining room invite:", error);
        return { success: false, error: "Failed to decline invite" };
    }
}
