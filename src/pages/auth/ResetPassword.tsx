import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout from "../../components/AuthLayout";
import PasswordField from "../../components/PasswordField";
import { Alert, Button } from "../../components/ui";
import { authClient, authErrorMessage } from "../../lib/auth-client";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token");
  const linkError = params.get("error");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!token || linkError) {
    return (
      <AuthLayout title="Link expired">
        <div className="space-y-4">
          <Alert>This reset link is invalid or has expired. Reset links work once, for 1 hour.</Alert>
          <Link
            to="/forgot-password"
            className="block rounded-lg bg-emerald-500 py-3 text-center text-sm font-bold text-zinc-950 hover:bg-emerald-400"
          >
            Request a new link
          </Link>
        </div>
      </AuthLayout>
    );
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The passwords don't match.");
      return;
    }
    setLoading(true);
    setError(null);
    const { error: resetError } = await authClient.resetPassword({ newPassword: password, token });
    setLoading(false);
    if (resetError) {
      setError(authErrorMessage(resetError));
      return;
    }
    navigate("/signin?reset=1", { replace: true });
  };

  return (
    <AuthLayout title="Choose a new password" subtitle="You'll be signed out of your other devices.">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <PasswordField
          label="New password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          showStrength
        />
        <PasswordField
          label="Confirm new password"
          name="confirm-password"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
        />
        <Button type="submit" loading={loading} className="w-full py-3">
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}
