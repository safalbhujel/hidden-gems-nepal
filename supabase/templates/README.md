# HiddenGems Nepal authentication emails

The emails use a single-column layout with a short purpose statement and a selectable six-digit code. The cream surface, orange accent, and system fonts match the site. The HTML includes a dark-mode palette and an Outlook table fallback.

## Hosted setup

1. Open **Authentication → Email Templates** in the Supabase project. Open each template below, enter its subject, and paste the full linked HTML into the message body. [Supabase Email Templates](https://supabase.com/dashboard/project/_/auth/templates)

   | Supabase template | Subject | HTML file |
   | --- | --- | --- |
   | Confirm sign up | Verify your HiddenGems Nepal email | [confirm-signup.html](confirm-signup.html) |
   | Magic link or OTP | Your HiddenGems Nepal verification code | [magic-link.html](magic-link.html) |
   | Reset password | Your HiddenGems Nepal password code | [reset-password.html](reset-password.html) |
   | Change email address | Confirm your HiddenGems Nepal email change | [change-email.html](change-email.html) |
   | Password changed notification | Your HiddenGems Nepal password was changed | [password-changed.html](password-changed.html) |

2. Keep `{{ .Token }}` in the message body. Supabase replaces it with the code when it sends the email. The app expects a six-digit code. [Supabase template variables](https://supabase.com/docs/guides/auth/auth-email-templates#template-variables)
3. Save the templates before deploying the app changes. **Forgot password** and **Profile → Settings → Change password** both use **Reset password** and accept a password recovery code. **Sign up** uses the email verification flow. Supabase can use **Magic link or OTP** for addresses it has already confirmed. [Supabase password reset](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail)
4. Enable **Secure email change** and the **Password changed** notification. The [project config](../config.toml) declares the same settings and templates for the CLI. Its password character rule matches the hosted project's existing requirement. Review `supabase config diff` before applying the config to a hosted project.
5. With a test account, request an email from **Sign up**, **Forgot password**, and **Change password**. Check the subject and heading, then paste the code into the screen that requested it. Confirm the password change notification arrived and check that an old session on another browser can no longer access Profile. Test an expired code and a resend. Use **Change email** with two test inboxes and confirm the change only completes after both links are used. Finally, verify the two sign-out options using separate browser sessions.
6. If an email fails, compare the Supabase Auth logs with Brevo's delivery logs. The app logs a provider status and error code for failed password email requests. The public recovery screen uses the same response for registered and unregistered addresses.
