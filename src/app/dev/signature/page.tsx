import { notFound } from "next/navigation";
import { SignatureCheck } from "./signature-check";

export const metadata = { title: "Signature check", robots: { index: false } };

// Development only: traced letters in gray, pen strokes in red at their real
// width, and a Replay of the writing. Pass when no gray is left after each
// letter's last stroke.
export default function SignatureCheckPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <SignatureCheck />;
}
