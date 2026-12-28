import { validOrigin } from "./connection";
import Account from "./account";
export const dynamic = "force-dynamic";
export default function Home() {
  const url = process.env.SUPABASE_URL || "",
    api = process.env.API_URL || "",
    publicKey = process.env.SUPABASE_PUBLISHABLE_KEY || "";
  const preview = !url && !api && !publicKey;
  if (
    !preview &&
    (!validOrigin(url) ||
      !validOrigin(api) ||
      !publicKey.startsWith("sb_publishable_"))
  )
    return (
      <main>
        Cloud configuration is incomplete. Check the Supabase URL, publishable
        key and API URL.
      </main>
    );
  return (
    <Account url={url} api={api} publicKey={publicKey} preview={preview} />
  );
}
