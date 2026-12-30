import { createTransport } from "nodemailer";

export const hasMail = () => Boolean(process.env.SMTP_URL || (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD));

export async function sendCode(to: string, code: string, minutes: number) {
  const { SMTP_URL, GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
  const limits = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 };
  const transport = SMTP_URL
    ? createTransport({ url: SMTP_URL, ...limits })
    : createTransport({ service: "gmail", auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }, ...limits });
  await transport.sendMail({
    from: { name: "PartsScribe", address: GMAIL_USER || "no-reply@localhost" },
    to: { name: "", address: to },
    subject: "Your PartsScribe sign-in code",
    text: `Your code is ${code}\n\nIt works for ${minutes} minutes. Don't share it with anyone.\nIf you didn't ask for it, you can ignore this email.`,
  });
}
