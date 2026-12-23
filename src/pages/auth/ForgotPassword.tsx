import { MailIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import AuthLayout from "../../components/AuthLayout";
import { Alert, Button, Field } from "../../components/ui";
import { authClient, authErrorMessage } from "../../lib/auth-client";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const { error: requestError } = await authClient.requestPasswordReset({
      email: email.trim(),
      redirectTo: "/reset-password",
    });
    setLoading(false);
    if (requestError) {
      setError(authErrorMessage(requestError));
      return;
    }
    setSent(true);
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We'll email you a link to choose a new one."
      footer={
        <Link to="/signin" className="font-semibold text-emerald-400 hover:text-emerald-300">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <Alert tone="success">
          If an account exists for <strong>{email.trim()}</strong>, a reset link is on its way. It
          expires in 1 hour.
        </Alert>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <Alert>{error}</Alert>}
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
            autoFocus
          />
          <Button type="submit" loading={loading} className="w-full py-3">
            Send reset link
          </Button>
          <p className="text-center text-xs text-zinc-500">
            Signed up with Google? This also lets you add a password to your account.
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
