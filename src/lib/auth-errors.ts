export function mapAuthError(message: string) {
  const lower = message.toLowerCase();

  if (lower.includes("invalid login") || lower.includes("invalid credentials")) {
    return "Email or password is incorrect.";
  }

  if (lower.includes("already registered") || lower.includes("already been registered")) {
    return "An account with this email already exists.";
  }

  if (lower.includes("rate limit")) {
    return "Too many attempts. Wait a moment and try again.";
  }

  if (message.length > 180) {
    return "Authentication failed. Try again.";
  }

  return message;
}
