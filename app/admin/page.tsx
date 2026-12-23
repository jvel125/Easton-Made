import { redirect } from "next/navigation";

// Everything lives on the home page now; keep old links working.
export default function Admin() {
  redirect("/");
}
