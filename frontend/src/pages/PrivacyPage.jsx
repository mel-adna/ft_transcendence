import LegalPage, { LegalSection } from '../components/LegalPage';

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 5, 2026">
      <p className="text-sm leading-relaxed text-muted">
        Team Pulse is a student software project built to manage tasks and communication inside
        small teams. This page explains, in plain terms, what information the application stores
        about you, why it is stored, and what control you have over it.
      </p>

      <LegalSection title="Information we collect">
        <ul className="list-disc space-y-2 pl-5">
          <li>Your name (first name and last name).</li>
          <li>Your email address, which is also used to sign in.</li>
          <li>An avatar image URL, if you choose to add one.</li>
          <li>The tasks you create, are assigned to, or that belong to your teams.</li>
          <li>
            The teams you belong to and your role in each, your notifications and invitations, and
            the activity in your teams.
          </li>
          <li>
            If you create an API key, its first characters and a hash of it. The key itself is
            never stored.
          </li>
          <li>The chat messages you send, and the chat rooms you are in.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Why we collect it">
        Your name, email and avatar are used to identify you to your teammates and to let you sign
        in to your account. Your tasks power the task board, dashboard and reporting features. Your
        chat messages exist so the chat feature can deliver them to the right room. None of
        this information is used for advertising, and none of it is sold or shared with third
        parties.
      </LegalSection>

      <LegalSection title="Where your data lives">
        Everything described above is stored in this project's own PostgreSQL database, except
        avatar images, which are kept in the project's own MinIO storage. Both run as part of the
        application. There is no external analytics service and no third-party data broker
        involved in running Team Pulse.
      </LegalSection>

      <LegalSection title="Cookies and browser storage">
        <p>
          Team Pulse sets three cookies. All three are needed to keep you signed in, and none is
          used for tracking or advertising:
        </p>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>
            <strong className="font-semibold text-white">accessToken</strong> proves who you are on
            each request. It lasts 15 minutes and is renewed while you use the app.
          </li>
          <li>
            <strong className="font-semibold text-white">refreshToken</strong> renews the
            accessToken. It lasts 7 days and is only sent to the app&apos;s sign-in addresses.
          </li>
          <li>
            <strong className="font-semibold text-white">XSRF-TOKEN</strong> is a random value that
            proves a change, such as saving a task, came from this app and not from another
            website. It is deleted when you close the browser.
          </li>
        </ul>
        <p className="mt-3">
          The first two cannot be read by scripts in the page. All three are only sent over HTTPS,
          and only to Team Pulse. If you use Sign in with Google, Google&apos;s sign-in button also
          stores a cookie named g_state, which Google uses to remember the state of its sign-in
          prompt.
        </p>
        <p className="mt-3">
          Your browser&apos;s local storage keeps the time your sign-in expires and the team you
          last opened, so the app can reopen where you left off. Signing out removes both.
        </p>
      </LegalSection>

      <LegalSection title="Third-Party Services">
        <p>
          Our application integrates with the following third-party services to ensure
          authentication, communication, and file storage:
        </p>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>
            <strong className="font-semibold text-white">Google OAuth 2.0:</strong> Facilitates
            secure Single Sign-On (SSO) authentication.
          </li>
          <li>
            <strong className="font-semibold text-white">Gmail SMTP:</strong> Delivers security
            emails, password resets, and email verification tokens.
          </li>
          <li>
            <strong className="font-semibold text-white">MinIO S3 Storage:</strong> Holds user
            avatar assets.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Your choices">
        From the Settings page, signed-in users can download a copy of everything stored about
        them (profile, teams, tasks, notifications, activity, invitations, chat messages and API
        key details) as a single file, at any time, and each download is confirmed by email. From
        the same page, you can also permanently delete your account. Deleting your account removes
        your access immediately, blanks the chat messages you sent, and cannot be undone.
      </LegalSection>

      <LegalSection title="Contact">
        This project does not run a support desk or a dedicated contact address. If you have a
        question about your own data, the export and delete tools in Settings are the fastest way
        to see or remove exactly what is stored about you.
      </LegalSection>

      <LegalSection title="Changes to this policy">
        If this policy changes, the last updated date at the top of this page will change with it.
      </LegalSection>
    </LegalPage>
  );
}
