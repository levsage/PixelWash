import type { Metadata } from "next";
import Workspace from "@/components/Workspace";

export const metadata: Metadata = {
  title: "Forensic Cleaner — Two Tensors",
  description:
    "Upload an image, read detector risk, clean it, and export a result that stays close to the original. Unlimited runs, every stage unlocked.",
};

export default function AppPage() {
  return <Workspace />;
}
