import Workspace from "./workspace";
export const dynamic = "force-dynamic";
export default function Home() {
  return (
    <Workspace
      url={process.env.SUPABASE_URL || ""}
      api={process.env.API_URL || ""}
      publicKey={process.env.SUPABASE_PUBLISHABLE_KEY || ""}
    />
  );
}
