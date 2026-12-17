"use server";
import { adminDB as db } from "@/firebase-admin";
import { auth } from "@clerk/nextjs/server";
import { Timestamp } from "firebase-admin/firestore";
import { requireRoomAccess } from "./roomAuth";

// Create a snapshot of the document with Markdown content
export async function createSnapshot(
  documentId: string,
  title: string,
  markdownContent: string,
  blocksJson?: string
) {
  // Ensure auth errors are handled gracefully (auth() can throw if Clerk isn't available)
  let session;
  try {
    session = await auth();
  } catch (err) {
    console.error("Auth error in createSnapshot:", err);
    return { success: false, error: "Authentication error" };
  }

  const userId = session.userId;
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  // Verify the caller is a member of the document's room before writing.
  try {
    await requireRoomAccess(documentId);
  } catch {
    return { success: false, error: "Forbidden" };
  }

  if (!documentId) {
    return { success: false, error: "Missing documentId" };
  }

  // Size cap: Admin-SDK writes bypass the Firestore rules' limits.
  if (
    typeof markdownContent !== "string" ||
    (blocksJson !== undefined && typeof blocksJson !== "string") ||
    Buffer.byteLength(markdownContent) + Buffer.byteLength(blocksJson ?? "") > 950_000
  ) {
    return { success: false, error: "Snapshot content is too large" };
  }
  if (typeof title !== "string" || title.length > 1000) {
    return { success: false, error: "Snapshot title is too long" };
  }

  try {
    const docRef = db.collection("documents").doc(documentId);

    // Create a new version in the versions subcollection
    const versionRef = docRef.collection("versions").doc();
    await versionRef.set({
      content: markdownContent, // Store as Markdown string
      ...(blocksJson && { blocksJson }),
      title: title,
      timestamp: Timestamp.now(),
      userId: userId,
      userName: session.sessionClaims?.fullName || session.sessionClaims?.email || userId,
    });

    return { success: true };
  } catch (error) {
    console.error("Error creating snapshot:", error);
    // Log details server-side only; never reflect raw error messages.
    return { success: false, error: "Failed to create snapshot" };
  }
}

// Delete versions older than 7 days
export async function cleanupOldVersions(documentId: string) {
  let session;
  try {
    session = await auth();
  } catch (err) {
    console.error("Auth error in cleanupOldVersions:", err);
    return { success: false, error: "Authentication error" };
  }

  const userId = session.userId;
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  // Verify the caller is a member of the document's room before deleting.
  try {
    await requireRoomAccess(documentId);
  } catch {
    return { success: false, error: "Forbidden" };
  }

  try {
    const docRef = db.collection("documents").doc(documentId);
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const oldVersionsQuery = await docRef
      .collection("versions")
      .where("timestamp", "<", Timestamp.fromDate(sevenDaysAgo))
      .get();

    const batch = db.batch();
    oldVersionsQuery.docs.forEach((doc) => {
      batch.delete(doc.ref);
    });

    await batch.commit();

    return {
      success: true,
      deletedCount: oldVersionsQuery.size,
    };
  } catch (error) {
    console.error("Error cleaning up old versions:", error);
    return { success: false, error: "Failed to clean up old versions" };
  }
}

// Restore a specific version
export async function restoreVersion(documentId: string, versionId: string) {
  if (typeof versionId !== "string" || !versionId || versionId.includes("/")) {
    return { success: false, error: "Invalid version" };
  }
  let session;
  try {
    session = await auth();
  } catch (err) {
    console.error("Auth error in restoreVersion:", err);
    return { success: false, error: "Authentication error" };
  }

  const userId = session.userId;
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  // Verify the caller is a member of the document's room before reading.
  try {
    await requireRoomAccess(documentId);
  } catch {
    return { success: false, error: "Forbidden" };
  }

  try {
    const docRef = db.collection("documents").doc(documentId);
    const versionRef = docRef.collection("versions").doc(versionId);
    const versionSnap = await versionRef.get();

    if (!versionSnap.exists) {
      return { success: false, error: "Version not found" };
    }

    const versionData = versionSnap.data();

    // The server action should only read the historical version and return it.
    return {
      success: true,
      markdownContent: versionData?.content || "",
      blocksJson: versionData?.blocksJson ?? null,
      title: versionData?.title || "Untitled",
    };
  } catch (error) {
    console.error("Error restoring version:", error);
    return { success: false, error: "Failed to restore version" };
  }
}
