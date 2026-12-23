import { BadgeCheck, UserIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { Button, Card, Field } from "../../components/ui";
import { authClient, authErrorMessage } from "../../lib/auth-client";

interface ProfileSectionProps {
  name: string;
  email: string;
  emailVerified: boolean;
}

export default function ProfileSection({ name, email, emailVerified }: ProfileSectionProps) {
  const [value, setValue] = useState(name);
  const [saving, setSaving] = useState(false);
  const changed = value.trim() !== name && value.trim().length > 0;

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    const { error } = await authClient.updateUser({ name: value.trim() });
    setSaving(false);
    if (error) toast.error(authErrorMessage(error));
    else toast.success("Name updated");
  };

  return (
    <Card>
      <h2 className="text-base font-semibold text-white">Profile</h2>
      <form onSubmit={save} className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field
          label="Name"
          name="name"
          icon={UserIcon}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          maxLength={100}
          autoComplete="name"
          required
        />
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-zinc-400">Email</span>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-900/30 px-4 py-2.5 text-sm text-zinc-300">
            <span className="truncate">{email}</span>
            {emailVerified && (
              <span className="flex shrink-0 items-center gap-1 text-xs text-emerald-400">
                <BadgeCheck size={14} /> Verified
              </span>
            )}
          </div>
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" variant="secondary" loading={saving} disabled={!changed}>
            Save name
          </Button>
        </div>
      </form>
    </Card>
  );
}
