import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create your account" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold sm:text-3xl">Create your account</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Already on CampusCycle?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Log in
        </Link>
      </p>
      <RegisterForm />
    </>
  );
}
