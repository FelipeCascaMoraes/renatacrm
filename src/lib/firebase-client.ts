"use client";
import { getApps, initializeApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

/** true quando o login está ativo (variáveis NEXT_PUBLIC_FIREBASE_* definidas). */
export const loginAtivo = Boolean(config.apiKey && config.projectId);

let auth: Auth | null = null;

export function authCliente(): Auth | null {
  if (!loginAtivo) return null;
  if (!auth) {
    const app = getApps()[0] ?? initializeApp(config);
    auth = getAuth(app);
  }
  return auth;
}
