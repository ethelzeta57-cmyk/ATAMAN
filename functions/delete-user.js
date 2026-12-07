// ATAMAN — secure, server-side user deletion.
//
// POST JSON { uid?, email?, username? }
// Header Authorization: Bearer <Firebase ID token of the signed-in ADMIN>
//
// What it does (in this order):
//   1. Verifies the caller's ID token WITH revocation checking, and that the caller is an admin.
//   2. Revokes the target's refresh tokens, then deletes the Firebase Authentication account
//      (the user can no longer sign in and existing sessions stop refreshing).
//   3. Deletes the user's profile / role documents (users, adopters, caretakers, accountProfiles).
//      Deleting users/{uid} also removes their role, which the Firestore rules rely on.
//   4. Removes personal attribution (adopter/caretaker name, id, email) from tree documents
//      while KEEPING the trees, their quantities (treeCount/takenCount) and monitoring history.
//
// Deploy:  firebase deploy --only functions:deleteUserAccount
import { onRequest } from "firebase-functions/v2/https";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const ROOT_ADMIN_EMAIL = "admin@ataman.catbalogan.gov.ph";

async function requireAdmin(req) {
  const token = (req.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  let decoded;
  try { decoded = await getAuth().verifyIdToken(token, true); } // true = reject revoked / deleted users
  catch { return null; }
  const email = (decoded.email || "").toLowerCase();
  if (email === ROOT_ADMIN_EMAIL) return decoded;
  const snap = await getFirestore().collection("users").doc(decoded.uid).get();
  const role = snap.exists ? String(snap.data().role || "").toLowerCase() : "";
  return role.includes("admin") ? decoded : null;
}

export const deleteUserAccount = onRequest(
  { region: "asia-southeast1", cors: true, timeoutSeconds: 60 },
  async (req, res) => {
    if (req.method !== "POST") { res.status(405).json({ error: "POST only" }); return; }

    const caller = await requireAdmin(req);
    if (!caller) { res.status(403).json({ error: "Administrator sign-in required" }); return; }

    const body = req.body || {};
    const auth = getAuth();
    const db = getFirestore();
    let uid = typeof body.uid === "string" ? body.uid.trim() : "";
    let email = typeof body.email === "string" ? body.email.toLowerCase().trim() : "";
    const username = typeof body.username === "string" ? body.username.trim() : "";

    // Resolve the Authentication account (it may already be gone)
    let authUser = null;
    try {
      if (uid) {
        try { authUser = await auth.getUser(uid); }
        catch (e) { if (e.code !== "auth/user-not-found") throw e; }
      }
      if (!authUser && email) {
        try { authUser = await auth.getUserByEmail(email); }
        catch (e) { if (e.code !== "auth/user-not-found") throw e; }
      }
    } catch (e) { res.status(500).json({ error: "Lookup failed" }); return; }
    if (authUser) { uid = authUser.uid; email = (authUser.email || email).toLowerCase(); }
    if (!uid && !email) { res.status(400).json({ error: "uid or email is required" }); return; }

    if (uid && uid === caller.uid) { res.status(400).json({ error: "You cannot delete your own account" }); return; }
    if (email === ROOT_ADMIN_EMAIL) { res.status(400).json({ error: "The root administrator cannot be deleted" }); return; }

    const result = { authDeleted: false, deletedDocs: [], treesUpdated: [] };
    try {
      // 1. Authentication: revoke sessions, then delete the account
      if (authUser) {
        await auth.revokeRefreshTokens(uid);
        await auth.deleteUser(uid);
        result.authDeleted = true;
      }

      // 2. Profile / role documents — only delete documents that really belong to this user
      const owns = (d) => d && ((uid && d.uid === uid) || (uid && d.id === uid) ||
        (email && String(d.email || "").toLowerCase() === email));
      const removeIfOwned = async (ref) => {
        const s = await ref.get();
        if (!s.exists) return;
        if (ref.id === uid || ref.id === email || owns(s.data())) {
          await ref.delete();
          result.deletedDocs.push(`${ref.parent.id}/${ref.id}`);
        }
      };
      const ids = [uid, email, username].filter(Boolean);
      for (const col of ["users", "adopters", "caretakers", "accountProfiles"]) {
        for (const id of ids) await removeIfOwned(db.collection(col).doc(id));
      }
      for (const col of ["users", "adopters", "caretakers"]) {
        if (email) {
          const q = await db.collection(col).where("email", "==", email).get();
          for (const d of q.docs) await removeIfOwned(d.ref);
        }
      }

      // 3. Trees: remove personal attribution only. Quantities and history are untouched.
      const treeIds = new Set();
      const patches = [];
      const collect = async (field, value, patch) => {
        if (!value) return;
        const q = await db.collection("trees").where(field, "==", value).get();
        q.docs.forEach((d) => { treeIds.add(d.id); patches.push([d.ref, patch]); });
      };
      const adopterPatch = { adopter: "", sponsorName: "", adopterId: "", adopterEmail: "",
        adopterRemoved: true, adopterRemovedAt: FieldValue.serverTimestamp() };
      const caretakerPatch = { caretaker: "Unassigned", caretakerId: "", caretakerEmail: "", caretakerPhone: "",
        caretakerStatus: "unassigned", caretakerRemoved: true, caretakerRemovedAt: FieldValue.serverTimestamp() };
      await collect("adopterId", uid, adopterPatch);
      await collect("adopterEmail", email, adopterPatch);
      await collect("caretakerId", uid, caretakerPatch);
      await collect("caretakerEmail", email, caretakerPatch);
      for (const [ref, patch] of patches) await ref.set(patch, { merge: true });
      result.treesUpdated = [...treeIds];

      res.json({ ok: true, ...result });
    } catch (err) {
      console.error("deleteUserAccount failed", err);
      res.status(500).json({ error: "Deletion failed part-way", partial: result });
    }
  },
);
