import { MailIcon, UserIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout from "../../components/AuthLayout";
import GoogleButton from "../../components/GoogleButton";
import PasswordField from "../../components/PasswordField";
import { Alert, Button, Field, FullPageSpinner } from "../../components/ui";
import { authClient, authErrorMessage, safeRedirect, useSession } from "../../lib/auth-client";

export default function SignUp() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { data: session, isPending } = useSession();
  const redirectTo = safeRedirect(params.get("redirect"));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isPending) return <FullPageSpinner />;
  if (session) return <Navigate to={redirectTo} replace />;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password.length < 8) {
      setError("Use at least 8 characters for your password.");
      return;
    }
    setLoading(true);
    setError(null);
    const address = email.trim();
    const { error: signUpError } = await authClient.signUp.email({
      name: name.trim(),
      email: address,
      password,
      callbackURL: redirectTo,
    });
    setLoading(false);
    if (signUpError) {
      setError(authErrorMessage(signUpError));
      return;
    }
    navigate(`/check-email?email=${encodeURIComponent(address)}&redirect=${encodeURIComponent(redirectTo)}`);
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Save docs, share read-only links and pick up where you left off."
      footer={
        <>
          Already have an account?{" "}
          <Link
            to={`/signin${redirectTo !== "/workspace" ? `?redirect=${encodeURIComponent(redirectTo)}` : ""}`}
            className="font-semibold text-emerald-400 hover:text-emerald-300"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <Field
          label="Name"
          name="name"
          icon={UserIcon}
          autoComplete="name"
          placeholder="Ada Lovelace"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          required
          autoFocus
        />
        <Field
          label="Email"
          name="email"
          type="email"
          icon={MailIcon}
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <PasswordField value={password} onChange={setPassword} autoComplete="new-password" showStrength />
        <Button type="submit" loading={loading} className="w-full py-3">
          Create account
        </Button>
        <p className="text-center text-xs leading-relaxed text-zinc-500">
          By creating an account you agree to the{" "}
          <Link to="/terms" className="text-zinc-300 underline hover:text-white">
            Terms
          </Link>{" "}
          and{" "}
          <Link to="/privacy" className="text-zinc-300 underline hover:text-white">
            Privacy Policy
          </Link>
          .
        </p>
      </form>
      <GoogleButton redirectTo={redirectTo} />
    </AuthLayout>
  );
}
