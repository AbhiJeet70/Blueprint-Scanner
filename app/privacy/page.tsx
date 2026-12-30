import type { Metadata } from "next";
import { Header } from "../header";

export const metadata: Metadata = { title: "Privacy and disclaimer | PartsScribe" };

export default function Page() {
  return (
    <>
      <Header />
      <main className="lists terms">
        <h1>Privacy and disclaimer</h1>
        <p>PartsScribe is a free personal project by Abhijeet Dhali. It comes with no guarantee.</p>

        <h2>Check before you rely on it</h2>
        <p>AI reads the pages, and it can get part numbers and quantities wrong, even in rows that aren’t flagged. Compare every value with the original page before you order, repair or maintain anything. The manuals here may be incomplete or out of date.</p>

        <h2>Don’t upload confidential pages</h2>
        <p>Each page is sent through OpenRouter to an outside AI company. These free services have their own rules, and may keep your page or train on it. Signing in does not change this. Only upload pages that you are allowed to share.</p>

        <h2>What this app keeps</h2>
        <ul>
          <li><strong>Without an account:</strong> no pages, questions or parts lists.</li>
          <li><strong>With an account:</strong> your email address, your name if GitHub or Google gives it, your sign-in setup, and the parts lists from your scans with their file names. Never the pages.</li>
          <li><strong>Through another AI app:</strong> no questions or parts lists. That app has its own privacy rules.</li>
          <li><strong>To limit use:</strong> a scrambled form of your internet address for about a day. Signing in also keeps the plain address for a short time, to stop people guessing codes.</li>
        </ul>
        <p>Vercel runs the site, Neon holds the accounts and Upstash holds the daily counts. Sign-in codes are sent with Gmail.</p>

        <h2>Who can see it</h2>
        <p>Other visitors can’t open your lists. The site’s owner runs the database, and can therefore see your email address and saved lists. Don’t save anything that must stay secret.</p>

        <h2>Deleting it</h2>
        <p>You can delete one list, all your lists or your whole account in My lists. That removes them from the app straight away. The database company may hold backups for a short time.</p>

        <h2>Not official</h2>
        <p>The sample pages come from public United States Army manuals. This site is not connected with or approved by the Army, or by any equipment maker.</p>

        <p>Questions? Write to <a href="mailto:abhi041096@gmail.com">abhi041096@gmail.com</a>. Last changed on December 30, 2026.</p>
      </main>
    </>
  );
}
