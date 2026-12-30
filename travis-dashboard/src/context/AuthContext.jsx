import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  setPersistence,
  inMemoryPersistence,
  browserLocalPersistence,
} from "firebase/auth";
import { ref, get, set } from "firebase/database";
import { auth, db } from "../firebase";
import { notifyAdmin } from "../utils/notifyAdmin";

const AuthContext = createContext(null);

const STRICT_NAVIGATION = true;

function fail(kind, message) {
  const err = new Error(message);
  err.kind = kind;
  return err;
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  const busy = useRef(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (busy.current) return;

      setLoading(true);
      setCurrentUser(null);
      setUserData(null);

      if (!user) {
        setLoading(false);
        return;
      }

      try {
        const snapshot = await get(ref(db, `users/${user.uid}`));
        if (!snapshot.exists()) throw new Error("User not found");
        const profile = snapshot.val();

        const validRole = profile.role_id === "role_admin" || profile.role_id === "role_authority";
        const approved = profile.approval_status === "approved";
        const verified = profile.role_id === "role_admin" || user.emailVerified === true;
        const emailMatches = profile.email === user.email;

        if (!validRole || !approved || !verified || !emailMatches) {
          throw new Error("Account is not authorised");
        }

        setCurrentUser(user);
        setUserData(profile);
      } catch (error) {
        console.error("Authentication profile error:", error);
        setCurrentUser(null);
        setUserData(null);
        await signOut(auth).catch(console.error);
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  async function login(email, password) {
    busy.current = true;
    try {
      await setPersistence(auth, STRICT_NAVIGATION ? inMemoryPersistence : browserLocalPersistence);
      const credential = await signInWithEmailAndPassword(auth, email, password);
      const user = credential.user;

      try {
        const snapshot = await get(ref(db, `users/${user.uid}`));
        if (!snapshot.exists()) throw new Error("Your account is not registered in the system");
        const profile = snapshot.val();

        if (profile.email !== user.email) {
          throw new Error("Account email does not match the database system");
        }

        const isAdmin = profile.role_id === "role_admin";

        // 1. email must be verified (admin is exempt)
        if (!isAdmin && !user.emailVerified) {
          throw fail("unverified", "Please verify your email first. Check your inbox (and spam folder) for the verification link.");
        }

        // 2. record that it is verified; the rules only allow this if Firebase confirms it
        if (!isAdmin && !profile.email_verified) {
          try {
            await set(ref(db, `users/${user.uid}/email_verified`), true);
          } catch (e) {
            console.warn("Could not save email_verified", e);
          }
        }

        // 3. approval status
        if (profile.approval_status === "rejected") {
          throw fail("rejected", "Your access request was rejected. Please contact the administrator.");
        }
        if (profile.approval_status !== "approved") {
          throw fail("pending", "Your email is verified. Your request is waiting for administrator approval.");
        }

        // 4. role must be one we know
        if (profile.role_id !== "role_admin" && profile.role_id !== "role_authority") {
          throw new Error("Your account does not have dashboard access.");
        }

        // 5. save sign-in info (shown on the account pages); never block login if it fails
        try {
          await set(ref(db, `users/${user.uid}/last_sign_in`), Date.now());
          if (isAdmin && !profile.created_at) {
            await set(ref(db, `users/${user.uid}/created_at`), Date.parse(user.metadata.creationTime));
          }
        } catch (e) {
          console.warn("Could not save sign-in info", e);
        }

        setCurrentUser(user);
        setUserData(profile);
        return profile;
      } catch (error) {
        await signOut(auth);
        throw error;
      }
    } finally {
      busy.current = false;
    }
  }

  // ---------- REGISTER an authority access request ----------
  async function register({ fullName, organization, email, password }) {
    busy.current = true;
    let user = null;
    try {
      // 1. create the login account (the password stays in Firebase Auth only, never in our database)
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      user = credential.user;

      // 2. save the request: always role_authority + pending (the rules enforce this)
      await set(ref(db, `users/${user.uid}`), {
        full_name: fullName.trim(),
        organization: organization.trim(),
        email: user.email,
        role_id: "role_authority",
        approval_status: "pending",
        email_verified: false,
        requested_at: Date.now(),
        created_at: Date.now(),
      });
    } catch (err) {
      // saving failed: remove the half-made account so the person can try again
      if (user) await user.delete().catch(() => {});
      busy.current = false;
      throw err;
    }

    // 3. send the verification email (a failure here must not lose the request)
    let emailSent = true;
    try {
      await sendEmailVerification(user, { url: `${window.location.origin}/authorities/login` });
    } catch (err) {
      console.warn("Could not send verification email", err);
      emailSent = false;
    }

    // 4. tell the admin by email (best effort), then sign the applicant out
    notifyAdmin({ fullName, organization, email: user.email });
    await signOut(auth);
    busy.current = false;
    return { emailSent };
  }

  async function logout() {
    await signOut(auth);
    setCurrentUser(null);
    setUserData(null);
  }

  return (
    <AuthContext.Provider value={{ currentUser, userData, loading, login, logout, register }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}