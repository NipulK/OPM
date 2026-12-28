import type { SupabaseClient } from "@supabase/supabase-js";
export const titles = {
  login: "Sign in",
  register: "Create account",
  link: "Email me a sign-in link",
  forgot: "Reset password",
  reset: "Set new password",
  verify: "Resend verification email",
};
export type Mode = keyof typeof titles;
export async function submitAccount(
  auth: SupabaseClient["auth"],
  mode: Mode,
  form: FormData,
  origin: string,
) {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const redirect = origin + "/";
  if (mode !== "reset" && !email) throw Error("Enter your email.");
  if (mode === "register" || mode === "reset") {
    if (password.length < 10) throw Error("Use at least 10 characters.");
    if (password !== form.get("confirm"))
      throw Error("Passwords do not match.");
  }
  if (mode === "reset") {
    const { error } = await auth.updateUser({ password });
    if (error) throw error;
    return "Password updated.";
  }
  if (mode === "register") {
    const { error } = await auth.signUp({
      email,
      password,
      options: { emailRedirectTo: redirect },
    });
    if (error) throw error;
    return "Check your inbox to verify your email. If you already have an account, sign in.";
  }
  if (mode === "login") {
    const { error } = await auth.signInWithPassword({ email, password });
    if (error) throw error;
    return "";
  }
  const { error } =
    mode === "forgot"
      ? await auth.resetPasswordForEmail(email, {
          redirectTo: redirect + "?recovery=1",
        })
      : mode === "verify"
        ? await auth.resend({
            type: "signup",
            email,
            options: { emailRedirectTo: redirect },
          })
        : await auth.signInWithOtp({
            email,
            options: { emailRedirectTo: redirect, shouldCreateUser: false },
          });
  if (error) throw error;
  return "If your account is eligible, an email will arrive shortly. Check your spam folder too.";
}
