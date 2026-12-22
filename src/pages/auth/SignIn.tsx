import { MailIcon } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout from "../../components/AuthLayout";
import GoogleButton from "../../components/GoogleButton";
import PasswordField from "../../components/PasswordField";
import { Alert, Button, Field, FullPageSpinner } from "../../components/ui";
import {
  authClient,
  authErrorMessage,
  redirectErrorMessage,
  rememberReturnTo,
  safeRedirect,
  useSession,
} from "../../lib/auth-client";

export default function SignIn() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { data: session, isPending } = useSession();
  const redirectTo = safeRedirect(params.get("redirect"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(() =>
    redirectErrorMessage(params.get("error")),
  );
  const [unverified, setUnverified] = useState(false);

  useEffect(() => {
    if (params.get("deleted") === "1") {
      toast.success("Your account was deleted.", { id: "account-deleted" });
    } else if (params.get("reset") === "1") {
      toast.success("Password updated. Sign in with your new password.", { id: "password-reset" });
    }
  }, [params]);

  if (isPending) return <FullPageSpinner />;
  if (session) return <Navigate to={redirectTo} replace />;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setUnverified(false);
    rememberReturnTo(redirectTo);
    const { error: signInError } = await authClient.signIn.email({
      email: email.trim(),
      password,
      callbackURL: redirectTo,
    });
    setLoading(false);
    if (signInError) {
      setError(authErrorMessage(signInError));
      setUnverified(signInError.code === "EMAIL_NOT_VERIFIED");
      return;
    }
    // A 2FA challenge redirects from the auth client before we get here.
    navigate(redirectTo, { replace: true });
  };

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back. Your saved docs are waiting."
      footer={
        <>
          New to CleanDocs?{" "}
          <Link
            to={`/signup${redirectTo !== "/workspace" ? `?redirect=${encodeURIComponent(redirectTo)}` : ""}`}
            className="font-semibold text-emerald-400 hover:text-emerald-300"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
        {error && (
          <Alert>
            {error}
            {unverified && (
              <>
                {" "}
                <Link
                  to={`/check-email?email=${encodeURIComponent(email.trim())}`}
                  className="font-semibold underline"
                >
                  Open the verification help
                </Link>
              </>
            )}
          </Alert>
        )}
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
        <div>
          <PasswordField value={password} onChange={setPassword} autoComplete="current-password" />
          <div className="mt-2 text-right">
            <Link to="/forgot-password" className="text-xs font-semibold text-emerald-400 hover:text-emerald-300">
              Forgot password?
            </Link>
          </div>
        </div>
        <Button type="submit" loading={loading} className="w-full py-3">
          Sign in
        </Button>
      </form>
      <GoogleButton redirectTo={redirectTo} />
    </AuthLayout>
  );
}
