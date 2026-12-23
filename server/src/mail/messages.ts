import type { Mail } from "./mailer.ts";

type Language = "ar" | "en";

const COPY = {
  en: {
    register: { subject: (code: string) => `${code} is your Nawl code`, title: "Confirm your email", body: "Type this code in Nawl to finish creating your account.", note: "It works for 10 minutes. If you did not ask for it, you can ignore this message: no account is created without the code." },
    reset: { subject: (code: string) => `${code} is your Nawl code`, title: "Choose a new password", body: "Type this code in Nawl to set a new password.", note: "It works for 10 minutes. If you did not ask for it, your password stays as it is." },
    exists: { subject: "You already have a Nawl account", title: "You already have an account", body: "Someone, probably you, tried to create a Nawl account with this address. It has one already, so you can sign in. If you forgot the password, choose “Forgot password” when signing in.", note: "If it was not you, there is nothing to do." },
  },
  ar: {
    register: { subject: (code: string) => `${code} هو رمزك في نَوْل`, title: "أكّد بريدك", body: "اكتب هذا الرمز في نَوْل لإكمال إنشاء حسابك.", note: "الرمز صالح لمدة 10 دقائق. إن لم تطلبه فتجاهل الرسالة، فلن يُنشأ أي حساب من دون الرمز." },
    reset: { subject: (code: string) => `${code} هو رمزك في نَوْل`, title: "اختر كلمة مرور جديدة", body: "اكتب هذا الرمز في نَوْل لتعيين كلمة مرور جديدة.", note: "الرمز صالح لمدة 10 دقائق. إن لم تطلبه فستبقى كلمة مرورك كما هي." },
    exists: { subject: "لديك حساب في نَوْل بالفعل", title: "لديك حساب بالفعل", body: "حاول أحدهم، وربما أنت، إنشاء حساب في نَوْل بهذا البريد. الحساب موجود، ويمكنك تسجيل الدخول. إن نسيت كلمة المرور فاختر «نسيت كلمة المرور» عند الدخول.", note: "إن لم تكن أنت، فلا يلزمك فعل شيء." },
  },
};

/** One line of cloth, in table cells, because that is what every mail program can draw. */
const BAND = ["#a8152d", "#a8152d", "#f4b41a", "#f4b41a", "#a8152d", "#a8152d", "#f5f1ea", "#f5f1ea"];
const band = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${Array.from({ length: 5 }, () => BAND).flat().map((color) => `<td height="10" bgcolor="${color}" style="font-size:0;line-height:0">&nbsp;</td>`).join("")}</tr></table>`;

function layout(language: Language, title: string, body: string, note: string, code?: string): string {
  const digits = code ? `<p style="margin:28px 0;font:700 36px/1 ui-monospace,Consolas,monospace;letter-spacing:8px;direction:ltr">${code}</p>` : "";
  return `<!doctype html><html lang="${language}" dir="${language === "ar" ? "rtl" : "ltr"}"><meta charset="utf-8"><body style="margin:0;padding:32px 16px;background:#f2f0f5;color:#1b1326;font:16px/1.6 'Segoe UI',Tahoma,Arial,sans-serif"><table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff"><tr><td>${band}</td></tr><tr><td style="padding:36px 32px"><h1 style="margin:0 0 12px;font-size:22px">${title}</h1><p style="margin:0">${body}</p>${digits}<p style="margin:24px 0 0;color:#625a70;font-size:14px">${note}</p></td></tr></table></body></html>`;
}

export function codeMail(kind: "register" | "reset", to: string, language: Language, code: string): Mail {
  const { subject, title, body, note } = COPY[language][kind];
  return { to, subject: subject(code), text: `${title}\n\n${body}\n\n${code}\n\n${note}`, html: layout(language, title, body, note, code) };
}

export function existsMail(to: string, language: Language): Mail {
  const { subject, title, body, note } = COPY[language].exists;
  return { to, subject, text: `${title}\n\n${body}\n\n${note}`, html: layout(language, title, body, note) };
}
