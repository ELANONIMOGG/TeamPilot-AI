import { Amplify } from "aws-amplify";
import {
  confirmSignUp,
  fetchAuthSession,
  fetchUserAttributes,
  getCurrentUser,
  signIn,
  signOut,
  signUp
} from "aws-amplify/auth";

export const demoMode = import.meta.env.VITE_DEMO_MODE === "true";

const authConfig = {
  region: import.meta.env.VITE_AWS_REGION,
  userPoolId: import.meta.env.VITE_COGNITO_USER_POOL_ID,
  userPoolClientId: import.meta.env.VITE_COGNITO_CLIENT_ID
};

export const authConfigured = Boolean(
  authConfig.region && authConfig.userPoolId && authConfig.userPoolClientId
);
const DEMO_SIGNED_OUT = "team-pilot-demo-signed-out";

if (!demoMode && authConfigured) {
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: authConfig.userPoolId,
        userPoolClientId: authConfig.userPoolClientId
      }
    }
  });
}

export async function currentUser() {
  if (demoMode) {
    if (sessionStorage.getItem(DEMO_SIGNED_OUT) === "true") return null;
    return { id: "demo-miguel", name: "Miguel Zamudio", email: "demo@teampilot.local" };
  }
  if (!authConfigured) {
    throw new Error("Falta configurar Cognito. Revisa las variables VITE_COGNITO_*.");
  }
  let user;
  try {
    user = await getCurrentUser();
  } catch (error) {
    if (["UserUnAuthenticatedException", "NotAuthorizedException"].includes(error.name)) return null;
    throw error;
  }
  const attributes = await fetchUserAttributes();
  return {
    id: user.userId,
    name: attributes.name || "Miguel Zamudio",
    email: attributes.email || user.username
  };
}

export async function accessToken() {
  if (demoMode) return "";
  const session = await fetchAuthSession();
  const token = session.tokens?.idToken?.toString();
  if (!token) throw new Error("Tu sesión expiró. Inicia sesión otra vez.");
  return token;
}

export async function login(email, password) {
  if (demoMode) {
    sessionStorage.removeItem(DEMO_SIGNED_OUT);
    return currentUser();
  }
  if (!authConfigured) throw new Error("Configura Cognito antes de iniciar sesión.");
  const result = await signIn({ username: email, password });
  if (!result.isSignedIn) {
    throw new Error(`Cognito requiere un paso adicional (${result.nextStep.signInStep}) que aún no está habilitado en esta interfaz.`);
  }
  return currentUser();
}

export async function register(name, email, password) {
  if (!authConfigured) throw new Error("Configura Cognito antes de crear una cuenta.");
  return signUp({
    username: email,
    password,
    options: { userAttributes: { email, name } }
  });
}

export async function confirmRegistration(email, code) {
  if (!authConfigured) throw new Error("Configura Cognito antes de confirmar la cuenta.");
  return confirmSignUp({ username: email, confirmationCode: code });
}

export async function logout() {
  if (demoMode) {
    sessionStorage.setItem(DEMO_SIGNED_OUT, "true");
    return;
  }
  if (!demoMode) await signOut();
}
