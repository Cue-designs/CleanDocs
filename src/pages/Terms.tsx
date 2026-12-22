/*
 * STARTER TEMPLATE: review before launch. These terms match how the code in
 * this repository works (Free/Pro plans via Stripe, share links, account
 * deletion). They are not legal advice. Add your legal entity, governing
 * law and refund policy, and set CONTACT_EMAIL.
 */
import { Link } from "react-router-dom";
import { PLAN_LIMITS, PRO_PRICES, formatBytes } from "../../shared/plans";
import LegalLayout, { Section } from "../components/LegalLayout";
import { useConfig } from "../lib/config";

const UPDATED = "December 22, 2026";

export default function Terms() {
  const config = useConfig();
  const contact = config?.contactEmail ?? "[set CONTACT_EMAIL]";
  const mail = config?.contactEmail ? <a href={`mailto:${contact}`}>{contact}</a> : contact;
  const free = PLAN_LIMITS.free;

  return (
    <LegalLayout title="Terms of Service" updated={UPDATED}>
      <Section title="Agreement">
        <p>
          These terms apply when you use CleanDocs. By creating an account or using the service, you
          agree to them. If you use CleanDocs for an organization, you confirm you're allowed to accept
          these terms for it.
        </p>
      </Section>

      <Section title="Your account">
        <ul>
          <li>Give accurate information and keep your sign-in details secure.</li>
          <li>You're responsible for activity on your account. Tell us promptly if you suspect misuse.</li>
          <li>You must be at least 16 years old to create an account.</li>
        </ul>
      </Section>

      <Section title="Your content">
        <p>
          You keep ownership of the JSON and descriptions you save. You give us permission to store,
          process and display that content only as needed to run CleanDocs for you, including to anyone
          you share a link with. You're responsible for having the right to upload and share it.
          Don't save or share secrets, credentials or personal data you aren't allowed to disclose.
        </p>
      </Section>

      <Section title="Acceptable use">
        <p>Don't use CleanDocs to:</p>
        <ul>
          <li>break the law or infringe other people's rights;</li>
          <li>host or share malware, abusive content or other people's private data;</li>
          <li>attack, overload, scrape or try to bypass the service's security or plan limits;</li>
          <li>resell the service without our written permission.</li>
        </ul>
        <p>We may suspend accounts that break these rules. Suspended accounts' share links stop working.</p>
      </Section>

      <Section title="Plans and billing">
        <ul>
          <li>
            <strong>Free:</strong> up to {free.maxDocs} saved docs of up to {formatBytes(free.maxDocBytes)} each.
          </li>
          <li>
            <strong>Pro:</strong> ${PRO_PRICES.month} per month or ${PRO_PRICES.year} per year (USD, plus any
            applicable tax). Unlimited docs up to {formatBytes(PLAN_LIMITS.pro.maxDocBytes)} each, plus exports.
          </li>
          <li>Payments are processed by Stripe. Subscriptions renew automatically until you cancel.</li>
          <li>
            You can cancel any time from <Link to="/account">Account settings</Link>. Pro stays active
            until the end of the paid period. Payments are non-refundable except where the law requires
            otherwise.
          </li>
          <li>
            If Pro ends, nothing is deleted: docs above the free limit become read-only until you upgrade
            again or delete some.
          </li>
          <li>We'll give you notice before a price change takes effect on your subscription.</li>
        </ul>
      </Section>

      <Section title="Ending your account">
        <p>
          You can delete your account at any time from Account settings. We may suspend or end access
          if you break these terms or if we have to stop offering the service. If we stop the service,
          we'll try to give reasonable notice.
        </p>
      </Section>

      <Section title="Disclaimers">
        <p>
          CleanDocs is provided "as is". Generated types and descriptions are inferred from sample data
          and may be incomplete or wrong. Review them before relying on them. To the extent the law
          allows, we disclaim implied warranties of merchantability, fitness for a particular purpose
          and non-infringement.
        </p>
      </Section>

      <Section title="Limitation of liability">
        <p>
          To the extent the law allows, CleanDocs isn't liable for indirect, incidental or consequential
          damages, or lost data or profits. Our total liability for any claim is limited to the amount
          you paid us in the 12 months before the claim.
        </p>
      </Section>

      <Section title="Changes and contact">
        <p>
          We may update these terms. For material changes we'll update the date above and, where
          appropriate, notify you by email. Continuing to use CleanDocs means you accept the updated
          terms. Questions? Contact {mail}.
        </p>
      </Section>
    </LegalLayout>
  );
}
