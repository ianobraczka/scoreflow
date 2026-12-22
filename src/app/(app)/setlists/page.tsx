import { redirect } from "next/navigation";

// A listagem de setlists agora é a Home.
export default function SetlistsIndex() {
  redirect("/");
}
