/*
 * STARTER TEMPLATE: review before launch. This policy describes what the
 * code in this repository does (accounts, saved docs, Stripe, Resend,
 * Vercel Analytics). It is not legal advice. Have it checked for the
 * places you operate in, add your legal entity and governing law, and set
 * CONTACT_EMAIL so the contact address below is filled in.
 */
import LegalLayout, { Section } from "../components/LegalLayout";
import { useConfig } from "../lib/config";

const UPDATED = "December 22, 2026";

export default function Privacy() {
  const config = useConfig();
  const contact = config?.contactEmail ?? "[set CONTACT_EMAIL]";
  const mail = config?.contactEmail ? <a href={`mailto:${contact}`}>{contact}</a> : contact;

  return (
    <LegalLayout title="Privacy Policy" updated={UPDATED}>
      <Section title="Summary">
        <p>
          CleanDocs turns JSON into TypeScript types and field documentation. You can use the workspace
          without an account: JSON you paste there is processed in your browser and is not sent to our
          servers unless you sign in and save it. We collect what we need to run accounts, saved docs,
          share links and billing, and we don't sell your data.
        </p>
      </Section>

      <Section title="What we collect">
        <ul>
          <li>
            <strong>Account details:</strong> your name, email address and a securely hashed password.
            If you sign in with Google, we receive your name, email address and profile picture from
            Google.
          </li>
          <li>
            <strong>Saved docs:</strong> the JSON, titles, descriptions and output settings of docs you
            choose to save, and whether a doc has a share link.
          </li>
          <li>
            <strong>Security data:</strong> for each signed-in session, the IP address, browser user
            agent and timestamps, plus two-factor authentication settings if you turn 2FA on. We use
            these to keep your account secure, show your active sessions and limit abuse.
          </li>
          <li>
            <strong>Billing:</strong> if you subscribe to Pro, Stripe processes your payment. We store
            your Stripe customer ID and subscription status, never your card details.
          </li>
          <li>
            <strong>Usage analytics:</strong> we use Vercel Web Analytics, which counts page views
            without cookies and without identifying you.
          </li>
          <li>
            <strong>Browser storage:</strong> the workspace keeps your current unsaved draft in your
            browser's local storage so you don't lose it. Sign-in uses essential cookies.
          </li>
        </ul>
      </Section>

      <Section title="How we use it">
        <ul>
          <li>To provide the service: accounts, saving and sharing docs, and plan limits.</li>
          <li>To secure accounts: email verification, password resets, 2FA, rate limiting and suspending abusive accounts.</li>
          <li>To bill Pro subscriptions and send account emails such as verification, password-change alerts and plan changes.</li>
          <li>To understand which pages are used, in aggregate, so we can improve CleanDocs.</li>
        </ul>
        <p>
          Where the GDPR or similar laws apply, we rely on performing our contract with you and on our
          legitimate interest in keeping the service secure and working.
        </p>
      </Section>

      <Section title="Share links">
        <p>
          When you turn on a share link, anyone with the link can view that doc's JSON, types and
          descriptions. Don't share docs that contain secrets or personal data you aren't allowed to
          disclose. You can turn a link off at any time, and that link then stops working for good.
        </p>
      </Section>

      <Section title="Service providers">
        <p>We share data only with providers that help us run CleanDocs:</p>
        <ul>
          <li><strong>Vercel</strong>: hosting and privacy-friendly analytics.</li>
          <li><strong>Neon</strong>: database hosting.</li>
          <li><strong>Stripe</strong>: payments and invoicing.</li>
          <li><strong>Resend</strong>: sending account emails.</li>
          <li><strong>Google</strong>: optional "Continue with Google" sign-in.</li>
        </ul>
        <p>These providers may process data in other countries under their own safeguards.</p>
      </Section>

      <Section title="Retention and deletion">
        <p>
          We keep your data while your account exists. You can delete your account from Account
          settings. After you confirm by email, your account, saved docs, share links and sessions are
          deleted and any subscription is cancelled. Stripe keeps payment records as the law requires,
          and server logs expire on our hosting provider's schedule.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          You can view and update your profile and delete your account at any time in Account settings.
          To request a copy of your data or exercise other rights under the laws that apply to you,
          contact us at {mail}.
        </p>
      </Section>

      <Section title="Security">
        <p>
          Passwords are hashed, all traffic uses HTTPS, sessions can be revoked from your account, and
          you can turn on two-factor authentication. No system is perfectly secure, so please use a
          strong, unique password.
        </p>
      </Section>

      <Section title="Children">
        <p>CleanDocs isn't intended for children under 16, and we don't knowingly collect their data.</p>
      </Section>

      <Section title="Changes and contact">
        <p>
          We'll update this page when our practices change and change the date at the top. Questions?
          Contact {mail}.
        </p>
      </Section>
    </LegalLayout>
  );
}
