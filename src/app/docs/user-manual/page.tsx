import { redirect } from "next/navigation";

export default function UserManualPage() {
  redirect("/?view=manual");
}
