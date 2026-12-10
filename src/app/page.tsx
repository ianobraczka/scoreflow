import { redirect } from "next/navigation"

// O proxy redireciona "/" para /library ou /login conforme a sessão.
export default function Home() {
  redirect("/library")
}
